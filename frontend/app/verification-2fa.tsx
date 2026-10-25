import React, { useState } from "react";
import { View, ScrollView, Pressable, KeyboardAvoidingView, Platform } from "react-native";
import { useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Text, Button, Field, Notice } from "@/src/components/ui";
import { Icon } from "@/src/components/Icon";
import { useAuth } from "@/src/auth";
import { ApiError } from "@/src/api";
import { useTheme, spacing, fonts } from "@/src/theme";

/** Second step of login when the account has 2FA enabled. */
export default function Verification2FA() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { colors } = useTheme();
  const { mfaChallenge, completeMfa } = useAuth();
  const [code, setCode] = useState("");
  const [recovery, setRecovery] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    setErr(null);
    setBusy(true);
    try {
      await completeMfa(code.trim());
    } catch (e) {
      setErr(e instanceof ApiError ? e.message : "Vérification impossible.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: colors.surface }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <ScrollView contentContainerStyle={{ padding: spacing.xl, paddingTop: insets.top + spacing.xl, gap: spacing.md }} keyboardShouldPersistTaps="handled">
        <Pressable onPress={() => router.replace("/(auth)/login")} hitSlop={10} style={{ alignSelf: "flex-start", minHeight: 44, justifyContent: "center" }} testID="mfa-back">
          <Icon name="arrow-left" size={24} color={colors.onSurface} />
        </Pressable>
        <View style={{ width: 64, height: 64, borderRadius: 32, backgroundColor: colors.brandTertiary, alignItems: "center", justifyContent: "center" }}>
          <Icon name="shield-key-outline" size={32} color={colors.brandPrimary} />
        </View>
        <Text variant="h1">Double authentification</Text>
        {!mfaChallenge ? (
          <Notice tone="warning" icon="timer-sand">Étape expirée. Reconnectez-vous avec votre e-mail et votre mot de passe.</Notice>
        ) : (
          <>
            <Text variant="body" muted>
              {recovery ? "Saisissez l'un de vos codes de récupération (format XXXXXX-XXXXXX). Chaque code ne fonctionne qu'une fois." : "Ouvrez Google Authenticator ou Microsoft Authenticator et saisissez le code à 6 chiffres affiché pour KWABO."}
            </Text>
            {err ? <Notice tone="error" icon="alert-circle-outline">{err}</Notice> : null}
            <Field
              label={recovery ? "Code de récupération" : "Code à 6 chiffres"}
              value={code}
              onChangeText={setCode}
              keyboardType={recovery ? "default" : "number-pad"}
              autoCapitalize="characters"
              maxLength={recovery ? 13 : 6}
              placeholder={recovery ? "A1B2C3-D4E5F6" : "123456"}
              testID="mfa-code"
              autoFocus
            />
            <Button title="Vérifier" onPress={submit} loading={busy} disabled={recovery ? code.trim().length < 13 : code.trim().length !== 6} full testID="mfa-submit" />
            <Pressable onPress={() => { setRecovery(!recovery); setCode(""); setErr(null); }} style={{ alignItems: "center", minHeight: 44, justifyContent: "center" }} testID="mfa-toggle-recovery">
              <Text variant="small" color={colors.brandSecondary} style={{ fontFamily: fonts.textBold }}>
                {recovery ? "Utiliser le code de l'application" : "Téléphone perdu ? Utiliser un code de récupération"}
              </Text>
            </Pressable>
          </>
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
