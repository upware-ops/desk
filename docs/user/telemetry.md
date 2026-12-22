# Product usage data

Desk sends no product usage events unless you turn them on, and while they are
off, agent feedback reports stay on your machine. Builds from this repository
also configure no Desk Connect relay or trace receiver, so they send no
connection traces or mobile crash reports.

## Send usage events to your own endpoint

The Desk server can send product usage events to your own endpoint if it
accepts PostHog's batch API. Set all three of these in the server's environment,
then restart it:

- `DESK_TELEMETRY_ENABLED=true`
- `DESK_TELEMETRY_HOST`: the endpoint's origin. Events are posted to its `/batch/` path.
- `DESK_TELEMETRY_KEY`: the project API key the endpoint expects.

The desktop app does not read `DESK_TELEMETRY_HOST` or `DESK_TELEMETRY_KEY`
from your shell profile, so set them for a server you start yourself, such as
with `desk serve`. `DO_NOT_TRACK=1` keeps events off even when
`DESK_TELEMETRY_ENABLED=true`, and so does a
[managed policy](./managed-policy.md#other-capabilities) with `telemetry: false`.

Events include the provider, model, reasoning effort, permission mode, turn and
request results, duration, release channel, and token counts when available.
They carry hashed identifiers for the installation, for your Desk Connect
account when you are signed in to one, and for each device that connects. Apart
from [agent feedback](#agent-feedback) reports, they do not include prompts,
responses, file contents, authentication tokens, or conversation IDs.

## Agent feedback

**Agent feedback** in **Settings > Labs** lets agents report problems they hit
with Desk, such as a Desk tool that failed. It is off by default. A report you
ask an agent for appears in the thread as a card and is saved only if you press
**Send**; in **Automatic** mode, agents also save reports on their own, and the
`desk feedback` command saves up to 10 an hour. Saved reports stay on your
machine, where `desk feedback list` shows them.

A report also goes to your endpoint only if usage events are on when it is
saved. One that agents saved on their own goes there without its text or any
conversation: only the kind of problem, the tool or command name and, when known,
the error code, provider and model.

<a id="export-diagnostics-to-your-own-receiver"></a>

## Export diagnostics to your own OpenTelemetry receiver

To send traces, metrics, or logs to an OpenTelemetry receiver, open
**Settings > Maintenance > Diagnostics**, select an environment, and enter each
signal's OTLP HTTP endpoint under **OpenTelemetry export**. Save, then restart
that environment's server. The receiver must be reachable from the server's
machine. **Test** sends an empty export from the server to check an endpoint.

`DESK_OTLP_*_URL` and standard `OTEL_EXPORTER_OTLP_*` environment variables
override the saved settings. An overridden signal shows **Set by environment**
and names the variable that set it. For endpoints saved here or set with
`DESK_OTLP_*_URL`, set `DESK_OTLP_PROTOCOL=http/protobuf` for receivers that do
not accept JSON.

Desk sends no headers to an endpoint saved here. For a receiver that needs
authentication, set `DESK_OTLP_*_URL` and `DESK_OTLP_HEADERS` instead. An endpoint
set with `OTEL_EXPORTER_OTLP_*` takes its headers and protocol from
`OTEL_EXPORTER_OTLP_HEADERS` and `OTEL_EXPORTER_OTLP_PROTOCOL`.
