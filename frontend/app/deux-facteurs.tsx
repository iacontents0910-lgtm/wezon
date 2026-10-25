import React, { useState } from "react";
import { View, ScrollView, Pressable, Platform } from "react-native";
import { useRouter } from "expo-router";
import { useQuery } from "@tanstack/react-query";
import * as Clipboard from "expo-clipboard";
import QRCode from "react-native-qrcode-svg";
import { AppHeader } from "@/src/components/AppHeader";
import { Text, Button, Field, Notice, Pill, useToast } from "@/src/components/ui";
import { Icon } from "@/src/components/Icon";
import { api, saveToken } from "@/src/api";
import { useAuth } from "@/src/auth";
import { makeStyles, useTheme, spacing, radius, fonts } from "@/src/theme";

/** 2FA setup (mandatory for Super Admin) and management (recovery codes, disable, sessions). */
export default function DeuxFacteurs() {
  const styles = useStyles();
  const { colors } = useTheme();
  const router = useRouter();
  const toast = useToast();
  const { user, setUser, signOut } = useAuth();
  const st = useQuery({ queryKey: ["2fa-status"], queryFn: () => api.get("/auth/2fa/status") });
  const [setup, setSetup] = useState<{ otpauth_uri: string; secret: string } | null>(null);
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [codes, setCodes] = useState<string[] | null>(null);
  const [mode, setMode] = useState<"" | "disable" | "regen">("");
  const [busy, setBusy] = useState(false);
  const forced = !!user?.mfa_setup_required;
  const enabled = st.data?.enabled;

  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    try { await fn(); } catch (e: any) { toast(e.message || "Opération impossible"); } finally { setBusy(false); }
  };
  const start = () => run(async () => { setSetup(await api.post("/auth/2fa/setup")); setCode(""); });
  const confirm = () => run(async () => {
    const r: any = await api.post("/auth/2fa/confirm", { code: code.trim() });
    await saveToken(r.token);
    setCodes(r.recovery_codes);
    setSetup(null);
    setCode("");
    st.refetch();
  });
  const finish = async () => {
    const me: any = await api.get("/auth/me");
    setUser(me.user);
    setCodes(null);
    if (forced) router.replace("/admin");
  };
  const disable = () => run(async () => {
    const r: any = await api.post("/auth/2fa/disable", { password, code: code.trim() });
    await saveToken(r.token);
    setMode(""); setCode(""); setPassword("");
    toast("Double authentification désactivée");
    st.refetch();
  });
  const regen = () => run(async () => {
    const r: any = await api.post("/auth/2fa/recovery-codes", { code: code.trim() });
    setCodes(r.recovery_codes); setMode(""); setCode("");
    st.refetch();
  });
  const revokeAll = () => run(async () => {
    const r: any = await api.post("/auth/sessions/revoke-all");
    await saveToken(r.token);
    toast("Toutes vos autres sessions ont été déconnectées");
  });
  const copyCodes = async () => { await Clipboard.setStringAsync((codes || []).join("\n")); toast("Codes copiés"); };

  return (
    <View style={{ flex: 1, backgroundColor: colors.surface }}>
      <AppHeader title="Double authentification" back={!forced} />
      <ScrollView contentContainerStyle={{ padding: spacing.lg, gap: spacing.md }} keyboardShouldPersistTaps="handled">
        {forced ? <Notice tone="warning" icon="shield-alert-outline">La double authentification est obligatoire pour le compte Super Admin. Configurez-la pour accéder à l'administration.</Notice> : null}

        {codes ? (
          <View style={styles.card} testID="recovery-codes">
            <Text variant="h3">Vos codes de récupération</Text>
            <Text variant="small" muted>Conservez-les hors de votre téléphone (papier, coffre-fort). Chaque code permet une seule connexion si vous perdez votre téléphone. Ils ne seront plus jamais affichés.</Text>
            <View style={styles.codes}>
              {codes.map((c) => <Text key={c} style={styles.code} selectable>{c}</Text>)}
            </View>
            <Button title="Copier les codes" kind="ghost" icon="content-copy" onPress={copyCodes} full />
            <Button title="J'ai conservé mes codes" onPress={finish} full testID="codes-done" />
          </View>
        ) : setup ? (
          <View style={styles.card}>
            <Text variant="h3">1. Scannez ce QR code</Text>
            <Text variant="small" muted>Avec Google Authenticator ou Microsoft Authenticator : « Ajouter un compte » → « Scanner un QR code ».</Text>
            <View style={styles.qr} testID="totp-qr"><QRCode value={setup.otpauth_uri} size={200} backgroundColor="#FFFFFF" color="#0A3D38" /></View>
            <Text variant="caption" muted>Ou saisissez cette clé manuellement :</Text>
            <Pressable onPress={async () => { await Clipboard.setStringAsync(setup.secret); toast("Clé copiée"); }} style={styles.secret} testID="totp-secret">
              <Text variant="small" style={{ flex: 1, fontFamily: Platform.select({ ios: "Menlo", default: "monospace" }) }} selectable>{setup.secret.match(/.{1,4}/g)?.join(" ")}</Text>
              <Icon name="content-copy" size={18} color={colors.brandPrimary} />
            </Pressable>
            <Text variant="h3" style={{ marginTop: spacing.sm }}>2. Saisissez le code affiché</Text>
            <Field label="Code à 6 chiffres" value={code} onChangeText={setCode} keyboardType="number-pad" maxLength={6} placeholder="123456" testID="totp-confirm-code" />
            <Button title="Activer la double authentification" onPress={confirm} loading={busy} disabled={code.trim().length !== 6} full testID="totp-confirm" />
          </View>
        ) : (
          <View style={styles.card}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
              <Icon name="shield-key-outline" size={24} color={colors.brandPrimary} />
              <Text variant="h3" style={{ flex: 1 }}>Statut</Text>
              <Pill label={enabled ? "Activée" : "Désactivée"} tone={enabled ? "verified" : "muted"} />
            </View>
            {enabled ? (
              <Text variant="small" muted>Codes de récupération restants : {st.data?.recovery_remaining ?? "—"}</Text>
            ) : (
              <>
                <Text variant="small" muted>Protégez votre compte : à chaque connexion, un code temporaire généré par votre téléphone sera demandé en plus du mot de passe.</Text>
                <Button title="Configurer la double authentification" onPress={start} loading={busy} full testID="totp-start" />
              </>
            )}
          </View>
        )}

        {enabled && !codes ? (
          <View style={styles.card}>
            <Text variant="h3">Gérer</Text>
            {mode ? (
              <>
                {mode === "disable" ? <Field label="Mot de passe" value={password} onChangeText={setPassword} secureTextEntry testID="disable-password" /> : null}
                <Field label="Code actuel de l'application" value={code} onChangeText={setCode} keyboardType="number-pad" maxLength={6} testID="manage-code" />
                <Button title={mode === "disable" ? "Désactiver" : "Générer de nouveaux codes"} onPress={mode === "disable" ? disable : regen} loading={busy} disabled={code.trim().length !== 6} full testID="manage-submit" />
                <Button title="Annuler" kind="ghost" onPress={() => { setMode(""); setCode(""); }} full />
              </>
            ) : (
              <>
                <Button title="Nouveaux codes de récupération" kind="ghost" icon="key-change" onPress={() => setMode("regen")} full testID="regen-open" />
                {st.data?.required ? (
                  <Text variant="caption" muted>Obligatoire pour le Super Admin : elle ne peut pas être désactivée.</Text>
                ) : (
                  <Button title="Désactiver la double authentification" kind="ghost" icon="shield-off-outline" onPress={() => setMode("disable")} full testID="disable-open" />
                )}
                <Button title="Déconnecter mes autres sessions" kind="ghost" icon="logout-variant" onPress={revokeAll} loading={busy} full testID="revoke-sessions" />
              </>
            )}
          </View>
        ) : null}

        {forced && !codes ? <Button title="Se déconnecter" kind="ghost" onPress={signOut} full /> : null}
        <Text variant="caption" muted style={{ textAlign: "center" }}>
          Téléphone perdu et plus aucun code de récupération ? Le Super Admin dispose d'une procédure de réinitialisation contrôlée par l'exploitant (DIGI MULTI SERVICES), qui renvoie un lien d'activation à l'adresse officielle. <Text variant="caption" style={{ fontFamily: fonts.textBold }}>Aucun compte de secours n'existe.</Text>
        </Text>
      </ScrollView>
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  card: { gap: spacing.md, padding: spacing.lg, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surfaceSecondary },
  qr: { alignSelf: "center", padding: spacing.md, backgroundColor: "#FFFFFF", borderRadius: radius.md },
  secret: { flexDirection: "row", alignItems: "center", gap: spacing.sm, padding: spacing.md, minHeight: 48, borderRadius: radius.sm, backgroundColor: colors.surfaceTertiary },
  codes: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
  code: { width: "47%", textAlign: "center", paddingVertical: 8, borderRadius: radius.sm, backgroundColor: colors.surfaceTertiary, color: colors.onSurface, fontFamily: Platform.select({ ios: "Menlo", default: "monospace" }), fontSize: 14 },
}));
