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
import { makeStyles, useTheme, spacing, radius, fonts } from "@/src/theme";

export default function Login() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const styles = useStyles();
  const { colors } = useTheme();
  const { signInEmail, signInGoogle } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [gLoading, setGLoading] = useState(false);

  const submit = async () => {
    setErr(null);
    setLoading(true);
    try {
      await signInEmail(email.trim(), password);
    } catch (e) {
      setErr(e instanceof ApiError ? e.message : "Connexion impossible.");
    } finally {
      setLoading(false);
    }
  };

  const google = async () => {
    setErr(null);
    setGLoading(true);
    try {
      const r = await signInGoogle();
      if (r === "cancelled") setErr("Connexion Google annulée. Réessayez quand vous voulez.");
    } catch (e) {
      setErr(e instanceof ApiError && e.status === 401 ? "Session Google expirée. Réessayez." : "Connexion Google impossible. Vérifiez votre connexion.");
    } finally {
      setGLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: colors.surface }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <ScrollView contentContainerStyle={[styles.scroll, { paddingTop: insets.top + spacing.xl, paddingBottom: insets.bottom + spacing.xl }]} keyboardShouldPersistTaps="handled">
        <View style={styles.hero}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm, marginBottom: spacing.md }}>
            <Logo size={52} />
            <Text variant="h2">KWABO</Text>
          </View>
          <HeroBanner />
          <Text variant="h1" style={{ marginTop: spacing.lg }}>Achetez et vendez{"\n"}en toute confiance</Text>
          <Text variant="body" muted style={{ marginTop: spacing.sm }}>
            Payez par Mobile Money. L'argent n'est versé au vendeur qu'une fois l'article entre vos mains.
          </Text>
        </View>

        <View style={styles.badges}>
          <View style={styles.badge}><Icon name="shield-check" size={18} color={colors.brandPrimary} /><Text variant="caption">Paiement protégé</Text></View>
          <View style={styles.badge}><Icon name="clipboard-check-outline" size={18} color={colors.brandPrimary} /><Text variant="caption">Annonces modérées</Text></View>
          <View style={styles.badge}><Icon name="scale-balance" size={18} color={colors.brandPrimary} /><Text variant="caption">Recours en cas de litige</Text></View>
        </View>

        <View style={{ gap: spacing.md, marginTop: spacing.xl }}>
          {err ? <Notice tone="error" icon="alert-circle-outline">{err}</Notice> : null}
          <Field label="E-mail" testID="login-email" value={email} onChangeText={setEmail} placeholder="vous@exemple.bj" autoCapitalize="none" keyboardType="email-address" />
          <Field label="Mot de passe" testID="login-password" value={password} onChangeText={setPassword} placeholder="••••••••" secureTextEntry />
          <Button title="Se connecter" testID="login-submit" onPress={submit} loading={loading} full />
        </View>

        <View style={styles.sep}><View style={styles.line} /><Text variant="caption" muted>ou</Text><View style={styles.line} /></View>

        <Button title="Continuer avec Google" kind="ghost" icon="google" onPress={google} loading={gLoading} full testID="login-google" />
        <Button title="Continuer avec un numéro" kind="ghost" icon="phone-outline" onPress={() => router.push("/(auth)/phone")} full testID="login-phone" style={{ marginTop: spacing.sm }} />

        <Pressable testID="go-register" onPress={() => router.push("/(auth)/register")} style={{ marginTop: spacing.xl, alignItems: "center" }}>
          <Text variant="small">Pas encore de compte ? <Text variant="small" color={colors.brandSecondary} style={{ fontFamily: fonts.textBold }}>Créer un compte</Text></Text>
        </Pressable>

        <View style={styles.demo}>
          <Text variant="caption" muted style={{ textAlign: "center" }}>
            Démo — compte test : admin@kwabo.bj / admin1234 (Admin) · afi@kwabo.bj / kwabo1234
          </Text>
        </View>
        <LegalFooter />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const useStyles = makeStyles((colors) => ({
  scroll: { paddingHorizontal: spacing.xl },
  hero: { marginBottom: spacing.lg },
  badges: { flexDirection: "row", gap: spacing.sm, flexWrap: "wrap" },
  badge: { flexDirection: "row", alignItems: "center", gap: 6, backgroundColor: colors.brandTertiary, paddingHorizontal: spacing.md, paddingVertical: spacing.sm, borderRadius: radius.pill },
  sep: { flexDirection: "row", alignItems: "center", gap: spacing.md, marginVertical: spacing.lg },
  line: { flex: 1, height: 1, backgroundColor: colors.border },
  demo: { marginTop: spacing.xl, backgroundColor: colors.surfaceTertiary, padding: spacing.md, borderRadius: radius.sm },
}));
