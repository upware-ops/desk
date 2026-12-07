import type { UsageProviderKind } from "@desk/contracts";
import { formatCount, formatPercent, formatTokens, formatUsd } from "@desk/shared/usageFormat";
import { isModelCostUnknown, type ModelTotals, type ProviderTotals } from "@desk/shared/usageMerge";
import { T, useGT, useLocale } from "gt-react";
import { useId } from "react";

import { cn } from "~/lib/utils";
import { ProviderInstanceIcon } from "../chat/ProviderInstanceIcon";
import { sortModelsByTokens } from "./usageBreakdown";
import type { UsageChartMetric } from "./UsageProviderChart";
import { PROVIDER_PRESENTATION, providersWithUsage } from "./usageProviders";
import { ShareStrip, ShareSwatch } from "./UsageShareBar";

const SHADE_LADDER = [100, 76, 56, 40, 28];
const LIST_ALL_UP_TO = 5;
const LISTED_WHEN_CAPPED = 4;

function modelShade(provider: UsageProviderKind, rank: number) {
  const percent = SHADE_LADDER[Math.min(rank, SHADE_LADDER.length - 1)];
  return `color-mix(in oklab, ${PROVIDER_PRESENTATION[provider].color} ${percent}%, var(--background))`;
}

export function figureClass(loading: boolean) {
  return cn("transition-opacity", loading && "opacity-40 delay-150");
}

export function ProviderMark({
  provider,
  className,
}: {
  readonly provider: UsageProviderKind;
  readonly className: string;
}) {
  const presentation = PROVIDER_PRESENTATION[provider];
  return (
    <ProviderInstanceIcon
      driverKind={presentation.driverKind}
      displayName={presentation.label}
      iconClassName={className}
    />
  );
}

export function UsageProviderBars({
  providers,
  totals,
  models,
  metric,
  loadingProviders,
  onSelectModel,
}: {
  readonly providers: readonly UsageProviderKind[];
  readonly totals: readonly ProviderTotals[];
  readonly models: readonly ModelTotals[];
  readonly metric: UsageChartMetric;
  readonly loadingProviders: ReadonlySet<UsageProviderKind>;
  readonly onSelectModel: (key: string) => void;
}) {
  const gt = useGT();
  const locale = useLocale();
  const headingId = useId();
  const valueOf = (entry: { readonly costUsd: number; readonly totalTokens: number }) =>
    metric === "cost" ? entry.costUsd : entry.totalTokens;
  const format = metric === "cost" ? (value: number) => formatUsd(value, locale) : formatTokens;
  const providersWithData = new Set(providersWithUsage(totals));
  const orderedModels = metric === "tokens" ? sortModelsByTokens(models) : models;
  const peak = totals
    .filter((entry) => providers.includes(entry.provider))
    .reduce((max, entry) => Math.max(max, valueOf(entry)), 0);

  return (
    <section aria-labelledby={headingId} className="flex min-w-0 flex-col gap-4">
      <h2 id={headingId} className="text-sm font-medium text-foreground">
        {metric === "cost" ? gt("Cost by provider and model") : gt("Tokens by provider and model")}
      </h2>

      {providers.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          <T>No activity in this window.</T>
        </p>
      ) : null}

      {providers.map((provider) => {
        const presentation = PROVIDER_PRESENTATION[provider];
        const entry = totals.find((candidate) => candidate.provider === provider);
        const providerValue = entry === undefined ? 0 : valueOf(entry);
        const share = metric === "cost" ? (entry?.costShare ?? 0) : (entry?.tokenShare ?? 0);
        const sessions = entry?.sessions ?? 0;
        const providerLoading = loadingProviders.has(provider);
        const awaitingData = providerLoading && !providersWithData.has(provider);

        const providerModels = orderedModels.filter(
          (model) =>
            model.provider === provider &&
            (valueOf(model) > 0 || (metric === "cost" && isModelCostUnknown(model))),
        );
        const listed =
          providerModels.length > LIST_ALL_UP_TO
            ? providerModels.slice(0, LISTED_WHEN_CAPPED)
            : providerModels;
        const rest = providerModels.slice(listed.length);
        const restValue = rest.reduce((sum, model) => sum + valueOf(model), 0);
        const restUnpriced = metric === "cost" && rest.every((model) => isModelCostUnknown(model));

        return (
          <div key={provider} className="flex min-w-0 flex-col gap-2">
            <div className="flex flex-col gap-1">
              <dl className="flex items-baseline justify-between gap-4">
                <dt className="flex min-w-0 items-center gap-2 text-sm text-foreground">
                  <span
                    aria-hidden
                    className="size-2 shrink-0 rounded-full"
                    style={{ backgroundColor: presentation.color }}
                  />
                  <ProviderMark provider={provider} className="size-4" />
                  <span className="flex min-w-0 items-baseline gap-1.5">
                    <span className="truncate">{presentation.label}</span>
                    <span
                      className={cn(
                        "shrink-0 whitespace-nowrap text-2xs text-muted-foreground tabular-nums",
                        figureClass(providerLoading),
                        awaitingData && "invisible",
                      )}
                    >
                      {gt(
                        "{count, plural, one {{formatted} session} other {{formatted} sessions}}",
                        { count: sessions, formatted: formatCount(sessions, locale) },
                      )}
                    </span>
                  </span>
                </dt>
                <dd
                  className={cn(
                    "shrink-0 text-sm font-medium text-foreground tabular-nums",
                    figureClass(providerLoading),
                  )}
                >
                  {awaitingData ? "-" : format(providerValue)}
                </dd>
              </dl>
              <p
                className={cn(
                  "text-xs text-muted-foreground",
                  figureClass(providerLoading),
                  awaitingData && "invisible",
                )}
              >
                {metric === "cost"
                  ? gt("{share} of cost · {tokens} tokens", {
                      share: formatPercent(share),
                      tokens: formatTokens(entry?.totalTokens ?? 0),
                    })
                  : gt("{share} of tokens · {cost}", {
                      share: formatPercent(share),
                      cost: formatUsd(entry?.costUsd ?? 0, locale),
                    })}
              </p>
            </div>

            <div className={cn("flex flex-col gap-1.5", figureClass(providerLoading))}>
              <ShareStrip
                segments={providerModels.map((model, rank) => ({
                  label: model.model,
                  value: valueOf(model),
                  color: modelShade(provider, rank),
                }))}
                format={format}
                width={peak > 0 && providerValue > 0 ? `${(providerValue / peak) * 100}%` : "0%"}
              />
              <ul aria-label={presentation.label} className="-mx-1 flex min-h-5 flex-col">
                {listed.map((model, rank) => {
                  const unpriced = metric === "cost" && isModelCostUnknown(model);
                  const value = valueOf(model);
                  return (
                    <li key={model.model}>
                      <button
                        type="button"
                        onClick={() => onSelectModel(`${provider}:${model.model}`)}
                        className="flex w-full min-w-0 items-start gap-2 rounded-sm px-1 py-0.5 text-start text-xs outline-none hover:bg-muted/50 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring pointer-coarse:min-h-11 pointer-coarse:py-3.5"
                      >
                        <ShareSwatch
                          color={unpriced ? "transparent" : modelShade(provider, rank)}
                          className="mt-1"
                        />
                        <span className="min-w-0 flex-1 break-all text-muted-foreground">
                          {model.model}
                        </span>
                        <span className="shrink-0 text-foreground tabular-nums">
                          {unpriced ? gt("Unpriced") : format(value)}
                        </span>
                        {unpriced || providerValue <= 0 ? null : (
                          <span className="sr-only">, {formatPercent(value / providerValue)}</span>
                        )}
                      </button>
                    </li>
                  );
                })}
                {rest.length > 0 ? (
                  <li className="flex min-w-0 items-start gap-2 px-1 py-0.5 text-xs">
                    <ShareSwatch
                      color={restUnpriced ? "transparent" : modelShade(provider, listed.length)}
                      className="mt-1"
                    />
                    <span className="min-w-0 flex-1 text-muted-foreground">
                      {gt("{count, plural, one {{count} more model} other {{count} more models}}", {
                        count: rest.length,
                      })}
                    </span>
                    <span className="shrink-0 text-foreground tabular-nums">
                      {restUnpriced ? gt("Unpriced") : format(restValue)}
                    </span>
                    {restUnpriced || providerValue <= 0 ? null : (
                      <span className="sr-only">, {formatPercent(restValue / providerValue)}</span>
                    )}
                  </li>
                ) : null}
              </ul>
            </div>
          </div>
        );
      })}
    </section>
  );
}
