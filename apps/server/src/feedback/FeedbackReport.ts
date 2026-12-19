import { AgentFeedbackKind, AgentFeedbackTrace } from "@desk/contracts";
import { resolveDeskMcpToolId } from "@desk/shared/deskMcpToolPresentation";
import * as Effect from "effect/Effect";
import * as Schema from "effect/Schema";
import * as Struct from "effect/Struct";

// Code points, as the scrubber caps them, so a valid input stays a valid report after redaction.
const FeedbackText = Schema.String.check(Schema.isMaxCodePoints(300));

/** Turns the outline of a requested report covers at least. */
export const FEEDBACK_TRACE_TURNS = 5;

const reportFields = {
  kind: AgentFeedbackKind,
  subject: Schema.String.annotate({ description: "Desk tool name, `desk` command, or `general`." }),
  expected: FeedbackText,
  actual: FeedbackText,
  workaround: FeedbackText.annotate({ description: "What you did instead, or empty." }),
  // Annotate before the default: an annotation after it never reaches the JSON schema.
  userRequested: Schema.Boolean.annotate({ description: "The user asked for this report." }).pipe(
    Schema.withDecodingDefaultKey(Effect.succeed(false)),
  ),
};

export const FeedbackInput = Schema.Struct({
  ...reportFields,
  turns: Schema.Int.check(Schema.isGreaterThanOrEqualTo(1))
    .annotate({
      description: "How many recent turns, counting this one, the problem spans.",
    })
    .pipe(Schema.withDecodingDefaultKey(Effect.succeed(1))),
});

export const FeedbackTrace = AgentFeedbackTrace;
export type FeedbackTrace = AgentFeedbackTrace;

const storedFields = {
  id: Schema.String,
  threadId: Schema.NullOr(Schema.String),
  createdAt: Schema.String,
  source: Schema.Literals(["mcp", "cli"]),
  sent: Schema.Boolean,
};

export const FeedbackReport = Schema.Struct({
  ...reportFields,
  ...storedFields,
  trace: Schema.NullOr(FeedbackTrace),
});

export const automaticFeedbackNote = (sent: boolean) =>
  sent
    ? "Queued metadata for delivery, including kind and subject. The report text (expected, actual, workaround), threadId, id and createdAt stayed local. No conversation was sent."
    : "Saved locally. Nothing was sent.";

/** The local report and delivery status for automatic feedback. */
export const FeedbackSubmitResult = Schema.Struct({
  ...reportFields,
  ...storedFields,
  note: Schema.optionalKey(Schema.String),
  trace: Schema.NullOr(FeedbackTrace.mapFields(Struct.omit(["entries"]))),
});

export const FEEDBACK_AWAITING_APPROVAL_NOTE =
  "The user sees this report in a card and chooses there whether to send it and whether to include the conversation. Nothing is sent until they do, and you will not learn their choice. Do not wait for it or send it another way. Call again only if the user asks to change it; that shows a new card.";

/** What `desk_feedback` answers for a requested report: shown to the user, not yet sent. */
export const FeedbackAwaitingApproval = Schema.Struct({
  status: Schema.Literal("awaiting_approval"),
  note: Schema.String,
});
export type FeedbackAwaitingApproval = typeof FeedbackAwaitingApproval.Type;

export const FEEDBACK_OFF_MESSAGE =
  "Agent feedback is off. Turn it on in Desk under Settings > Labs, then try again.";

export class FeedbackOffError extends Schema.TaggedError<FeedbackOffError>()(
  "FeedbackOffError",
  {},
) {
  override get message() {
    return FEEDBACK_OFF_MESSAGE;
  }
}

export type FeedbackSource = "mcp" | "cli";

// Requested reports count when their card is shown, unprompted ones when stored.
export const MAX_REPORTS_PER_TURN = 3;
// Reports from no turn, such as `desk feedback`, have no turn to count in.
export const MAX_REPORTS_OUTSIDE_TURNS_PER_HOUR = 10;

// One machine sends a problem (a subject and the failed call it follows) once in this long, so a
// day's reports of a problem count machines. Repeats are kept here and not sent.
export const REPEAT_REPORT_WINDOW_HOURS = 24;

export class FeedbackLimitError extends Schema.TaggedError<FeedbackLimitError>()(
  "FeedbackLimitError",
  { scope: Schema.Literals(["turn", "hour", "cards"]) },
) {
  override get message() {
    switch (this.scope) {
      case "turn":
        return `This turn already sent ${MAX_REPORTS_PER_TURN} agent feedback reports; nothing was sent.`;
      case "cards":
        return `This turn already showed the user ${MAX_REPORTS_PER_TURN} agent feedback reports to approve; nothing was shown.`;
      case "hour":
        return `This machine already sent ${MAX_REPORTS_OUTSIDE_TURNS_PER_HOUR} agent feedback reports outside a turn in the last hour; nothing was sent.`;
    }
  }
}

export class FeedbackNotRequestedError extends Schema.TaggedError<FeedbackNotRequestedError>()(
  "FeedbackNotRequestedError",
  { source: Schema.Literals(["mcp", "cli"]) },
) {
  override get message() {
    return this.source === "cli"
      ? "Agent feedback is set to When I ask: ask your agent in a thread to send it, so you can approve what is sent."
      : "Agent feedback is set to When I ask: send a report only when the user asks for one.";
  }
}

export class FeedbackStorageError extends Schema.TaggedError<FeedbackStorageError>()(
  "FeedbackStorageError",
  { cause: Schema.Defect() },
) {
  override get message() {
    return "Could not save agent feedback.";
  }
}

/** The MCP client label `desk feedback` signs in with, so its reports count as `cli`. */
export const FEEDBACK_CLI_CLIENT_LABEL = "desk feedback cli";

/** Listed `desk` command paths a report may name. */
const DESK_CLI_COMMANDS: ReadonlyArray<string> = [
  "desk",
  "desk help",
  "desk serve",
  "desk app",
  "desk pair",
  "desk auth",
  "desk auth connect-device",
  "desk auth connect-device approve",
  "desk auth connect-device list",
  "desk auth connect-device revoke",
  "desk auth pairing",
  "desk auth pairing create",
  "desk auth pairing list",
  "desk auth pairing revoke",
  "desk auth session",
  "desk auth session issue",
  "desk auth session list",
  "desk auth session revoke",
  "desk environment",
  "desk environment name",
  "desk environment link",
  "desk environment list",
  "desk environment unlink",
  "desk mcp",
  "desk mcp url",
  "desk browser",
  "desk browser open",
  "desk browser setup",
  "desk project",
  "desk project add",
  "desk project remove",
  "desk project rename",
  "desk thread",
  "desk thread list",
  "desk thread start",
  "desk thread send",
  "desk thread show",
  "desk thread configure",
  "desk feedback",
  "desk feedback list",
  "desk workflow",
  "desk workflow start",
  "desk workflow list",
  "desk workflow show",
  "desk workflow resume",
  "desk workflow cancel",
  "desk workflow signal",
  "desk workflow withdraw",
  "desk workflow questions",
  "desk workflow hooks",
  "desk workflow store",
  "desk workflow store list",
  "desk workflow store set",
  "desk workflow store delete",
  "desk up",
  "desk status",
  "desk service",
  "desk service install",
  "desk service restart",
  "desk service uninstall",
  "desk service status",
  "desk service protect",
  "desk update",
  "desk install",
  "desk uninstall",
  "desk theme",
  "desk theme set",
  "desk theme clear",
  "desk theme show",
  "desk trace",
  "desk trace summary",
  "desk doctor",
  "desk policy",
  "desk policy show",
  "desk policy check",
  "desk policy templates",
  "desk policy settings",
  "desk triage",
  "desk connect",
  "desk connect link",
  "desk connect login",
  "desk connect logout",
  "desk connect publish",
  "desk connect request",
  "desk connect request status",
  "desk connect request cancel",
  "desk connect status",
  "desk connect unlink",
];

export type FeedbackInput = typeof FeedbackInput.Type;
export type FeedbackReport = typeof FeedbackReport.Type;

// The shared resolver knows the presented tools; the prefix covers the rest, such as these.
// Codex also registers `desk-direct` for Desk tools it keeps out of Code Mode.
const DESK_PREFIX = /^(?:mcp[-_]{1,2})?desk(?:[-_]direct)?(?:_{1,2}|[.:/])/iu;

/** The bare name of a registered Desk tool however a provider prefixed it, else undefined. */
export const resolveDeskToolName = (name: string, toolNames: ReadonlyArray<string>) => {
  const tool = resolveDeskMcpToolId(name) ?? name.replace(DESK_PREFIX, "");
  if (toolNames.includes(tool)) return tool;
  // OpenCode 2 prefixes tools with `desk-mcp-<thread>_`, underscores and all: the longest name wins.
  if (!/^desk-mcp-/iu.test(name)) return undefined;
  return toolNames
    .filter((candidate) => name.endsWith(`_${candidate}`))
    .toSorted((a, b) => b.length - a.length)[0];
};

/**
 * The stored subject: a Desk tool, a `desk` command, or `general` for anything else. An agent names
 * what it had trouble with, such as a bundled CLI; refusing that loses the report, and storing it
 * would send its free text.
 */
export const resolveFeedbackSubject = (value: string, toolNames: ReadonlyArray<string>) => {
  const subject = value.trim();
  if (DESK_CLI_COMMANDS.includes(subject)) return subject;
  return resolveDeskToolName(subject, toolNames) ?? "general";
};
