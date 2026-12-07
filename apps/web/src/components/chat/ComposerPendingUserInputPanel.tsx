import { type RuntimeRequestId, type ScopedThreadRef } from "@desk/contracts";
import { replaceComposerContextReferences } from "@desk/shared/composerContextReferences";
import { markdownProseDirection, textDirection } from "~/textDirection";
import { useGT } from "gt-react";
import { MessageCircleQuestionIcon } from "lucide-react";
import { memo, use, useEffect, useEffectEvent, useId, useRef, useState } from "react";
import { BackgroundThreadContext } from "./backgroundThread";
import { useStableCallback } from "~/hooks/useStableCallback";
import { type PendingUserInput } from "../../session-logic";
import {
  normalizeSelectedOptionValues,
  resolvePendingUserInputAnswer,
  type PendingUserInputDraftAnswer,
} from "@desk/client-runtime/state/pending-user-input";
import { derivePendingUserInputProgress } from "../../pendingUserInput";
import { Collapsible, CollapsiblePanel, CollapsibleTrigger } from "../ui/collapsible";
import { cn } from "~/lib/utils";
import { isInSideChatPane } from "~/lib/sideChatPane";
import { TOP_LAYER_OVERLAY_SELECTOR } from "~/lib/topLayerOverlay";
import { ComposerBanner } from "./ComposerBanner";
import { QuestionCard } from "./QuestionCard";
import ChatMarkdown from "../ChatMarkdown";

interface PendingUserInputPanelProps {
  pendingUserInputs: PendingUserInput[];
  cwd: string | undefined;
  threadRef: ScopedThreadRef;
  disabled?: boolean;
  respondingRequestIds: RuntimeRequestId[];
  answers: Record<string, PendingUserInputDraftAnswer>;
  questionIndex: number;
  onToggleOption: (questionId: string, optionValue: string) => void;
  onAdvance: () => void;
  onDismiss: (requestId: RuntimeRequestId) => void;
  focusComposer?: () => void;
}

const FADE_IN =
  "transition-opacity duration-150 ease-out starting:opacity-0 motion-reduce:transition-none";

export const ComposerPendingUserInputPanel = memo(function ComposerPendingUserInputPanel({
  pendingUserInputs,
  cwd,
  threadRef,
  disabled = false,
  respondingRequestIds,
  answers,
  questionIndex,
  onToggleOption,
  onAdvance,
  onDismiss,
  focusComposer,
}: PendingUserInputPanelProps) {
  if (pendingUserInputs.length === 0) return null;
  const activePrompt = pendingUserInputs[0];
  if (!activePrompt) return null;

  return (
    <ComposerPendingUserInputCard
      key={activePrompt.requestId}
      prompt={activePrompt}
      cwd={cwd}
      threadRef={threadRef}
      disabled={disabled}
      isResponding={respondingRequestIds.includes(activePrompt.requestId)}
      answers={answers}
      questionIndex={questionIndex}
      onToggleOption={onToggleOption}
      onAdvance={onAdvance}
      onDismiss={onDismiss}
      focusComposer={focusComposer}
    />
  );
});

const ComposerPendingUserInputCard = memo(function ComposerPendingUserInputCard({
  prompt,
  cwd,
  threadRef,
  disabled,
  isResponding,
  answers,
  questionIndex,
  onToggleOption,
  onAdvance,
  onDismiss,
  focusComposer,
}: {
  prompt: PendingUserInput;
  cwd: string | undefined;
  threadRef: ScopedThreadRef;
  disabled: boolean;
  isResponding: boolean;
  answers: Record<string, PendingUserInputDraftAnswer>;
  questionIndex: number;
  onToggleOption: (questionId: string, optionValue: string) => void;
  onAdvance: () => void;
  onDismiss: (requestId: RuntimeRequestId) => void;
  focusComposer: (() => void) | undefined;
}) {
  const gt = useGT();
  const questionTextId = useId();
  const hintId = useId();
  const [keepRowFocus] = useState(makeRowFocusKeeper);
  // Message-mode requests remain answerable after their provider turn ends.
  const canRespond = prompt.responseCapability !== "not_resumable";
  const responseDisabled = disabled || isResponding || !canRespond;
  const autoAdvanceTimerRef = useRef<number | null>(null);
  const advance = useStableCallback(onAdvance);
  const [optimisticSingleSelect, setOptimisticSingleSelect] = useState<{
    questionId: string;
    optionValue: string;
  } | null>(null);
  const [collapsedQuestionId, setCollapsedQuestionId] = useState<string | null>(null);
  // Keep question identity stable for its shortcut listener.
  const progress = derivePendingUserInputProgress(prompt.questions, answers, questionIndex);
  const activeQuestion = progress.activeQuestion;
  const customAnswerActive = progress.customAnswer.trim().length > 0;
  // Read before later hooks to preserve the question's compiler cache.
  const draftSelectedOptions = activeQuestion?.options.map(
    (option) =>
      !customAnswerActive && progress.selectedOptionValues.includes(option.value ?? option.label),
  );
  const earlierAnswers = prompt.questions.slice(0, progress.questionIndex).flatMap((question) => {
    const answer = describeEarlierAnswer(question, answers[question.id]);
    return answer === null ? [] : [{ question, answer }];
  });
  const isCollapsed = collapsedQuestionId !== null && collapsedQuestionId === activeQuestion?.id;

  if (
    optimisticSingleSelect &&
    activeQuestion &&
    !activeQuestion.multiSelect &&
    (optimisticSingleSelect.questionId !== activeQuestion.id ||
      (!customAnswerActive &&
        progress.selectedOptionValues.includes(optimisticSingleSelect.optionValue)))
  ) {
    setOptimisticSingleSelect(null);
  }

  // oxlint-disable-next-line desk/no-unreasoned-state-sync -- clears the auto-advance timer when the question changes, input is disabled, or the panel unmounts
  useEffect(() => {
    const clearAutoAdvance = () => {
      if (autoAdvanceTimerRef.current !== null) {
        window.clearTimeout(autoAdvanceTimerRef.current);
        autoAdvanceTimerRef.current = null;
      }
    };
    if (disabled || activeQuestion?.id === undefined) clearAutoAdvance();
    return clearAutoAdvance;
  }, [activeQuestion?.id, disabled]);

  const handleOptionSelection = (questionId: string, optionValue: string) => {
    if (disabled || isResponding) return;
    if (activeQuestion?.multiSelect) {
      onToggleOption(questionId, optionValue);
      return;
    }
    setOptimisticSingleSelect({ questionId, optionValue });
    onToggleOption(questionId, optionValue);
    if (autoAdvanceTimerRef.current !== null) {
      window.clearTimeout(autoAdvanceTimerRef.current);
    }
    autoAdvanceTimerRef.current = window.setTimeout(() => {
      autoAdvanceTimerRef.current = null;
      advance();
    }, 200);
  };

  const selectOptionFromShortcut = useEffectEvent(handleOptionSelection);
  const backgroundThread = use(BackgroundThreadContext);

  // oxlint-disable-next-line desk/no-unreasoned-state-sync -- subscribes a document keydown listener for digit shortcuts while a question is answerable
  useEffect(() => {
    if (!activeQuestion || responseDisabled || isCollapsed || backgroundThread) return;
    const handler = (event: globalThis.KeyboardEvent) => {
      if (event.defaultPrevented || event.repeat || event.metaKey || event.ctrlKey || event.altKey)
        return;
      const target = event.target;
      if (isInSideChatPane(target)) return;
      if (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement) {
        return;
      }
      if (
        target instanceof HTMLElement &&
        target.closest(
          `select, [contenteditable]:not([contenteditable="false"]), [role="dialog"], [role="alertdialog"], [aria-modal="true"], [role="menu"], [role="combobox"], [data-slot$="popup"], ${TOP_LAYER_OVERLAY_SELECTOR}`,
        )
      ) {
        return;
      }
      const digit = Number.parseInt(event.key, 10);
      if (Number.isNaN(digit) || digit < 1 || digit > 9) return;
      const optionIndex = digit - 1;
      if (optionIndex >= activeQuestion.options.length) return;
      const option = activeQuestion.options[optionIndex];
      if (!option) return;
      event.preventDefault();
      selectOptionFromShortcut(activeQuestion.id, option.value ?? option.label);
    };
    document.addEventListener("keydown", handler);
    return () => document.removeEventListener("keydown", handler);
  }, [activeQuestion, backgroundThread, isCollapsed, responseDisabled]);

  if (!activeQuestion) {
    return null;
  }

  const promptDirection = markdownProseDirection(
    prompt.questions
      .flatMap((question) => [
        question.header,
        question.question,
        ...question.options.flatMap((option) => [option.label, option.description ?? ""]),
      ])
      .join(" "),
  );
  const questionTextAlign = promptDirection === "rtl" ? "text-right" : "text-left";
  const rowsDisabled = disabled || isResponding;
  const hint = activeQuestion.multiSelect
    ? activeQuestion.options.length === 0
      ? null
      : activeQuestion.required === true
        ? gt("Choose at least one")
        : gt("Choose any that apply")
    : activeQuestion.required === false
      ? gt("Optional", { $context: "a question the user may skip" })
      : null;

  return (
    <Collapsible
      dir={promptDirection}
      open={!isCollapsed}
      onOpenChange={(open) => {
        setCollapsedQuestionId(open ? null : activeQuestion.id);
      }}
    >
      <CollapsibleTrigger
        render={<ComposerBanner.Row render={<button type="button" />} />}
        title={
          isCollapsed
            ? gt("Show the question and its options")
            : gt("Hide the question and its options")
        }
        data-pending-user-input-toggle={isCollapsed ? "collapsed" : "expanded"}
        className="py-1.5"
      >
        <ComposerBanner.Icon>
          <MessageCircleQuestionIcon />
        </ComposerBanner.Icon>
        <ComposerBanner.Content>
          <span
            className={cn(
              "min-w-0 text-muted-foreground",
              isCollapsed ? "max-w-1/2 truncate" : "wrap-anywhere",
            )}
            dir={textDirection(activeQuestion.header)}
          >
            {activeQuestion.header}
          </span>
          {isCollapsed ? (
            <>
              <ComposerBanner.Separator />
              <span
                className={cn("min-w-0 flex-1 truncate text-secondary-label", questionTextAlign)}
                dir={markdownProseDirection(activeQuestion.question)}
              >
                {activeQuestion.question}
              </span>
            </>
          ) : null}
        </ComposerBanner.Content>
        <ComposerBanner.Actions className="gap-0">
          {prompt.questions.length > 1 ? (
            <ComposerBanner.Count dir="ltr" className="px-1">
              {gt("{step} of {total}", {
                step: progress.questionIndex + 1,
                total: prompt.questions.length,
              })}
            </ComposerBanner.Count>
          ) : null}
          <ComposerBanner.ToggleIcon expanded={!isCollapsed} />
          {prompt.dismissible ? (
            <ComposerBanner.Dismiss
              render={<span role="button" tabIndex={0} />}
              aria-label={gt("Dismiss question without answering")}
              title={gt("Dismiss question without answering")}
              disabled={isResponding}
              data-pending-user-input-dismiss
              onClick={(event) => {
                event.preventDefault();
                event.stopPropagation();
                onDismiss(prompt.requestId);
              }}
              onKeyDown={(event) => {
                if (event.key !== "Enter" && event.key !== " ") return;
                event.preventDefault();
                event.stopPropagation();
                onDismiss(prompt.requestId);
              }}
            />
          ) : null}
        </ComposerBanner.Actions>
      </CollapsibleTrigger>
      <CollapsiblePanel>
        <ComposerBanner.Scroll>
          <div key={activeQuestion.id} ref={keepRowFocus} className={FADE_IN}>
            <ComposerBanner.Body className="pe-2 pb-1 wrap-anywhere">
              <div id={questionTextId}>
                <ChatMarkdown
                  text={activeQuestion.question}
                  cwd={cwd}
                  threadRef={threadRef}
                  lineBreaks
                  className={cn("pt-0.5 text-foreground/85", questionTextAlign)}
                />
              </div>
              {hint === null ? null : (
                <QuestionCard.Hint id={hintId} className={cn("mt-0.5", questionTextAlign)}>
                  <span dir="ltr">{hint}</span>
                </QuestionCard.Hint>
              )}
            </ComposerBanner.Body>
            {activeQuestion.options.length === 0 ? null : (
              <QuestionCard.Options
                aria-labelledby={questionTextId}
                aria-describedby={hint === null ? undefined : hintId}
              >
                {activeQuestion.options.map((option, index) => {
                  const optionValue = option.value ?? option.label;
                  const isOptimisticallySelected =
                    optimisticSingleSelect?.questionId === activeQuestion.id &&
                    optimisticSingleSelect.optionValue === optionValue;
                  // The preview sits outside the button: it can hold links, and a click on a single-select option advances.
                  return (
                    <div key={`${activeQuestion.id}:${optionValue}`}>
                      <QuestionCard.Option
                        mark={activeQuestion.multiSelect ? "checkbox" : "radio"}
                        selected={
                          isOptimisticallySelected || draftSelectedOptions?.[index] === true
                        }
                        label={option.label}
                        description={
                          option.description && option.description !== option.label
                            ? option.description
                            : undefined
                        }
                        shortcut={index < 9 && !backgroundThread ? index + 1 : undefined}
                        disabled={rowsDisabled}
                        className={questionTextAlign}
                        onClick={() => {
                          handleOptionSelection(activeQuestion.id, optionValue);
                        }}
                        onKeyDown={(event) => {
                          if (event.repeat && event.key === "Enter") event.preventDefault();
                        }}
                      />
                      {option.preview ? (
                        <QuestionCard.Preview>
                          <ChatMarkdown
                            text={option.preview}
                            cwd={cwd}
                            threadRef={threadRef}
                            lineBreaks
                            className="text-xs text-foreground/80"
                          />
                        </QuestionCard.Preview>
                      ) : null}
                    </div>
                  );
                })}
                {activeQuestion.allowCustomAnswer === false ? null : (
                  <QuestionCard.CustomAnswer
                    active={progress.usingCustomAnswer}
                    disabled={rowsDisabled}
                    className={questionTextAlign}
                    onClick={focusComposer}
                  >
                    <span dir="ltr">
                      {progress.usingCustomAnswer
                        ? gt("Using your typed answer")
                        : gt("Answer in your own words")}
                    </span>
                  </QuestionCard.CustomAnswer>
                )}
              </QuestionCard.Options>
            )}
            {earlierAnswers.length === 0 ? null : (
              <QuestionCard.EarlierAnswers aria-label={gt("Earlier answers")}>
                {earlierAnswers.map(({ question, answer }) => (
                  <QuestionCard.EarlierAnswer
                    key={question.id}
                    header={question.header}
                    skipped={answer.kind === "skipped"}
                    className={questionTextAlign}
                  >
                    {answer.kind === "text" ? (
                      <span dir={textDirection(answer.text)}>{answer.text}</span>
                    ) : (
                      <span dir="ltr">
                        {answer.kind === "none"
                          ? gt("None", {
                              $context: "no option picked in a multiple choice question",
                            })
                          : answer.kind === "attachments"
                            ? gt(
                                "{count, plural, one {{count} attachment} other {{count} attachments}}",
                                { count: answer.count },
                              )
                            : gt("Skipped", {
                                $context: "an optional question the user passed over",
                              })}
                      </span>
                    )}
                  </QuestionCard.EarlierAnswer>
                ))}
              </QuestionCard.EarlierAnswers>
            )}
          </div>
        </ComposerBanner.Scroll>
      </CollapsiblePanel>
    </Collapsible>
  );
});

type EarlierAnswer =
  | { readonly kind: "text"; readonly text: string }
  | { readonly kind: "none" }
  | { readonly kind: "attachments"; readonly count: number }
  | { readonly kind: "skipped" };

/** What an earlier question shows once answered, read in resolvePendingUserInputAnswer's order; null for no row. */
function describeEarlierAnswer(
  question: PendingUserInput["questions"][number],
  draft: PendingUserInputDraftAnswer | undefined,
): EarlierAnswer | null {
  const labelOf = (value: string) =>
    (
      question.options.find((option) => option.value === value) ??
      question.options.find((option) => option.value === undefined && option.label.trim() === value)
    )?.label ?? value;
  const answer = resolvePendingUserInputAnswer(question, draft);
  if (answer === null) {
    return question.required === false && !draft?.attachmentsBlocked ? { kind: "skipped" } : null;
  }
  if (typeof answer !== "string") {
    return answer.length === 0
      ? { kind: "none" }
      : { kind: "text", text: answer.map(labelOf).join(", ") };
  }
  const literal = question.initialAnswer !== undefined;
  const typed =
    question.allowCustomAnswer === false
      ? ""
      : literal
        ? (draft?.customAnswer ?? "")
        : (draft?.customAnswer?.trim() ?? "");
  const text = literal
    ? typed
    : replaceComposerContextReferences(typed, (reference) => reference.label);
  if (text.trim().length > 0) return { kind: "text", text };
  const picked = normalizeSelectedOptionValues(question, draft?.selectedOptionValues)[0];
  if (picked !== undefined) return { kind: "text", text: labelOf(picked) };
  const attachments = draft?.attachmentCount ?? 0;
  if (attachments > 0) return { kind: "attachments", count: attachments };
  return question.required === false ? { kind: "skipped" } : null;
}

// Only keyboard focus follows to the next question's rows. After a pointer pick focus falls to the
// page, where type-to-focus sends typing to the composer; it never redirects from a focused button.
function makeRowFocusKeeper() {
  let body: HTMLElement | null = null;
  let carryFocus = false;
  return (node: HTMLElement | null) => {
    if (node === null) {
      const focused = document.activeElement;
      carryFocus = body?.contains(focused) === true && focused?.matches(":focus-visible") === true;
      body = null;
      queueMicrotask(() => {
        carryFocus = false;
      });
      return;
    }
    body = node;
    if (!carryFocus) return;
    carryFocus = false;
    (
      node.querySelector<HTMLElement>("[data-question-option][aria-pressed=true]") ??
      node.querySelector<HTMLElement>("[data-question-option]")
    )?.focus();
  };
}
