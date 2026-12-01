import React, { useState } from "react";
import { View, FlatList, Pressable, RefreshControl } from "react-native";
import { useRouter } from "expo-router";
import { Image } from "expo-image";
import { useQuery } from "@tanstack/react-query";
import { AppHeader } from "@/src/components/AppHeader";
import { Text, Pill, EmptyState } from "@/src/components/ui";
import { Icon } from "@/src/components/Icon";
import { FilterChips } from "@/src/components/FilterChips";
import { api, fileUrl } from "@/src/api";
import { fcfa } from "@/src/format";
import { DOC_STATUS, LISTING_STATUS } from "@/src/labels";
import { makeStyles, useTheme, spacing, radius } from "@/src/theme";

const FILTERS: [string, string][] = [
  ["docs", "Documents"], ["flagged", "Risques & signalées"], ["pending", "En modération"], ["on_hold", "En attente"],
  ["suspended", "Suspendues"], ["removed", "Retirées"], ["approved", "En ligne"], ["all", "Toutes"],
];

export default function Dossiers() {
  const router = useRouter();
  const styles = useStyles();
  const { colors } = useTheme();
  const [filter, setFilter] = useState("docs");
  const q = useQuery({ queryKey: ["admin-listings", filter], queryFn: () => api.get(`/admin/listings?filter=${filter}`) });
  return (
    <View style={{ flex: 1, backgroundColor: colors.surface }}>
      <AppHeader title="Annonces & vérifications" back />
      <FilterChips options={FILTERS} value={filter} onChange={setFilter} />
      <FlatList
        data={q.data || []}
        keyExtractor={(l: any) => l.listing_id}
        contentContainerStyle={{ padding: spacing.lg, gap: spacing.md, flexGrow: 1 }}
        refreshControl={<RefreshControl refreshing={q.isFetching} onRefresh={() => { q.refetch(); }} tintColor={colors.brandPrimary} />}
        ListEmptyComponent={q.isLoading ? undefined : <EmptyState icon="file-search-outline" title="Aucune annonce" subtitle="Rien dans cette catégorie." />}
        renderItem={({ item }) => {
          const st = LISTING_STATUS[item.status] || LISTING_STATUS.pending;
          return (
            <Pressable testID={`dossier-${item.listing_id}`} onPress={() => router.push(`/admin/dossier/${item.listing_id}`)} style={styles.row}>
              <View style={styles.thumb}>{item.photos?.[0] ? <Image source={{ uri: fileUrl(item.photos[0]) }} style={{ width: "100%", height: "100%" }} contentFit="cover" /> : <Icon name="image-outline" size={20} color={colors.muted} />}</View>
              <View style={{ flex: 1, gap: 4 }}>
                <Text variant="label" numberOfLines={1}>{item.title}</Text>
                <Text variant="caption" muted>{fcfa(item.price)} · {item.seller?.name}</Text>
                <View style={{ flexDirection: "row", gap: 6, flexWrap: "wrap" }}>
                  <Pill label={st.label} tone={st.tone} />
                  <Pill label={DOC_STATUS[item.documents_status] || "Déclaration seule"} tone="muted" />
                  {item.risk_flag ? <Pill label="Risque" tone="accent" icon="alert-outline" /> : null}
                  {item.reports_count ? <Pill label={`${item.reports_count} signalement(s)`} tone="accent" /> : null}
                </View>
              </View>
              <Icon name="chevron-right" size={22} color={colors.muted} />
            </Pressable>
          );
        }}
      />
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  row: { flexDirection: "row", alignItems: "center", gap: spacing.md, padding: spacing.md, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surfaceSecondary },
  thumb: { width: 60, height: 60, borderRadius: radius.sm, backgroundColor: colors.surfaceTertiary, overflow: "hidden", alignItems: "center", justifyContent: "center" },
}));
