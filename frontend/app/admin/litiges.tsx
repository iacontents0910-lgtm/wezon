import React from "react";
import { View, FlatList, RefreshControl } from "react-native";
import { Image } from "expo-image";
import { useRouter } from "expo-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { AppHeader } from "@/src/components/AppHeader";
import { Text, Button, EmptyState, Notice, useToast } from "@/src/components/ui";
import { Icon } from "@/src/components/Icon";
import { api, fileUrl } from "@/src/api";
import { fcfa } from "@/src/format";
import { makeStyles, useTheme, spacing, radius } from "@/src/theme";

export default function Litiges() {
  const styles = useStyles();
  const { colors } = useTheme();
  const router = useRouter();
  const qc = useQueryClient();
  const toast = useToast();
  const q = useQuery({ queryKey: ["disputes"], queryFn: () => api.get("/admin/disputes") });
  const data = q.data || [];

  const resolve = async (id: string, decision: "refund" | "release") => {
    await api.post(`/admin/orders/${id}/resolve`, { decision });
    qc.invalidateQueries({ queryKey: ["disputes"] });
    qc.invalidateQueries({ queryKey: ["admin-stats"] });
    toast(decision === "refund" ? "Acheteur remboursé" : "Fonds versés au vendeur");
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.surface }}>
      <AppHeader title="Litiges" back />
      <FlatList
        data={data}
        keyExtractor={(o: any) => o.order_id}
        contentContainerStyle={{ padding: spacing.lg, flexGrow: 1, gap: spacing.md }}
        refreshControl={<RefreshControl refreshing={q.isFetching} onRefresh={() => { q.refetch(); }} tintColor={colors.brandPrimary} />}
        ListEmptyComponent={q.isLoading ? undefined : <EmptyState icon="scale-balance" title="Aucun litige" subtitle="Aucun litige en attente de décision." />}
        renderItem={({ item }) => (
          <View style={styles.card}>
            <View style={{ flexDirection: "row", gap: spacing.md }}>
              <View style={styles.thumb}>{item.listing?.photos?.[0] ? <Image source={{ uri: fileUrl(item.listing.photos[0]) }} style={{ width: "100%", height: "100%" }} contentFit="cover" /> : <Icon name="image-outline" size={22} color={colors.muted} />}</View>
              <View style={{ flex: 1 }}>
                <Text variant="label" numberOfLines={2}>{item.listing?.title}</Text>
                <Text variant="price" color={colors.brandSecondary}>{fcfa(item.item_price)}</Text>
                <Text variant="caption" muted>Acheteur {item.buyer?.name} · Vendeur {item.seller?.name}</Text>
              </View>
            </View>
            {item.dispute_reason ? <View style={{ marginTop: spacing.sm }}><Notice tone="warning" icon="alert-outline">{item.dispute_reason}</Notice></View> : null}
            {item.seller_contested ? <View style={{ marginTop: spacing.sm }}><Notice tone="info" icon="scale-balance">Le vendeur conteste ce litige.</Notice></View> : null}
            <Button title="Ouvrir le fil du litige" kind="ghost" icon="forum-outline" onPress={() => router.push(`/litige/${item.order_id}`)} full style={{ marginTop: spacing.sm }} testID={`thread-${item.order_id}`} />
            <View style={{ flexDirection: "row", gap: spacing.md, marginTop: spacing.md }}>
              <Button title="Rembourser l'acheteur" kind="accent" onPress={() => resolve(item.order_id, "refund")} style={{ flex: 1 }} testID={`refund-${item.order_id}`} />
              <Button title="Donner raison au vendeur" kind="primary" onPress={() => resolve(item.order_id, "release")} style={{ flex: 1 }} testID={`release-${item.order_id}`} />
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
