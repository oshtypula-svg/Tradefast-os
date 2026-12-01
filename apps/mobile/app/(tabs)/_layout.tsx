import { nativeFontFamily } from "@tradefast/ui";
import { useTheme } from "@tradefast/ui/native";
import { Tabs } from "expo-router";
import { BottomTabBar } from "expo-router/js-tabs";
import { Briefcase, CalendarDays, Menu, Users } from "lucide-react-native";
import { canOpenSection, workspaceForRole } from "@tradefast/permissions";
import { Platform, View } from "react-native";
import { useCompany } from "../../src/company/CompanyContext";

/** Tab bar for every workspace, filtered by permission. Tab targets are full-height, well above 44pt. */
export default function TabsLayout() {
  const { colors } = useTheme();
  const { access, current } = useCompany();
  // Tabs follow the person's permissions; the API still checks every request.
  // While loading, keep the tabs rather than flicker them away.
  const hide = (key: "schedule" | "customers") =>
    access && !canOpenSection(access.permissions, key) ? { href: null } : {};
  const field = !current || workspaceForRole(current.role) === "field";
  return (
    <Tabs
      // A navigation landmark, so screen readers on web can jump to the tabs.
      tabBar={(props) => (
        <View role="navigation" aria-label="Main">
          <BottomTabBar {...props} />
        </View>
      )}
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.textMuted,
        tabBarStyle: {
          backgroundColor: colors.surface,
          borderTopColor: colors.border,
          // Native tab bars size themselves around the safe area; web needs room for labels.
          ...(Platform.OS === "web" ? { height: 64, paddingBottom: 8 } : {}),
        },
        tabBarLabelStyle: { fontFamily: nativeFontFamily.medium, fontSize: 12, lineHeight: 16 },
        sceneStyle: { backgroundColor: colors.background },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: field ? "My Work" : "Home",
          tabBarIcon: ({ color, size }) => <Briefcase color={color} size={size} />,
        }}
      />
      <Tabs.Screen
        name="schedule"
        options={{
          title: "Schedule",
          ...hide("schedule"),
          tabBarIcon: ({ color, size }) => <CalendarDays color={color} size={size} />,
        }}
      />
      <Tabs.Screen
        name="customers"
        options={{
          title: "Customers",
          ...hide("customers"),
          tabBarIcon: ({ color, size }) => <Users color={color} size={size} />,
        }}
      />
      <Tabs.Screen
        name="more"
        options={{
          title: "More",
          tabBarIcon: ({ color, size }) => <Menu color={color} size={size} />,
        }}
      />
    </Tabs>
  );
}
