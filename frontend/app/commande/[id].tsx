import React, { useState } from "react";
import { View, ScrollView, Pressable, Modal, ActivityIndicator, TextInput } from "react-native";
import { Image } from "expo-image";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { AppHeader } from "@/src/components/AppHeader";
import { Text, Button, Notice, Pill, useToast } from "@/src/components/ui";
import { Icon } from "@/src/components/Icon";
import { api, fileUrl } from "@/src/api";
import { openSecureDocument } from "@/src/secure";
import { ContactPermissionCard, ContactPermissionSheet } from "@/src/components/ContactPermission";
import { fcfa } from "@/src/format";
import { makeStyles, useTheme, spacing, radius, fonts } from "@/src/theme";

const MILESTONES: [string, string, string][] = [
  ["FUNDS_HELD", "Paiement sécurisé (fonds bloqués)", "cash-lock"],
  ["SHIPPED", "Expédié ou remis", "truck-delivery-outline"],
  ["AWAITING_RECEIPT_CONFIRMATION", "Livré — attente du code", "package-variant"],
  ["RECEIPT_CONFIRMED", "Réception confirmée par code", "package-variant-closed-check"],
  ["PAYMENT_ELIGIBLE", "Paiement vendeur éligible", "cash-check"],
  ["SELLER_PAID", "Vendeur payé (validé par KWABO)", "check-circle-outline"],
];
// legacy statuses from the previous workflow
const ALIASES: Record<string, string[]> = {
  DELIVERED: ["AWAITING_RECEIPT_CONFIRMATION"],
  RECEIVED_CONFIRMED: ["AWAITING_RECEIPT_CONFIRMATION", "RECEIPT_CONFIRMED"],
  COMPLETED: ["AWAITING_RECEIPT_CONFIRMATION", "RECEIPT_CONFIRMED", "PAYMENT_ELIGIBLE", "SELLER_PAID"],
};
const ACTION_LABEL: Record<string, string> = {
  SHIPPED: "J'ai remis / expédié l'article",
  ORDER_PROCESSING: "Marquer en préparation",
  DELIVERED: "Marquer comme livré",
};

export default function Commande() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const styles = useStyles();
  const { colors } = useTheme();
  const qc = useQueryClient();
  const toast = useToast();

  const q = useQuery({
    queryKey: ["order", id],
    queryFn: () => api.get(`/orders/${id}`),
    refetchInterval: (query: any) => {
      const st = query?.state?.data?.status;
      return st === "PAYMENT_PENDING" ? 3000 : 6000;
    },
  });
  const [disputeOpen, setDisputeOpen] = useState(false);
  const [cpOpen, setCpOpen] = useState(false);
  const cp = useQuery({ queryKey: ["order-cp", id], queryFn: () => api.get(`/orders/${id}/contact-permissions`), enabled: !!q.data && q.data.my_role !== "admin" });
  const [reason, setReason] = useState("");
  const [rateOpen, setRateOpen] = useState(false);
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState("");
  const [busy, setBusy] = useState(false);
  const [codeInput, setCodeInput] = useState("");
  const [codeErr, setCodeErr] = useState<string | null>(null);

  const o = q.data;
  if (!o) return <View style={{ flex: 1, backgroundColor: colors.surface }}><AppHeader title="Commande" back /><ActivityIndicator color={colors.brandPrimary} style={{ marginTop: 40 }} /></View>;

  const reached = new Set<string>();
  o.timeline.forEach((t: any) => { reached.add(t.status); (ALIASES[t.status] || []).forEach((s) => reached.add(s)); });
  const order = MILESTONES.map(([s]) => s);
  const currentIdx = Math.max(...order.map((s, i) => (reached.has(s) ? i : -1)));

  const sendCode = async () => {
    setBusy(true);
    try {
      const r = await api.post<{ conversation_id: string }>(`/orders/${id}/send-code`);
      qc.invalidateQueries({ queryKey: ["conversations"] });
      await q.refetch();
      toast("Code envoyé dans la conversation");
      router.push(`/chat/${r.conversation_id}`);
    } catch (e: any) { toast(e.message || "Envoi impossible"); }
    finally { setBusy(false); }
  };
  const openChat = async () => {
    try {
      const cid = o.conversation_id || (await api.post<{ conversation_id: string }>("/conversations", { listing_id: o.listing_id })).conversation_id;
      router.push(`/chat/${cid}`);
    } catch (e: any) { toast(e.message || "Conversation indisponible"); }
  };
  const submitCode = async () => {
    setBusy(true);
    setCodeErr(null);
    try {
      await api.post(`/orders/${id}/receipt-code`, { code: codeInput });
      setCodeInput("");
      await q.refetch();
      qc.invalidateQueries({ queryKey: ["sales"] });
      toast("Réception confirmée · paiement éligible");
    } catch (e: any) { setCodeErr(e.message || "Code refusé"); await q.refetch(); }
    finally { setBusy(false); }
  };
  const downloadDecl = async () => {
    try { await openSecureDocument(`/orders/${id}/declaration/link`); }
    catch (e: any) { toast(e.message || "Document indisponible"); }
  };

  const doTransition = async (to: string) => {
    setBusy(true);
    try {
      await api.post(`/orders/${id}/transition`, { to });
      await q.refetch();
      qc.invalidateQueries({ queryKey: ["purchases"] });
      toast("Commande mise à jour");
    } catch (e: any) {
      toast(e.message || "Action impossible");
    } finally {
      setBusy(false);
    }
  };
  const submitDispute = async () => {
    setBusy(true);
    try {
      await api.post(`/orders/${id}/dispute`, { reason });
      setDisputeOpen(false);
      await q.refetch();
      toast("Litige ouvert");
    } catch (e: any) {
      toast(e.message || "Impossible");
    } finally { setBusy(false); }
  };
  const submitRating = async () => {
    setBusy(true);
    try {
      await api.post(`/orders/${id}/rate`, { rating, comment });
      setRateOpen(false);
      await q.refetch();
      toast("Merci pour votre avis");
    } catch (e: any) { toast(e.message || "Impossible"); }
    finally { setBusy(false); }
  };

  const doDispute = async (decision: "refund" | "release") => {
    setBusy(true);
    try {
      await api.post(`/orders/${id}/dispute/respond`, { decision });
      await q.refetch();
      toast(decision === "refund" ? "Remboursement accepté" : "Litige contesté");
    } catch (e: any) { toast(e.message || "Impossible"); }
    finally { setBusy(false); }
  };

  const isBuyer = o.my_role === "buyer";
  const special = ["DISPUTED", "REFUNDED", "CANCELLED"].includes(o.status);

  return (
    <View style={{ flex: 1, backgroundColor: colors.surface }}>
      <AppHeader title="Suivi de commande" back />
      <ScrollView contentContainerStyle={{ padding: spacing.lg, paddingBottom: insets.bottom + spacing.xl }} showsVerticalScrollIndicator={false}>
        {/* Header */}
        <View style={styles.item}>
          <View style={styles.thumb}>
            {o.listing?.photos?.[0] ? <Image source={{ uri: fileUrl(o.listing.photos[0]) }} style={{ width: "100%", height: "100%" }} contentFit="cover" /> : <Icon name="image-outline" size={22} color={colors.muted} />}
          </View>
          <View style={{ flex: 1 }}>
            <Text variant="label" numberOfLines={2}>{o.listing?.title}</Text>
            <Text variant="price" color={colors.brandSecondary}>{fcfa(o.item_price)}</Text>
          </View>
        </View>

        <View style={{ marginVertical: spacing.lg }}>
          <Pill label={o.status_label} tone={special ? "accent" : "verified"} icon={o.funds_locked ? "lock-outline" : "check"} />
        </View>

        {/* Special states */}
        {o.status === "PAYMENT_PENDING" && o.payment_status === "pending" ? (
          <View style={{ marginBottom: spacing.md }}>
            <Notice tone="info" icon="timer-sand">Paiement Mobile Money en attente de confirmation. Cet écran se mettra à jour automatiquement dès l'encaissement.</Notice>
          </View>
        ) : null}
        {o.status === "DISPUTED" ? <Notice tone="warning" icon="scale-balance">Litige en cours. L'argent reste bloqué le temps que l'équipe KWABO tranche.{o.dispute_reason ? `\nMotif : ${o.dispute_reason}` : ""}</Notice> : null}
        {o.status === "DISPUTED" ? (
          <Button title="Ouvrir le fil du litige" kind="secondary" icon="forum-outline" onPress={() => router.push(`/litige/${id}`)} full style={{ marginTop: spacing.sm }} testID="open-dispute-thread" />
        ) : null}
        {o.status === "REFUNDED" ? <Notice tone="success" icon="cash-refund">Vous avez été remboursé(e).</Notice> : null}
        {o.status === "CANCELLED" ? <Notice tone="error" icon="close-circle-outline">Commande annulée.</Notice> : null}

        {cp.data ? <ContactPermissionCard info={cp.data} onRequest={() => setCpOpen(true)} /> : null}
        <ContactPermissionSheet orderId={id} visible={cpOpen} onClose={() => setCpOpen(false)} onDone={() => cp.refetch()} />
        {/* Receipt code — buyer */}
        {isBuyer && o.receipt_code && !special ? (
          <View style={styles.code} testID="receipt-code-card">
            <Text variant="label" color={colors.brandPrimary}>🔐 Code de réception</Text>
            <Text variant="display" color={colors.brandSecondary} style={{ letterSpacing: 6 }} testID="receipt-code">{o.receipt_code}</Text>
            <Text variant="caption" muted style={{ textAlign: "center" }}>Ne transmettez ce code au vendeur qu'après avoir reçu et vérifié l'article. Il est à usage unique.</Text>
            <View style={{ alignSelf: "stretch", gap: spacing.sm, marginTop: spacing.sm }}>
              {o.can_send_code ? <Button title="Envoyer mon code de réception" kind="secure" onPress={sendCode} loading={busy} full testID="send-code" /> : null}
              <Button title="💬 Chat avec le vendeur" kind="ghost" onPress={openChat} full testID="chat-seller" />
            </View>
          </View>
        ) : null}
        {/* Receipt code — seller */}
        {o.my_role === "seller" && o.can_submit_code ? (
          <View style={styles.code} testID="seller-code-card">
            <Text variant="label" color={colors.brandPrimary}>Valider la remise</Text>
            <Text variant="caption" muted style={{ textAlign: "center" }}>Saisissez le code de réception que l'acheteur vous transmet. Le paiement reste bloqué tant que le code n'est pas validé.</Text>
            <TextInput value={codeInput} onChangeText={(t) => setCodeInput(t.replace(/\D/g, "").slice(0, 6))} keyboardType="number-pad" placeholder="••••••" placeholderTextColor={colors.muted} style={[styles.input, styles.codeInput]} testID="code-input" />
            {codeErr ? <Text variant="caption" color={colors.error}>{codeErr}</Text> : null}
            <Text variant="caption" muted>{o.code_attempts_left} essai(s) restant(s)</Text>
            <View style={{ alignSelf: "stretch", gap: spacing.sm }}>
              <Button title="Valider le code de réception" kind="secure" onPress={submitCode} loading={busy} disabled={codeInput.length !== 6} full testID="submit-code" />
              <Button title="💬 Chat avec l'acheteur" kind="ghost" onPress={openChat} full testID="chat-buyer" />
            </View>
          </View>
        ) : null}
        {o.code_locked && !o.receipt_confirmed ? <View style={{ marginTop: spacing.md }}><Notice tone="error" icon="lock-alert-outline">Code bloqué après trop d'essais erronés. L'équipe KWABO va vérifier la commande.</Notice></View> : null}
        {o.receipt_confirmed ? (
          <View style={{ marginTop: spacing.md }}>
            <Notice tone="success" icon="package-variant-closed-check">
              {o.status === "PAYMENT_ELIGIBLE" ? "Réception confirmée par code. Paiement vendeur éligible — en attente de validation KWABO." : o.status === "SELLER_PAID" || o.status === "COMPLETED" ? "Réception confirmée. Vendeur payé." : "Réception confirmée par code."}
            </Notice>
          </View>
        ) : null}
        {/* Seller declaration document */}
        {o.declaration?.available ? (
          <View style={styles.docCard} testID="declaration-card">
            <Icon name="file-document-outline" size={28} color={colors.brandPrimary} />
            <View style={{ flex: 1 }}>
              <Text variant="label">📄 Document de déclaration du vendeur</Text>
              <Text variant="caption" muted>Réf. {o.declaration.reference}</Text>
            </View>
            <Button title="⬇️ Télécharger" kind="secondary" onPress={downloadDecl} testID="download-declaration" />
          </View>
        ) : null}

        {/* Timeline */}
        <Text variant="h3" style={{ marginTop: spacing.lg, marginBottom: spacing.md }}>Progression</Text>
        <View>
          {MILESTONES.map(([s, label, icon], i) => {
            const done = i <= currentIdx && !special;
            const active = i === currentIdx + 1 && !special;
            return (
              <View key={s} style={{ flexDirection: "row", gap: spacing.md }}>
                <View style={{ alignItems: "center" }}>
                  <View style={[styles.tdot, { backgroundColor: done ? colors.brandPrimary : active ? colors.warning : colors.surfaceTertiary }]}>
                    <Icon name={done ? "check" : icon} size={16} color={done || active ? "#fff" : colors.muted} />
                  </View>
                  {i < MILESTONES.length - 1 ? <View style={[styles.tline, { backgroundColor: done ? colors.brandPrimary : colors.border }]} /> : null}
                </View>
                <View style={{ flex: 1, paddingBottom: spacing.lg }}>
                  <Text variant="label" color={done || active ? colors.onSurface : colors.muted}>{label}</Text>
                  {active ? <Text variant="caption" color={colors.warning}>En cours</Text> : null}
                </View>
              </View>
            );
          })}
        </View>

        {/* Actions */}
        <View style={{ gap: spacing.sm, marginTop: spacing.sm }}>
          {(o.next_actions || []).filter((a: string) => ACTION_LABEL[a]).map((a: string) => (
            <Button key={a} title={ACTION_LABEL[a]} kind="primary" onPress={() => doTransition(a)} loading={busy} full testID={`action-${a}`} />
          ))}
          {isBuyer && (o.next_actions || []).includes("DISPUTED") ? (
            <Button title="Signaler un problème" kind="ghost" icon="alert-outline" onPress={() => setDisputeOpen(true)} full testID="open-dispute" />
          ) : null}
          {isBuyer && o.receipt_confirmed && !o.rated ? (
            <Button title="Noter le vendeur" kind="accent" icon="star-outline" onPress={() => setRateOpen(true)} full testID="rate-seller" />
          ) : null}
          {o.my_role === "seller" && o.status === "DISPUTED" && !o.seller_contested ? (
            <>
              <Button title="Accepter le remboursement" kind="accent" onPress={() => doDispute("refund")} loading={busy} full testID="seller-refund" />
              <Button title="Contester (faire trancher KWABO)" kind="ghost" icon="scale-balance" onPress={() => doDispute("release")} loading={busy} full testID="seller-contest" />
            </>
          ) : null}
          {o.my_role === "seller" && o.status === "DISPUTED" && o.seller_contested ? (
            <Notice tone="info" icon="scale-balance">Litige contesté. L'équipe KWABO va trancher.</Notice>
          ) : null}
        </View>
      </ScrollView>

      {/* Dispute modal */}
      <Modal visible={disputeOpen} transparent animationType="slide" onRequestClose={() => setDisputeOpen(false)}>
        <Pressable style={styles.backdrop} onPress={() => setDisputeOpen(false)} />
        <View style={[styles.sheet, { paddingBottom: insets.bottom + spacing.lg }]}>
          <View style={styles.handle} />
          <Text variant="h2">Signaler un problème</Text>
          <Text variant="small" muted style={{ marginTop: 4, marginBottom: spacing.md }}>Décrivez le souci. L'argent reste bloqué le temps du traitement.</Text>
          <TextInput value={reason} onChangeText={setReason} placeholder="Article abîmé, différent, non reçu…" placeholderTextColor={colors.muted} multiline style={styles.input} testID="dispute-reason" />
          <Button title="Ouvrir le litige" kind="accent" onPress={submitDispute} loading={busy} full style={{ marginTop: spacing.md }} testID="submit-dispute" />
        </View>
      </Modal>

      {/* Rating modal */}
      <Modal visible={rateOpen} transparent animationType="slide" onRequestClose={() => setRateOpen(false)}>
        <Pressable style={styles.backdrop} onPress={() => setRateOpen(false)} />
        <View style={[styles.sheet, { paddingBottom: insets.bottom + spacing.lg }]}>
          <View style={styles.handle} />
          <Text variant="h2">Noter {o.seller?.name}</Text>
          <View style={{ flexDirection: "row", gap: spacing.sm, marginVertical: spacing.lg, justifyContent: "center" }}>
            {[1, 2, 3, 4, 5].map((n) => (
              <Pressable key={n} onPress={() => setRating(n)} testID={`star-${n}`}>
                <Icon name={n <= rating ? "star" : "star-outline"} size={38} color={colors.accentPrimary} />
              </Pressable>
            ))}
          </View>
          <TextInput value={comment} onChangeText={setComment} placeholder="Votre commentaire (facultatif)" placeholderTextColor={colors.muted} multiline style={styles.input} />
          <Button title="Envoyer mon avis" onPress={submitRating} loading={busy} full style={{ marginTop: spacing.md }} testID="submit-rating" />
        </View>
      </Modal>
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  item: { flexDirection: "row", alignItems: "center", gap: spacing.md },
  thumb: { width: 64, height: 64, borderRadius: radius.sm, backgroundColor: colors.surfaceTertiary, overflow: "hidden", alignItems: "center", justifyContent: "center" },
  code: { alignItems: "center", gap: 4, padding: spacing.lg, borderRadius: radius.md, backgroundColor: colors.brandTertiary, marginTop: spacing.md },
  codeInput: { minHeight: 56, alignSelf: "stretch", textAlign: "center", fontSize: 24, letterSpacing: 8, marginVertical: spacing.sm },
  docCard: { flexDirection: "row", alignItems: "center", gap: spacing.md, padding: spacing.md, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surfaceSecondary, marginTop: spacing.md },
  tdot: { width: 36, height: 36, borderRadius: 18, alignItems: "center", justifyContent: "center" },
  tline: { width: 2, flex: 1, minHeight: 20 },
  backdrop: { flex: 1, backgroundColor: "rgba(0,0,0,0.4)" },
  sheet: { backgroundColor: colors.surface, borderTopLeftRadius: radius.lg, borderTopRightRadius: radius.lg, padding: spacing.lg },
  handle: { width: 40, height: 4, borderRadius: 2, backgroundColor: colors.border, alignSelf: "center", marginBottom: spacing.lg },
  input: { backgroundColor: colors.surfaceTertiary, borderRadius: radius.sm, borderWidth: 1, borderColor: colors.border, padding: spacing.md, minHeight: 90, textAlignVertical: "top", color: colors.onSurface, fontFamily: fonts.text, fontSize: 15 },
}));
