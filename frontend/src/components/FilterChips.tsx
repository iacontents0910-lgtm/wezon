import React from "react";
import { ScrollView, Pressable } from "react-native";
import { Text } from "@/src/components/ui";
import { useTheme, spacing, radius, fonts } from "@/src/theme";

export function FilterChips({ options, value, onChange }: { options: [string, string][]; value: string; onChange: (v: string) => void }) {
  const { colors } = useTheme();
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: spacing.sm, paddingHorizontal: spacing.lg, paddingVertical: spacing.sm }} style={{ flexGrow: 0 }}>
      {options.map(([k, label]) => (
        <Pressable key={k} testID={`filter-${k || "all"}`} onPress={() => onChange(k)} style={{ paddingHorizontal: spacing.md, minHeight: 36, justifyContent: "center", borderRadius: radius.pill, backgroundColor: value === k ? colors.brandPrimary : colors.surfaceTertiary }}>
          <Text variant="small" color={value === k ? colors.onBrandPrimary : colors.onSurfaceTertiary} style={{ fontFamily: value === k ? fonts.textBold : fonts.text }}>{label}</Text>
        </Pressable>
      ))}
    </ScrollView>
  );
}
