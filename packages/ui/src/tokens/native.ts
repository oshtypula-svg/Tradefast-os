import type { TextStyle } from "react-native";
import { typography } from "./scale";

/**
 * Inter font files loaded by the mobile app (see apps/mobile/app/_layout.tsx).
 * React Native needs one family name per weight.
 */
export const nativeFontFamily = {
  regular: "Inter_400Regular",
  medium: "Inter_500Medium",
  semibold: "Inter_600SemiBold",
  bold: "Inter_700Bold",
} as const;

export type TextVariant = "display" | "title" | "heading" | "body" | "label" | "caption";

type Weight = keyof typeof nativeFontFamily;

const variants: Record<TextVariant, { size: keyof typeof typography.size; weight: Weight }> = {
  display: { size: "4xl", weight: "bold" },
  title: { size: "2xl", weight: "semibold" },
  heading: { size: "lg", weight: "semibold" },
  body: { size: "md", weight: "regular" },
  label: { size: "sm", weight: "medium" },
  caption: { size: "xs", weight: "regular" },
};

/** React Native text style for a type variant. `numeric` turns on tabular figures. */
export function nativeTextStyle(variant: TextVariant, numeric = false): TextStyle {
  const v = variants[variant];
  const fontSize = typography.size[v.size];
  const tight = variant === "display" || variant === "title";
  return {
    fontFamily: nativeFontFamily[v.weight],
    fontSize,
    lineHeight: Math.round(
      fontSize * (tight ? typography.lineHeight.tight : typography.lineHeight.normal),
    ),
    ...(numeric ? { fontVariant: ["tabular-nums"] } : {}),
  };
}
