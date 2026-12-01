import React, { useState } from "react";
import { View, ScrollView, Pressable, RefreshControl } from "react-native";
import { useRouter } from "expo-router";
import { useQuery } from "@tanstack/react-query";
import { AppHeader } from "@/src/components/AppHeader";
import { HeroBanner } from "@/src/components/HeroBanner";
import { Text } from "@/src/components/ui";
import { Icon } from "@/src/components/Icon";
import { api } from "@/src/api";
import { fcfa } from "@/src/format";
import { useAuth } from "@/src/auth";
import { makeStyles, useTheme, spacing, radius, fonts } from "@/src/theme";

export default function AdminDashboard() {
  const router = useRouter();
  const styles = useStyles();
  const { colors } = useTheme();
  const { user } = useAuth();
  const [period, setPeriod] = useState(30);
  const q = useQuery({ queryKey: ["admin-stats", period], queryFn: () => api.get(`/admin/stats?period=${period}`), refetchInterval: 15000 });
  const s = q.data;
  const role = user?.role || "user";
  const isSuper = role === "super_admin";
  const isAdmin = role === "admin" || isSuper;
  const canFinance = isAdmin || role === "finance";
  const canModerate = isAdmin || role === "moderator";
  const maxGmv = Math.max(1, ...(s?.series || []).map((x: any) => x.gmv));

  const manage = [
    { icon: "account-group-outline", label: "Utilisateurs", route: "/admin/utilisateurs", show: isAdmin },
    { icon: "clipboard-check-outline", label: "Modération (file d'attente)", count: s?.pending_moderation, route: "/admin/moderation", show: canModerate },
    { icon: "file-search-outline", label: "Annonces, documents & vérifications", count: s?.docs_to_review, route: "/admin/dossiers", show: canModerate },
    { icon: "flag-outline", label: "Signalements", count: s?.open_reports, route: "/admin/signalements", show: canModerate },
    { icon: "file-document-outline", label: "Décharges / déclarations", route: "/admin/declarations", show: canModerate },
    { icon: "shield-alert-outline", label: "Sécurité · Tentatives de contournement", route: "/admin/securite", show: canModerate },
    { icon: "shield-key-outline", label: "Sécurité & Transactions · Autorisations de coordonnées", route: "/admin/autorisations", show: canModerate },
    { icon: "file-sign", label: "Documents juridiques (édition)", route: "/admin/juridique", show: isAdmin },
    { icon: "scale-balance", label: "Informations légales", route: "/legal", show: true },
    { icon: "cart-outline", label: "Commandes", count: s?.payment_eligible, route: "/admin/commandes", show: true },
    { icon: "shield-lock-outline", label: "Fonds bloqués", route: "/admin/fonds", show: true },
    { icon: "scale-balance", label: "Litiges", count: s?.open_disputes, route: "/admin/litiges", show: isAdmin },
    { icon: "cash-multiple", label: "Paiements & versements", count: s?.pending_payouts, route: "/admin/finance", show: canFinance },
    { icon: "shape-outline", label: "Catalogue", route: "/admin/catalogue", show: isAdmin },
    { icon: "account-cog-outline", label: isSuper ? "Super Admin · Gestion des accès" : "Équipe · Membres et invitations", route: "/admin/equipe", show: isAdmin },
    { icon: "shield-key-outline", label: "Double authentification (2FA)", route: "/deux-facteurs", show: true },
    { icon: "tune", label: "Paramètres", route: "/admin/parametres", show: true },
    { icon: "history", label: "Journal d'audit", route: "/admin/audit", show: isAdmin },
  ];

  return (
    <View style={{ flex: 1, backgroundColor: colors.surface }}>
      <AppHeader title="Espace admin" back logo />
      <ScrollView contentContainerStyle={{ padding: spacing.lg }} refreshControl={<RefreshControl refreshing={q.isFetching} onRefresh={() => { q.refetch(); }} tintColor={colors.brandPrimary} />}>
        <View style={{ marginBottom: spacing.lg }}><HeroBanner /></View>
        {/* Period */}
        <View style={styles.periods}>
          {[7, 30, 90].map((p) => (
            <Pressable key={p} testID={`period-${p}`} onPress={() => setPeriod(p)} style={[styles.period, period === p && { backgroundColor: colors.brandPrimary }]}>
              <Text variant="small" color={period === p ? colors.onBrandPrimary : colors.onSurfaceTertiary} style={{ fontFamily: period === p ? fonts.textBold : fonts.text }}>{p} j</Text>
            </Pressable>
          ))}
        </View>

        <View style={styles.grid}>
          <Kpi label="Volume des ventes" value={fcfa(s?.gmv || 0)} icon="chart-line" wide />
          <Kpi label="Commissions" value={fcfa(s?.commission || 0)} icon="cash" />
          <Kpi label="Fonds sécurisés" value={fcfa(s?.escrow || 0)} icon="cash-lock" />
          <Kpi label="Taux de litige" value={`${s?.dispute_rate ?? 0}%`} icon="alert-circle-outline" />
          <Kpi label="Nouveaux membres" value={s?.users_new ?? "—"} icon="account-plus-outline" />
          <Kpi label="Vérifiés" value={s?.verified ?? "—"} icon="check-decagram" />
          <Kpi label="Ventes finalisées" value={s?.completed ?? "—"} icon="check-circle-outline" />
        </View>

        {/* Chart */}
        <Text variant="h3" style={{ marginTop: spacing.xl, marginBottom: spacing.sm }}>Ventes par jour</Text>
        <View style={styles.chart}>
          {(s?.series || []).slice(-14).map((x: any, i: number) => (
            <View key={i} style={styles.bar}>
              <View style={{ width: "70%", height: Math.max(3, (x.gmv / maxGmv) * 90), backgroundColor: colors.brandPrimary, borderRadius: 3 }} />
            </View>
          ))}
        </View>

        {/* Funnel */}
        <Text variant="h3" style={{ marginTop: spacing.xl, marginBottom: spacing.sm }}>Entonnoir de conversion</Text>
        {(s?.funnel || []).map((f: any, i: number) => {
          const top = s.funnel[0].value || 1;
          return (
            <View key={i} style={{ marginBottom: spacing.sm }}>
              <View style={{ flexDirection: "row", justifyContent: "space-between", marginBottom: 2 }}>
                <Text variant="small">{f.label}</Text>
                <Text variant="small" style={{ fontFamily: fonts.textBold }}>{f.value}</Text>
              </View>
              <View style={styles.track}><View style={[styles.fill, { width: `${Math.round((f.value / top) * 100)}%` }]} /></View>
            </View>
          );
        })}

        <Text variant="h3" style={{ marginTop: spacing.xl, marginBottom: spacing.md }}>Gestion</Text>
        {manage.filter((m) => m.show).map((m) => (
          <Pressable key={m.route} testID={`go-${m.route}`} onPress={() => router.push(m.route as any)} style={styles.action}>
            <View style={styles.actionIcon}><Icon name={m.icon} size={20} color={colors.brandPrimary} /></View>
            <Text variant="label" style={{ flex: 1 }}>{m.label}</Text>
            {m.count ? <View style={styles.badge}><Text variant="caption" color={colors.onAccentPrimary}>{m.count}</Text></View> : null}
            <Icon name="chevron-right" size={22} color={colors.muted} />
          </Pressable>
        ))}
      </ScrollView>
    </View>
  );
}

function Kpi({ label, value, icon, wide }: any) {
  const styles = useStyles();
  const { colors } = useTheme();
  return (
    <View style={[styles.kpi, wide && { width: "100%" }]}>
      <Icon name={icon} size={20} color={colors.brandPrimary} />
      <Text variant="h2" style={{ marginTop: 6 }}>{value}</Text>
      <Text variant="caption" muted>{label}</Text>
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  periods: { flexDirection: "row", gap: spacing.sm, marginBottom: spacing.lg },
  period: { paddingHorizontal: spacing.lg, paddingVertical: 8, borderRadius: radius.pill, backgroundColor: colors.surfaceTertiary },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: spacing.md },
  kpi: { width: "47%", flexGrow: 1, backgroundColor: colors.surfaceSecondary, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, padding: spacing.lg },
  chart: { flexDirection: "row", alignItems: "flex-end", height: 100, gap: 3, backgroundColor: colors.surfaceSecondary, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, padding: spacing.sm },
  bar: { flex: 1, alignItems: "center", justifyContent: "flex-end", height: "100%" },
  track: { height: 10, borderRadius: 5, backgroundColor: colors.surfaceTertiary, overflow: "hidden" },
  fill: { height: "100%", backgroundColor: colors.brandSecondary, borderRadius: 5 },
  action: { flexDirection: "row", alignItems: "center", gap: spacing.md, padding: spacing.lg, backgroundColor: colors.surfaceSecondary, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, marginBottom: spacing.md },
  actionIcon: { width: 40, height: 40, borderRadius: radius.sm, backgroundColor: colors.brandTertiary, alignItems: "center", justifyContent: "center" },
  badge: { minWidth: 24, height: 24, borderRadius: 12, backgroundColor: colors.accentPrimary, alignItems: "center", justifyContent: "center", paddingHorizontal: 6 },
}));
