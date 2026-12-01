import React, { useState } from "react";
import { View, ScrollView, Pressable, RefreshControl, ActivityIndicator } from "react-native";
import { useLocalSearchParams } from "expo-router";
import { useQuery } from "@tanstack/react-query";
import { AppHeader } from "@/src/components/AppHeader";
import { Text, Button, Notice, Pill, useToast } from "@/src/components/ui";
import { Icon } from "@/src/components/Icon";
import { KindChips, useProofUpload } from "@/src/components/SellerDeclaration";
import { api } from "@/src/api";
import { openSecureDocument } from "@/src/secure";
import { DOC_STATUS, LISTING_STATUS, MOD_ACTION, shortDate } from "@/src/labels";
import { makeStyles, useTheme, spacing, radius } from "@/src/theme";

/** Compte → Mes annonces → Annonce → Vérification (seller side). */
export default function Verification() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const styles = useStyles();
  const { colors } = useTheme();
  const toast = useToast();
  const q = useQuery({ queryKey: ["verification", id], queryFn: () => api.get(`/listings/${id}/verification`) });
  const [kind, setKind] = useState("invoice");
  const up = useProofUpload(id);
  const d = q.data;
  if (!d) return <View style={{ flex: 1, backgroundColor: colors.surface }}><AppHeader title="Vérification" back /><ActivityIndicator color={colors.brandPrimary} style={{ marginTop: 40 }} /></View>;
  const l = d.listing;
  const st = LISTING_STATUS[l.status] || LISTING_STATUS.pending;
  const needsDocs = ["DOCUMENTS_REQUESTED", "DOCUMENTS_REJECTED"].includes(l.documents_status);

  const open = async (path: string) => {
    try { await openSecureDocument(path); } catch (e: any) { toast(e.message || "Document indisponible"); }
  };
  const upload = async () => {
    const doc = await up.pickAndUpload(kind);
    if (doc) { toast("Justificatif envoyé à la modération"); q.refetch(); }
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.surface }}>
      <AppHeader title="Vérification" back />
      <ScrollView contentContainerStyle={{ padding: spacing.lg, gap: spacing.md }} refreshControl={<RefreshControl refreshing={q.isFetching} onRefresh={() => { q.refetch(); }} tintColor={colors.brandPrimary} />}>
        <Text variant="h2">{l.title}</Text>
        <View style={{ flexDirection: "row", gap: 6, flexWrap: "wrap" }}>
          <Pill label={st.label} tone={st.tone} />
          <Pill label={DOC_STATUS[l.documents_status] || "—"} tone={needsDocs ? "accent" : "muted"} icon="file-lock-outline" />
        </View>
        {l.doc_request && needsDocs ? <Notice tone="warning" icon="file-alert-outline">{`KWABO demande un justificatif de propriété : ${l.doc_request.reason}`}</Notice> : null}
        {l.info_request ? <Notice tone="info" icon="information-outline">{`Informations demandées : ${l.info_request.reason}`}</Notice> : null}
        {l.reject_reason && l.status === "rejected" ? <Notice tone="error" icon="close-circle-outline">{l.reject_reason}</Notice> : null}

        <Text variant="h3" style={{ marginTop: spacing.sm }}>Mes justificatifs (privés)</Text>
        {d.documents.length === 0 ? <Text variant="small" muted>Aucun justificatif déposé.</Text> : null}
        {d.documents.map((doc: any) => (
          <Pressable key={doc.doc_id} onPress={() => open(`/ownership-docs/${doc.doc_id}/link`)} style={styles.row} testID={`doc-${doc.doc_id}`}>
            <Icon name="file-lock-outline" size={22} color={colors.brandPrimary} />
            <View style={{ flex: 1 }}>
              <Text variant="label" numberOfLines={1}>{doc.kind_label}</Text>
              <Text variant="caption" muted numberOfLines={1}>{doc.filename} · {shortDate(doc.created_at)}</Text>
            </View>
            <Icon name="eye-outline" size={20} color={colors.muted} />
          </Pressable>
        ))}
        <KindChips value={kind} onChange={setKind} />
        {up.error ? <Notice tone="error" icon="alert-circle-outline">{up.error}</Notice> : null}
        <Button title={up.busy ? `Envoi… ${Math.round(up.progress * 100)} %` : "Déposer un justificatif"} kind={needsDocs ? "secure" : "secondary"} icon="file-upload-outline" disabled={up.busy} onPress={upload} full testID="upload-proof" />

        {d.declaration ? (
          <>
            <Text variant="h3" style={{ marginTop: spacing.md }}>Ma déclaration vendeur</Text>
            <View style={styles.row}>
              <Icon name="file-document-outline" size={22} color={colors.brandPrimary} />
              <View style={{ flex: 1 }}>
                <Text variant="label">Réf. {d.declaration.reference}</Text>
                <Text variant="caption" muted>Acceptée le {shortDate(d.declaration.accepted_at)} · {d.declaration.declaration_version}</Text>
              </View>
              <Button title="Télécharger" kind="ghost" onPress={() => open(`/declarations/${d.declaration.declaration_id}/link`)} testID="download-my-declaration" />
            </View>
          </>
        ) : null}

        <Text variant="h3" style={{ marginTop: spacing.md }}>Historique</Text>
        {d.history.map((h: any, i: number) => (
          <View key={i} style={styles.hist}>
            <Text variant="label">{MOD_ACTION[h.action] || h.action}</Text>
            {h.reason ? <Text variant="small" muted>{h.reason}</Text> : null}
            <Text variant="caption" muted>{shortDate(h.created_at)}</Text>
          </View>
        ))}
      </ScrollView>
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  row: { flexDirection: "row", alignItems: "center", gap: spacing.md, padding: spacing.md, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surfaceSecondary },
  hist: { paddingVertical: spacing.sm, borderBottomWidth: 1, borderBottomColor: colors.divider, gap: 2 },
}));
