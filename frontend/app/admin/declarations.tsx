import React from "react";
import { View, FlatList, Pressable, RefreshControl } from "react-native";
import { useRouter } from "expo-router";
import { useQuery } from "@tanstack/react-query";
import { AppHeader } from "@/src/components/AppHeader";
import { Text, Button, Pill, EmptyState, useToast } from "@/src/components/ui";
import { api } from "@/src/api";
import { openSecureDocument } from "@/src/secure";
import { shortDate } from "@/src/labels";
import { makeStyles, useTheme, spacing, radius } from "@/src/theme";

export default function Declarations() {
  const router = useRouter();
  const styles = useStyles();
  const { colors } = useTheme();
  const toast = useToast();
  const q = useQuery({ queryKey: ["admin-declarations"], queryFn: () => api.get("/admin/declarations") });
  return (
    <View style={{ flex: 1, backgroundColor: colors.surface }}>
      <AppHeader title="Décharges & déclarations" back />
      <FlatList
        data={q.data || []}
        keyExtractor={(d: any) => d.declaration_id}
        contentContainerStyle={{ padding: spacing.lg, gap: spacing.md, flexGrow: 1 }}
        refreshControl={<RefreshControl refreshing={q.isFetching} onRefresh={() => { q.refetch(); }} tintColor={colors.brandPrimary} />}
        ListEmptyComponent={q.isLoading ? undefined : <EmptyState icon="file-document-outline" title="Aucune déclaration" />}
        renderItem={({ item }) => (
          <View style={styles.card}>
            <Pressable onPress={() => router.push(`/admin/dossier/${item.listing_id}`)}>
              <Text variant="label" numberOfLines={1}>{item.title}</Text>
            </Pressable>
            <Text variant="caption" muted>Réf. {item.reference} · {item.seller_name} · {shortDate(item.accepted_at)}</Text>
            <View style={{ flexDirection: "row", gap: 6, alignItems: "center", marginTop: 4 }}>
              <Pill label={item.has_proof ? "Avec justificatif" : "Déclaration seule"} tone={item.has_proof ? "verified" : "muted"} />
              <Pill label={`${item.versions.length} version(s)`} tone="muted" />
              <View style={{ flex: 1 }} />
              <Button title="Ouvrir" kind="ghost" onPress={() => openSecureDocument(`/declarations/${item.declaration_id}/link`).catch((e) => toast(e.message))} testID={`open-decl-${item.declaration_id}`} />
            </View>
          </View>
        )}
      />
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  card: { padding: spacing.md, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surfaceSecondary, gap: 2 },
}));
