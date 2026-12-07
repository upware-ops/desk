import {
  PREVIEW_VIEWPORT_MAX_AREA,
  PREVIEW_VIEWPORT_MAX_DIMENSION,
  PREVIEW_VIEWPORT_MIN_DIMENSION,
  type PreviewViewportSetting,
} from "@desk/contracts";
import {
  PREVIEW_VIEWPORT_PRESETS,
  resolvePreviewViewport,
  type PreviewViewportPreset,
} from "@desk/shared/previewViewport";
import { Link2, Unlink2, X } from "lucide-react";
import { Fragment, useRef, useState, type RefObject } from "react";
import { msg, T, useGT, useMessages } from "gt-react";

import {
  Combobox,
  ComboboxCollection,
  ComboboxEmpty,
  ComboboxGroup,
  ComboboxGroupLabel,
  ComboboxItem,
  ComboboxItemIndicator,
  ComboboxItemLabel,
  ComboboxList,
  ComboboxPopup,
  ComboboxSearchInput,
  ComboboxSeparator,
  ComboboxTrigger,
  useComboboxFilter,
} from "~/components/ui/combobox";
import { IconButton } from "~/components/ui/icon-button-clean";
import { Input } from "~/components/ui/input";
import { SelectButton } from "~/components/ui/select";
import { cn } from "~/lib/utils";

import { BROWSER_DEVICE_TOOLBAR_HEIGHT, resizeFreeformViewport } from "./browserViewportLayout";
import { commitViewportAndAspectRatio } from "./browserDeviceToolbarState";
import { ScreenRotationIcon } from "./ScreenRotationIcon";
import { Tooltip } from "~/components/ui/tooltip-clean";

const RESPONSIVE_VALUE = "responsive";
const RESPONSIVE_LABEL = msg("Responsive", {
  $context: "browser viewport preset that follows the panel size",
});

const PRESETS_BY_ID = new Map<string, PreviewViewportPreset>(
  PREVIEW_VIEWPORT_PRESETS.map((preset) => [preset.id, preset]),
);
const PRESET_GROUPS = [
  { category: null, items: [RESPONSIVE_VALUE] },
  ...[...new Set(PREVIEW_VIEWPORT_PRESETS.map((preset) => preset.category))].map((category) => ({
    category,
    items: PREVIEW_VIEWPORT_PRESETS.filter((preset) => preset.category === category).map(
      (preset) => preset.id,
    ),
  })),
];

function ViewportPresetPicker({
  value,
  disabled,
  compact,
  popupRef,
  onChange,
}: {
  readonly value: string;
  readonly disabled: boolean;
  readonly compact: boolean;
  readonly popupRef: RefObject<HTMLDivElement | null>;
  readonly onChange: (value: string) => void;
}) {
  const gt = useGT();
  const m = useMessages();
  const { contains } = useComboboxFilter();
  const label = (id: string) => PRESETS_BY_ID.get(id)?.label ?? m(RESPONSIVE_LABEL);
  const categoryLabel = (category: PreviewViewportPreset["category"]) =>
    category === "Phone"
      ? gt("Phone", { $context: "device type" })
      : category === "Tablet"
        ? gt("Tablet", { $context: "device type" })
        : gt("Desktop", { $context: "device type" });
  const matches = (id: string, query: string) => {
    const preset = PRESETS_BY_ID.get(id);
    if (!preset) return contains(label(id), query);
    return [
      preset.label,
      preset.detail,
      `${preset.width}x${preset.height}`,
      `${preset.width} ${preset.height}`,
    ].some((text) => contains(text, query));
  };
  const selectedLabel = label(value);

  return (
    <Combobox
      items={PRESET_GROUPS}
      autoHighlight
      disabled={disabled}
      filter={matches}
      itemToStringLabel={label}
      value={value}
      onValueChange={(next) => {
        if (next !== null && next !== value) onChange(next);
      }}
    >
      <ComboboxTrigger
        render={<SelectButton size="sm" />}
        aria-label={gt("Browser device preset")}
        title={selectedLabel}
        className={cn("min-w-0 shrink-0", compact ? "w-24" : "w-36")}
      >
        {selectedLabel}
      </ComboboxTrigger>
      <ComboboxPopup
        ref={popupRef}
        align="start"
        aria-label={gt("Browser device preset")}
        className="w-64"
      >
        <ComboboxSearchInput aria-label={gt("Search devices")} placeholder={gt("Search devices")} />
        <ComboboxEmpty>
          <T>No matching devices.</T>
        </ComboboxEmpty>
        <ComboboxList aria-label={gt("Browser device preset")} scrollAreaClassName="max-h-80">
          {(group: (typeof PRESET_GROUPS)[number], index: number) => (
            <Fragment key={group.category ?? RESPONSIVE_VALUE}>
              {index > 0 ? <ComboboxSeparator /> : null}
              <ComboboxGroup items={group.items}>
                {group.category ? (
                  <ComboboxGroupLabel>{categoryLabel(group.category)}</ComboboxGroupLabel>
                ) : null}
                <ComboboxCollection>
                  {(id: string) => (
                    <ComboboxItem key={id} value={id} className="pointer-coarse:min-h-11">
                      <ComboboxItemLabel description={PRESETS_BY_ID.get(id)?.detail}>
                        {label(id)}
                      </ComboboxItemLabel>
                      <ComboboxItemIndicator />
                    </ComboboxItem>
                  )}
                </ComboboxCollection>
              </ComboboxGroup>
            </Fragment>
          )}
        </ComboboxList>
      </ComboboxPopup>
    </Combobox>
  );
}

interface Props {
  readonly setting: Exclude<PreviewViewportSetting, { readonly _tag: "fill" }>;
  readonly width: number;
  readonly aspectRatio: number | null;
  readonly onAspectRatioChange: (aspectRatio: number | null) => void;
  readonly onChange: (setting: PreviewViewportSetting) => Promise<void>;
}

export function BrowserDeviceToolbar({
  setting,
  width,
  aspectRatio,
  onAspectRatioChange,
  onChange,
}: Props) {
  const gt = useGT();
  const [pending, setPending] = useState(false);
  const presetPopupRef = useRef<HTMLDivElement | null>(null);
  const [customSize, setCustomSize] = useState<{
    readonly width: string;
    readonly height: string;
    readonly axis?: "width" | "height";
  } | null>(null);
  const presentedSize = customSize ?? {
    width: String(setting.width),
    height: String(setting.height),
  };
  const selectedValue =
    setting._tag === "preset" &&
    PREVIEW_VIEWPORT_PRESETS.some((preset) => preset.id === setting.presetId)
      ? setting.presetId
      : RESPONSIVE_VALUE;
  const typedWidth = Number(presentedSize.width);
  const typedHeight = Number(presentedSize.height);
  const { width: customWidth, height: customHeight } =
    aspectRatio === null || customSize?.axis === undefined
      ? { width: typedWidth, height: typedHeight }
      : resizeFreeformViewport(
          { width: typedWidth, height: typedHeight },
          { x: 0, y: 0 },
          1,
          customSize?.axis === "height" ? "south" : "east",
          aspectRatio,
        );
  const customValid =
    Number.isInteger(typedWidth) &&
    Number.isInteger(typedHeight) &&
    typedWidth >= PREVIEW_VIEWPORT_MIN_DIMENSION &&
    typedWidth <= PREVIEW_VIEWPORT_MAX_DIMENSION &&
    typedHeight >= PREVIEW_VIEWPORT_MIN_DIMENSION &&
    typedHeight <= PREVIEW_VIEWPORT_MAX_DIMENSION &&
    customWidth * customHeight <= PREVIEW_VIEWPORT_MAX_AREA;

  const apply = (next: PreviewViewportSetting, nextAspectRatio = aspectRatio) => {
    setPending(true);
    void commitViewportAndAspectRatio(next, nextAspectRatio, onChange, onAspectRatioChange).then(
      () => {
        setPending(false);
        setCustomSize(null);
      },
      () => setPending(false),
    );
  };

  const applyCustomSize = () => {
    if (!customValid || (customWidth === setting.width && customHeight === setting.height)) {
      setCustomSize(null);
      return;
    }
    apply({ _tag: "freeform", width: customWidth, height: customHeight });
  };

  const updateCustomDimension = (axis: "width" | "height", value: string) => {
    setCustomSize((current) => {
      const next = {
        width: axis === "width" ? value : (current?.width ?? String(setting.width)),
        height: axis === "height" ? value : (current?.height ?? String(setting.height)),
        axis,
      };
      const numeric = Number(value);
      if (
        aspectRatio === null ||
        !Number.isInteger(numeric) ||
        numeric < PREVIEW_VIEWPORT_MIN_DIMENSION ||
        numeric > PREVIEW_VIEWPORT_MAX_DIMENSION
      ) {
        return next;
      }
      const resized = resizeFreeformViewport(
        setting,
        axis === "width"
          ? { x: numeric - setting.width, y: 0 }
          : { x: 0, y: numeric - setting.height },
        1,
        axis === "width" ? "east" : "south",
        aspectRatio,
      );
      return {
        ...next,
        width: axis === "width" ? value : String(resized.width),
        height: axis === "height" ? value : String(resized.height),
      };
    });
  };

  const selectViewport = (value: string | null) => {
    if (!value) return;
    setCustomSize(null);
    if (value === RESPONSIVE_VALUE) {
      if (setting._tag === "freeform") return;
      apply({ _tag: "freeform", width: setting.width, height: setting.height });
      return;
    }
    const preset = PREVIEW_VIEWPORT_PRESETS.find((candidate) => candidate.id === value);
    if (!preset) return;
    apply(
      resolvePreviewViewport({ mode: "preset", preset: preset.id }),
      aspectRatio === null ? null : preset.width / preset.height,
    );
  };

  const rotate = () => {
    const hasCustomSize =
      customValid && (customWidth !== setting.width || customHeight !== setting.height);
    const source = hasCustomSize
      ? ({ _tag: "freeform", width: customWidth, height: customHeight } as const)
      : setting;
    apply(
      { ...source, width: source.height, height: source.width },
      aspectRatio === null ? null : 1 / aspectRatio,
    );
  };

  const toggleAspectRatio = () => {
    onAspectRatioChange(aspectRatio === null ? customWidth / customHeight : null);
  };

  return (
    <div
      className="sticky left-0 top-0 z-50 flex items-center gap-0.5 overflow-x-auto border-b border-border/70 bg-background/95 px-1.5 shadow-xs backdrop-blur-md [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      style={{ width, height: BROWSER_DEVICE_TOOLBAR_HEIGHT }}
      role="toolbar"
      aria-label={gt("Browser device toolbar")}
      data-browser-device-toolbar
      onBlur={(event) => {
        const nextTarget = event.relatedTarget;
        if (
          nextTarget instanceof Node &&
          (event.currentTarget.contains(nextTarget) || presetPopupRef.current?.contains(nextTarget))
        ) {
          return;
        }
        applyCustomSize();
      }}
    >
      {width >= 560 ? (
        <span className="mr-0.5 shrink-0 text-2xs font-medium text-muted-foreground">
          <T>Dimensions</T>
        </span>
      ) : null}
      <ViewportPresetPicker
        value={selectedValue}
        disabled={pending}
        compact={width < 440}
        popupRef={presetPopupRef}
        onChange={selectViewport}
      />

      <form
        className="m-0 flex min-w-0 shrink-0 items-center gap-0.5 border-0 p-0"
        aria-label={gt("Viewport dimensions")}
        onSubmit={(event) => {
          event.preventDefault();
          applyCustomSize();
        }}
      >
        <Input
          nativeInput
          type="number"
          inputMode="numeric"
          size="compact"
          font="mono"
          min={PREVIEW_VIEWPORT_MIN_DIMENSION}
          max={PREVIEW_VIEWPORT_MAX_DIMENSION}
          value={presentedSize.width}
          disabled={pending}
          onFocus={() =>
            setCustomSize(
              (current) =>
                current ?? {
                  width: String(setting.width),
                  height: String(setting.height),
                },
            )
          }
          onChange={(event) => updateCustomDimension("width", event.target.value)}
          aria-label={gt("Viewport width")}
          aria-invalid={!customValid}
          className={width >= 360 ? "w-14" : "w-13"}
        />
        <span className="text-xs text-muted-foreground">×</span>
        <Input
          nativeInput
          type="number"
          inputMode="numeric"
          size="compact"
          font="mono"
          min={PREVIEW_VIEWPORT_MIN_DIMENSION}
          max={PREVIEW_VIEWPORT_MAX_DIMENSION}
          value={presentedSize.height}
          disabled={pending}
          onFocus={() =>
            setCustomSize(
              (current) =>
                current ?? {
                  width: String(setting.width),
                  height: String(setting.height),
                },
            )
          }
          onChange={(event) => updateCustomDimension("height", event.target.value)}
          aria-label={gt("Viewport height")}
          aria-invalid={!customValid}
          className={width >= 360 ? "w-14" : "w-13"}
        />
      </form>

      <Tooltip content={aspectRatio === null ? gt("Lock aspect ratio") : gt("Unlock aspect ratio")}>
        <IconButton
          size="sm"
          icon={aspectRatio === null ? <Unlink2 /> : <Link2 />}
          label={
            aspectRatio === null
              ? gt("Lock viewport aspect ratio")
              : gt("Unlock viewport aspect ratio")
          }
          title=""
          pressed={aspectRatio !== null}
          disabled={pending || !customValid}
          onPointerDown={(event) => event.preventDefault()}
          onClick={toggleAspectRatio}
        />
      </Tooltip>
      <IconButton
        title=""
        size="sm"
        icon={<ScreenRotationIcon />}
        label={gt("Rotate viewport")}
        disabled={pending}
        onClick={rotate}
      />
      <span className="sticky right-0 ml-auto flex bg-background/95">
        <IconButton
          title=""
          size="sm"
          icon={<X />}
          label={gt("Close device toolbar")}
          disabled={pending}
          onClick={() => {
            apply({ _tag: "fill" }, null);
          }}
        />
      </span>
    </div>
  );
}
