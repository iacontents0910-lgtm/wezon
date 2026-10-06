import React, { useState } from "react";
import { View, ScrollView, Pressable, ActivityIndicator, Modal, TextInput, KeyboardAvoidingView, Platform } from "react-native";
import { Image } from "expo-image";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Text, Button, Pill, Notice, useToast } from "@/src/components/ui";
import { Icon } from "@/src/components/Icon";
import { ListingCard } from "@/src/components/ListingCard";
import { api, fileUrl } from "@/src/api";
import { fcfa, CATEGORY_ICON } from "@/src/format";
import { REPORT_REASONS } from "@/src/labels";
import { makeStyles, useTheme, spacing, radius, fonts } from "@/src/theme";

export default function AnnonceDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const styles = useStyles();
  const { colors } = useTheme();
  const qc = useQueryClient();
  const toast = useToast();

  const { data: l, isLoading } = useQuery({ queryKey: ["listing", id], queryFn: () => api.get(`/listings/${id}`) });
  const [reportOpen, setReportOpen] = useState(false);

  if (isLoading || !l) {
    return <View style={{ flex: 1, backgroundColor: colors.surface, alignItems: "center", justifyContent: "center" }}><ActivityIndicator color={colors.brandPrimary} /></View>;
  }

  const photo = fileUrl(l.photos?.[0]);
  const seller = l.seller;

  const toggleFav = async () => {
    const r = await api.post<{ is_favorite: boolean }>(`/listings/${id}/favorite`);
    qc.setQueryData(["listing", id], { ...l, is_favorite: r.is_favorite });
    qc.invalidateQueries({ queryKey: ["favorites"] });
    toast(r.is_favorite ? "Ajouté aux favoris" : "Retiré des favoris");
  };

  const startChat = async (offer?: boolean) => {
    const c = await api.post<{ conversation_id: string }>("/conversations", { listing_id: id });
    qc.invalidateQueries({ queryKey: ["conversations"] });
    router.push(`/chat/${c.conversation_id}${offer ? "?offer=1" : ""}`);
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.surface }}>
      <ScrollView contentContainerStyle={{ paddingBottom: 110 }} showsVerticalScrollIndicator={false}>
        {/* Image */}
        <View style={styles.hero}>
          {photo ? <Image source={{ uri: photo }} style={{ width: "100%", height: "100%" }} contentFit="cover" /> : <View style={styles.ph}><Icon name={CATEGORY_ICON[l.category] || "image-outline"} size={64} color={colors.brandPrimary} /></View>}
          <Pressable testID="back" onPress={() => router.back()} style={[styles.round, { top: insets.top + spacing.sm, left: spacing.lg }]}><Icon name="arrow-left" size={22} color="#fff" /></Pressable>
          {!l.is_mine ? (
            <Pressable testID="fav-btn" onPress={toggleFav} style={[styles.round, { top: insets.top + spacing.sm, right: spacing.lg }]}>
              <Icon name={l.is_favorite ? "heart" : "heart-outline"} size={22} color={l.is_favorite ? colors.accentPrimary : "#fff"} />
            </Pressable>
          ) : null}
          {l.sold ? <View style={styles.soldBanner}><Text variant="h3" color="#fff">Vendu</Text></View> : null}
        </View>

        <View style={styles.sheet}>
          <Text variant="h1">{l.title}</Text>
          <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm, marginTop: 6 }}>
            <Text variant="display" color={colors.brandSecondary}>{fcfa(l.price)}</Text>
            {l.original_price ? <Text variant="body" muted style={{ textDecorationLine: "line-through" }}>{fcfa(l.original_price)}</Text> : null}
          </View>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm, marginTop: spacing.sm }}>
            <Pill label={l.condition === "new" ? "Neuf" : l.grade || "Occasion"} tone="muted" />
            <Pill label={`${l.city}${l.hood ? ", " + l.hood : ""}`} icon="map-marker-outline" tone="muted" />
            <Pill label={`${l.views} vues`} icon="eye-outline" tone="muted" />
          </View>

          {/* Secure banner */}
          <View style={{ marginTop: spacing.lg }}>
            <Notice tone="brand" icon="shield-check">Paiement Sécurisé KWABO — le vendeur n'est payé qu'après votre confirmation de réception.</Notice>
          </View>

          {/* Seller */}
          {seller ? (
            <Pressable testID="seller-card" onPress={() => router.push(`/vendeur/${seller.user_id}`)} style={styles.seller}>
              <View style={styles.avatar}><Text variant="h3" color={colors.onBrandPrimary}>{seller.name?.[0]}</Text></View>
              <View style={{ flex: 1 }}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
                  <Text variant="h3">{seller.name}</Text>
                  {seller.identity_verified ? <Icon name="check-decagram" size={16} color={colors.brandSecondary} /> : null}
                </View>
                <Text variant="caption" muted>{seller.city}{seller.rating_average ? ` · ${seller.rating_average}/5 (${seller.rating_count} avis)` : ""}</Text>
              </View>
              <Icon name="chevron-right" size={22} color={colors.muted} />
            </Pressable>
          ) : null}

          {/* Description */}
          <Text variant="h3" style={{ marginTop: spacing.lg }}>Description</Text>
          <Text variant="body" muted style={{ marginTop: 4 }}>{l.description}</Text>
          {l.condition === "used" && l.note ? (
            <View style={{ marginTop: spacing.md }}><Notice tone="warning" icon="information-outline"><Text style={{ fontFamily: fonts.textBold }}>État : </Text>{l.note}</Notice></View>
          ) : null}

          {/* Specs */}
          <Text variant="h3" style={{ marginTop: spacing.lg }}>Caractéristiques</Text>
          <View style={{ marginTop: spacing.sm }}>
            {l.brand ? <Spec k="Marque" v={l.brand} /> : null}
            {l.model ? <Spec k="Modèle" v={l.model} /> : null}
            {Object.entries(l.attributes || {}).map(([k, v]) => <Spec key={k} k={k} v={v as string} />)}
            <Spec k="Remise" v={(l.delivery_modes || []).map((m: string) => (m === "hand" ? "Main propre" : `Livraison (${fcfa(l.delivery_fee)})`)).join(" · ")} />
          </View>

          {/* Similar */}
          {!l.is_mine ? (
            <Pressable testID="report-listing" onPress={() => setReportOpen(true)} style={{ flexDirection: "row", alignItems: "center", gap: 6, marginTop: spacing.lg, minHeight: 44 }}>
              <Icon name="flag-outline" size={18} color={colors.error} />
              <Text variant="small" color={colors.error}>Signaler cette annonce</Text>
            </Pressable>
          ) : null}
          {l.similar?.length ? (
            <>
              <Text variant="h3" style={{ marginTop: spacing.xl, marginBottom: spacing.md }}>Annonces similaires</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: spacing.md }}>
                {l.similar.map((s: any) => <ListingCard key={s.listing_id} item={s} width={150} />)}
              </ScrollView>
            </>
          ) : null}
        </View>
      </ScrollView>

      {/* Sticky actions */}
      {!l.is_mine && !l.sold ? (
        <View style={[styles.footer, { paddingBottom: insets.bottom || spacing.md }]}>
          <Button title="Proposer" kind="secondary" icon="tag-outline" onPress={() => startChat(true)} style={{ flex: 1 }} testID="make-offer" />
          <Button title="Acheter" kind="secure" onPress={() => router.push(`/paiement/${id}`)} style={{ flex: 1.3 }} testID="buy-now" />
        </View>
      ) : l.is_mine ? (
        <View style={[styles.footer, { paddingBottom: insets.bottom || spacing.md }]}>
          <Notice tone="info" icon="account-outline">C'est votre annonce.</Notice>
        </View>
      ) : null}
      <ReportSheet listingId={id} visible={reportOpen} onClose={() => setReportOpen(false)} />
    </View>
  );
}

function ReportSheet({ listingId, visible, onClose }: { listingId: string; visible: boolean; onClose: () => void }) {
  const styles = useStyles();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const [reason, setReason] = useState("");
  const [details, setDetails] = useState("");
  const [busy, setBusy] = useState(false);
  const submit = async () => {
    setBusy(true);
    try {
      await api.post(`/listings/${listingId}/report`, { reason, details });
      toast("Signalement transmis à la modération KWABO");
      setReason(""); setDetails("");
      onClose();
    } catch (e: any) { toast(e.message || "Signalement impossible"); }
    finally { setBusy(false); }
  };
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <Pressable style={{ flex: 1, backgroundColor: "rgba(0,0,0,0.45)" }} onPress={onClose} />
        <View style={[styles.reportSheet, { paddingBottom: insets.bottom + spacing.lg }]}>
          <Text variant="h2">Signaler l'annonce</Text>
          <Text variant="small" muted style={{ marginVertical: spacing.sm }}>Votre signalement est confidentiel et examiné par la modération.</Text>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
            {REPORT_REASONS.map(([k, label]) => (
              <Pressable key={k} testID={`report-${k}`} onPress={() => setReason(k)} style={{ paddingHorizontal: spacing.md, paddingVertical: 8, borderRadius: radius.pill, backgroundColor: reason === k ? colors.error : colors.surfaceTertiary }}>
                <Text variant="small" color={reason === k ? colors.onError : colors.onSurfaceTertiary}>{label}</Text>
              </Pressable>
            ))}
          </View>
          <TextInput value={details} onChangeText={setDetails} placeholder="Précisions (facultatif)" placeholderTextColor={colors.muted} multiline style={styles.reportInput} testID="report-details" />
          <Button title="Envoyer le signalement" kind="accent" onPress={submit} disabled={!reason} loading={busy} full testID="report-submit" />
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

function Spec({ k, v }: { k: string; v: string }) {
  const { colors } = useTheme();
  return (
    <View style={{ flexDirection: "row", justifyContent: "space-between", paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: colors.divider }}>
      <Text variant="small" muted>{k}</Text>
      <Text variant="label" style={{ flex: 1, textAlign: "right" }}>{v}</Text>
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  hero: { height: 320, backgroundColor: colors.surfaceTertiary },
  ph: { flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: colors.brandTertiary },
  round: { position: "absolute", width: 40, height: 40, borderRadius: 20, backgroundColor: "rgba(0,0,0,0.4)", alignItems: "center", justifyContent: "center" },
  soldBanner: { position: "absolute", bottom: spacing.lg, left: spacing.lg, backgroundColor: colors.accentSecondary, paddingHorizontal: spacing.md, paddingVertical: 6, borderRadius: radius.sm },
  sheet: { backgroundColor: colors.surface, borderTopLeftRadius: radius.lg, borderTopRightRadius: radius.lg, marginTop: -spacing.xl, padding: spacing.lg },
  seller: { flexDirection: "row", alignItems: "center", gap: spacing.md, marginTop: spacing.lg, padding: spacing.md, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surfaceSecondary },
  avatar: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.brandPrimary, alignItems: "center", justifyContent: "center" },
  footer: { position: "absolute", bottom: 0, left: 0, right: 0, flexDirection: "row", gap: spacing.md, padding: spacing.lg, borderTopWidth: 1, borderTopColor: colors.border, backgroundColor: colors.surface },
  reportSheet: { backgroundColor: colors.surface, borderTopLeftRadius: radius.lg, borderTopRightRadius: radius.lg, padding: spacing.lg, gap: spacing.md },
  reportInput: { backgroundColor: colors.surfaceTertiary, borderRadius: radius.sm, borderWidth: 1, borderColor: colors.border, padding: spacing.md, minHeight: 80, textAlignVertical: "top", color: colors.onSurface, fontFamily: fonts.text, fontSize: 15 },
}));
