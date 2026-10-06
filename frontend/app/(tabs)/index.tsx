import React from "react";
import { View, ScrollView, Pressable, RefreshControl } from "react-native";
import { useRouter } from "expo-router";
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { useQuery } from "@tanstack/react-query";
import { AppHeader, useBottomPad } from "@/src/components/AppHeader";
import { ListingCard } from "@/src/components/ListingCard";
import { Text } from "@/src/components/ui";
import { Icon } from "@/src/components/Icon";
import { api } from "@/src/api";
import { fcfa, CATEGORY_ICON } from "@/src/format";
import { makeStyles, useTheme, spacing, radius, fonts } from "@/src/theme";

const HERO = "https://images.unsplash.com/photo-1734255026082-82fdc81991f0?w=1000&q=80";
const STEPS = [
  ["Vous payez par Mobile Money", true],
  ["KWABO garde l'argent en sécurité", true],
  ["Le vendeur vous remet l'article", false],
  ["Vous confirmez : le vendeur est payé", false],
];
const HOW = [
  ["Trouvez", "Cherchez par produit, marque ou quartier."],
  ["Discutez", "Posez vos questions au vendeur dans l'application."],
  ["Payez en sécurité", "MTN MoMo ou Moov Money. L'argent est gardé par KWABO."],
  ["Recevez", "En main propre ou en livraison locale."],
  ["Confirmez", "Le vendeur est payé après votre confirmation."],
];
const TRUST = [
  ["check-decagram", "Identités vérifiées", "Les vendeurs actifs vérifient leur pièce. Le badge ne s'achète pas."],
  ["shield-lock-outline", "Paiement protégé", "Le vendeur ne touche rien tant que vous n'avez pas confirmé."],
  ["scale-balance", "Recours en cas de problème", "Article absent ou abîmé : l'argent reste bloqué, l'équipe tranche."],
  ["star-outline", "Avis réels", "Seules les personnes ayant conclu une vente laissent un avis."],
];

export default function Home() {
  const router = useRouter();
  const styles = useStyles();
  const { colors } = useTheme();
  const bottomPad = useBottomPad();

  const meta = useQuery({ queryKey: ["meta"], queryFn: () => api.get("/meta") });
  const recent = useQuery({ queryKey: ["listings", "recent"], queryFn: () => api.get("/listings?sort=recentes") });

  const cats = meta.data?.categories || [];
  const listings = (recent.data || []).slice(0, 8);

  const col = (arr: any[], i: number) => arr.filter((_, idx) => idx % 2 === i);

  return (
    <View style={{ flex: 1, backgroundColor: colors.surface }}>
      <AppHeader showLogo />
      <ScrollView
        contentContainerStyle={{ paddingBottom: bottomPad }}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={recent.isFetching} onRefresh={() => recent.refetch()} tintColor={colors.brandPrimary} />}
      >
        {/* Hero */}
        <View style={styles.hero}>
          <Image source={{ uri: HERO }} style={{ ...styles.heroImg }} contentFit="cover" />
          <LinearGradient colors={["rgba(10,61,56,0.55)", "rgba(10,61,56,0.92)"]} style={styles.heroImg} />
          <View style={styles.heroContent}>
            <Text variant="h1" color="#fff">Achetez. Vendez.{"\n"}Négociez. En confiance.</Text>
            <Text variant="small" color="rgba(255,255,255,0.9)" style={{ marginTop: spacing.sm }}>
              Payez par Mobile Money. L'argent n'est versé au vendeur qu'une fois l'article entre vos mains.
            </Text>
            <Pressable testID="hero-search" onPress={() => router.push("/recherche")} style={styles.heroSearch}>
              <Icon name="magnify" size={20} color={colors.muted} />
              <Text variant="small" muted>Ex. iPhone 13 128 Go Cotonou</Text>
            </Pressable>
          </View>
        </View>

        {/* Escrow receipt */}
        <View style={styles.receipt}>
          <View style={styles.receiptTop}>
            <View>
              <Text variant="caption" muted>Exemple : paiement protégé</Text>
              <Text variant="display">{fcfa(150000)}</Text>
            </View>
            <View style={styles.pill}>
              <Icon name="lock-outline" size={13} color={colors.brandSecondary} />
              <Text variant="caption" color={colors.brandSecondary} style={{ fontFamily: fonts.textBold }}>Protégé</Text>
            </View>
          </View>
          {STEPS.map(([label, done], i) => (
            <View key={i} style={styles.step}>
              <View style={[styles.dot, { backgroundColor: done ? colors.brandPrimary : colors.surfaceTertiary, borderColor: done ? colors.brandPrimary : colors.border }]}>
                {done ? <Icon name="check" size={12} color={colors.onBrandPrimary} /> : null}
              </View>
              <Text variant="small" color={done ? colors.onSurface : colors.muted} style={{ flex: 1, fontFamily: i === 1 ? fonts.textBold : fonts.text }}>{label as string}</Text>
            </View>
          ))}
        </View>

        {/* Categories */}
        <Section title="Catégories">
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: spacing.sm, paddingHorizontal: spacing.lg }}>
            {cats.map((c: any) => (
              <Pressable key={c.slug} testID={`cat-${c.slug}`} onPress={() => router.push(`/recherche?categorie=${c.slug}`)} style={styles.cat}>
                <View style={styles.catIcon}><Icon name={CATEGORY_ICON[c.slug] || "tag-outline"} size={26} color={colors.brandPrimary} /></View>
                <Text variant="caption" style={{ textAlign: "center" }} numberOfLines={1}>{c.name}</Text>
              </Pressable>
            ))}
          </ScrollView>
        </Section>

        {/* Recent */}
        <Section title="Ajoutées récemment" action={() => router.push("/recherche")} actionLabel="Tout voir">
          <View style={styles.grid}>
            <View style={styles.gcol}>{col(listings, 0).map((l) => <ListingCard key={l.listing_id} item={l} />)}</View>
            <View style={styles.gcol}>{col(listings, 1).map((l) => <ListingCard key={l.listing_id} item={l} />)}</View>
          </View>
        </Section>

        {/* How */}
        <Section title="Comment fonctionne KWABO">
          <View style={{ paddingHorizontal: spacing.lg, gap: spacing.md }}>
            {HOW.map((h, i) => (
              <View key={i} style={styles.howRow}>
                <View style={styles.howNum}><Text variant="label" color={colors.onBrandPrimary}>{i + 1}</Text></View>
                <View style={{ flex: 1 }}>
                  <Text variant="h3">{h[0]}</Text>
                  <Text variant="small" muted>{h[1]}</Text>
                </View>
              </View>
            ))}
          </View>
        </Section>

        {/* Trust */}
        <View style={styles.trust}>
          <Text variant="h2" color="#fff">Ce qui vous protège</Text>
          <View style={{ gap: spacing.lg, marginTop: spacing.lg }}>
            {TRUST.map((t, i) => (
              <View key={i} style={{ flexDirection: "row", gap: spacing.md }}>
                <Icon name={t[0]} size={24} color="#fff" />
                <View style={{ flex: 1 }}>
                  <Text variant="h3" color="#fff">{t[1]}</Text>
                  <Text variant="small" color="rgba(255,255,255,0.75)">{t[2]}</Text>
                </View>
              </View>
            ))}
          </View>
        </View>
      </ScrollView>
    </View>
  );
}

function Section({ title, children, action, actionLabel }: { title: string; children: React.ReactNode; action?: () => void; actionLabel?: string }) {
  const { colors } = useTheme();
  return (
    <View style={{ marginTop: spacing.xl }}>
      <View style={{ flexDirection: "row", alignItems: "center", paddingHorizontal: spacing.lg, marginBottom: spacing.md }}>
        <Text variant="h2" style={{ flex: 1 }}>{title}</Text>
        {action ? (
          <Pressable onPress={action}><Text variant="small" color={colors.brandSecondary} style={{ fontFamily: fonts.textBold }}>{actionLabel}</Text></Pressable>
        ) : null}
      </View>
      {children}
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  hero: { height: 300 },
  heroImg: { position: "absolute", width: "100%", height: "100%" },
  heroContent: { flex: 1, justifyContent: "flex-end", padding: spacing.xl },
  heroSearch: { flexDirection: "row", alignItems: "center", gap: spacing.sm, backgroundColor: "#fff", borderRadius: radius.sm, paddingHorizontal: spacing.md, paddingVertical: 14, marginTop: spacing.lg },
  receipt: { marginHorizontal: spacing.lg, marginTop: -spacing.xl, backgroundColor: colors.surfaceSecondary, borderRadius: radius.md, padding: spacing.lg, borderWidth: 1, borderColor: colors.border, gap: spacing.sm },
  receiptTop: { flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start", marginBottom: spacing.sm },
  pill: { flexDirection: "row", alignItems: "center", gap: 4, backgroundColor: colors.brandTertiary, paddingHorizontal: 10, paddingVertical: 5, borderRadius: radius.pill },
  step: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  dot: { width: 22, height: 22, borderRadius: 11, borderWidth: 1, alignItems: "center", justifyContent: "center" },
  cat: { width: 84, alignItems: "center", gap: 6 },
  catIcon: { width: 64, height: 64, borderRadius: radius.md, backgroundColor: colors.brandTertiary, alignItems: "center", justifyContent: "center" },
  grid: { flexDirection: "row", gap: spacing.md, paddingHorizontal: spacing.lg },
  gcol: { flex: 1, gap: spacing.md },
  howRow: { flexDirection: "row", gap: spacing.md, alignItems: "center" },
  howNum: { width: 32, height: 32, borderRadius: 16, backgroundColor: colors.brandPrimary, alignItems: "center", justifyContent: "center" },
  trust: { margin: spacing.lg, marginTop: spacing.xl, backgroundColor: "#0A3D38", borderRadius: radius.lg, padding: spacing.xl },
}));
