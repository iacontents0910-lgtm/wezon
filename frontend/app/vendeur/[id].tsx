import React from "react";
import { View, ScrollView, ActivityIndicator } from "react-native";
import { useLocalSearchParams } from "expo-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { AppHeader } from "@/src/components/AppHeader";
import { Text, Button, Pill, Notice, useToast } from "@/src/components/ui";
import { Icon } from "@/src/components/Icon";
import { ListingCard } from "@/src/components/ListingCard";
import { api } from "@/src/api";
import { useAuth } from "@/src/auth";
import { makeStyles, useTheme, spacing, radius } from "@/src/theme";

export default function Vendeur() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const styles = useStyles();
  const { colors } = useTheme();
  const { user } = useAuth();
  const qc = useQueryClient();
  const toast = useToast();
  const q = useQuery({ queryKey: ["seller", id], queryFn: () => api.get(`/sellers/${id}`) });
  const s = q.data;

  if (!s) return <View style={{ flex: 1, backgroundColor: colors.surface }}><AppHeader title="Vendeur" back /><ActivityIndicator color={colors.brandPrimary} style={{ marginTop: 40 }} /></View>;

  const follow = async () => {
    await api.post(`/sellers/${id}/follow`);
    qc.invalidateQueries({ queryKey: ["seller", id] });
  };

  const isStaff = user && ["admin", "super_admin", "moderator", "finance"].includes(user.role);
  const toggleSuspend = async () => {
    try {
      await api.post(`/admin/users/${id}/suspend`, { suspended: !s.suspended, reason: s.suspended ? null : "Activité suspecte" });
      qc.invalidateQueries({ queryKey: ["seller", id] });
      qc.invalidateQueries({ queryKey: ["listings"] });
      toast(s.suspended ? "Membre réactivé" : "Membre suspendu");
    } catch (e: any) { toast(e.message || "Impossible"); }
  };

  const col = (i: number) => (s.listings || []).filter((_: any, idx: number) => idx % 2 === i);

  return (
    <View style={{ flex: 1, backgroundColor: colors.surface }}>
      <AppHeader title={s.name} back />
      <ScrollView contentContainerStyle={{ padding: spacing.lg, paddingBottom: spacing.xl }} showsVerticalScrollIndicator={false}>
        <View style={styles.header}>
          <View style={styles.avatar}><Text variant="h1" color={colors.onBrandPrimary}>{s.name?.[0]}</Text></View>
          <Text variant="h2" style={{ marginTop: spacing.sm }}>{s.name}</Text>
          <Text variant="small" muted>{s.city} · membre depuis {s.since}</Text>
          <View style={{ flexDirection: "row", gap: 6, flexWrap: "wrap", justifyContent: "center", marginTop: spacing.sm }}>
            {s.badges?.map((b: string) => <Pill key={b} label={b} tone={b === "Identité vérifiée" ? "verified" : "muted"} icon={b === "Identité vérifiée" ? "check-decagram" : undefined} />)}
          </View>
          <Button title={s.is_following ? "Ne plus suivre" : "+ Suivre"} kind={s.is_following ? "secondary" : "primary"} onPress={follow} style={{ marginTop: spacing.md, minWidth: 160 }} testID="follow-btn" />
        </View>

        {s.suspended ? <View style={{ marginTop: spacing.lg }}><Notice tone="error" icon="account-cancel-outline">Ce membre est suspendu. Ses annonces sont masquées.{s.suspend_reason ? `\nMotif : ${s.suspend_reason}` : ""}</Notice></View> : null}
        {isStaff ? (
          <Button title={s.suspended ? "Réactiver ce membre" : "Suspendre ce membre"} kind={s.suspended ? "secure" : "ghost"} icon={s.suspended ? "account-check-outline" : "account-cancel-outline"} onPress={toggleSuspend} full style={{ marginTop: spacing.md }} testID="toggle-suspend" />
        ) : null}
        {isStaff && s.suspend_history?.length ? (
          <View style={styles.history}>
            <Text variant="h3" style={{ marginBottom: spacing.sm }}>Historique de modération</Text>
            {s.suspend_history.map((h: any, i: number) => (
              <View key={i} style={styles.histRow}>
                <Icon name={h.action === "suspend" ? "account-cancel-outline" : "account-check-outline"} size={18} color={h.action === "suspend" ? colors.error : colors.success} />
                <View style={{ flex: 1 }}>
                  <Text variant="small">{h.action === "suspend" ? "Suspendu" : "Réactivé"}{h.reason ? ` — ${h.reason}` : ""}</Text>
                  <Text variant="caption" muted>{new Date(h.at).toLocaleString("fr-FR")}{h.by ? ` · ${h.by}` : ""}</Text>
                </View>
              </View>
            ))}
          </View>
        ) : null}

        <View style={styles.stats}>
          <Stat label="Annonces" value={s.listings?.length || 0} />
          <Stat label="Abonnés" value={s.followers} />
          <Stat label="Ventes" value={s.completed_sales} />
          <Stat label="Note" value={s.rating_average ? `${s.rating_average}/5` : "—"} />
        </View>

        <Text variant="h2" style={{ marginTop: spacing.xl, marginBottom: spacing.md }}>Annonces en ligne</Text>
        {s.listings?.length ? (
          <View style={{ flexDirection: "row", gap: spacing.md }}>
            <View style={{ flex: 1, gap: spacing.md }}>{col(0).map((l: any) => <ListingCard key={l.listing_id} item={l} />)}</View>
            <View style={{ flex: 1, gap: spacing.md }}>{col(1).map((l: any) => <ListingCard key={l.listing_id} item={l} />)}</View>
          </View>
        ) : <Text variant="small" muted>Aucune annonce en ligne.</Text>}

        <Text variant="h2" style={{ marginTop: spacing.xl, marginBottom: spacing.md }}>Avis vérifiés</Text>
        {s.reviews?.length ? s.reviews.map((r: any) => (
          <View key={r.review_id} style={styles.review}>
            <View style={{ flexDirection: "row", gap: 2 }}>{[1, 2, 3, 4, 5].map((n) => <Icon key={n} name={n <= r.rating ? "star" : "star-outline"} size={15} color={colors.accentPrimary} />)}</View>
            <Text variant="caption" muted>{r.buyer_name} · acheteur</Text>
            {r.comment ? <Text variant="small">{r.comment}</Text> : null}
          </View>
        )) : <Text variant="small" muted>Pas encore d'avis. Seuls les acheteurs ayant conclu une vente peuvent noter.</Text>}
      </ScrollView>
    </View>
  );
}

function Stat({ label, value }: { label: string; value: any }) {
  const { colors } = useTheme();
  return (
    <View style={{ flex: 1, alignItems: "center", paddingVertical: spacing.md, backgroundColor: colors.surfaceSecondary, borderRadius: radius.sm, borderWidth: 1, borderColor: colors.border }}>
      <Text variant="h3">{value}</Text>
      <Text variant="caption" muted>{label}</Text>
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  header: { alignItems: "center" },
  avatar: { width: 76, height: 76, borderRadius: 38, backgroundColor: colors.brandPrimary, alignItems: "center", justifyContent: "center" },
  stats: { flexDirection: "row", gap: spacing.sm, marginTop: spacing.lg },
  review: { gap: 4, padding: spacing.md, borderRadius: radius.md, backgroundColor: colors.surfaceSecondary, borderWidth: 1, borderColor: colors.border, marginBottom: spacing.sm },
  history: { marginTop: spacing.lg, padding: spacing.md, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surfaceSecondary, gap: spacing.sm },
  histRow: { flexDirection: "row", gap: spacing.sm, alignItems: "flex-start" },
}));
