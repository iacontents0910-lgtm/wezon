import React, { useState } from "react";
import { View, ScrollView, Pressable, KeyboardAvoidingView, Platform } from "react-native";
import { useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Text, Button, Field, Notice } from "@/src/components/ui";
import { Icon } from "@/src/components/Icon";
import { useAuth } from "@/src/auth";
import { ApiError } from "@/src/api";
import { makeStyles, useTheme, spacing } from "@/src/theme";

export default function Phone() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const styles = useStyles();
  const { colors } = useTheme();
  const { requestPhone, verifyPhone } = useAuth();
  const [phone, setPhone] = useState("");
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [step, setStep] = useState<"phone" | "code">("phone");
  const [devCode, setDevCode] = useState<string | undefined>();
  const [err, setErr] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const sendCode = async () => {
    setErr(null);
    if (phone.replace(/\D/g, "").length < 8) return setErr("Numéro invalide.");
    setLoading(true);
    try {
      const dc = await requestPhone(phone.trim());
      setDevCode(dc);
      setStep("code");
    } catch (e) {
      setErr(e instanceof ApiError ? e.message : "Envoi impossible.");
    } finally {
      setLoading(false);
    }
  };

  const verify = async () => {
    setErr(null);
    setLoading(true);
    try {
      await verifyPhone(phone.trim(), code.trim(), name.trim() || undefined);
    } catch (e) {
      setErr(e instanceof ApiError ? e.message : "Code incorrect.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: colors.surface }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <ScrollView contentContainerStyle={[styles.scroll, { paddingTop: insets.top + spacing.lg, paddingBottom: insets.bottom + spacing.xl }]} keyboardShouldPersistTaps="handled">
        <Pressable testID="back" onPress={() => (step === "code" ? setStep("phone") : router.back())} hitSlop={12} style={{ marginBottom: spacing.lg }}>
          <Icon name="arrow-left" size={24} color={colors.onSurface} />
        </Pressable>
        <View style={styles.iconWrap}><Icon name="cellphone-message" size={30} color={colors.brandPrimary} /></View>
        <Text variant="h1" style={{ marginTop: spacing.lg }}>{step === "phone" ? "Votre numéro" : "Code de vérification"}</Text>
        <Text variant="body" muted style={{ marginTop: 4 }}>
          {step === "phone" ? "Nous vous enverrons un code de vérification." : `Entrez le code envoyé au ${phone}.`}
        </Text>

        <View style={{ gap: spacing.md, marginTop: spacing.xl }}>
          {err ? <Notice tone="error" icon="alert-circle-outline">{err}</Notice> : null}
          {step === "phone" ? (
            <>
              <Field label="Nom (facultatif)" testID="phone-name" value={name} onChangeText={setName} placeholder="Votre nom" />
              <Field label="Numéro de téléphone" testID="phone-input" value={phone} onChangeText={setPhone} placeholder="+229 01 23 45 67 89" keyboardType="phone-pad" />
              <Button title="Recevoir le code" testID="phone-send" onPress={sendCode} loading={loading} full />
            </>
          ) : (
            <>
              {devCode ? <Notice tone="info" icon="information-outline">Mode démo : votre code est {devCode}</Notice> : null}
              <Field label="Code à 6 chiffres" testID="phone-code" value={code} onChangeText={setCode} placeholder="000000" keyboardType="number-pad" maxLength={6} />
              <Button title="Vérifier et continuer" testID="phone-verify" onPress={verify} loading={loading} full />
              <Pressable testID="resend" onPress={sendCode}><Text variant="small" color={colors.brandSecondary} style={{ textAlign: "center" }}>Renvoyer le code</Text></Pressable>
            </>
          )}
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const useStyles = makeStyles((colors) => ({
  scroll: { paddingHorizontal: spacing.xl },
  iconWrap: { width: 60, height: 60, borderRadius: 30, backgroundColor: colors.brandTertiary, alignItems: "center", justifyContent: "center" },
}));
