import React, { useState } from "react";
import { View, ScrollView, Pressable, RefreshControl, ActivityIndicator } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { Image } from "expo-image";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { AppHeader } from "@/src/components/AppHeader";
import { Text, Button, Notice, Pill, useToast } from "@/src/components/ui";
import { Icon } from "@/src/components/Icon";
import { ReasonSheet } from "@/src/components/ReasonSheet";
import { api, fileUrl } from "@/src/api";
import { openSecureDocument } from "@/src/secure";
import { fcfa } from "@/src/format";
import { DOC_STATUS, LISTING_STATUS, MOD_ACTION, shortDate } from "@/src/labels";
import { makeStyles, useTheme, spacing, radius } from "@/src/theme";

const ACTIONS: [string, string, boolean][] = [
  // action, label, reason required
  ["approve", "Valider l'annonce", false], ["hold", "Mettre en attente", true], ["request_docs", "Demander un justificatif", true],
  ["review_docs", "Examiner les documents", false], ["approve_docs", "Accepter les documents", false], ["reject_docs", "Refuser les documents", true],
  ["request_info", "Demander des informations", true], ["suspend", "Suspendre", true], ["reactivate", "Réactiver", false],
  ["remove", "Retirer l'annonce", true], ["flag_risk", "Signaler un risque", true], ["clear_risk", "Lever le risque", false], ["reject", "Refuser", true],
];

export default function Dossier() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const styles = useStyles();
  const { colors } = useTheme();
  const toast = useToast();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["dossier", id], queryFn: () => api.get(`/admin/listings/${id}/dossier`) });
  const [pending, setPending] = useState<[string, string, boolean] | null>(null);
  const [busy, setBusy] = useState(false);
  const d = q.data;
  if (!d) return <View style={{ flex: 1, backgroundColor: colors.surface }}><AppHeader title="Dossier" back /><ActivityIndicator color={colors.brandPrimary} style={{ marginTop: 40 }} /></View>;
  const l = d.listing;
  const st = LISTING_STATUS[l.status] || LISTING_STATUS.pending;

  const run = async (reason: string) => {
    if (!pending) return;
    setBusy(true);
    try {
      await api.post(`/admin/listings/${id}/action`, { action: pending[0], reason: reason || undefined });
      toast(`${pending[1]} : fait`);
      setPending(null);
      q.refetch();
      qc.invalidateQueries({ queryKey: ["admin-listings"] });
      qc.invalidateQueries({ queryKey: ["admin-stats"] });
    } catch (e: any) { toast(e.message || "Action impossible"); }
    finally { setBusy(false); }
  };
  const open = async (path: string) => {
    try { await openSecureDocument(path); } catch (e: any) { toast(e.message || "Document indisponible"); }
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.surface }}>
      <AppHeader title="Dossier de l'annonce" back />
      <ScrollView contentContainerStyle={{ padding: spacing.lg, gap: spacing.md }} refreshControl={<RefreshControl refreshing={q.isFetching} onRefresh={() => { q.refetch(); }} tintColor={colors.brandPrimary} />}>
        <Pressable onPress={() => router.push(`/annonce/${id}`)} style={styles.row}>
          <View style={styles.thumb}>{l.photos?.[0] ? <Image source={{ uri: fileUrl(l.photos[0]) }} style={{ width: "100%", height: "100%" }} contentFit="cover" /> : null}</View>
          <View style={{ flex: 1 }}>
            <Text variant="label" numberOfLines={2}>{l.title}</Text>
            <Text variant="caption" muted>{fcfa(l.price)} · {d.full?.seller?.name}{l.serial_number ? ` · S/N ${l.serial_number}` : ""}</Text>
          </View>
          <Icon name="open-in-new" size={18} color={colors.muted} />
        </Pressable>
        <View style={{ flexDirection: "row", gap: 6, flexWrap: "wrap" }}>
          <Pill label={st.label} tone={st.tone} />
          <Pill label={DOC_STATUS[l.documents_status] || "—"} tone="muted" icon="file-lock-outline" />
          {l.risk_flag ? <Pill label="Risque" tone="accent" icon="alert-outline" /> : null}
        </View>
        {l.risk_flag && l.risk_reason ? <Notice tone="warning" icon="alert-outline">{l.risk_reason}</Notice> : null}

        <Text variant="h3">Actions de modération</Text>
        <View style={styles.actions}>
          {ACTIONS.map((a) => (
            <Pressable key={a[0]} testID={`act-${a[0]}`} onPress={() => setPending(a)} style={styles.act}>
              <Text variant="small" style={{ textAlign: "center" }}>{a[1]}</Text>
            </Pressable>
          ))}
        </View>

        <Text variant="h3" style={{ marginTop: spacing.sm }}>Justificatifs de propriété (privés)</Text>
        {!d.documents.length ? <Text variant="small" muted>Aucun document déposé.</Text> : null}
        {d.documents.map((doc: any) => (
          <Pressable key={doc.doc_id} disabled={!d.can_view_documents} onPress={() => open(`/ownership-docs/${doc.doc_id}/link`)} style={styles.row} testID={`admin-doc-${doc.doc_id}`}>
            <Icon name="file-lock-outline" size={22} color={colors.brandPrimary} />
            <View style={{ flex: 1 }}>
              <Text variant="label">{doc.kind_label}</Text>
              <Text variant="caption" muted numberOfLines={1}>{doc.filename || ""} · {shortDate(doc.created_at)} · {doc.review_status}</Text>
            </View>
            {d.can_view_documents ? <Icon name="eye-outline" size={20} color={colors.muted} /> : <Icon name="lock-outline" size={18} color={colors.muted} />}
          </Pressable>
        ))}

        <Text variant="h3" style={{ marginTop: spacing.sm }}>Déclaration du vendeur</Text>
        {d.declaration ? (
          <View style={styles.card}>
            <Text variant="label">Réf. {d.declaration.reference}</Text>
            <Text variant="caption" muted>Acceptée le {shortDate(d.declaration.accepted_at)} · IP {d.declaration.ip || "—"}</Text>
            <Text variant="caption" muted>{d.declaration.declaration_version} · {d.declaration.terms_version}</Text>
            <Text variant="caption" muted numberOfLines={1}>Empreinte : {d.declaration.acceptance_hash}</Text>
            {d.declaration.versions.map((v: any) => (
              <View key={v.version} style={styles.version}>
                <Text variant="small" style={{ flex: 1 }}>v{v.version} · {shortDate(v.generated_at)}{v.order_id ? ` · cmd ${v.order_id}` : ""}</Text>
                <Button title="Ouvrir" kind="ghost" onPress={() => open(`/declarations/${d.declaration.declaration_id}/link?version=${v.version}`)} testID={`decl-v${v.version}`} />
              </View>
            ))}
          </View>
        ) : <Text variant="small" muted>Annonce antérieure aux déclarations obligatoires.</Text>}

        {d.reports.length ? <Text variant="h3" style={{ marginTop: spacing.sm }}>Signalements</Text> : null}
        {d.reports.map((r: any) => (
          <View key={r.report_id} style={styles.card}>
            <Text variant="label">{r.reason_label} · {r.status}</Text>
            {r.details ? <Text variant="small" muted>{r.details}</Text> : null}
            <Text variant="caption" muted>{r.reporter_name} · {shortDate(r.created_at)}</Text>
          </View>
        ))}

        <Text variant="h3" style={{ marginTop: spacing.sm }}>Historique de modération</Text>
        {d.history.map((h: any) => (
          <View key={h.history_id} style={styles.hist}>
            <Text variant="label">{MOD_ACTION[h.action] || h.action}</Text>
            {h.reason ? <Text variant="small" muted>{h.reason}</Text> : null}
            <Text variant="caption" muted>{h.actor_name} ({h.actor_role}) · {shortDate(h.created_at)}</Text>
            <Text variant="caption" muted>{h.old_status} → {h.new_status}{h.new_documents_status && h.new_documents_status !== h.old_documents_status ? ` · ${DOC_STATUS[h.new_documents_status] || h.new_documents_status}` : ""}{h.documents?.length ? ` · ${h.documents.length} doc(s)` : ""}</Text>
          </View>
        ))}
      </ScrollView>
      <ReasonSheet visible={!!pending} title={pending?.[1] || ""} required={pending?.[2]} busy={busy} onClose={() => setPending(null)} onConfirm={run} />
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  row: { flexDirection: "row", alignItems: "center", gap: spacing.md, padding: spacing.md, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surfaceSecondary },
  thumb: { width: 56, height: 56, borderRadius: radius.sm, backgroundColor: colors.surfaceTertiary, overflow: "hidden" },
  actions: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
  act: { width: "48%", flexGrow: 1, minHeight: 44, padding: spacing.sm, borderRadius: radius.sm, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surfaceSecondary, alignItems: "center", justifyContent: "center" },
  card: { padding: spacing.md, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surfaceSecondary, gap: 2 },
  version: { flexDirection: "row", alignItems: "center", gap: spacing.sm, marginTop: spacing.sm },
  hist: { paddingVertical: spacing.sm, borderBottomWidth: 1, borderBottomColor: colors.divider, gap: 2 },
}));
