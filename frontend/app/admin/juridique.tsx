import React, { useEffect, useState } from "react";
import { View, ScrollView, Pressable, TextInput, Switch } from "react-native";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { AppHeader } from "@/src/components/AppHeader";
import { Text, Button, Field, Notice, useToast } from "@/src/components/ui";
import { FilterChips } from "@/src/components/FilterChips";
import { api } from "@/src/api";
import { shortDate } from "@/src/labels";
import { makeStyles, useTheme, spacing, radius, fonts } from "@/src/theme";

/** Admin editor for legal documents: edit sections, publish a new version (major = re-acceptance required). */
export default function Juridique() {
  const styles = useStyles();
  const { colors } = useTheme();
  const toast = useToast();
  const qc = useQueryClient();
  const list = useQuery({ queryKey: ["legal"], queryFn: () => api.get("/legal") });
  const [slug, setSlug] = useState("cgu");
  const doc = useQuery({ queryKey: ["legal-raw", slug], queryFn: () => api.get(`/legal/${slug}`) });
  const versions = useQuery({ queryKey: ["legal-versions", slug], queryFn: () => api.get(`/admin/legal/${slug}/versions`) });
  const [sections, setSections] = useState<any[]>([]);
  const [version, setVersion] = useState("");
  const [major, setMajor] = useState(false);
  const [summary, setSummary] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (doc.data) { setSections(doc.data.sections.map((s: any) => ({ ...s }))); setVersion(""); setMajor(false); setSummary(""); }
  }, [doc.data]);

  const save = async () => {
    setBusy(true);
    try {
      await api.put(`/admin/legal/${slug}`, { sections, version, major_change: major, change_summary: summary });
      toast("Nouvelle version publiée");
      qc.invalidateQueries({ queryKey: ["legal"] });
      qc.invalidateQueries({ queryKey: ["legal-raw", slug] });
      qc.invalidateQueries({ queryKey: ["legal-versions", slug] });
    } catch (e: any) { toast(e.message || "Publication impossible"); }
    finally { setBusy(false); }
  };
  const set = (i: number, k: string, v: string) => setSections((arr) => arr.map((s, j) => (j === i ? { ...s, [k]: v } : s)));

  return (
    <View style={{ flex: 1, backgroundColor: colors.surface }}>
      <AppHeader title="Documents juridiques" back />
      <FilterChips options={(list.data || []).map((d: any) => [d.slug, d.title])} value={slug} onChange={setSlug} />
      <ScrollView contentContainerStyle={{ padding: spacing.lg, gap: spacing.md }}>
        <Notice tone="info" icon="information-outline">Le texte affiché aux utilisateurs remplace automatiquement les champs {"{{company_...}}"} par les informations de Paramètres. Une modification majeure redemande l'acceptation (CGU, CGV, confidentialité).</Notice>
        {doc.data ? <Text variant="caption" muted>Version actuelle {doc.data.version} · mise à jour {shortDate(doc.data.updated_at)}</Text> : null}
        <Text variant="caption" muted>Astuce : les lignes commençant par « - » s'affichent en liste.</Text>
        {sections.map((s, i) => (
          <View key={s.id} style={styles.card}>
            <TextInput value={s.title} onChangeText={(t) => set(i, "title", t)} style={[styles.input, { fontFamily: fonts.textBold }]} testID={`edit-title-${s.id}`} />
            <TextInput value={s.body} onChangeText={(t) => set(i, "body", t)} multiline style={[styles.input, { minHeight: 140, textAlignVertical: "top" }]} testID={`edit-body-${s.id}`} />
          </View>
        ))}
        <Field label="Nouveau numéro de version" value={version} onChangeText={setVersion} placeholder="ex. 1.1" testID="legal-version" />
        <Field label="Résumé des changements" value={summary} onChangeText={setSummary} testID="legal-summary" />
        <Pressable onPress={() => setMajor(!major)} style={{ flexDirection: "row", alignItems: "center", gap: spacing.md }}>
          <Switch value={major} onValueChange={setMajor} />
          <Text variant="small" style={{ flex: 1 }}>Modification importante (nouvelle acceptation demandée aux utilisateurs)</Text>
        </Pressable>
        <Button title="Publier la nouvelle version" onPress={save} disabled={!version.trim()} loading={busy} full testID="legal-publish" />
        <Text variant="h3" style={{ marginTop: spacing.md }}>Historique des versions</Text>
        {(versions.data || []).length === 0 ? <Text variant="small" muted>Aucune version archivée.</Text> : null}
        {(versions.data || []).map((v: any, i: number) => (
          <Text key={i} variant="small" muted>v{v.version} (majeure {v.major}) · en vigueur le {shortDate(v.effective_at)} · archivée le {shortDate(v.archived_at)}{v.change_summary ? ` · ${v.change_summary}` : ""}</Text>
        ))}
      </ScrollView>
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  card: { padding: spacing.md, gap: spacing.sm, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surfaceSecondary },
  input: { borderRadius: radius.sm, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surfaceTertiary, padding: spacing.md, color: colors.onSurface, fontFamily: fonts.text, fontSize: 14 },
}));
