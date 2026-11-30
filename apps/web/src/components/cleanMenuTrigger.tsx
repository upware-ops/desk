import { Button, type ButtonProps } from "./ui/button-clean";
import type { DropdownMenuProps } from "./ui/dropdown-menu-clean";

// A factory: react(no-unstable-nested-components) rejects an inline `trigger` render prop.
export const cleanMenuTrigger =
  (props: ButtonProps): DropdownMenuProps["trigger"] =>
  ({ triggerProps }) => <Button {...props} {...triggerProps} />;
