import React from "react";
import { View, ScrollView, RefreshControl } from "react-native";
import { useQuery } from "@tanstack/react-query";
import { AppHeader } from "@/src/components/AppHeader";
import { Text, EmptyState } from "@/src/components/ui";
import { ListingCard } from "@/src/components/ListingCard";
import { api } from "@/src/api";
import { useTheme, spacing } from "@/src/theme";

export default function Favoris() {
  const { colors } = useTheme();
  const q = useQuery({ queryKey: ["favorites"], queryFn: () => api.get("/me/favorites") });
  const data = q.data || [];
  const col = (i: number) => data.filter((_: any, idx: number) => idx % 2 === i);
  return (
    <View style={{ flex: 1, backgroundColor: colors.surface }}>
      <AppHeader title="Mes favoris" back />
      <ScrollView
        contentContainerStyle={{ padding: spacing.lg, flexGrow: 1 }}
        refreshControl={<RefreshControl refreshing={q.isFetching} onRefresh={() => { q.refetch(); }} tintColor={colors.brandPrimary} />}
      >
        {data.length === 0 && !q.isLoading ? (
          <EmptyState icon="heart-outline" title="Aucun favori" subtitle="Appuyez sur le cœur d'une annonce pour la retrouver ici." />
        ) : (
          <View style={{ flexDirection: "row", gap: spacing.md }}>
            <View style={{ flex: 1, gap: spacing.md }}>{col(0).map((l: any) => <ListingCard key={l.listing_id} item={l} />)}</View>
            <View style={{ flex: 1, gap: spacing.md }}>{col(1).map((l: any) => <ListingCard key={l.listing_id} item={l} />)}</View>
          </View>
        )}
      </ScrollView>
    </View>
  );
}
