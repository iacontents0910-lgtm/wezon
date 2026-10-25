import React from "react";
import { View, ScrollView, Pressable, ActivityIndicator } from "react-native";
import { useRouter } from "expo-router";
import { useQuery } from "@tanstack/react-query";
import { AppHeader } from "@/src/components/AppHeader";
import { Text } from "@/src/components/ui";
import { Icon } from "@/src/components/Icon";
import { LegalLink } from "@/src/components/LegalLink";
import { api } from "@/src/api";
import { makeStyles, useTheme, spacing, radius } from "@/src/theme";

const ICONS: Record<string, string> = {
  confidentialite: "shield-lock-outline", cgu: "file-document-outline", cgv: "cart-outline", retours: "keyboard-return",
  "mentions-legales": "domain", "cadre-legal": "scale-balance", regles: "alert-octagon-outline",
};

export default function LegalIndex() {
  const router = useRouter();
  const styles = useStyles();
  const { colors } = useTheme();
  const q = useQuery({ queryKey: ["legal"], queryFn: () => api.get("/legal") });
  return (
    <View style={{ flex: 1, backgroundColor: colors.surface }}>
      <AppHeader title="Informations légales" back />
      <ScrollView contentContainerStyle={{ padding: spacing.lg, gap: spacing.md }}>
        <Text variant="small" muted>Informations légales et confidentialité de KWABO, plateforme exploitée par DIGI MULTI SERVICES (DMS). Appuyez sur « Copier » pour partager le lien d'une page.</Text>
        {q.isLoading ? <ActivityIndicator color={colors.brandPrimary} /> : null}
        {(q.data || []).map((d: any) => (
          <View key={d.slug} style={styles.card}>
          <Pressable testID={`legal-${d.slug}`} onPress={() => router.push(`/legal/${d.slug}`)} style={styles.row}>
            <View style={styles.icon}><Icon name={ICONS[d.slug] || "file-outline"} size={22} color={colors.brandPrimary} /></View>
            <View style={{ flex: 1, gap: 2 }}>
              <Text variant="label">{d.title}</Text>
              <Text variant="caption" muted numberOfLines={2}>{d.summary}</Text>
              <Text variant="caption" muted>Version {d.version}</Text>
            </View>
            <Icon name="chevron-right" size={22} color={colors.muted} />
          </Pressable>
          <LegalLink slug={d.slug} />
          </View>
        ))}
      </ScrollView>
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  card: { gap: spacing.sm, padding: spacing.md, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surfaceSecondary },
  row: { flexDirection: "row", alignItems: "center", gap: spacing.md },
  icon: { width: 44, height: 44, borderRadius: radius.pill, backgroundColor: colors.brandTertiary, alignItems: "center", justifyContent: "center" },
}));
