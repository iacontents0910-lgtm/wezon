import React, { useState } from "react";
import { View, ScrollView, ActivityIndicator, KeyboardAvoidingView, Platform } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useQuery } from "@tanstack/react-query";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Text, Button, Field, Notice, Pill } from "@/src/components/ui";
import { Logo } from "@/src/components/Logo";
import { api, ApiError } from "@/src/api";
import { useAuth } from "@/src/auth";
import { makeStyles, useTheme, spacing, radius } from "@/src/theme";

/** Public page opened from the e-mailed link: staff invitation or Super Admin activation. */
export default function Invitation() {
  const { token } = useLocalSearchParams<{ token: string }>();
  const insets = useSafeAreaInsets();
  const styles = useStyles();
  const { colors } = useTheme();
  const router = useRouter();
  const { applySession, user, signOut } = useAuth();
  const q = useQuery({ queryKey: ["invitation", token], queryFn: () => api.get(`/access/invitation?token=${encodeURIComponent(token || "")}`), enabled: !!token, retry: false });
  const inv: any = q.data;
  const [name, setName] = useState("");
  const [pw, setPw] = useState("");
  const [pw2, setPw2] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const existing = inv?.existing_account;
  const pwOk = existing ? pw.length > 0 : pw.length >= 10 && /\d/.test(pw) && /[a-zA-Z]/.test(pw) && pw === pw2;

  const submit = async () => {
    setErr(null);
    setBusy(true);
    try {
      if (user) await signOut();
      const r: any = await api.post("/access/invitation/accept", { token, name: name.trim(), password: pw });
      setDone(true);
      await applySession(r);
      if (!r.mfa_required && !r.mfa_setup_required) setTimeout(() => router.replace("/admin"), 1200);
    } catch (e) {
      setErr(e instanceof ApiError ? e.message : "Création impossible.");
      q.refetch();
    } finally {
      setBusy(false);
    }
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: colors.surface }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <ScrollView contentContainerStyle={{ padding: spacing.xl, paddingTop: insets.top + spacing.xl, paddingBottom: insets.bottom + spacing.xl, gap: spacing.md }} keyboardShouldPersistTaps="handled">
        <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}><Logo size={44} /><Text variant="h2">KWABO</Text></View>
        {q.isLoading ? <ActivityIndicator color={colors.brandPrimary} /> : null}
        {!token || q.isError ? (
          <Notice tone="error" icon="link-variant-off">{(q.error as any)?.message || "Lien d'invitation invalide."}</Notice>
        ) : null}
        {inv && inv.status !== "PENDING" && !done ? (
          <Notice tone="warning" icon="timer-sand-complete">{inv.message}</Notice>
        ) : null}
        {done ? <Notice tone="success" icon="check-circle-outline">Compte créé avec succès. {inv?.role === "super_admin" ? "Configurez maintenant la double authentification." : "Redirection vers l'espace admin…"}</Notice> : null}
        {inv && inv.status === "PENDING" && !done ? (
          <>
            <Text variant="h1">{inv.kind === "activation" ? "Activer le compte Super Admin" : "Rejoindre l'équipe KWABO"}</Text>
            <View style={styles.card}>
              <Text variant="caption" muted>Adresse e-mail invitée</Text>
              <Text variant="label" testID="inv-email">{inv.email}</Text>
              <Text variant="caption" muted style={{ marginTop: spacing.sm }}>Rôle attribué</Text>
              <View style={{ flexDirection: "row" }}><Pill label={inv.role_label} tone="accent" icon="shield-account-outline" /></View>
              <Text variant="caption" muted style={{ marginTop: spacing.sm }}>Lien valable jusqu'au {new Date(inv.expires_at).toLocaleString("fr-FR", { day: "2-digit", month: "long", hour: "2-digit", minute: "2-digit" })}</Text>
            </View>
            {err ? <Notice tone="error" icon="alert-circle-outline">{err}</Notice> : null}
            {existing ? (
              <Notice tone="info" icon="account-check-outline">Un compte KWABO existe déjà avec cette adresse : confirmez avec son mot de passe actuel pour y ajouter ce rôle.</Notice>
            ) : (
              <Field label="Nom et prénom" value={name} onChangeText={setName} placeholder="Ex. Aïcha Dossou" testID="inv-name" />
            )}
            <Field label={existing ? "Mot de passe actuel" : "Mot de passe"} value={pw} onChangeText={setPw} secureTextEntry placeholder="10 caractères min., lettres et chiffres" testID="inv-password" />
            {!existing ? <Field label="Confirmation du mot de passe" value={pw2} onChangeText={setPw2} secureTextEntry testID="inv-password2" error={pw2 && pw !== pw2 ? "Les mots de passe ne correspondent pas." : undefined} /> : null}
            <Button title="Créer mon compte" onPress={submit} loading={busy} disabled={!pwOk || (!existing && !name.trim())} full testID="inv-submit" />
          </>
        ) : null}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const useStyles = makeStyles((colors) => ({
  card: { gap: 2, padding: spacing.lg, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surfaceSecondary },
}));
