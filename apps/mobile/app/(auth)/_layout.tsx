import { useTheme } from "@tradefast/ui/native";
import { Stack } from "expo-router";

export const unstable_settings = { initialRouteName: "sign-in" };

export default function AuthLayout() {
  const { colors } = useTheme();
  return (
    <Stack
      screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.background } }}
    />
  );
}
