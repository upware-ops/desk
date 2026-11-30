import { PlusIcon, XIcon } from "lucide-react";
import { T, useGT, useMessages } from "gt-react";
import { useState, type SetStateAction } from "react";
import type { ProviderDriverKind, ServerProviderModel } from "@desk/contracts";
import type { CustomModelDefinition } from "@desk/shared/model";

import { Button } from "../ui/button-clean";
import { IconButton } from "../ui/icon-button-clean";
import { Input as DeskInput } from "../ui/input";
import { TextField } from "../ui/text-field-clean";
import {
  Select as DeskSelect,
  SelectItem,
  SelectPopup,
  SelectTrigger,
  SelectValue,
} from "../ui/select";
import { Select } from "../ui/select-clean";
import { Switch } from "../ui/switch-clean";
import {
  DESCRIPTOR_PRESETS_BY_KIND,
  type CustomModelDraft,
  type EditorChoice,
  type EditorDescriptor,
  choiceFromPreset,
  definitionFromDraft,
  descriptorFromPreset,
  descriptorsFromCapabilities,
  draftFromDefinition,
  emptyEditorChoice,
  emptyEditorDescriptor,
  validateDraft,
} from "./customModelEditor.logic";

const CUSTOM_ID_VALUE = "__custom__";
const START_FROM_NONE = "__none__";

interface CustomModelEditorProps {
  readonly instanceId: string;
  readonly driverKind: ProviderDriverKind | null;
  readonly entry: CustomModelDefinition;
  readonly builtInModels: ReadonlyArray<ServerProviderModel>;
  readonly onSave: (next: CustomModelDefinition) => void;
  readonly onCancel: () => void;
  readonly onDraftChange: () => void;
}

export function CustomModelEditor({
  instanceId,
  driverKind,
  entry,
  builtInModels,
  onSave,
  onCancel,
  onDraftChange,
}: CustomModelEditorProps) {
  const gt = useGT();
  const m = useMessages();
  const [draft, setDraft] = useState<CustomModelDraft>(() => draftFromDefinition(entry));
  const [error, setError] = useState<string | null>(null);
  const updateDraft = (next: SetStateAction<CustomModelDraft>) => {
    onDraftChange();
    setDraft(next);
  };
  const presets = (driverKind ? (DESCRIPTOR_PRESETS_BY_KIND[driverKind] ?? []) : []).map(
    (preset) => ({
      ...preset,
      label: m(preset.label),
      ...(preset.choices
        ? { choices: preset.choices.map((choice) => ({ ...choice, label: m(choice.label) })) }
        : {}),
    }),
  );
  const startFromCandidates = builtInModels.filter(
    (model) => (model.capabilities?.optionDescriptors?.length ?? 0) > 0,
  );
  const domId = (suffix: string) => `provider-instance-${instanceId}-custom-model-${suffix}`;

  const updateDescriptor = (key: string, patch: Partial<EditorDescriptor>) => {
    setError(null);
    updateDraft((current) => ({
      ...current,
      descriptors: current.descriptors.map((descriptor) =>
        descriptor.key === key ? { ...descriptor, ...patch } : descriptor,
      ),
    }));
  };

  const updateChoice = (descriptorKey: string, choiceKey: string, patch: Partial<EditorChoice>) => {
    setError(null);
    updateDraft((current) => ({
      ...current,
      descriptors: current.descriptors.map((descriptor) => {
        if (descriptor.key !== descriptorKey) return descriptor;
        return {
          ...descriptor,
          choices: descriptor.choices.map((choice) => {
            if (choice.key === choiceKey) return { ...choice, ...patch };
            return patch.isDefault ? { ...choice, isDefault: false } : choice;
          }),
        };
      }),
    }));
  };

  const removeDescriptor = (key: string) => {
    setError(null);
    updateDraft((current) => ({
      ...current,
      descriptors: current.descriptors.filter((descriptor) => descriptor.key !== key),
    }));
  };

  const addDescriptor = (descriptor: EditorDescriptor) => {
    setError(null);
    updateDraft((current) => ({ ...current, descriptors: [...current.descriptors, descriptor] }));
  };

  const applyPresetId = (descriptor: EditorDescriptor, value: string | null) => {
    if (value === null) return;
    if (value === CUSTOM_ID_VALUE) {
      updateDescriptor(descriptor.key, { id: "" });
      return;
    }
    const preset = presets.find((candidate) => candidate.id === value);
    if (!preset) return;
    updateDescriptor(descriptor.key, {
      id: preset.id,
      label: preset.label,
      type: preset.type,
      choices: (preset.choices ?? []).map(choiceFromPreset),
      currentBooleanValue: undefined,
      description: undefined,
    });
  };

  const handleStartFrom = (slug: string | null) => {
    if (slug === null || slug === START_FROM_NONE) return;
    const model = startFromCandidates.find((candidate) => candidate.slug === slug);
    if (!model) return;
    setError(null);
    updateDraft((current) => ({
      ...current,
      descriptors: descriptorsFromCapabilities(model.capabilities, driverKind),
    }));
  };

  const handleSave = () => {
    const problem = validateDraft(draft, m);
    if (problem) {
      setError(problem);
      return;
    }
    onSave(definitionFromDraft(draft));
  };

  const idSelectValue = (descriptor: EditorDescriptor) =>
    presets.some((preset) => preset.id === descriptor.id) ? descriptor.id : CUSTOM_ID_VALUE;

  const renderChoice = (descriptor: EditorDescriptor, choice: EditorChoice) => (
    <div key={choice.key} className="flex items-center gap-2">
      <DeskInput
        size="compact"
        value={choice.id}
        onChange={(event) => updateChoice(descriptor.key, choice.key, { id: event.target.value })}
        placeholder={gt("value", { $context: "placeholder for a choice's stored value" })}
        font="mono"
        className="w-28"
        spellCheck={false}
        aria-label={gt("Choice value")}
      />
      <TextField
        value={choice.label}
        onChange={(event) =>
          updateChoice(descriptor.key, choice.key, { label: event.target.value })
        }
        placeholder={gt("Label", { $context: "noun, display name" })}
        aria-label={gt("Choice label")}
        size="sm"
        className="min-w-0 flex-1"
      />
      <label className="flex shrink-0 items-center gap-1.5 text-2xs text-muted-foreground">
        <Switch
          size="sm"
          checked={choice.isDefault}
          onChange={({ target: { checked } }) =>
            updateChoice(descriptor.key, choice.key, { isDefault: checked })
          }
          aria-label={gt("Default choice")}
        />
        {gt("Default", { $context: "marks the default choice" })}
      </label>
      <IconButton
        onClick={() =>
          updateDescriptor(descriptor.key, {
            choices: descriptor.choices.filter((candidate) => candidate.key !== choice.key),
          })
        }
        size="sm"
        label={gt("Remove choice")}
        icon={<XIcon className="size-3" />}
      />
    </div>
  );

  const renderDescriptor = (descriptor: EditorDescriptor, index: number) => (
    <div
      key={descriptor.key}
      className="flex flex-col gap-2 rounded-md border border-border/60 bg-background/40 p-2.5"
    >
      <div className="flex flex-wrap items-center gap-2">
        <span className="w-14 shrink-0 text-2xs text-muted-foreground">
          {gt("Option {number}", { number: index + 1 })}
        </span>
        {presets.length > 0 ? (
          <DeskSelect
            value={idSelectValue(descriptor)}
            onValueChange={(value) => applyPresetId(descriptor, value)}
          >
            <SelectTrigger size="compact" className="w-40" aria-label={gt("Option id")}>
              <SelectValue>
                {idSelectValue(descriptor) === CUSTOM_ID_VALUE ? gt("Custom…") : descriptor.id}
              </SelectValue>
            </SelectTrigger>
            <SelectPopup align="start" alignItemWithTrigger={false}>
              {presets.map((preset) => (
                <SelectItem key={preset.id} value={preset.id}>
                  <span className="flex items-baseline gap-2">
                    <code className="font-mono text-xs">{preset.id}</code>
                    <span className="text-muted-foreground">{preset.label}</span>
                  </span>
                </SelectItem>
              ))}
              <SelectItem value={CUSTOM_ID_VALUE}>{gt("Custom…")}</SelectItem>
            </SelectPopup>
          </DeskSelect>
        ) : null}
        {idSelectValue(descriptor) === CUSTOM_ID_VALUE ? (
          <DeskInput
            size="compact"
            value={descriptor.id}
            onChange={(event) => updateDescriptor(descriptor.key, { id: event.target.value })}
            placeholder="optionId"
            font="mono"
            className="w-36"
            spellCheck={false}
            aria-label={gt("Option id")}
          />
        ) : null}
        <TextField
          value={descriptor.label}
          onChange={(event) => updateDescriptor(descriptor.key, { label: event.target.value })}
          placeholder={gt("Label", { $context: "noun, display name" })}
          aria-label={gt("Option label")}
          size="sm"
          className="min-w-0 flex-1"
        />
        <Select
          size="sm"
          className="w-24"
          aria-label={gt("Option type")}
          value={descriptor.type}
          options={[
            { value: "select", label: gt("Choices") },
            { value: "boolean", label: gt("Toggle", { $context: "noun, on/off option type" }) },
          ]}
          onChange={(value) =>
            updateDescriptor(descriptor.key, { type: value === "boolean" ? "boolean" : "select" })
          }
        />
        <IconButton
          onClick={() => removeDescriptor(descriptor.key)}
          size="sm"
          label={gt("Remove option {number}", { number: index + 1 })}
          icon={<XIcon className="size-3" />}
        />
      </div>
      {descriptor.type === "select" ? (
        <div className="flex flex-col gap-1.5 pl-16">
          {descriptor.choices.map((choice) => renderChoice(descriptor, choice))}
          <span className="-ml-2 self-start">
            <Button
              type="button"
              onClick={() =>
                updateDescriptor(descriptor.key, {
                  choices: [...descriptor.choices, emptyEditorChoice()],
                })
              }
              variant="ghost"
              size="sm"
              icon={<PlusIcon className="size-3" />}
            >
              <T>Add choice</T>
            </Button>
          </span>
        </div>
      ) : null}
    </div>
  );

  return (
    <div
      className="mx-2 mt-1 mb-2 flex flex-col gap-3 rounded-md border border-border bg-muted/20 p-3"
      onKeyDown={(event) => {
        if (event.nativeEvent.isComposing || event.keyCode === 229) return;
        if (event.key === "Escape") {
          event.preventDefault();
          event.stopPropagation();
          onCancel();
        }
      }}
    >
      <div className="flex flex-col gap-1">
        <label htmlFor={domId("name")} className="text-xs text-muted-foreground">
          <T>Display name</T>
        </label>
        <DeskInput
          id={domId("name")}
          size="sm"
          autoFocus
          value={draft.name}
          onChange={(event) => updateDraft((current) => ({ ...current, name: event.target.value }))}
          placeholder={draft.slug}
          className="sm:w-72"
          spellCheck={false}
        />
      </div>

      <div className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs text-muted-foreground">
            <T>Options shown in the composer</T>
          </span>
          {startFromCandidates.length > 0 ? (
            <Select
              size="sm"
              className="w-44"
              aria-label={gt("Copy options from a built-in model")}
              value={null}
              placeholder={gt("Copy from…")}
              options={startFromCandidates.map((model) => ({
                value: model.slug,
                label: model.name,
              }))}
              onChange={handleStartFrom}
            />
          ) : null}
        </div>
        {draft.descriptors.length === 0 ? (
          <p className="text-xs text-muted-foreground/70">
            <T>No custom options. The composer uses the provider's default options.</T>
          </p>
        ) : null}
        {draft.descriptors.map(renderDescriptor)}
        <div className="flex flex-wrap gap-1">
          {presets
            .filter(
              (preset) => !draft.descriptors.some((descriptor) => descriptor.id === preset.id),
            )
            .map((preset) => (
              <span key={preset.id} className="-ml-2 first:ml-0">
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  icon={<PlusIcon className="size-3" />}
                  onClick={() => addDescriptor(descriptorFromPreset(preset))}
                >
                  {preset.label}
                </Button>
              </span>
            ))}
          <Button
            type="button"
            onClick={() => addDescriptor(emptyEditorDescriptor())}
            variant="ghost"
            size="sm"
            icon={<PlusIcon className="size-3" />}
          >
            <T>Custom option</T>
          </Button>
        </div>
      </div>

      {error ? <p className="text-xs text-destructive">{error}</p> : null}

      <div className="flex gap-2">
        <Button onClick={handleSave} variant="secondary">
          {gt("Save", { $context: "verb" })}
        </Button>
        <Button onClick={onCancel} variant="ghost">
          <T>Cancel</T>
        </Button>
      </div>
    </div>
  );
}
