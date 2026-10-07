import React, { useState } from "react";
import { View, ScrollView, Pressable, KeyboardAvoidingView, Platform } from "react-native";
import { useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Text, Button, Field, Notice } from "@/src/components/ui";
import { Logo } from "@/src/components/Logo";
import { HeroBanner } from "@/src/components/HeroBanner";
import { LegalFooter } from "@/src/components/LegalFooter";
import { Icon } from "@/src/components/Icon";
import { useAuth } from "@/src/auth";
import { ApiError } from "@/src/api";
import { makeStyles, useTheme, spacing, fonts } from "@/src/theme";

export default function Register() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const styles = useStyles();
  const { colors } = useTheme();
  const { signUp, signInGoogle } = useAuth();
  const [gLoading, setGLoading] = useState(false);
  const google = async () => {
    setErr(null);
    setGLoading(true);
    try {
      const r = await signInGoogle();
      if (r === "cancelled") setErr("Connexion Google annulée.");
    } catch {
      setErr("Connexion Google impossible. Vérifiez votre connexion.");
    } finally {
      setGLoading(false);
    }
  };
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [accepted, setAccepted] = useState(false);

  const submit = async () => {
    setErr(null);
    if (name.trim().length < 2) return setErr("Indiquez votre nom.");
    if (password.length < 6) return setErr("Mot de passe : 6 caractères minimum.");
    if (!accepted) return setErr("Acceptez les CGU, les CGV et la Politique de confidentialité.");
    setLoading(true);
    try {
      await signUp(email.trim(), password, name.trim());
    } catch (e) {
      setErr(e instanceof ApiError ? e.message : "Inscription impossible.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: colors.surface }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <ScrollView contentContainerStyle={[styles.scroll, { paddingTop: insets.top + spacing.lg, paddingBottom: insets.bottom + spacing.xl }]} keyboardShouldPersistTaps="handled">
        <Pressable testID="back" onPress={() => router.back()} hitSlop={12} style={{ marginBottom: spacing.lg }}>
          <Icon name="arrow-left" size={24} color={colors.onSurface} />
        </Pressable>
        <Logo size={56} />
        <View style={{ marginTop: spacing.md }}><HeroBanner /></View>
        <Text variant="h1" style={{ marginTop: spacing.lg }}>Créer un compte</Text>
        <Text variant="body" muted style={{ marginTop: 4 }}>Rejoignez la marketplace sécurisée du Bénin.</Text>

        <View style={{ gap: spacing.md, marginTop: spacing.xl }}>
          {err ? <Notice tone="error" icon="alert-circle-outline">{err}</Notice> : null}
          <Field label="Nom complet" testID="reg-name" value={name} onChangeText={setName} placeholder="Afi Dossou" />
          <Field label="E-mail" testID="reg-email" value={email} onChangeText={setEmail} placeholder="vous@exemple.bj" autoCapitalize="none" keyboardType="email-address" />
          <Field label="Mot de passe" testID="reg-password" value={password} onChangeText={setPassword} placeholder="6 caractères minimum" secureTextEntry />
          <Pressable testID="reg-accept" accessibilityRole="checkbox" accessibilityState={{ checked: accepted }} onPress={() => setAccepted(!accepted)} style={{ flexDirection: "row", gap: spacing.md, alignItems: "flex-start" }}>
            <Icon name={accepted ? "checkbox-marked" : "checkbox-blank-outline"} size={24} color={accepted ? colors.brandPrimary : colors.muted} />
            <Text variant="small" style={{ flex: 1 }}>
              J'accepte les{" "}
              <Text variant="small" color={colors.brandPrimary} onPress={() => router.push("/legal/cgu")}>CGU</Text>, les{" "}
              <Text variant="small" color={colors.brandPrimary} onPress={() => router.push("/legal/cgv")}>CGV</Text> et la{" "}
              <Text variant="small" color={colors.brandPrimary} onPress={() => router.push("/legal/confidentialite")}>Politique de confidentialité</Text>.
            </Text>
          </Pressable>
          <Button title="Créer mon compte" testID="reg-submit" onPress={submit} loading={loading} disabled={!accepted} full />
          <Button title="S'inscrire avec Google" kind="ghost" icon="google" onPress={google} loading={gLoading} full testID="reg-google" />
        </View>

        <Pressable testID="go-login" onPress={() => router.replace("/(auth)/login")} style={{ marginTop: spacing.xl, alignItems: "center" }}>
          <Text variant="small">Déjà inscrit ? <Text variant="small" color={colors.brandSecondary} style={{ fontFamily: fonts.textBold }}>Se connecter</Text></Text>
        </Pressable>
        <LegalFooter />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const useStyles = makeStyles(() => ({
  scroll: { paddingHorizontal: spacing.xl },
}));
