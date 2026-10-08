import React, { useEffect, useState } from "react";
import { View, Modal, Pressable, TextInput, KeyboardAvoidingView, Platform, ScrollView } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Text, Button, Notice, useToast } from "@/src/components/ui";
import { Icon } from "@/src/components/Icon";
import { api } from "@/src/api";
import { makeStyles, useTheme, spacing, radius, fonts } from "@/src/theme";

export const CONTACT_CATS: [string, string, string][] = [
  ["DELIVERY_ADDRESS", "📍 Adresse de livraison", "map-marker-outline"],
  ["PHONE", "📞 Numéro de téléphone", "phone-outline"],
  ["MEETING_POINT", "🤝 Rendez-vous / remise en main propre", "handshake-outline"],
  ["DRIVER_CONTACT", "🚚 Contact nécessaire avec le livreur", "truck-outline"],
  ["DELIVERY_INSTRUCTIONS", "📦 Instructions de livraison", "package-variant"],
];
export const CAT_LABEL: Record<string, string> = {
  PHONE: "Téléphone", DELIVERY_ADDRESS: "Adresse de livraison", MEETING_POINT: "Point de rendez-vous",
  DELIVERY_INSTRUCTIONS: "Instructions de livraison", DRIVER_CONTACT: "Contact livreur", EMAIL: "E-mail",
  EXTERNAL_SOCIAL: "Réseaux sociaux", EXTERNAL_MESSAGING: "Messageries externes", VIDEO_CONFERENCE: "Visioconférence", EXTERNAL_LINK: "Liens externes",
};

/** Buyer/seller request to share order-scoped contact details (reviewed by KWABO). */
export function ContactPermissionSheet({ orderId, visible, onClose, onDone }: { orderId: string; visible: boolean; onClose: () => void; onDone?: () => void }) {
  const styles = useStyles();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const [cats, setCats] = useState<string[]>([]);
  const [other, setOther] = useState(false);
  const [why, setWhy] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (visible) { setCats([]); setWhy(""); setOther(false); } }, [visible]);
  const toggle = (c: string) => setCats((a) => (a.includes(c) ? a.filter((x) => x !== c) : [...a, c]));
  const submit = async () => {
    setBusy(true);
    try {
      await api.post(`/orders/${orderId}/contact-permissions`, { categories: cats.length ? cats : ["DELIVERY_INSTRUCTIONS"], justification: (other ? "[Autre motif] " : "") + why });
      toast("Demande envoyée à l'équipe KWABO");
      onDone?.();
      onClose();
    } catch (e: any) { toast(e.message || "Demande impossible"); }
    finally { setBusy(false); }
  };
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <Pressable style={{ flex: 1, backgroundColor: "rgba(0,0,0,0.45)" }} onPress={onClose} />
        <View style={[styles.sheet, { paddingBottom: insets.bottom + spacing.lg }]}>
          <ScrollView contentContainerStyle={{ gap: spacing.md }}>
            <Text variant="h2">Partager mes coordonnées</Text>
            <Notice tone="info" icon="shield-lock-outline">Uniquement pour organiser la remise ou la livraison de cette commande. L'équipe KWABO valide la demande ; l'autorisation est limitée dans le temps.</Notice>
            {CONTACT_CATS.map(([k, label, icon]) => (
              <Pressable key={k} testID={`cp-${k}`} onPress={() => toggle(k)} style={[styles.opt, cats.includes(k) && { borderColor: colors.brandPrimary, backgroundColor: colors.brandTertiary }]}>
                <Icon name={cats.includes(k) ? "checkbox-marked" : "checkbox-blank-outline"} size={22} color={cats.includes(k) ? colors.brandPrimary : colors.muted} />
                <Text variant="small" style={{ flex: 1 }}>{label}</Text>
                <Icon name={icon} size={18} color={colors.muted} />
              </Pressable>
            ))}
            <Pressable testID="cp-OTHER" onPress={() => setOther(!other)} style={[styles.opt, other && { borderColor: colors.brandPrimary, backgroundColor: colors.brandTertiary }]}>
              <Icon name={other ? "checkbox-marked" : "checkbox-blank-outline"} size={22} color={other ? colors.brandPrimary : colors.muted} />
              <Text variant="small" style={{ flex: 1 }}>Autre motif lié directement à la commande</Text>
            </Pressable>
            <TextInput value={why} onChangeText={setWhy} multiline placeholder={other ? "Précisez le motif (obligatoire pour « Autre motif »)" : "Précision facultative (ex. remise samedi au marché Dantokpa)"} placeholderTextColor={colors.muted} style={styles.input} testID="cp-justification" />
            <Button title="Envoyer la demande" onPress={submit} loading={busy} disabled={!cats.length && !(other && why.trim().length > 0)} full testID="cp-submit" />
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

/** Status card shown in order & chat: active grants (✅/❌), pending request, or request button. */
export function ContactPermissionCard({ info, onRequest }: { info: any; onRequest: () => void }) {
  const styles = useStyles();
  const { colors } = useTheme();
  if (!info || !info.order_id) return null;
  const act = info.active;
  return (
    <View style={styles.card} testID="contact-permission-card">
      {act && !info.suspended_by_dispute ? (
        <>
          <Text variant="label" color={colors.brandPrimary}>🔐 Coordonnées autorisées pour cette commande</Text>
          <Text variant="caption" muted>Certaines informations peuvent être échangées uniquement pour organiser la livraison ou la remise du produit. Jusqu'au {new Date(act.expires_at).toLocaleString("fr-FR", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" })}.</Text>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 4 }}>
            {act.granted.map((c: string) => <Text key={c} variant="caption" style={styles.ok}>✅ {CAT_LABEL[c]}</Text>)}
            {["EMAIL", "EXTERNAL_MESSAGING", "EXTERNAL_SOCIAL"].filter((c) => !act.granted.includes(c)).map((c) => <Text key={c} variant="caption" style={styles.no}>❌ {CAT_LABEL[c]}</Text>)}
          </View>
        </>
      ) : info.suspended_by_dispute ? (
        <Text variant="small" muted>🔒 Autorisation suspendue pendant le litige.</Text>
      ) : info.pending ? (
        <Text variant="small" muted testID="cp-pending">⏳ Demande de partage en cours d'examen par KWABO ({info.pending.requested_labels.join(", ")}).</Text>
      ) : (
        <>
          <Text variant="small" muted>🔒 Coordonnées protégées. {info.last?.status === "REJECTED" ? "Dernière demande refusée." : ""}</Text>
          {info.can_request ? <Button title="Demander l'autorisation de partager mes coordonnées" kind="ghost" icon="shield-key-outline" onPress={onRequest} full testID="cp-open" /> : null}
        </>
      )}
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  sheet: { maxHeight: "88%", backgroundColor: colors.surface, borderTopLeftRadius: radius.lg, borderTopRightRadius: radius.lg, padding: spacing.lg },
  opt: { flexDirection: "row", alignItems: "center", gap: spacing.md, padding: spacing.md, minHeight: 48, borderRadius: radius.md, borderWidth: 1.5, borderColor: colors.border, backgroundColor: colors.surfaceSecondary },
  input: { backgroundColor: colors.surfaceTertiary, borderRadius: radius.sm, borderWidth: 1, borderColor: colors.border, padding: spacing.md, minHeight: 80, textAlignVertical: "top", color: colors.onSurface, fontFamily: fonts.text, fontSize: 15 },
  card: { marginTop: spacing.md, padding: spacing.md, gap: 4, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surfaceSecondary },
  ok: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: radius.pill, backgroundColor: colors.successBg, color: colors.success },
  no: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: radius.pill, backgroundColor: colors.surfaceTertiary, color: colors.muted },
}));
