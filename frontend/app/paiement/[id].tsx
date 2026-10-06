import React, { useState, useMemo } from "react";
import { View, ScrollView, Pressable, ActivityIndicator, Platform } from "react-native";
import { Image } from "expo-image";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { AppHeader } from "@/src/components/AppHeader";
import { Text, Button, Notice, useToast } from "@/src/components/ui";
import { Icon } from "@/src/components/Icon";
import { api, fileUrl } from "@/src/api";
import { fcfa } from "@/src/format";
import { makeStyles, useTheme, spacing, radius, fonts } from "@/src/theme";

export default function Paiement() {
  const { id, offer } = useLocalSearchParams<{ id: string; offer?: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const styles = useStyles();
  const { colors } = useTheme();
  const qc = useQueryClient();
  const toast = useToast();

  const { data: l } = useQuery({ queryKey: ["listing", id], queryFn: () => api.get(`/listings/${id}`) });
  const [mode, setMode] = useState<"hand" | "local">("hand");
  const [method, setMethod] = useState<"mtn" | "moov">("mtn");
  const [busy, setBusy] = useState(false);

  const itemPrice = offer ? parseInt(offer, 10) : l?.price || 0;
  const deliveryFee = mode === "local" ? l?.delivery_fee || 0 : 0;
  const canLocal = (l?.delivery_modes || []).includes("local");

  const { data: breakdown } = useQuery({
    queryKey: ["price", itemPrice, deliveryFee],
    queryFn: () => api.get(`/price?item=${itemPrice}&delivery=${deliveryFee}`),
    enabled: !!itemPrice,
  });

  if (!l) return <View style={{ flex: 1, backgroundColor: colors.surface }}><AppHeader title="Paiement" back /><ActivityIndicator color={colors.brandPrimary} style={{ marginTop: 40 }} /></View>;

  const pay = async () => {
    setBusy(true);
    try {
      const order = await api.post<{ order_id: string }>("/orders", {
        listing_id: id, delivery_mode: mode, payment_method: method,
        offer_amount: offer ? itemPrice : undefined,
      });
      const res = await api.post<{ mode: string; payment_url?: string; order_id: string }>(`/orders/${order.order_id}/pay`);
      qc.invalidateQueries({ queryKey: ["purchases"] });
      qc.invalidateQueries({ queryKey: ["listing", id] });
      if (res.mode === "fedapay" && res.payment_url) {
        // Real Mobile Money: open FedaPay hosted page, then watch the order
        if (Platform.OS === "web") {
          window.location.assign(res.payment_url);
        } else {
          const WebBrowser = require("expo-web-browser");
          await WebBrowser.openBrowserAsync(res.payment_url);
          toast("Après le paiement, le suivi se met à jour automatiquement.");
          router.replace(`/commande/${order.order_id}`);
        }
      } else {
        toast("Paiement sécurisé effectué");
        router.replace(`/commande/${order.order_id}`);
      }
    } catch (e: any) {
      toast(e.message || "Paiement impossible");
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.surface }}>
      <AppHeader title="Paiement sécurisé" back />
      <ScrollView contentContainerStyle={{ padding: spacing.lg, paddingBottom: 120 }} showsVerticalScrollIndicator={false}>
        {/* Item */}
        <View style={styles.item}>
          <View style={styles.thumb}>
            {l.photos?.[0] ? <Image source={{ uri: fileUrl(l.photos[0]) }} style={{ width: "100%", height: "100%" }} contentFit="cover" /> : <Icon name="image-outline" size={22} color={colors.muted} />}
          </View>
          <View style={{ flex: 1 }}>
            <Text variant="label" numberOfLines={2}>{l.title}</Text>
            {offer ? <Text variant="caption" color={colors.brandSecondary}>Prix négocié</Text> : null}
          </View>
          <Text variant="price">{fcfa(itemPrice)}</Text>
        </View>

        {/* Delivery */}
        <Text variant="h3" style={{ marginTop: spacing.lg, marginBottom: spacing.sm }}>Mode de remise</Text>
        <Option icon="handshake-outline" label="Remise en main propre" sub="Gratuit · code de confirmation" active={mode === "hand"} onPress={() => setMode("hand")} />
        {canLocal ? <Option icon="moped-outline" label="Livraison locale" sub={fcfa(l.delivery_fee)} active={mode === "local"} onPress={() => setMode("local")} /> : null}

        {/* Payment */}
        <Text variant="h3" style={{ marginTop: spacing.lg, marginBottom: spacing.sm }}>Mobile Money</Text>
        <View style={{ flexDirection: "row", gap: spacing.md }}>
          <PayCard label="MTN MoMo" color="#FFCC00" active={method === "mtn"} onPress={() => setMethod("mtn")} />
          <PayCard label="Moov Money" color="#0066B3" active={method === "moov"} onPress={() => setMethod("moov")} />
        </View>

        {/* Breakdown */}
        {breakdown ? (
          <View style={styles.breakdown}>
            <Row k="Article" v={fcfa(breakdown.itemsSubtotal)} />
            <Row k="Livraison" v={deliveryFee ? fcfa(deliveryFee) : "Gratuit"} />
            <Row k="Frais Mobile Money" v={fcfa(breakdown.mobileMoneyFees)} />
            <View style={styles.divider} />
            <Row k="Total à payer" v={fcfa(breakdown.buyerTotal)} bold />
          </View>
        ) : null}

        <View style={{ marginTop: spacing.lg, gap: spacing.sm }}>
          <Notice tone="brand" icon="shield-check">Votre argent est gardé en sécurité par KWABO. Le vendeur n'est payé qu'après votre confirmation de réception.</Notice>
          <Notice tone="warning" icon="information-outline">Démonstration : le paiement est simulé, aucun montant n'est réellement débité.</Notice>
        </View>
      </ScrollView>

      <View style={[styles.footer, { paddingBottom: insets.bottom || spacing.md }]}>
        <Button title={`Payer ${breakdown ? fcfa(breakdown.buyerTotal) : ""}`} kind="secure" onPress={pay} loading={busy} full testID="confirm-pay" />
      </View>
    </View>
  );
}

function Option({ icon, label, sub, active, onPress }: any) {
  const { colors } = useTheme();
  return (
    <Pressable onPress={onPress} style={{ flexDirection: "row", alignItems: "center", gap: spacing.md, padding: spacing.md, borderRadius: radius.md, borderWidth: 1.5, borderColor: active ? colors.brandPrimary : colors.border, backgroundColor: active ? colors.brandTertiary : colors.surfaceSecondary, marginBottom: spacing.sm }}>
      <Icon name={icon} size={24} color={active ? colors.brandPrimary : colors.muted} />
      <View style={{ flex: 1 }}>
        <Text variant="label">{label}</Text>
        <Text variant="caption" muted>{sub}</Text>
      </View>
      <Icon name={active ? "radiobox-marked" : "radiobox-blank"} size={22} color={active ? colors.brandPrimary : colors.muted} />
    </Pressable>
  );
}
function PayCard({ label, color, active, onPress }: any) {
  const { colors } = useTheme();
  return (
    <Pressable onPress={onPress} style={{ flex: 1, alignItems: "center", gap: 8, padding: spacing.md, borderRadius: radius.md, borderWidth: 1.5, borderColor: active ? colors.brandPrimary : colors.border, backgroundColor: colors.surfaceSecondary }}>
      <View style={{ width: 36, height: 36, borderRadius: 8, backgroundColor: color, alignItems: "center", justifyContent: "center" }}>
        <Icon name="cellphone" size={20} color="#fff" />
      </View>
      <Text variant="small" style={{ fontFamily: active ? fonts.textBold : fonts.text }}>{label}</Text>
    </Pressable>
  );
}
function Row({ k, v, bold }: { k: string; v: string; bold?: boolean }) {
  const { colors } = useTheme();
  return (
    <View style={{ flexDirection: "row", justifyContent: "space-between", paddingVertical: 4 }}>
      <Text variant={bold ? "h3" : "small"} muted={!bold}>{k}</Text>
      <Text variant={bold ? "h3" : "label"} color={bold ? colors.brandSecondary : undefined}>{v}</Text>
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  item: { flexDirection: "row", alignItems: "center", gap: spacing.md, padding: spacing.md, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surfaceSecondary },
  thumb: { width: 56, height: 56, borderRadius: radius.sm, backgroundColor: colors.surfaceTertiary, overflow: "hidden", alignItems: "center", justifyContent: "center" },
  breakdown: { marginTop: spacing.lg, padding: spacing.lg, borderRadius: radius.md, backgroundColor: colors.surfaceSecondary, borderWidth: 1, borderColor: colors.border },
  divider: { height: 1, backgroundColor: colors.divider, marginVertical: spacing.sm },
  footer: { position: "absolute", bottom: 0, left: 0, right: 0, padding: spacing.lg, borderTopWidth: 1, borderTopColor: colors.border, backgroundColor: colors.surface },
}));
