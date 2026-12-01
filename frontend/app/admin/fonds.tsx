import React from "react";
import { View, ScrollView, RefreshControl } from "react-native";
import { useQuery } from "@tanstack/react-query";
import { AppHeader } from "@/src/components/AppHeader";
import { Text, Notice } from "@/src/components/ui";
import { OrderRow } from "@/src/components/OrderRow";
import { api } from "@/src/api";
import { fcfa } from "@/src/format";
import { makeStyles, useTheme, spacing, radius, fonts } from "@/src/theme";

export default function FondsBloques() {
  const styles = useStyles();
  const { colors } = useTheme();
  const q = useQuery({ queryKey: ["admin-escrow"], queryFn: () => api.get("/admin/escrow") });
  const d = q.data;
  return (
    <View style={{ flex: 1, backgroundColor: colors.surface }}>
      <AppHeader title="Fonds bloqués" back />
      <ScrollView contentContainerStyle={{ padding: spacing.lg, gap: spacing.md }} refreshControl={<RefreshControl refreshing={q.isFetching} onRefresh={() => { q.refetch(); }} tintColor={colors.brandPrimary} />}>
        <View style={styles.total}>
          <Text variant="caption" color={colors.onBrandPrimary}>Total sous séquestre</Text>
          <Text variant="display" color={colors.onBrandPrimary} testID="escrow-total">{fcfa(d?.total || 0)}</Text>
          <Text variant="caption" color={colors.onBrandPrimary}>{d?.count ?? 0} commande(s)</Text>
        </View>
        <Notice tone="info" icon="shield-lock-outline">Aucun versement vendeur n'est possible avant la confirmation de réception par code (règle appliquée par le serveur).</Notice>
        {(d?.by_status || []).map((b: any) => (
          <View key={b.status} style={styles.line}>
            <Text variant="small" style={{ flex: 1 }}>{b.label}</Text>
            <Text variant="small" muted>{b.count}</Text>
            <Text variant="small" style={{ fontFamily: fonts.textBold, minWidth: 110, textAlign: "right" }}>{fcfa(b.amount)}</Text>
          </View>
        ))}
        <Text variant="h3" style={{ marginTop: spacing.sm }}>Commandes concernées</Text>
        {(d?.orders || []).map((o: any) => <OrderRow key={o.order_id} o={o} />)}
      </ScrollView>
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  total: { padding: spacing.lg, borderRadius: radius.md, backgroundColor: colors.brandPrimary, gap: 2 },
  line: { flexDirection: "row", alignItems: "center", gap: spacing.md, paddingVertical: spacing.sm, borderBottomWidth: 1, borderBottomColor: colors.divider },
}));
