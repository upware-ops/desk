import type { ColorValue } from "react-native";
import Svg, { Path } from "react-native-svg";
import { withUniwind } from "uniwind";

const ThemedPath = withUniwind(Path);

export function DeskWordmark(props: {
  readonly height: number;
  readonly color?: ColorValue;
  readonly colorClassName?: string;
}) {
  const aspectRatio = 94.3941 / 56.96;
  return (
    <Svg
      accessibilityLabel="Desk"
      height={props.height}
      width={props.height * aspectRatio}
      viewBox="15.5309 37 94.3941 56.96"
    >
      <ThemedPath
        d="M22.5309 37H102.925A7 7 0 0 1 109.925 44V54A7 7 0 0 1 102.925 61H100.925A3 3 0 0 0 97.925 64V89.96A4 4 0 0 1 93.925 93.96H83.925A4 4 0 0 1 79.925 89.96V64A3 3 0 0 0 76.925 61H48.5309A3 3 0 0 0 45.5309 64V89.96A4 4 0 0 1 41.5309 93.96H31.5309A4 4 0 0 1 27.5309 89.96V64A3 3 0 0 0 24.5309 61H22.5309A7 7 0 0 1 15.5309 54V44A7 7 0 0 1 22.5309 37Z"
        color={props.color}
        colorClassName={props.colorClassName}
        fill="currentColor"
      />
    </Svg>
  );
}
