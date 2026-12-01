import React, { useState } from "react";
import { View, FlatList, RefreshControl } from "react-native";
import { useQuery } from "@tanstack/react-query";
import { AppHeader } from "@/src/components/AppHeader";
import { EmptyState } from "@/src/components/ui";
import { FilterChips } from "@/src/components/FilterChips";
import { OrderRow } from "@/src/components/OrderRow";
import { api } from "@/src/api";
import { useTheme, spacing } from "@/src/theme";

const FILTERS: [string, string][] = [
  ["", "Toutes"], ["PAYMENT_ELIGIBLE", "Paiement éligible"], ["AWAITING_RECEIPT_CONFIRMATION", "Attente du code"],
  ["SHIPPED", "Expédiées"], ["SELLER_NOTIFIED", "À expédier"], ["DISPUTED", "Litiges"], ["SELLER_PAID", "Payées"],
  ["PAYMENT_PENDING", "Paiement en attente"], ["REFUNDED", "Remboursées"],
];

export default function Commandes() {
  const { colors } = useTheme();
  const [status, setStatus] = useState("");
  const q = useQuery({ queryKey: ["admin-orders", status], queryFn: () => api.get(`/admin/orders?status=${status}`) });
  return (
    <View style={{ flex: 1, backgroundColor: colors.surface }}>
      <AppHeader title="Commandes" back />
      <FilterChips options={FILTERS} value={status} onChange={setStatus} />
      <FlatList
        data={q.data || []}
        keyExtractor={(o: any) => o.order_id}
        contentContainerStyle={{ padding: spacing.lg, gap: spacing.md, flexGrow: 1 }}
        refreshControl={<RefreshControl refreshing={q.isFetching} onRefresh={() => { q.refetch(); }} tintColor={colors.brandPrimary} />}
        ListEmptyComponent={q.isLoading ? undefined : <EmptyState icon="cart-outline" title="Aucune commande" />}
        renderItem={({ item }) => <OrderRow o={item} />}
      />
    </View>
  );
}
