import { Text as RNText, type TextProps as RNTextProps } from "react-native";
import { nativeTextStyle, type TextVariant } from "../tokens/native";
import type { ThemeColors } from "../tokens/themes";
import { useTheme } from "./theme";

export interface TextProps extends RNTextProps {
  variant?: TextVariant;
  /** Theme color role; defaults to `text`. */
  color?: keyof ThemeColors;
  /** Tabular figures for money, quantities and times. */
  numeric?: boolean;
}

/** Themed text. Font size follows the device text size setting. */
export function Text({
  variant = "body",
  color = "text",
  numeric = false,
  style,
  ...rest
}: TextProps) {
  const { colors } = useTheme();
  return (
    <RNText
      style={[nativeTextStyle(variant, numeric), { color: colors[color] }, style]}
      {...rest}
    />
  );
}
