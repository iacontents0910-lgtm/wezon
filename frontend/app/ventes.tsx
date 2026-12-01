import React, { useState } from "react";
import { View, ScrollView, Pressable, RefreshControl } from "react-native";
import { useRouter } from "expo-router";
import { Image } from "expo-image";
import { useQuery } from "@tanstack/react-query";
import { AppHeader } from "@/src/components/AppHeader";
import { Text, EmptyState, Pill } from "@/src/components/ui";
import { Icon } from "@/src/components/Icon";
import { api, fileUrl } from "@/src/api";
import { fcfa, timeAgo } from "@/src/format";
import { makeStyles, useTheme, spacing, radius, fonts } from "@/src/theme";

const PAYOUT_LABEL: Record<string, string> = { pending: "En attente", approved: "Validé 1/2", paid: "Payé" };

export default function Ventes() {
  const router = useRouter();
  const styles = useStyles();
  const { colors } = useTheme();
  const [tab, setTab] = useState<"sales" | "payouts">("sales");
  const sales = useQuery({ queryKey: ["sales"], queryFn: () => api.get("/me/sales") });
  const payouts = useQuery({ queryKey: ["my-payouts"], queryFn: () => api.get("/me/payouts") });

  const totalEarned = (payouts.data || []).filter((p: any) => p.status === "paid").reduce((s: number, p: any) => s + p.amount, 0);

  return (
    <View style={{ flex: 1, backgroundColor: colors.surface }}>
      <AppHeader title="Mes ventes" back />
      <View style={styles.summary}>
        <Text variant="caption" color="rgba(255,255,255,0.8)">Total encaissé</Text>
        <Text variant="display" color="#fff">{fcfa(totalEarned)}</Text>
      </View>
      <View style={styles.tabs}>
        <Tab label="Commandes" active={tab === "sales"} onPress={() => setTab("sales")} />
        <Tab label="Versements" active={tab === "payouts"} onPress={() => setTab("payouts")} />
      </View>

      {tab === "sales" ? (
        <ScrollView contentContainerStyle={{ padding: spacing.lg, gap: spacing.md, flexGrow: 1 }} refreshControl={<RefreshControl refreshing={sales.isFetching} onRefresh={() => { sales.refetch(); }} tintColor={colors.brandPrimary} />}>
          {sales.data?.length === 0 && !sales.isLoading ? <EmptyState icon="store-outline" title="Aucune vente" subtitle="Vos commandes reçues apparaîtront ici." /> : null}
          {(sales.data || []).map((o: any) => (
            <Pressable key={o.order_id} onPress={() => router.push(`/commande/${o.order_id}`)} style={styles.row}>
              <View style={styles.thumb}>{o.listing?.photos?.[0] ? <Image source={{ uri: fileUrl(o.listing.photos[0]) }} style={{ width: "100%", height: "100%" }} contentFit="cover" /> : <Icon name="image-outline" size={20} color={colors.muted} />}</View>
              <View style={{ flex: 1, gap: 4 }}>
                <Text variant="label" numberOfLines={1}>{o.listing?.title}</Text>
                <Text variant="price" color={colors.brandSecondary}>{fcfa(o.item_price)}</Text>
                <Pill label={o.status_label} tone={o.status === "COMPLETED" ? "verified" : o.funds_locked ? "accent" : "muted"} />
              </View>
              <Icon name="chevron-right" size={22} color={colors.muted} />
            </Pressable>
          ))}
        </ScrollView>
      ) : (
        <ScrollView contentContainerStyle={{ padding: spacing.lg, gap: spacing.md, flexGrow: 1 }} refreshControl={<RefreshControl refreshing={payouts.isFetching} onRefresh={() => { payouts.refetch(); }} tintColor={colors.brandPrimary} />}>
          {payouts.data?.length === 0 && !payouts.isLoading ? <EmptyState icon="cash-multiple" title="Aucun versement" subtitle="Vos paiements arriveront après confirmation de réception." /> : null}
          {(payouts.data || []).map((p: any) => (
            <View key={p.payout_id} style={styles.row}>
              <View style={styles.pIcon}><Icon name="cash" size={20} color={colors.brandPrimary} /></View>
              <View style={{ flex: 1, gap: 4 }}>
                <Text variant="price" color={colors.brandSecondary}>{fcfa(p.amount)}</Text>
                <Text variant="caption" muted>{timeAgo(p.created_at)}</Text>
              </View>
              <Pill label={PAYOUT_LABEL[p.status] || p.status} tone={p.status === "paid" ? "verified" : "accent"} />
            </View>
          ))}
        </ScrollView>
      )}
    </View>
  );
}

function Tab({ label, active, onPress }: { label: string; active: boolean; onPress: () => void }) {
  const { colors } = useTheme();
  return (
    <Pressable onPress={onPress} style={{ flex: 1, alignItems: "center", paddingVertical: spacing.md, borderBottomWidth: 2, borderBottomColor: active ? colors.brandPrimary : "transparent" }}>
      <Text variant="label" color={active ? colors.brandPrimary : colors.muted} style={{ fontFamily: active ? fonts.textBold : fonts.text }}>{label}</Text>
    </Pressable>
  );
}

const useStyles = makeStyles((colors) => ({
  summary: { backgroundColor: "#0A3D38", margin: spacing.lg, borderRadius: radius.md, padding: spacing.lg },
  tabs: { flexDirection: "row", paddingHorizontal: spacing.lg, borderBottomWidth: 1, borderBottomColor: colors.border },
  row: { flexDirection: "row", alignItems: "center", gap: spacing.md, padding: spacing.md, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surfaceSecondary },
  thumb: { width: 56, height: 56, borderRadius: radius.sm, backgroundColor: colors.surfaceTertiary, overflow: "hidden", alignItems: "center", justifyContent: "center" },
  pIcon: { width: 44, height: 44, borderRadius: radius.sm, backgroundColor: colors.brandTertiary, alignItems: "center", justifyContent: "center" },
}));
