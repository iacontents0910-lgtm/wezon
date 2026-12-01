import React from "react";
import { View, FlatList, Pressable, RefreshControl } from "react-native";
import { useRouter } from "expo-router";
import { Image } from "expo-image";
import { useQuery } from "@tanstack/react-query";
import { AppHeader } from "@/src/components/AppHeader";
import { Text, EmptyState, Pill, Button } from "@/src/components/ui";
import { Icon } from "@/src/components/Icon";
import { api, fileUrl } from "@/src/api";
import { fcfa, timeAgo } from "@/src/format";
import { makeStyles, useTheme, spacing, radius } from "@/src/theme";

export default function Achats() {
  const router = useRouter();
  const styles = useStyles();
  const { colors } = useTheme();
  const q = useQuery({ queryKey: ["purchases"], queryFn: () => api.get("/me/purchases") });
  const data = q.data || [];
  return (
    <View style={{ flex: 1, backgroundColor: colors.surface }}>
      <AppHeader title="Mes achats" back />
      <FlatList
        data={data}
        keyExtractor={(o: any) => o.order_id}
        contentContainerStyle={{ padding: spacing.lg, flexGrow: 1, gap: spacing.md }}
        refreshControl={<RefreshControl refreshing={q.isFetching} onRefresh={() => { q.refetch(); }} tintColor={colors.brandPrimary} />}
        ListEmptyComponent={q.isLoading ? undefined : <EmptyState icon="shopping-outline" title="Aucun achat" subtitle="Vos commandes protégées apparaîtront ici." action={<Button title="Explorer" onPress={() => router.push("/recherche")} />} />}
        renderItem={({ item }) => (
          <Pressable testID={`order-${item.order_id}`} onPress={() => router.push(`/commande/${item.order_id}`)} style={styles.row}>
            <View style={styles.thumb}>{item.listing?.photos?.[0] ? <Image source={{ uri: fileUrl(item.listing.photos[0]) }} style={{ width: "100%", height: "100%" }} contentFit="cover" /> : <Icon name="image-outline" size={20} color={colors.muted} />}</View>
            <View style={{ flex: 1, gap: 4 }}>
              <Text variant="label" numberOfLines={1}>{item.listing?.title}</Text>
              <Text variant="price" color={colors.brandSecondary}>{fcfa(item.item_price)}</Text>
              <Pill label={item.status_label} tone={item.status === "COMPLETED" ? "verified" : item.funds_locked ? "accent" : "muted"} />
            </View>
            <Icon name="chevron-right" size={22} color={colors.muted} />
          </Pressable>
        )}
      />
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  row: { flexDirection: "row", alignItems: "center", gap: spacing.md, padding: spacing.md, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surfaceSecondary },
  thumb: { width: 60, height: 60, borderRadius: radius.sm, backgroundColor: colors.surfaceTertiary, overflow: "hidden", alignItems: "center", justifyContent: "center" },
}));
