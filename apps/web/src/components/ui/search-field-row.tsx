import { useGT } from "gt-react";
import { XIcon } from "lucide-react";
import { useRef, type ReactNode } from "react";

import { cn } from "~/lib/utils";
import { IconButton } from "./icon-button-clean";

function SearchFieldRow({
  children,
  clearClassName,
}: {
  children: ReactNode;
  clearClassName: string;
}) {
  const gt = useGT();
  const rowRef = useRef<HTMLDivElement>(null);

  const clear = () => {
    const input = rowRef.current?.querySelector("input");
    if (!input) return;
    // The native setter and a typed InputEvent make React and Base UI treat this as deleting the text.
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set?.call(input, "");
    input.dispatchEvent(
      new InputEvent("input", { bubbles: true, inputType: "deleteContentBackward" }),
    );
    input.focus();
  };

  return (
    <div ref={rowRef} className="group/search-field relative min-w-0 shrink-0">
      {children}
      <span
        className={cn(
          "absolute flex group-has-[input:disabled]/search-field:hidden group-has-[input:not([placeholder])]/search-field:hidden group-has-[input:placeholder-shown]/search-field:hidden",
          clearClassName,
        )}
      >
        <IconButton
          size="sm"
          icon={<XIcon />}
          label={gt("Clear", { $context: "button that empties a text field" })}
          title=""
          tabIndex={-1}
          onMouseDown={(event) => event.preventDefault()}
          onClick={clear}
        />
      </span>
    </div>
  );
}

export { SearchFieldRow };
