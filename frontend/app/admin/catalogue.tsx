import React, { useState } from "react";
import { View, ScrollView, Pressable, Modal } from "react-native";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AppHeader } from "@/src/components/AppHeader";
import { Text, Button, Field, useToast } from "@/src/components/ui";
import { Icon } from "@/src/components/Icon";
import { api } from "@/src/api";
import { CATEGORY_ICON } from "@/src/format";
import { makeStyles, useTheme, spacing, radius } from "@/src/theme";

export default function Catalogue() {
  const styles = useStyles();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const qc = useQueryClient();
  const toast = useToast();
  const q = useQuery({ queryKey: ["meta"], queryFn: () => api.get("/meta") });
  const cats = q.data?.categories || [];

  const [modal, setModal] = useState<null | { type: "cat" } | { type: "sub"; slug: string }>(null);
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    if (!name.trim() || !slug.trim()) return;
    setBusy(true);
    try {
      if (modal?.type === "cat") {
        await api.post("/admin/categories", { slug: slug.trim(), name: name.trim(), icon: "tag-outline" });
      } else if (modal?.type === "sub") {
        await api.post(`/admin/categories/${modal.slug}/subcategory`, { slug: slug.trim(), name: name.trim() });
      }
      qc.invalidateQueries({ queryKey: ["meta"] });
      setModal(null); setName(""); setSlug("");
      toast("Ajouté au catalogue");
    } catch (e: any) { toast(e.message || "Impossible"); }
    finally { setBusy(false); }
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.surface }}>
      <AppHeader title="Catalogue" back />
      <ScrollView contentContainerStyle={{ padding: spacing.lg }}>
        <Button title="+ Nouvelle catégorie" kind="secondary" onPress={() => { setModal({ type: "cat" }); setName(""); setSlug(""); }} full testID="add-category" style={{ marginBottom: spacing.lg }} />
        {cats.map((c: any) => (
          <View key={c.slug} style={styles.card}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.md }}>
              <View style={styles.icon}><Icon name={CATEGORY_ICON[c.slug] || "tag-outline"} size={22} color={colors.brandPrimary} /></View>
              <Text variant="h3" style={{ flex: 1 }}>{c.name}</Text>
              <Pressable testID={`add-sub-${c.slug}`} onPress={() => { setModal({ type: "sub", slug: c.slug }); setName(""); setSlug(""); }} hitSlop={8}>
                <Icon name="plus-circle-outline" size={24} color={colors.brandSecondary} />
              </Pressable>
            </View>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm, marginTop: spacing.sm }}>
              {c.subs.map((s: any) => (
                <View key={s.slug} style={styles.sub}><Text variant="small" color={colors.onSurfaceTertiary}>{s.name}</Text></View>
              ))}
            </View>
          </View>
        ))}
      </ScrollView>

      <Modal visible={!!modal} transparent animationType="slide" onRequestClose={() => setModal(null)}>
        <Pressable style={styles.backdrop} onPress={() => setModal(null)} />
        <View style={[styles.sheet, { paddingBottom: insets.bottom + spacing.lg }]}>
          <View style={styles.handle} />
          <Text variant="h2" style={{ marginBottom: spacing.lg }}>{modal?.type === "cat" ? "Nouvelle catégorie" : "Nouvelle sous-catégorie"}</Text>
          <View style={{ gap: spacing.md }}>
            <Field label="Nom affiché" value={name} onChangeText={setName} placeholder="Véhicules" testID="cat-name" />
            <Field label="Identifiant (slug)" value={slug} onChangeText={(t) => setSlug(t.toLowerCase().replace(/[^a-z0-9-]/g, "-"))} placeholder="vehicules" autoCapitalize="none" testID="cat-slug" />
            <Button title="Ajouter" onPress={submit} loading={busy} full testID="submit-cat" />
          </View>
        </View>
      </Modal>
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  card: { padding: spacing.md, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surfaceSecondary, marginBottom: spacing.md },
  icon: { width: 40, height: 40, borderRadius: radius.sm, backgroundColor: colors.brandTertiary, alignItems: "center", justifyContent: "center" },
  sub: { paddingHorizontal: spacing.md, paddingVertical: 6, borderRadius: radius.pill, backgroundColor: colors.surfaceTertiary },
  backdrop: { flex: 1, backgroundColor: "rgba(0,0,0,0.4)" },
  sheet: { backgroundColor: colors.surface, borderTopLeftRadius: radius.lg, borderTopRightRadius: radius.lg, padding: spacing.lg },
  handle: { width: 40, height: 4, borderRadius: 2, backgroundColor: colors.border, alignSelf: "center", marginBottom: spacing.lg },
}));
