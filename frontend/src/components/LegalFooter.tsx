import React from "react";
import { View, Pressable } from "react-native";
import { useRouter } from "expo-router";
import { Text } from "@/src/components/ui";
import { useTheme, spacing } from "@/src/theme";

const LINKS: [string, string][] = [
  ["confidentialite", "Confidentialité"], ["cgu", "CGU"], ["cgv", "CGV"], ["retours", "Retours"],
  ["mentions-legales", "Mentions légales"], ["regles", "Règles"],
];

export function LegalFooter() {
  const router = useRouter();
  const { colors } = useTheme();
  return (
    <View style={{ marginTop: spacing.xl, alignItems: "center", gap: spacing.sm }}>
      <View style={{ flexDirection: "row", flexWrap: "wrap", justifyContent: "center", gap: spacing.md }}>
        {LINKS.map(([slug, label]) => (
          <Pressable key={slug} testID={`footer-${slug}`} onPress={() => router.push(`/legal/${slug}`)} hitSlop={6} style={{ minHeight: 32, justifyContent: "center" }}>
            <Text variant="caption" color={colors.brandPrimary}>{label}</Text>
          </Pressable>
        ))}
      </View>
      <Text variant="caption" muted>© KWABO · Digi Multi Services</Text>
    </View>
  );
}
