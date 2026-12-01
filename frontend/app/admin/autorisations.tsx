import React, { useState } from "react";
import { View, FlatList, Pressable, RefreshControl, TextInput, Modal, KeyboardAvoidingView, Platform, ScrollView } from "react-native";
import { useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { AppHeader } from "@/src/components/AppHeader";
import { Text, Button, Pill, EmptyState, Notice, useToast } from "@/src/components/ui";
import { Icon } from "@/src/components/Icon";
import { FilterChips } from "@/src/components/FilterChips";
import { ReasonSheet } from "@/src/components/ReasonSheet";
import { CAT_LABEL } from "@/src/components/ContactPermission";
import { useAuth } from "@/src/auth";
import { api } from "@/src/api";
import { shortDate } from "@/src/labels";
import { makeStyles, useTheme, spacing, radius, fonts } from "@/src/theme";

const TABS: [string, string][] = [["pending", "Demandes en attente"], ["active", "Autorisations actives"], ["history", "Historique"], ["incidents", "Incidents"]];
const BASIC = ["PHONE", "DELIVERY_ADDRESS", "MEETING_POINT", "DELIVERY_INSTRUCTIONS", "DRIVER_CONTACT"];
const SENSITIVE = ["EMAIL", "EXTERNAL_SOCIAL", "EXTERNAL_MESSAGING", "VIDEO_CONFERENCE", "EXTERNAL_LINK"];
const STATUS: Record<string, string> = { PENDING: "En attente", APPROVED: "Autorisée", PARTIALLY_APPROVED: "Autorisée partiellement", REJECTED: "Refusée", EXPIRED: "Expirée", REVOKED: "Révoquée" };

export default function Autorisations() {
  const router = useRouter();
  const styles = useStyles();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const qc = useQueryClient();
  const { user } = useAuth();
  const isAdmin = ["admin", "super_admin"].includes(user?.role || "");
  const [tab, setTab] = useState("pending");
  const [search, setSearch] = useState("");
  const [deciding, setDeciding] = useState<any>(null);
  const [granted, setGranted] = useState<string[]>([]);
  const [reason, setReason] = useState("");
  const [hours, setHours] = useState("");
  const [revoking, setRevoking] = useState<any>(null);
  const [busy, setBusy] = useState(false);
  const q = useQuery({ queryKey: ["admin-cp", tab, search], queryFn: () => api.get(`/admin/contact-permissions?tab=${tab}&q=${encodeURIComponent(search)}`), enabled: tab !== "incidents" });
  const refresh = () => qc.invalidateQueries({ queryKey: ["admin-cp"] });

  const open = (p: any) => { setDeciding(p); setGranted(p.requested.filter((c: string) => isAdmin || BASIC.includes(c))); setReason(""); setHours(""); };
  const decide = async (decision: "approve" | "reject") => {
    setBusy(true);
    try {
      await api.post(`/admin/contact-permissions/${deciding.permission_id}/decide`, { decision, categories: granted, reason: reason || undefined, hours: hours ? parseInt(hours, 10) : undefined });
      toast(decision === "approve" ? "Autorisation accordée" : "Demande refusée");
      setDeciding(null); refresh();
    } catch (e: any) { toast(e.message || "Décision impossible"); }
    finally { setBusy(false); }
  };
  const revoke = async (r: string) => {
    setBusy(true);
    try { await api.post(`/admin/contact-permissions/${revoking.permission_id}/revoke`, { reason: r }); toast("Autorisation révoquée"); setRevoking(null); refresh(); }
    catch (e: any) { toast(e.message || "Révocation impossible"); }
    finally { setBusy(false); }
  };
  const cats = isAdmin ? [...BASIC, ...SENSITIVE] : BASIC;
  const needsReason = granted.some((c) => SENSITIVE.includes(c));

  return (
    <View style={{ flex: 1, backgroundColor: colors.surface }}>
      <AppHeader title="Autorisations de coordonnées" back />
      <FilterChips options={TABS} value={tab} onChange={setTab} />
      {tab === "incidents" ? (
        <View style={{ padding: spacing.lg, gap: spacing.md }}>
          <Notice tone="info" icon="shield-alert-outline">Les tentatives de contournement, partages non autorisés et récidives sont regroupés dans le journal de sécurité.</Notice>
          <Button title="Ouvrir les incidents de sécurité" icon="open-in-new" onPress={() => router.push("/admin/securite")} full testID="cp-incidents" />
        </View>
      ) : (
        <>
          <View style={{ paddingHorizontal: spacing.lg }}>
            <TextInput value={search} onChangeText={setSearch} placeholder="Commande, acheteur, vendeur, annonce" placeholderTextColor={colors.muted} style={styles.search} testID="cp-search" />
          </View>
          <FlatList
            data={q.data || []}
            keyExtractor={(p: any) => p.permission_id}
            contentContainerStyle={{ padding: spacing.lg, gap: spacing.md, flexGrow: 1 }}
            refreshControl={<RefreshControl refreshing={q.isFetching} onRefresh={() => { q.refetch(); }} tintColor={colors.brandPrimary} />}
            ListEmptyComponent={q.isLoading ? undefined : <EmptyState icon="shield-key-outline" title="Rien ici" subtitle="Aucune demande dans cette rubrique." />}
            renderItem={({ item: p }) => (
              <View style={styles.card} testID={`cp-row-${p.permission_id}`}>
                <Pressable onPress={() => router.push(`/commande/${p.order_id}`)} style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
                  <Text variant="label" style={{ flex: 1 }} numberOfLines={1}>{p.listing_title}</Text>
                  <Icon name="open-in-new" size={16} color={colors.muted} />
                </Pressable>
                <Text variant="caption" muted>{p.order_id} · {p.buyer_name} (acheteur) ↔ {p.seller_name} (vendeur) · {p.delivery_mode === "hand" ? "Main propre" : "Livraison"}</Text>
                <View style={{ flexDirection: "row", gap: 6, flexWrap: "wrap", marginVertical: 4 }}>
                  <Pill label={STATUS[p.status] || p.status} tone={p.status.includes("APPROVED") ? "verified" : p.status === "PENDING" ? "accent" : "muted"} />
                  {p.risk_incidents ? <Pill label={`${p.risk_incidents} incident(s)`} tone="accent" icon="alert-outline" /> : null}
                  <Pill label={`Demandé par ${p.requested_by_role === "buyer" ? "l'acheteur" : "le vendeur"}`} tone="muted" />
                </View>
                <Text variant="small">Demandé : {p.requested.map((c: string) => CAT_LABEL[c] || c).join(", ")}</Text>
                {p.granted?.length ? <Text variant="small" color={colors.success}>Autorisé : {p.granted.map((c: string) => CAT_LABEL[c] || c).join(", ")}</Text> : null}
                {p.justification ? <Text variant="small" muted>« {p.justification} »</Text> : null}
                <Text variant="caption" muted>Demande du {shortDate(p.created_at)}{p.decided_at ? ` · traitée par ${p.decided_by_name} le ${shortDate(p.decided_at)}` : ""}{p.expires_at ? ` · expire le ${shortDate(p.expires_at)}` : ""}{p.end_reason ? ` · ${p.end_reason}` : ""}</Text>
                {p.decision_reason ? <Text variant="caption" muted>Motif : {p.decision_reason}</Text> : null}
                {p.status === "PENDING" ? <Button title="Examiner la demande" onPress={() => open(p)} full testID={`cp-review-${p.permission_id}`} /> : null}
                {p.status.includes("APPROVED") && tab === "active" ? <Button title="Révoquer" kind="ghost" onPress={() => setRevoking(p)} full testID={`cp-revoke-${p.permission_id}`} /> : null}
              </View>
            )}
          />
        </>
      )}

      <Modal visible={!!deciding} transparent animationType="slide" onRequestClose={() => setDeciding(null)}>
        <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
          <Pressable style={{ flex: 1, backgroundColor: "rgba(0,0,0,0.45)" }} onPress={() => setDeciding(null)} />
          <View style={[styles.sheet, { paddingBottom: insets.bottom + spacing.lg }]}>
            <ScrollView contentContainerStyle={{ gap: spacing.md }}>
              <Text variant="h2">Décision · {deciding?.order_id}</Text>
              <Text variant="small" muted>Cochez uniquement les informations nécessaires à l'exécution de la commande.{!isAdmin ? " En tant que modérateur, vous pouvez autoriser téléphone, adresse, rendez-vous, instructions et contact livreur." : ""}</Text>
              {cats.map((c) => {
                const on = granted.includes(c);
                return (
                  <Pressable key={c} testID={`grant-${c}`} onPress={() => setGranted((a) => (on ? a.filter((x) => x !== c) : [...a, c]))} style={[styles.opt, on && { borderColor: colors.brandPrimary, backgroundColor: colors.brandTertiary }]}>
                    <Icon name={on ? "checkbox-marked" : "checkbox-blank-outline"} size={22} color={on ? colors.brandPrimary : colors.muted} />
                    <Text variant="small" style={{ flex: 1 }}>{CAT_LABEL[c]}{deciding?.requested.includes(c) ? " · demandé" : ""}{SENSITIVE.includes(c) ? " · justification requise" : ""}</Text>
                  </Pressable>
                );
              })}
              <TextInput value={hours} onChangeText={(t) => setHours(t.replace(/\D/g, ""))} keyboardType="number-pad" placeholder="Durée en heures (défaut : paramètres)" placeholderTextColor={colors.muted} style={styles.search} testID="grant-hours" />
              <TextInput value={reason} onChangeText={setReason} multiline placeholder={needsReason ? "Justification écrite obligatoire" : "Motif / commentaire (facultatif)"} placeholderTextColor={colors.muted} style={[styles.search, { minHeight: 70, textAlignVertical: "top", paddingTop: spacing.md }]} testID="grant-reason" />
              <Button title={deciding && granted.length && granted.length < deciding.requested.length ? "Autoriser partiellement" : "Autoriser"} kind="secure" onPress={() => decide("approve")} disabled={!granted.length || (needsReason && !reason.trim())} loading={busy} full testID="grant-approve" />
              <Button title="Refuser la demande" kind="ghost" onPress={() => decide("reject")} loading={busy} full testID="grant-reject" />
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>
      <ReasonSheet visible={!!revoking} title="Révoquer l'autorisation" required busy={busy} onClose={() => setRevoking(null)} onConfirm={revoke} />
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  search: { minHeight: 48, borderRadius: radius.sm, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surfaceTertiary, paddingHorizontal: spacing.md, color: colors.onSurface, fontFamily: fonts.text, fontSize: 15 },
  card: { padding: spacing.md, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surfaceSecondary, gap: 4 },
  sheet: { maxHeight: "88%", backgroundColor: colors.surface, borderTopLeftRadius: radius.lg, borderTopRightRadius: radius.lg, padding: spacing.lg },
  opt: { flexDirection: "row", alignItems: "center", gap: spacing.md, padding: spacing.md, minHeight: 48, borderRadius: radius.md, borderWidth: 1.5, borderColor: colors.border, backgroundColor: colors.surfaceSecondary },
}));
