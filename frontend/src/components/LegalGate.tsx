import React, { useState } from "react";
import { View, Modal, ScrollView, Pressable, ActivityIndicator } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Text, Button, useToast } from "@/src/components/ui";
import { Icon } from "@/src/components/Icon";
import { LegalDocument } from "@/src/components/LegalDocument";
import { Logo } from "@/src/components/Logo";
import { useAuth } from "@/src/auth";
import { api } from "@/src/api";
import { makeStyles, useTheme, spacing, radius } from "@/src/theme";

function DocReader({ slug }: { slug: string }) {
  const q = useQuery({ queryKey: ["legal", slug], queryFn: () => api.get(`/legal/${slug}`) });
  return q.data ? <LegalDocument doc={q.data} embedded /> : <ActivityIndicator />;
}

/** Shown when the logged-in user has not accepted the current major version of CGU / CGV / privacy policy
 * (Google & phone sign-ups, or after a major update). */
export function LegalGate() {
  const { user, signOut } = useAuth();
  const styles = useStyles();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const qc = useQueryClient();
  const [reading, setReading] = useState<string | null>(null);
  const [checked, setChecked] = useState(false);
  const [busy, setBusy] = useState(false);
  const q = useQuery({ queryKey: ["legal-status", user?.user_id], queryFn: () => api.get("/me/legal-status"), enabled: !!user });
  const pending = q.data?.pending || [];
  if (!user || !pending.length) return null;

  const accept = async () => {
    setBusy(true);
    try {
      await api.post("/me/legal-accept", { slugs: pending.map((p: any) => p.slug) });
      await qc.invalidateQueries({ queryKey: ["legal-status"] });
    } catch (e: any) { toast(e.message || "Impossible d'enregistrer votre acceptation"); }
    finally { setBusy(false); }
  };

  return (
    <Modal visible animationType="slide" onRequestClose={() => {}}>
      <View style={{ flex: 1, backgroundColor: colors.surface, paddingTop: insets.top }}>
        <ScrollView contentContainerStyle={{ padding: spacing.lg, gap: spacing.md }}>
          <Logo size={56} />
          <Text variant="h2">Conditions à accepter</Text>
          <Text variant="small" muted>Pour continuer à utiliser KWABO, veuillez prendre connaissance et accepter les documents suivants.</Text>
          {pending.map((p: any) => (
            <View key={p.slug} style={styles.doc}>
              <Pressable testID={`gate-read-${p.slug}`} onPress={() => setReading(reading === p.slug ? null : p.slug)} style={styles.docHead}>
                <Icon name="file-document-outline" size={20} color={colors.brandPrimary} />
                <Text variant="label" style={{ flex: 1 }}>{p.title} (v{p.version})</Text>
                <Text variant="small" color={colors.brandPrimary}>{reading === p.slug ? "Fermer" : "Lire"}</Text>
              </Pressable>
              {reading === p.slug ? <View style={{ padding: spacing.md }}><DocReader slug={p.slug} /></View> : null}
            </View>
          ))}
          <Pressable testID="gate-check" accessibilityRole="checkbox" accessibilityState={{ checked }} onPress={() => setChecked(!checked)} style={styles.check}>
            <Icon name={checked ? "checkbox-marked" : "checkbox-blank-outline"} size={24} color={checked ? colors.brandPrimary : colors.muted} />
            <Text variant="small" style={{ flex: 1 }}>J'accepte les CGU, les CGV et la Politique de confidentialité de KWABO.</Text>
          </Pressable>
          <Button title="Accepter et continuer" onPress={accept} disabled={!checked} loading={busy} full testID="gate-accept" />
          <Button title="Se déconnecter" kind="ghost" onPress={() => { signOut(); qc.clear(); }} full testID="gate-logout" />
        </ScrollView>
      </View>
    </Modal>
  );
}

const useStyles = makeStyles((colors) => ({
  doc: { borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surfaceSecondary, overflow: "hidden" },
  docHead: { flexDirection: "row", alignItems: "center", gap: spacing.sm, padding: spacing.md, minHeight: 48 },
  check: { flexDirection: "row", alignItems: "center", gap: spacing.md, paddingVertical: spacing.sm },
}));
