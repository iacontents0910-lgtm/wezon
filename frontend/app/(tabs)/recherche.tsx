import React, { useState, useMemo } from "react";
import { View, ScrollView, Pressable, TextInput, Modal, FlatList } from "react-native";
import { useLocalSearchParams } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useQuery } from "@tanstack/react-query";
import { Icon } from "@/src/components/Icon";
import { Text, Button, Notice } from "@/src/components/ui";
import { ListingCard } from "@/src/components/ListingCard";
import { useBottomPad } from "@/src/components/AppHeader";
import { api } from "@/src/api";
import { makeStyles, useTheme, spacing, radius, fonts } from "@/src/theme";

export default function Recherche() {
  const params = useLocalSearchParams<{ categorie?: string }>();
  const insets = useSafeAreaInsets();
  const styles = useStyles();
  const { colors } = useTheme();
  const bottomPad = useBottomPad();

  const [q, setQ] = useState("");
  const [category, setCategory] = useState(params.categorie || "");
  const [city, setCity] = useState("");
  const [condition, setCondition] = useState("");
  const [verified, setVerified] = useState(false);
  const [sort, setSort] = useState("recentes");
  const [showFilters, setShowFilters] = useState(false);

  const meta = useQuery({ queryKey: ["meta"], queryFn: () => api.get("/meta") });
  const cats = meta.data?.categories || [];
  const cities = meta.data?.cities || [];

  const qs = useMemo(() => {
    const p = new URLSearchParams();
    if (q) p.set("q", q);
    if (category) p.set("category", category);
    if (city) p.set("city", city);
    if (condition) p.set("condition", condition);
    if (verified) p.set("verified", "1");
    p.set("sort", sort);
    return p.toString();
  }, [q, category, city, condition, verified, sort]);

  const results = useQuery({ queryKey: ["listings", qs], queryFn: () => api.get(`/listings?${qs}`) });
  const data = results.data || [];
  const col = (i: number) => data.filter((_: any, idx: number) => idx % 2 === i);

  const activeFilters = [city, condition, verified ? "1" : "", sort !== "recentes" ? sort : ""].filter(Boolean).length;

  const reset = () => {
    setCity(""); setCondition(""); setVerified(false); setSort("recentes");
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.surface }}>
      {/* Sticky header */}
      <View style={[styles.header, { paddingTop: insets.top + spacing.sm }]}>
        <View style={styles.searchBar}>
          <Icon name="magnify" size={20} color={colors.muted} />
          <TextInput
            testID="search-input"
            value={q}
            onChangeText={setQ}
            placeholder="Que recherchez-vous ?"
            placeholderTextColor={colors.muted}
            style={styles.searchInput}
            returnKeyType="search"
          />
          {q ? <Pressable onPress={() => setQ("")} hitSlop={8}><Icon name="close-circle" size={18} color={colors.muted} /></Pressable> : null}
          <Pressable testID="open-filters" onPress={() => setShowFilters(true)} hitSlop={8}>
            <Icon name="tune-variant" size={22} color={activeFilters ? colors.accentPrimary : colors.onSurface} />
          </Pressable>
        </View>
        {/* Category chips */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
          <Chip label="Tout" active={!category} onPress={() => setCategory("")} />
          {cats.map((c: any) => (
            <Chip key={c.slug} label={c.name} active={category === c.slug} onPress={() => setCategory(category === c.slug ? "" : c.slug)} />
          ))}
        </ScrollView>
      </View>

      <ScrollView contentContainerStyle={{ paddingHorizontal: spacing.lg, paddingTop: spacing.md, paddingBottom: bottomPad }} showsVerticalScrollIndicator={false}>
        <Text variant="small" muted style={{ marginBottom: spacing.md }}>
          {results.isLoading ? "Recherche…" : `${data.length} annonce${data.length > 1 ? "s" : ""}${city ? ` à ${city}` : ""}`}
        </Text>
        {data.length === 0 && !results.isLoading ? (
          <Notice tone="info" icon="information-outline">Aucune annonce ne correspond. Essayez un mot plus général ou retirez un filtre.</Notice>
        ) : (
          <View style={{ flexDirection: "row", gap: spacing.md }}>
            <View style={{ flex: 1, gap: spacing.md }}>{col(0).map((l: any) => <ListingCard key={l.listing_id} item={l} />)}</View>
            <View style={{ flex: 1, gap: spacing.md }}>{col(1).map((l: any) => <ListingCard key={l.listing_id} item={l} />)}</View>
          </View>
        )}
      </ScrollView>

      {/* Filters sheet */}
      <Modal visible={showFilters} transparent animationType="slide" onRequestClose={() => setShowFilters(false)}>
        <Pressable style={styles.backdrop} onPress={() => setShowFilters(false)} />
        <View style={[styles.sheet, { paddingBottom: insets.bottom + spacing.lg }]}>
          <View style={styles.sheetHandle} />
          <Text variant="h2" style={{ marginBottom: spacing.lg }}>Filtres</Text>
          <ScrollView style={{ maxHeight: 420 }} showsVerticalScrollIndicator={false}>
            <FilterGroup label="Ville">
              <Chip label="Tout le Bénin" active={!city} onPress={() => setCity("")} inline />
              {cities.map((c: string) => <Chip key={c} label={c} active={city === c} onPress={() => setCity(city === c ? "" : c)} inline />)}
            </FilterGroup>
            <FilterGroup label="État">
              <Chip label="Tout" active={!condition} onPress={() => setCondition("")} inline />
              <Chip label="Neuf" active={condition === "new"} onPress={() => setCondition("new")} inline />
              <Chip label="Occasion" active={condition === "used"} onPress={() => setCondition("used")} inline />
            </FilterGroup>
            <FilterGroup label="Trier par">
              {[["recentes", "Plus récentes"], ["prix_asc", "Prix croissant"], ["prix_desc", "Prix décroissant"]].map(([v, l]) => (
                <Chip key={v} label={l} active={sort === v} onPress={() => setSort(v)} inline />
              ))}
            </FilterGroup>
            <Pressable testID="filter-verified" onPress={() => setVerified(!verified)} style={styles.toggle}>
              <View style={{ flex: 1 }}>
                <Text variant="label">Vendeurs vérifiés uniquement</Text>
                <Text variant="caption" muted>Pièce d'identité confirmée</Text>
              </View>
              <View style={[styles.switch, { backgroundColor: verified ? colors.brandPrimary : colors.surfaceTertiary }]}>
                <View style={[styles.knob, { alignSelf: verified ? "flex-end" : "flex-start" }]} />
              </View>
            </Pressable>
          </ScrollView>
          <View style={{ flexDirection: "row", gap: spacing.md, marginTop: spacing.lg }}>
            <Button title="Réinitialiser" kind="ghost" onPress={reset} style={{ flex: 1 }} />
            <Button title="Afficher" onPress={() => setShowFilters(false)} style={{ flex: 1 }} testID="apply-filters" />
          </View>
        </View>
      </Modal>
    </View>
  );
}

function Chip({ label, active, onPress, inline }: { label: string; active: boolean; onPress: () => void; inline?: boolean }) {
  const { colors } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      style={{
        height: inline ? undefined : 36,
        paddingVertical: inline ? 8 : 0,
        justifyContent: "center",
        paddingHorizontal: spacing.md,
        borderRadius: radius.pill,
        backgroundColor: active ? colors.brandPrimary : colors.surfaceTertiary,
        borderWidth: 1,
        borderColor: active ? colors.brandPrimary : colors.border,
        flexShrink: 0,
        marginRight: inline ? spacing.sm : 0,
        marginBottom: inline ? spacing.sm : 0,
      }}
    >
      <Text variant="small" color={active ? colors.onBrandPrimary : colors.onSurfaceTertiary} style={{ fontFamily: active ? fonts.textBold : fonts.text }}>{label}</Text>
    </Pressable>
  );
}

function FilterGroup({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <View style={{ marginBottom: spacing.lg }}>
      <Text variant="label" style={{ marginBottom: spacing.sm }}>{label}</Text>
      <View style={{ flexDirection: "row", flexWrap: "wrap" }}>{children}</View>
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  header: { backgroundColor: colors.surface, borderBottomWidth: 1, borderBottomColor: colors.border, paddingBottom: spacing.sm },
  searchBar: { flexDirection: "row", alignItems: "center", gap: spacing.sm, backgroundColor: colors.surfaceTertiary, borderRadius: radius.sm, paddingHorizontal: spacing.md, marginHorizontal: spacing.lg, height: 46, borderWidth: 1, borderColor: colors.border },
  searchInput: { flex: 1, color: colors.onSurface, fontFamily: fonts.text, fontSize: 15 },
  chipRow: { gap: spacing.sm, paddingHorizontal: spacing.lg, paddingTop: spacing.md, height: 56, alignItems: "center" },
  backdrop: { flex: 1, backgroundColor: "rgba(0,0,0,0.4)" },
  sheet: { backgroundColor: colors.surface, borderTopLeftRadius: radius.lg, borderTopRightRadius: radius.lg, padding: spacing.lg },
  sheetHandle: { width: 40, height: 4, borderRadius: 2, backgroundColor: colors.border, alignSelf: "center", marginBottom: spacing.lg },
  toggle: { flexDirection: "row", alignItems: "center", gap: spacing.md, paddingVertical: spacing.sm },
  switch: { width: 48, height: 28, borderRadius: 14, padding: 3, justifyContent: "center" },
  knob: { width: 22, height: 22, borderRadius: 11, backgroundColor: "#fff" },
}));
