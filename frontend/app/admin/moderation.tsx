import React from "react";
import { View, FlatList, RefreshControl } from "react-native";
import { Image } from "expo-image";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { AppHeader } from "@/src/components/AppHeader";
import { Text, Button, EmptyState, useToast } from "@/src/components/ui";
import { Icon } from "@/src/components/Icon";
import { api, fileUrl } from "@/src/api";
import { fcfa } from "@/src/format";
import { makeStyles, useTheme, spacing, radius } from "@/src/theme";

export default function Moderation() {
  const styles = useStyles();
  const { colors } = useTheme();
  const qc = useQueryClient();
  const toast = useToast();
  const q = useQuery({ queryKey: ["moderation"], queryFn: () => api.get("/admin/moderation") });
  const data = q.data || [];

  const decide = async (id: string, decision: "approve" | "reject") => {
    await api.post(`/admin/listings/${id}/moderate`, { decision, reason: decision === "reject" ? "Non conforme aux règles" : undefined });
    qc.invalidateQueries({ queryKey: ["moderation"] });
    qc.invalidateQueries({ queryKey: ["admin-stats"] });
    toast(decision === "approve" ? "Annonce validée" : "Annonce refusée");
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.surface }}>
      <AppHeader title="Modération" back />
      <FlatList
        data={data}
        keyExtractor={(l: any) => l.listing_id}
        contentContainerStyle={{ padding: spacing.lg, flexGrow: 1, gap: spacing.md }}
        refreshControl={<RefreshControl refreshing={q.isFetching} onRefresh={() => { q.refetch(); }} tintColor={colors.brandPrimary} />}
        ListEmptyComponent={q.isLoading ? undefined : <EmptyState icon="clipboard-check-outline" title="Rien à modérer" subtitle="Toutes les annonces sont traitées." />}
        renderItem={({ item }) => (
          <View style={styles.card}>
            <View style={{ flexDirection: "row", gap: spacing.md }}>
              <View style={styles.thumb}>{item.photos?.[0] ? <Image source={{ uri: fileUrl(item.photos[0]) }} style={{ width: "100%", height: "100%" }} contentFit="cover" /> : <Icon name="image-outline" size={22} color={colors.muted} />}</View>
              <View style={{ flex: 1 }}>
                <Text variant="label" numberOfLines={2}>{item.title}</Text>
                <Text variant="price" color={colors.brandSecondary}>{fcfa(item.price)}</Text>
                <Text variant="caption" muted>{item.seller?.name} · {item.city}</Text>
              </View>
            </View>
            <Text variant="small" muted numberOfLines={2} style={{ marginTop: spacing.sm }}>{item.description}</Text>
            <View style={{ flexDirection: "row", gap: spacing.md, marginTop: spacing.md }}>
              <Button title="Refuser" kind="ghost" onPress={() => decide(item.listing_id, "reject")} style={{ flex: 1 }} testID={`reject-${item.listing_id}`} />
              <Button title="Valider" kind="secure" onPress={() => decide(item.listing_id, "approve")} style={{ flex: 1 }} testID={`approve-${item.listing_id}`} />
            </View>
          </View>
        )}
      />
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  card: { padding: spacing.md, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surfaceSecondary },
  thumb: { width: 70, height: 70, borderRadius: radius.sm, backgroundColor: colors.surfaceTertiary, overflow: "hidden", alignItems: "center", justifyContent: "center" },
}));
