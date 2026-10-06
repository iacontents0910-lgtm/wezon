import React, { useState } from "react";
import { View, Pressable } from "react-native";
import * as DocumentPicker from "expo-document-picker";
import { Text, Button, Notice } from "@/src/components/ui";
import { Icon } from "@/src/components/Icon";
import { uploadWithProgress } from "@/src/upload";
import { DECLARATIONS, DOC_KINDS } from "@/src/labels";
import { makeStyles, useTheme, spacing, radius, fonts } from "@/src/theme";

export type ProofDoc = { doc_id: string; filename: string; kind: string };
const DOC_TYPES = ["application/pdf", "image/jpeg", "image/jpg", "image/png", "image/webp"];

/** Picks a PDF/JPG/PNG/WebP and uploads it to the PRIVATE ownership-docs storage. */
export function useProofUpload(listingId?: string) {
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const pickAndUpload = async (kind: string): Promise<ProofDoc | null> => {
    setError(null);
    const res = await DocumentPicker.getDocumentAsync({ type: DOC_TYPES, copyToCacheDirectory: true, multiple: false });
    if (res.canceled || !res.assets?.length) return null;
    const a = res.assets[0];
    const mime = (a.mimeType || "").toLowerCase();
    if (!DOC_TYPES.includes(mime)) {
      setError("Format non accepté : PDF, JPG, PNG ou WebP.");
      return null;
    }
    if (a.size && a.size > 10 * 1024 * 1024) {
      setError("Fichier trop lourd (10 Mo maximum).");
      return null;
    }
    setBusy(true);
    setProgress(0);
    try {
      const fields: Record<string, string> = { kind };
      if (listingId) fields.listing_id = listingId;
      const d = await uploadWithProgress("/ownership-docs", { uri: a.uri, name: a.name || "justificatif", type: mime }, fields, setProgress);
      return { doc_id: d.doc_id, filename: d.filename, kind: d.kind };
    } catch (e: any) {
      setError(e.message || "Échec de l'envoi du justificatif.");
      return null;
    } finally {
      setBusy(false);
    }
  };
  return { busy, progress, error, pickAndUpload };
}

export function KindChips({ value, onChange }: { value: string; onChange: (k: string) => void }) {
  const { colors } = useTheme();
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
      {DOC_KINDS.map(([k, label]) => (
        <Pressable key={k} testID={`kind-${k}`} onPress={() => onChange(k)} style={{ paddingHorizontal: spacing.md, paddingVertical: 8, borderRadius: radius.pill, backgroundColor: value === k ? colors.brandPrimary : colors.surfaceTertiary }}>
          <Text variant="small" color={value === k ? colors.onBrandPrimary : colors.onSurfaceTertiary}>{label}</Text>
        </Pressable>
      ))}
    </View>
  );
}

export function SellerDeclaration({
  accepted, setAccepted, proofs, setProofs,
}: { accepted: Record<string, boolean>; setAccepted: (a: Record<string, boolean>) => void; proofs: ProofDoc[]; setProofs: (p: ProofDoc[]) => void }) {
  const styles = useStyles();
  const { colors } = useTheme();
  const [kind, setKind] = useState("invoice");
  const up = useProofUpload();

  return (
    <View style={{ gap: spacing.md }}>
      <Text variant="h3">Déclaration du vendeur</Text>
      <Text variant="small" muted>Les trois déclarations sont obligatoires pour publier.</Text>
      {DECLARATIONS.map(([k, title, text]) => {
        const on = !!accepted[k];
        return (
          <Pressable key={k} testID={`decl-${k}`} onPress={() => setAccepted({ ...accepted, [k]: !on })} style={[styles.decl, on && { borderColor: colors.brandPrimary, backgroundColor: colors.brandTertiary }]}>
            <Icon name={on ? "checkbox-marked" : "checkbox-blank-outline"} size={24} color={on ? colors.brandPrimary : colors.muted} />
            <View style={{ flex: 1, gap: 2 }}>
              <Text variant="label">{title}</Text>
              <Text variant="caption" color={colors.onSurfaceSecondary}>{text}</Text>
            </View>
          </Pressable>
        );
      })}

      <Text variant="h3" style={{ marginTop: spacing.md }}>Justificatif de propriété (facultatif)</Text>
      <Text variant="small" muted>Facture, reçu, certificat, garantie… PDF, JPG, PNG ou WebP. Ces documents restent privés : seule l'équipe KWABO habilitée peut les consulter.</Text>
      <KindChips value={kind} onChange={setKind} />
      {proofs.map((p) => (
        <View key={p.doc_id} style={styles.proof}>
          <Icon name="file-lock-outline" size={20} color={colors.brandPrimary} />
          <Text variant="small" style={{ flex: 1 }} numberOfLines={1}>{p.filename}</Text>
          <Pressable hitSlop={10} onPress={() => setProofs(proofs.filter((x) => x.doc_id !== p.doc_id))}><Icon name="close" size={18} color={colors.muted} /></Pressable>
        </View>
      ))}
      {up.error ? <Notice tone="error" icon="alert-circle-outline">{up.error}</Notice> : null}
      <Button title={up.busy ? `Envoi… ${Math.round(up.progress * 100)} %` : "Ajouter un justificatif"} kind="secondary" icon="file-upload-outline" loading={false} disabled={up.busy}
        onPress={async () => { const d = await up.pickAndUpload(kind); if (d) setProofs([...proofs, d]); }} testID="add-proof" />
      {!proofs.length ? (
        <Notice tone="info" icon="file-document-outline">
          Sans justificatif, une déclaration du vendeur est générée automatiquement (PDF). C'est un document de traçabilité, pas une preuve absolue de propriété. KWABO peut vous demander un justificatif plus tard.
        </Notice>
      ) : null}
      <Text variant="caption" muted style={{ fontFamily: fonts.text }}>Ces déclarations ne remplacent pas la modération KWABO : retrait d'annonce, signalements et coopération avec les autorités restent possibles lorsque la loi l'impose.</Text>
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  decl: { flexDirection: "row", gap: spacing.md, padding: spacing.md, borderRadius: radius.md, borderWidth: 1.5, borderColor: colors.border, backgroundColor: colors.surfaceSecondary },
  proof: { flexDirection: "row", alignItems: "center", gap: spacing.sm, padding: spacing.md, borderRadius: radius.sm, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surfaceSecondary },
}));
