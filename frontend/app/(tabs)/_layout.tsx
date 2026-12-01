import React from "react";
import { View, Pressable } from "react-native";
import { Tabs } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import * as Haptics from "expo-haptics";
import { BlurView } from "expo-blur";
import { Icon } from "@/src/components/Icon";
import { Text } from "@/src/components/ui";
import { useTheme, spacing, fonts, radius } from "@/src/theme";

const TABS = [
  { name: "index", label: "Accueil", icon: "home-variant-outline", active: "home-variant" },
  { name: "recherche", label: "Recherche", icon: "magnify", active: "magnify" },
  { name: "vendre", label: "Vendre", icon: "plus", center: true },
  { name: "messages", label: "Messages", icon: "chat-outline", active: "chat" },
  { name: "compte", label: "Compte", icon: "account-outline", active: "account" },
];

// expo-router 58: custom tabBar receives `emitter` + `navigateToTab(routeKey)` instead of `navigation`
function TabBar({ state, navigation, emitter, navigateToTab }: any) {
  const insets = useSafeAreaInsets();
  const { colors, scheme } = useTheme();
  return (
    <View style={{ position: "absolute", left: 0, right: 0, bottom: 0 }}>
      <BlurView intensity={scheme === "dark" ? 40 : 60} tint={scheme} style={{ borderTopWidth: 1, borderTopColor: colors.border }}>
        <View
          style={{
            flexDirection: "row",
            paddingBottom: insets.bottom || spacing.sm,
            paddingTop: spacing.sm,
            backgroundColor: scheme === "dark" ? "rgba(27,30,33,0.72)" : "rgba(255,255,255,0.72)",
          }}
        >
          {state.routes
            .filter((r: any) => TABS.some((t) => t.name === r.name))
            .map((route: any) => {
              const tab = TABS.find((t) => t.name === route.name)!;
              const index = state.routes.findIndex((r: any) => r.key === route.key);
              const focused = state.index === index;
              const onPress = () => {
                Haptics.selectionAsync().catch(() => {});
                const ev = (emitter ?? navigation)?.emit?.({ type: "tabPress", target: route.key, canPreventDefault: true });
                if (focused || ev?.defaultPrevented) return;
                if (navigateToTab) navigateToTab(route.key);
                else navigation?.navigate(route.name);
              };
              if (tab.center) {
                return (
                  <Pressable key={route.key} testID="tab-vendre" onPress={onPress} style={{ flex: 1, alignItems: "center", justifyContent: "center" }}>
                    <View
                      style={{
                        width: 52,
                        height: 52,
                        borderRadius: radius.md,
                        backgroundColor: colors.accentPrimary,
                        alignItems: "center",
                        justifyContent: "center",
                        marginTop: -18,
                        shadowColor: colors.accentSecondary,
                        shadowOpacity: 0.4,
                        shadowRadius: 8,
                        shadowOffset: { width: 0, height: 4 },
                        elevation: 6,
                      }}
                    >
                      <Icon name="plus" size={28} color={colors.onAccentPrimary} />
                    </View>
                    <Text variant="caption" color={colors.muted} style={{ marginTop: 2, fontFamily: fonts.textMedium }}>{tab.label}</Text>
                  </Pressable>
                );
              }
              return (
                <Pressable key={route.key} testID={`tab-${route.name}`} onPress={onPress} style={{ flex: 1, alignItems: "center", justifyContent: "center", gap: 2 }}>
                  <Icon name={focused ? tab.active! : tab.icon} size={24} color={focused ? colors.brandPrimary : colors.muted} />
                  <Text variant="caption" color={focused ? colors.brandPrimary : colors.muted} style={{ fontFamily: focused ? fonts.textBold : fonts.text }}>{tab.label}</Text>
                </Pressable>
              );
            })}
        </View>
      </BlurView>
    </View>
  );
}

export default function TabsLayout() {
  return (
    <Tabs tabBar={(props) => <TabBar {...props} />} screenOptions={{ headerShown: false }}>
      <Tabs.Screen name="index" />
      <Tabs.Screen name="recherche" />
      <Tabs.Screen name="vendre" />
      <Tabs.Screen name="messages" />
      <Tabs.Screen name="compte" />
    </Tabs>
  );
}
