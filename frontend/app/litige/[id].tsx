import React, { useState, useRef, useEffect } from "react";
import { View, ScrollView, Pressable, TextInput, KeyboardAvoidingView, Platform, ActivityIndicator, type ScrollViewInstance } from "react-native";
import { Image } from "expo-image";
import * as ImagePicker from "expo-image-picker";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { AppHeader } from "@/src/components/AppHeader";
import { Text, Notice, Button, useToast } from "@/src/components/ui";
import { Icon } from "@/src/components/Icon";
import { api, fileUrl, loadToken } from "@/src/api";
import { timeAgo } from "@/src/format";
import { makeStyles, useTheme, spacing, radius, fonts } from "@/src/theme";

const ROLE_LABEL: Record<string, string> = { buyer: "Acheteur", seller: "Vendeur", kwabo: "KWABO" };

export default function Litige() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const styles = useStyles();
  const { colors } = useTheme();
  const toast = useToast();
  const qc = useQueryClient();
  const scrollRef = useRef<ScrollViewInstance>(null);
  const [text, setText] = useState("");
  const [photo, setPhoto] = useState<string | null>(null);
  const [sending, setSending] = useState(false);

  const q = useQuery({ queryKey: ["dispute", id], queryFn: () => api.get(`/orders/${id}/dispute`), refetchInterval: 5000 });
  const d = q.data;

  useEffect(() => { setTimeout(() => scrollRef.current?.scrollToEnd({ animated: false }), 200); }, [d?.messages?.length]);

  const attach = async () => {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) return toast("Autorisez l'accès aux photos");
    const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], quality: 0.6 });
    if (res.canceled || !res.assets?.length) return;
    const asset = res.assets[0];
    try {
      const form = new FormData();
      const name = asset.fileName || `preuve_${Date.now()}.jpg`;
      if (Platform.OS === "web") {
        const blob = await (await fetch(asset.uri)).blob();
        form.append("file", blob, name);
      } else {
        form.append("file", { uri: asset.uri, name, type: asset.mimeType || "image/jpeg" } as any);
      }
      const token = await loadToken();
      const r = await fetch(api.base + "/upload", { method: "POST", headers: { Authorization: `Bearer ${token}` }, body: form });
      const data = await r.json();
      if (data.path) setPhoto(data.path);
    } catch { toast("Échec de l'ajout de la photo"); }
  };

  const send = async () => {
    if (!text.trim() && !photo) return;
    setSending(true);
    const body = { text: text.trim(), photo };
    setText(""); setPhoto(null);
    try {
      await api.post(`/orders/${id}/dispute/messages`, body);
      await q.refetch();
    } catch (e: any) { toast(e.message || "Envoi impossible"); }
    finally { setSending(false); }
  };

  const resolve = async (decision: "refund" | "release") => {
    try {
      await api.post(`/admin/orders/${id}/resolve`, { decision });
      await q.refetch();
      qc.invalidateQueries({ queryKey: ["disputes"] });
      qc.invalidateQueries({ queryKey: ["order", id] });
      toast(decision === "refund" ? "Acheteur remboursé" : "Fonds versés au vendeur");
    } catch (e: any) { toast(e.message || "Impossible"); }
  };

  if (!d) return <View style={{ flex: 1, backgroundColor: colors.surface }}><AppHeader title="Litige" back /><ActivityIndicator color={colors.brandPrimary} style={{ marginTop: 40 }} /></View>;

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: colors.surface }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <AppHeader title="Fil du litige" back />
      <View style={styles.banner}>
        <Icon name="scale-balance" size={18} color={colors.warning} />
        <Text variant="small" color={colors.warning} style={{ flex: 1 }}>{d.reason || "Litige ouvert"} · {d.order?.status_label}</Text>
      </View>

      <ScrollView ref={scrollRef} contentContainerStyle={{ padding: spacing.lg, gap: spacing.md }}>
        <View style={styles.sys}><Text variant="caption" muted style={{ textAlign: "center" }}>Échangez ici preuves et photos. L'équipe KWABO peut intervenir à tout moment.</Text></View>
        {d.messages.map((m: any) => {
          const mine = m.role === d.my_role;
          const isKwabo = m.role === "kwabo";
          return (
            <View key={m.message_id} style={[styles.bubble, mine ? styles.me : styles.them, isKwabo && { backgroundColor: colors.brandTertiary, borderColor: colors.brandPrimary, alignSelf: "center" }]}>
              <Text variant="caption" color={isKwabo ? colors.brandSecondary : mine ? colors.onBrandPrimary : colors.muted} style={{ fontFamily: fonts.textBold }}>{ROLE_LABEL[m.role]} · {m.sender_name}</Text>
              {m.photo ? <Image source={{ uri: fileUrl(m.photo) }} style={styles.msgPhoto} contentFit="cover" /> : null}
              {m.text ? <Text variant="body" color={mine && !isKwabo ? colors.onBrandPrimary : colors.onSurface} style={{ marginTop: m.photo ? 6 : 2 }}>{m.text}</Text> : null}
              <Text variant="caption" color={mine && !isKwabo ? "rgba(255,255,255,0.7)" : colors.muted} style={{ marginTop: 2 }}>{timeAgo(m.created_at)}</Text>
            </View>
          );
        })}
        {d.messages.length === 0 ? <Notice tone="info" icon="message-outline">Aucun message. Expliquez la situation et joignez des photos.</Notice> : null}
      </ScrollView>

      {photo ? (
        <View style={styles.preview}>
          <Image source={{ uri: fileUrl(photo) }} style={{ width: 48, height: 48, borderRadius: radius.sm }} contentFit="cover" />
          <Text variant="small" style={{ flex: 1 }}>Photo jointe</Text>
          <Pressable onPress={() => setPhoto(null)} hitSlop={8}><Icon name="close-circle" size={22} color={colors.muted} /></Pressable>
        </View>
      ) : null}

      {d.my_role === "kwabo" && d.order?.status === "DISPUTED" ? (
        <View style={styles.resolveBar}>
          <Text variant="caption" muted style={{ marginBottom: spacing.sm }}>Décision KWABO — clôturer ce litige :</Text>
          <View style={{ flexDirection: "row", gap: spacing.md }}>
            <Button title="Rembourser l'acheteur" kind="accent" onPress={() => resolve("refund")} style={{ flex: 1 }} testID="resolve-refund" />
            <Button title="Donner raison au vendeur" kind="primary" onPress={() => resolve("release")} style={{ flex: 1 }} testID="resolve-release" />
          </View>
        </View>
      ) : null}

      <View style={[styles.composer, { paddingBottom: insets.bottom || spacing.md }]}>
        <Pressable testID="dispute-attach" onPress={attach} style={styles.attachBtn}><Icon name="paperclip" size={22} color={colors.brandPrimary} /></Pressable>
        <TextInput testID="dispute-input" value={text} onChangeText={setText} placeholder="Votre message…" placeholderTextColor={colors.muted} style={styles.input} multiline />
        <Pressable testID="dispute-send" onPress={send} disabled={sending || (!text.trim() && !photo)} style={[styles.sendBtn, { opacity: (text.trim() || photo) ? 1 : 0.4 }]}>
          <Icon name="send" size={20} color={colors.onBrandPrimary} />
        </Pressable>
      </View>
    </KeyboardAvoidingView>
  );
}

const useStyles = makeStyles((colors) => ({
  banner: { flexDirection: "row", alignItems: "center", gap: spacing.sm, backgroundColor: colors.warningBg, paddingHorizontal: spacing.lg, paddingVertical: spacing.sm },
  sys: { alignSelf: "center", backgroundColor: colors.surfaceTertiary, paddingHorizontal: spacing.md, paddingVertical: 8, borderRadius: radius.md, maxWidth: "95%" },
  bubble: { maxWidth: "82%", padding: spacing.md, borderRadius: radius.md, borderWidth: 1, borderColor: "transparent" },
  me: { alignSelf: "flex-end", backgroundColor: colors.brandPrimary },
  them: { alignSelf: "flex-start", backgroundColor: colors.surfaceSecondary, borderColor: colors.border },
  msgPhoto: { width: 180, height: 180, borderRadius: radius.sm, marginTop: 4, backgroundColor: colors.surfaceTertiary },
  preview: { flexDirection: "row", alignItems: "center", gap: spacing.md, paddingHorizontal: spacing.lg, paddingVertical: spacing.sm, borderTopWidth: 1, borderTopColor: colors.border },
  resolveBar: { padding: spacing.lg, paddingBottom: spacing.sm, borderTopWidth: 1, borderTopColor: colors.border, backgroundColor: colors.surfaceSecondary },
  composer: { flexDirection: "row", alignItems: "flex-end", gap: spacing.sm, padding: spacing.md, paddingHorizontal: spacing.lg, borderTopWidth: 1, borderTopColor: colors.border, backgroundColor: colors.surface },
  attachBtn: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.brandTertiary, alignItems: "center", justifyContent: "center" },
  input: { flex: 1, maxHeight: 100, backgroundColor: colors.surfaceTertiary, borderRadius: radius.lg, paddingHorizontal: spacing.md, paddingVertical: 10, color: colors.onSurface, fontFamily: fonts.text, fontSize: 15 },
  sendBtn: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.brandPrimary, alignItems: "center", justifyContent: "center" },
}));
