import { useGT } from "gt-react";
import { CheckIcon, CopyIcon } from "lucide-react";
import { useRef, type ComponentProps } from "react";

import { useCopyToClipboard } from "../../hooks/useCopyToClipboard";
import {
  serializeTableElementToCsv,
  serializeTableElementToHtml,
  serializeTableElementToMarkdown,
} from "../../markdown-clipboard";
import { DropdownMenu, type DropdownMenuTriggerProps } from "../ui/dropdown-menu-clean";
import { IconButton } from "../ui/icon-button-clean";
import { ScrollArea } from "../ui/scroll-area";
import { Tooltip } from "../ui/tooltip-clean";
import { reportMarkdownActionFailure, type TableCopyFormat } from "./markdownActionFailure";

const TABLE_COPY_SERIALIZERS: Record<TableCopyFormat, (table: Element) => string> = {
  markdown: serializeTableElementToMarkdown,
  csv: serializeTableElementToCsv,
  html: serializeTableElementToHtml,
};

const tableCopyTrigger =
  (label: string, copied: boolean) =>
  ({ triggerProps }: { triggerProps: DropdownMenuTriggerProps }) => (
    <Tooltip content={label}>
      <IconButton
        size="sm"
        label={label}
        title=""
        icon={copied ? <CheckIcon /> : <CopyIcon />}
        {...triggerProps}
      />
    </Tooltip>
  );

export function MarkdownTable({ children, ...props }: ComponentProps<"table">) {
  const gt = useGT();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const { copyToClipboard, isCopied: copied } = useCopyToClipboard<TableCopyFormat>({
    timeout: 1200,
    onError: (cause, format) =>
      reportMarkdownActionFailure({ operation: "copy-table", format }, cause),
  });
  const copyLabel = copied ? gt("Copied") : gt("Copy table");

  const handleCopy = (format: TableCopyFormat) => {
    const table = containerRef.current?.querySelector("table");
    if (!table) return;
    const text = TABLE_COPY_SERIALIZERS[format](table);
    // Plain-text targets get the markup; rich targets (mail, docs, wikis) paste a real table.
    copyToClipboard(
      text,
      format,
      format === "html" ? { "text/html": `<meta charset="utf-8">${text}` } : undefined,
      { requireHtml: format === "html" },
    );
  };

  return (
    <div ref={containerRef} className="chat-markdown-table-container">
      <ScrollArea radius="none" chainVerticalScroll scrollFade className="w-full max-w-full">
        <table {...props}>{children}</table>
      </ScrollArea>
      {/* Stays within the row's px-1: the chat lane clips sideways overflow. */}
      <div className="mt-0.5 -mx-1 flex items-center justify-end select-none">
        <DropdownMenu
          align="end"
          items={[
            { label: gt("Copy as Markdown"), onSelect: () => handleCopy("markdown") },
            { label: gt("Copy as CSV"), onSelect: () => handleCopy("csv") },
            { label: gt("Copy as HTML"), onSelect: () => handleCopy("html") },
          ]}
          trigger={tableCopyTrigger(copyLabel, copied)}
        />
      </div>
    </div>
  );
}
