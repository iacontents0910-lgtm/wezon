import React from "react";
import { View, Pressable } from "react-native";
import { useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useQuery } from "@tanstack/react-query";
import { Logo } from "@/src/components/Logo";
import { Icon } from "@/src/components/Icon";
import { Text } from "@/src/components/ui";
import { api } from "@/src/api";
import { useTheme, spacing } from "@/src/theme";

export function AppHeader({ title, showLogo, back, logo }: { title?: string; showLogo?: boolean; back?: boolean; logo?: boolean }) {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { colors } = useTheme();
  const { data } = useQuery({
    queryKey: ["notif-count"],
    queryFn: () => api.get<{ unread: number }>("/notifications"),
    refetchInterval: 15000,
  });
  const unread = data?.unread || 0;
  return (
    <View
      style={{
        paddingTop: insets.top + spacing.sm,
        paddingBottom: spacing.md,
        paddingHorizontal: spacing.lg,
        flexDirection: "row",
        alignItems: "center",
        backgroundColor: colors.surface,
        borderBottomWidth: 1,
        borderBottomColor: colors.border,
        gap: spacing.md,
      }}
    >
      {back ? (
        <Pressable testID="header-back" onPress={() => router.back()} hitSlop={12}>
          <Icon name="arrow-left" size={24} color={colors.onSurface} />
        </Pressable>
      ) : null}
      {showLogo ? (
        <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm, flex: 1 }}>
          <Logo size={44} />
          <Text variant="h2">KWABO</Text>
        </View>
      ) : (
        <>
          {!back || logo ? <Logo size={36} /> : null}
          <Text variant="h2" style={{ flex: 1 }} numberOfLines={1}>{title}</Text>
        </>
      )}
      <Pressable testID="header-notif" onPress={() => router.push("/notifications")} hitSlop={10}>
        <Icon name="bell-outline" size={24} color={colors.onSurface} />
        {unread > 0 ? (
          <View style={{ position: "absolute", top: -4, right: -4, backgroundColor: colors.accentPrimary, borderRadius: 10, minWidth: 16, height: 16, alignItems: "center", justifyContent: "center", paddingHorizontal: 3 }}>
            <Text variant="caption" color={colors.onAccentPrimary} style={{ fontSize: 10 }}>{unread > 9 ? "9+" : unread}</Text>
          </View>
        ) : null}
      </Pressable>
    </View>
  );
}

export function useBottomPad() {
  const insets = useSafeAreaInsets();
  return insets.bottom + 88;
}
