import React from "react";
import { View, ScrollView, RefreshControl } from "react-native";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { AppHeader } from "@/src/components/AppHeader";
import { Text, Button, Pill, EmptyState, useToast } from "@/src/components/ui";
import { Icon } from "@/src/components/Icon";
import { api } from "@/src/api";
import { fcfa, timeAgo } from "@/src/format";
import { makeStyles, useTheme, spacing, radius } from "@/src/theme";

export default function Finance() {
  const styles = useStyles();
  const { colors } = useTheme();
  const qc = useQueryClient();
  const toast = useToast();
  const q = useQuery({ queryKey: ["admin-finance"], queryFn: () => api.get("/admin/finance"), refetchInterval: 12000 });
  const d = q.data;

  const approve = async (pid: string) => {
    try {
      const r = await api.post<{ status: string; approvals: number; needed: number }>(`/admin/payouts/${pid}/approve`);
      qc.invalidateQueries({ queryKey: ["admin-finance"] });
      toast(r.status === "paid" ? "Versement payé" : `Validé (${r.approvals}/${r.needed})`);
    } catch (e: any) { toast(e.message || "Impossible"); }
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.surface }}>
      <AppHeader title="Finance" back />
      <ScrollView contentContainerStyle={{ padding: spacing.lg }} refreshControl={<RefreshControl refreshing={q.isFetching} onRefresh={() => q.refetch()} tintColor={colors.brandPrimary} />}>
        <View style={{ flexDirection: "row", gap: spacing.md }}>
          <Tile label="Revenus (commissions)" value={fcfa(d?.revenue || 0)} />
          <Tile label="Versements émis" value={fcfa(d?.payouts_total || 0)} />
        </View>
        <View style={{ flexDirection: "row", gap: spacing.md, marginTop: spacing.md }}>
          <Tile label="Remboursements" value={fcfa(d?.refunds_total || 0)} />
          <Tile label="Seuil double validation" value={fcfa(d?.four_eyes_threshold || 0)} />
        </View>

        <Text variant="h3" style={{ marginTop: spacing.xl, marginBottom: spacing.sm }}>Versements en attente</Text>
        {d && d.pending_payouts.length === 0 ? (
          <EmptyState icon="cash-check" title="Aucun versement en attente" subtitle="Tous les paiements vendeurs sont réglés." />
        ) : (
          (d?.pending_payouts || []).map((p: any) => (
            <View key={p.payout_id} style={styles.card}>
              <View style={{ flex: 1 }}>
                <Text variant="label">{p.seller_name}</Text>
                <Text variant="caption" muted>{p.kind === "refund" ? "Remboursement" : "Versement vendeur"} · {timeAgo(p.created_at)}</Text>
                <View style={{ flexDirection: "row", gap: 6, marginTop: 4 }}>
                  <Pill label={fcfa(p.amount)} tone="verified" />
                  {p.needs_four_eyes ? <Pill label="Double validation" tone="accent" icon="eye-check-outline" /> : null}
                  {p.status === "approved" ? <Pill label="1/2 validé" tone="muted" /> : null}
                </View>
              </View>
              <Button title="Valider" kind="secure" onPress={() => approve(p.payout_id)} testID={`approve-${p.payout_id}`} />
            </View>
          ))
        )}
      </ScrollView>
    </View>
  );
}

function Tile({ label, value }: { label: string; value: string }) {
  const styles = useStyles();
  const { colors } = useTheme();
  return (
    <View style={styles.tile}>
      <Text variant="h3" color={colors.brandSecondary}>{value}</Text>
      <Text variant="caption" muted>{label}</Text>
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  tile: { flex: 1, backgroundColor: colors.surfaceSecondary, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, padding: spacing.lg },
  card: { flexDirection: "row", alignItems: "center", gap: spacing.md, padding: spacing.md, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surfaceSecondary, marginBottom: spacing.md },
}));
