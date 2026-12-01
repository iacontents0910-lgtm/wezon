import React, { useState, useRef, useEffect } from "react";
import { View, ScrollView, Pressable, TextInput, Modal, KeyboardAvoidingView, Platform, ActivityIndicator, type ScrollViewInstance } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { AppHeader } from "@/src/components/AppHeader";
import { Text, Button, Notice, useToast } from "@/src/components/ui";
import { Icon } from "@/src/components/Icon";
import { SuspensionBanner } from "@/src/components/SuspensionBanner";
import { ContactPermissionCard, ContactPermissionSheet } from "@/src/components/ContactPermission";
import { api } from "@/src/api";
import { fcfa } from "@/src/format";
import { makeStyles, useTheme, spacing, radius, fonts } from "@/src/theme";
import { useAuth } from "@/src/auth";

export default function Chat() {
  const { id, offer } = useLocalSearchParams<{ id: string; offer?: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const styles = useStyles();
  const { colors } = useTheme();
  const { user } = useAuth();
  const qc = useQueryClient();
  const toast = useToast();
  const scrollRef = useRef<ScrollViewInstance>(null);

  const [text, setText] = useState("");
  const [warning, setWarning] = useState<string | null>(null);
  const [offerOpen, setOfferOpen] = useState(false);
  const [offerAmount, setOfferAmount] = useState("");
  const [offerMode, setOfferMode] = useState<"offer" | "counter">("offer");
  const [respondId, setRespondId] = useState<string | null>(null);
  const [sending, setSending] = useState(false);

  const q = useQuery({ queryKey: ["conversation", id], queryFn: () => api.get(`/conversations/${id}`), refetchInterval: 5000 });
  const chatStatus = useQuery({ queryKey: ["chat-status"], queryFn: () => api.get("/me/chat-status") });
  const [susp, setSusp] = useState<{ started_at?: string; ends_at: string } | null>(null);
  const cpInfo = useQuery({ queryKey: ["conv-cp", id], queryFn: () => api.get(`/conversations/${id}/contact-permission`) });
  const [cpOpen, setCpOpen] = useState(false);
  const [needPerm, setNeedPerm] = useState(false);
  useEffect(() => {
    if (chatStatus.data?.suspended) setSusp({ started_at: chatStatus.data.started_at, ends_at: chatStatus.data.ends_at });
  }, [chatStatus.data]);
  const handleGuard = (e: any, restore?: string) => {
    if (e?.data?.code === "CHAT_SUSPENDED") { setSusp({ started_at: e.data.started_at, ends_at: e.data.ends_at }); setWarning(null); return true; }
    if (e?.data?.code === "CONTACT_BLOCKED") { setNeedPerm(!!e.data.request_permission); if (e.data.request_permission) cpInfo.refetch(); setWarning(`Message non envoyé. ${e.data.message}`); if (restore) setText(restore); return true; }
    return false;
  };

  useEffect(() => {
    if (offer === "1") { setOfferMode("offer"); setOfferOpen(true); }
  }, [offer]);

  const data = q.data;
  const listing = data?.listing;
  const nego = data?.negotiation;

  const send = async () => {
    if (!text.trim()) return;
    setSending(true);
    const body = text.trim();
    setText("");
    try {
      const r = await api.post<{ warning: string | null }>(`/conversations/${id}/messages`, { text: body });
      setWarning(r.warning);
      await q.refetch();
      qc.invalidateQueries({ queryKey: ["conversations"] });
      setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 100);
    } catch (e: any) {
      if (!handleGuard(e, body)) { setText(body); toast(e.message || "Envoi impossible"); }
    } finally {
      setSending(false);
    }
  };

  const submitOffer = async () => {
    const amount = parseInt(offerAmount.replace(/\D/g, ""), 10);
    if (!amount) return;
    try {
      if (offerMode === "counter" && respondId) {
        await api.post(`/offers/${respondId}/respond`, { action: "counter", amount });
      } else {
        await api.post(`/conversations/${id}/offers`, { amount });
      }
      setOfferOpen(false);
      setOfferAmount("");
      setRespondId(null);
      await q.refetch();
      toast("Proposition envoyée");
    } catch (e: any) {
      if (handleGuard(e)) { setOfferOpen(false); return; }
      toast(e.message || "Proposition refusée");
    }
  };

  const respond = async (offerId: string, action: "accept" | "reject") => {
    try {
      await api.post(`/offers/${offerId}/respond`, { action });
      await q.refetch();
      toast(action === "accept" ? "Offre acceptée" : "Offre refusée");
    } catch (e: any) {
      toast(e.message || "Action impossible");
    }
  };

  if (!data) {
    return <View style={{ flex: 1, backgroundColor: colors.surface }}><AppHeader title="Conversation" back /><ActivityIndicator color={colors.brandPrimary} style={{ marginTop: 40 }} /></View>;
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: colors.surface }} behavior={Platform.OS === "ios" ? "padding" : undefined} keyboardVerticalOffset={0}>
      <AppHeader title={data.conversation?.other?.name || "Conversation"} back />

      {/* Listing bar */}
      <Pressable onPress={() => router.push(`/annonce/${listing?.listing_id}`)} style={styles.listingBar}>
        <Icon name="tag-outline" size={18} color={colors.brandSecondary} />
        <Text variant="small" style={{ flex: 1 }} numberOfLines={1}>{listing?.title}</Text>
        <Text variant="label" color={colors.brandSecondary}>{fcfa(listing?.price)}</Text>
      </Pressable>

      {/* Negotiation panel */}
      {nego?.accepted ? (
        <View style={styles.panel}>
          <View style={{ flex: 1 }}>
            <Text variant="caption" color={colors.onSuccess} style={{ opacity: 0.9 }}>Prix accepté</Text>
            <Text variant="h3" color={colors.onSuccess}>{fcfa(nego.accepted.amount)}</Text>
          </View>
          {data.conversation?.is_buyer ? (
            <Button title="Payer" kind="accent" onPress={() => router.push(`/paiement/${listing?.listing_id}?offer=${nego.accepted.amount}`)} testID="pay-accepted" />
          ) : null}
        </View>
      ) : nego?.pending ? (
        <View style={[styles.panel, { backgroundColor: colors.warningBg }]}>
          <View style={{ flex: 1 }}>
            <Text variant="caption" color={colors.warning}>{nego.pending.mine ? "Votre proposition en attente" : "Proposition reçue"}</Text>
            <Text variant="h3" color={colors.warning}>{fcfa(nego.pending.amount)}</Text>
          </View>
          {nego.pending.can_respond ? (
            <View style={{ flexDirection: "row", gap: spacing.sm }}>
              <Pressable testID="offer-reject" onPress={() => respond(nego.pending.offer_id, "reject")} style={styles.miniBtnGhost}><Icon name="close" size={18} color={colors.error} /></Pressable>
              <Pressable testID="offer-counter" onPress={() => { setOfferMode("counter"); setRespondId(nego.pending.offer_id); setOfferOpen(true); }} style={styles.miniBtnGhost}><Icon name="swap-horizontal" size={18} color={colors.brandPrimary} /></Pressable>
              <Pressable testID="offer-accept" onPress={() => respond(nego.pending.offer_id, "accept")} style={styles.miniBtn}><Icon name="check" size={18} color={colors.onBrandPrimary} /></Pressable>
            </View>
          ) : null}
        </View>
      ) : nego?.can_start_offer ? (
        <Pressable testID="start-offer" onPress={() => { setOfferMode("offer"); setOfferOpen(true); }} style={styles.startOffer}>
          <Icon name="tag-outline" size={18} color={colors.brandPrimary} />
          <Text variant="label" color={colors.brandPrimary}>Faire une proposition de prix</Text>
        </Pressable>
      ) : null}

      <ScrollView ref={scrollRef} contentContainerStyle={{ padding: spacing.lg, gap: spacing.sm }} onContentSizeChange={() => scrollRef.current?.scrollToEnd({ animated: false })}>
        <View style={styles.sysPill}><Text variant="caption" muted style={{ textAlign: "center" }}>Restez sur KWABO pour bénéficier du paiement protégé.</Text></View>
        {data.messages.map((m: any) => {
          const mine = m.sender_id === user?.user_id;
          if (m.kind === "system") {
            return <View key={m.message_id} style={styles.sysMsg}><Text variant="caption" color={colors.brandSecondary} style={{ textAlign: "center", fontFamily: fonts.textMedium }}>{m.text}</Text></View>;
          }
          if (m.kind === "offer") {
            return (
              <View key={m.message_id} style={[styles.bubble, mine ? styles.me : styles.them, { backgroundColor: colors.brandTertiary, borderWidth: 1, borderColor: colors.brandPrimary }]}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                  <Icon name="tag" size={15} color={colors.brandSecondary} />
                  <Text variant="caption" color={colors.brandSecondary}>Proposition</Text>
                </View>
                <Text variant="h3" color={colors.brandSecondary}>{fcfa(m.meta?.amount)}</Text>
              </View>
            );
          }
          return (
            <View key={m.message_id} style={[styles.bubble, mine ? styles.me : styles.them]}>
              <Text variant="body" color={mine ? colors.onBrandPrimary : colors.onSurfaceSecondary}>{m.text}</Text>
            </View>
          );
        })}
      </ScrollView>

      {cpInfo.data?.order_id ? <View style={{ paddingHorizontal: spacing.lg }}><ContactPermissionCard info={cpInfo.data} onRequest={() => setCpOpen(true)} /></View> : null}
      {cpInfo.data?.order_id ? <ContactPermissionSheet orderId={cpInfo.data.order_id} visible={cpOpen} onClose={() => setCpOpen(false)} onDone={() => cpInfo.refetch()} /> : null}
      {warning && !susp ? (
        <View style={{ paddingHorizontal: spacing.lg, paddingBottom: spacing.sm, gap: spacing.sm }} testID="chat-blocked">
          <Notice tone="warning" icon="shield-alert-outline">{warning}</Notice>
          {needPerm && cpInfo.data?.can_request ? <Button title="Demander l'autorisation" kind="ghost" icon="shield-key-outline" onPress={() => setCpOpen(true)} testID="chat-request-permission" /> : null}
        </View>
      ) : null}

      {susp ? <SuspensionBanner startedAt={susp.started_at} endsAt={susp.ends_at} onEnd={() => { setSusp(null); chatStatus.refetch(); }} /> : (
      <View style={[styles.composer, { paddingBottom: insets.bottom || spacing.md }]}>
        <TextInput
          testID="chat-input"
          value={text}
          onChangeText={setText}
          placeholder="Écrire un message…"
          placeholderTextColor={colors.muted}
          style={styles.input}
          multiline
        />
        <Pressable testID="chat-send" onPress={send} disabled={sending || !text.trim()} style={[styles.sendBtn, { opacity: text.trim() ? 1 : 0.4 }]}>
          <Icon name="send" size={20} color={colors.onBrandPrimary} />
        </Pressable>
      </View>
      )}

      {/* Offer modal */}
      <Modal visible={offerOpen} transparent animationType="slide" onRequestClose={() => setOfferOpen(false)}>
        <Pressable style={styles.backdrop} onPress={() => setOfferOpen(false)} />
        <View style={[styles.sheet, { paddingBottom: insets.bottom + spacing.lg }]}>
          <View style={styles.handle} />
          <Text variant="h2">{offerMode === "counter" ? "Contre-proposition" : "Votre proposition"}</Text>
          <Text variant="small" muted style={{ marginTop: 4, marginBottom: spacing.lg }}>Prix affiché : {fcfa(listing?.price)} · La proposition doit être inférieure.</Text>
          <TextInput
            testID="offer-amount"
            value={offerAmount}
            onChangeText={setOfferAmount}
            placeholder="Montant en FCFA"
            placeholderTextColor={colors.muted}
            keyboardType="number-pad"
            style={styles.offerInput}
          />
          <Button title="Envoyer la proposition" onPress={submitOffer} full testID="submit-offer" style={{ marginTop: spacing.lg }} />
        </View>
      </Modal>
    </KeyboardAvoidingView>
  );
}

const useStyles = makeStyles((colors) => ({
  listingBar: { flexDirection: "row", alignItems: "center", gap: spacing.sm, paddingHorizontal: spacing.lg, paddingVertical: spacing.sm, backgroundColor: colors.surfaceSecondary, borderBottomWidth: 1, borderBottomColor: colors.border },
  panel: { flexDirection: "row", alignItems: "center", gap: spacing.md, margin: spacing.lg, marginBottom: 0, padding: spacing.md, borderRadius: radius.md, backgroundColor: colors.success },
  miniBtn: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.brandPrimary, alignItems: "center", justifyContent: "center" },
  miniBtnGhost: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.surfaceSecondary, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: colors.border },
  startOffer: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: spacing.sm, margin: spacing.lg, marginBottom: 0, padding: spacing.md, borderRadius: radius.md, backgroundColor: colors.brandTertiary, borderWidth: 1, borderColor: colors.brandPrimary, borderStyle: "dashed" },
  sysPill: { alignSelf: "center", backgroundColor: colors.surfaceTertiary, paddingHorizontal: spacing.md, paddingVertical: 6, borderRadius: radius.pill, maxWidth: "90%", marginBottom: spacing.sm },
  sysMsg: { alignSelf: "center", maxWidth: "85%", paddingVertical: 4 },
  bubble: { maxWidth: "78%", padding: spacing.md, borderRadius: radius.md },
  me: { alignSelf: "flex-end", backgroundColor: colors.brandPrimary, borderBottomRightRadius: 4 },
  them: { alignSelf: "flex-start", backgroundColor: colors.surfaceSecondary, borderBottomLeftRadius: 4, borderWidth: 1, borderColor: colors.border },
  composer: { flexDirection: "row", alignItems: "flex-end", gap: spacing.sm, padding: spacing.md, paddingHorizontal: spacing.lg, borderTopWidth: 1, borderTopColor: colors.border, backgroundColor: colors.surface },
  input: { flex: 1, maxHeight: 100, backgroundColor: colors.surfaceTertiary, borderRadius: radius.lg, paddingHorizontal: spacing.md, paddingVertical: 10, color: colors.onSurface, fontFamily: fonts.text, fontSize: 15 },
  sendBtn: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.brandPrimary, alignItems: "center", justifyContent: "center" },
  backdrop: { flex: 1, backgroundColor: "rgba(0,0,0,0.4)" },
  sheet: { backgroundColor: colors.surface, borderTopLeftRadius: radius.lg, borderTopRightRadius: radius.lg, padding: spacing.lg },
  handle: { width: 40, height: 4, borderRadius: 2, backgroundColor: colors.border, alignSelf: "center", marginBottom: spacing.lg },
  offerInput: { backgroundColor: colors.surfaceTertiary, borderRadius: radius.sm, borderWidth: 1, borderColor: colors.border, paddingHorizontal: spacing.md, paddingVertical: 14, color: colors.onSurface, fontFamily: fonts.displayBold, fontSize: 22, textAlign: "center" },
}));
