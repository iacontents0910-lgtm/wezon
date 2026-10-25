import React, { useState } from "react";
import { View, ScrollView, Pressable, Modal } from "react-native";
import { useRouter } from "expo-router";
import { Image } from "expo-image";
import { useQueryClient, useQuery } from "@tanstack/react-query";
import { AppHeader, useBottomPad } from "@/src/components/AppHeader";
import { Text, Button, Field, Pill, useToast } from "@/src/components/ui";
import { Icon } from "@/src/components/Icon";
import { useAuth } from "@/src/auth";
import { api, fileUrl } from "@/src/api";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { makeStyles, useTheme, spacing, radius, fonts, useThemePref, setThemePref, ThemePref } from "@/src/theme";

const TRUST_STEPS = [
  [1, "Téléphone vérifié", "Acheter, discuter, faire des offres"],
  [2, "Profil complet", "Publier jusqu'à 3 annonces"],
  [3, "Identité vérifiée", "Annonces illimitées, badge, recevoir vos paiements"],
  [4, "Vendeur fiable", "5 ventes sans litige et note de 4,5+"],
] as const;

export default function Compte() {
  const router = useRouter();
  const styles = useStyles();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const bottomPad = useBottomPad();
  const { user, signOut, setUser } = useAuth();
  const qc = useQueryClient();
  const toast = useToast();
  const meta = useQuery({ queryKey: ["meta"], queryFn: () => api.get("/meta") });
  const pref = useThemePref();

  const [editOpen, setEditOpen] = useState(false);
  const [name, setName] = useState(user?.name || "");
  const [city, setCity] = useState(user?.city || "");
  const [busy, setBusy] = useState(false);

  if (!user) return null;
  const level = user.trust_level;

  const saveProfile = async () => {
    setBusy(true);
    try {
      const r = await api.patch<{ user: any }>("/me", { name, city });
      setUser(r.user);
      setEditOpen(false);
      toast("Profil mis à jour");
    } finally {
      setBusy(false);
    }
  };

  const doKyc = async () => {
    setBusy(true);
    try {
      const r = await api.post<{ user: any }>("/me/kyc");
      setUser(r.user);
      toast("Identité vérifiée (simulation)");
    } finally {
      setBusy(false);
    }
  };

  const menu = [
    { icon: "shopping-outline", label: "Mes achats", route: "/achats" },
    { icon: "store-outline", label: "Mes ventes & versements", route: "/ventes" },
    { icon: "tag-outline", label: "Mes annonces", route: "/mes-annonces" },
    { icon: "heart-outline", label: "Mes favoris", route: "/favoris" },
    { icon: "bell-outline", label: "Notifications", route: "/notifications" },
    { icon: "scale-balance", label: "Informations légales et confidentialité", route: "/legal" },
  ];
  if (["admin", "super_admin", "moderator", "finance"].includes(user.role)) {
    menu.push({ icon: "view-dashboard-outline", label: "Espace admin", route: "/admin" });
    menu.push({ icon: "shield-key-outline", label: "Sécurité · Double authentification", route: "/deux-facteurs" });
  }

  return (
    <View style={{ flex: 1, backgroundColor: colors.surface }}>
      <AppHeader title="Mon compte" />
      <ScrollView contentContainerStyle={{ padding: spacing.lg, paddingBottom: bottomPad }} showsVerticalScrollIndicator={false}>
        {/* Profile */}
        <View style={styles.profile}>
          <View style={styles.avatar}>
            {user.avatar ? <Image source={{ uri: fileUrl(user.avatar) }} style={{ width: "100%", height: "100%" }} /> : <Text variant="h1" color={colors.onBrandPrimary}>{user.name?.[0]?.toUpperCase()}</Text>}
          </View>
          <View style={{ flex: 1 }}>
            <Text variant="h2">{user.name}</Text>
            <Text variant="small" muted>{user.email || user.phone}</Text>
            <View style={{ flexDirection: "row", gap: 6, marginTop: 6, flexWrap: "wrap" }}>
              <Pill label={user.trust_label} tone="verified" icon="shield-check" />
            </View>
          </View>
          <Pressable testID="edit-profile" onPress={() => { setName(user.name); setCity(user.city || ""); setEditOpen(true); }} hitSlop={10}>
            <Icon name="pencil-outline" size={22} color={colors.muted} />
          </Pressable>
        </View>

        {/* Trust meter */}
        <View style={styles.card}>
          <Text variant="h3" style={{ marginBottom: spacing.md }}>Votre niveau de confiance</Text>
          {TRUST_STEPS.map(([n, t, d]) => {
            const done = level >= n;
            return (
              <View key={n} style={styles.tstep}>
                <View style={[styles.tdot, { backgroundColor: done ? colors.brandPrimary : colors.surfaceTertiary, borderColor: done ? colors.brandPrimary : colors.border }]}>
                  {done ? <Icon name="check" size={13} color={colors.onBrandPrimary} /> : <Text variant="caption" muted>{n}</Text>}
                </View>
                <View style={{ flex: 1 }}>
                  <Text variant="label" color={done ? colors.onSurface : colors.muted}>{t}</Text>
                  <Text variant="caption" muted>{d}</Text>
                </View>
              </View>
            );
          })}
          {!user.profile_complete ? (
            <Button title="Compléter mon profil" kind="secondary" onPress={() => { setName(user.name); setCity(user.city || ""); setEditOpen(true); }} style={{ marginTop: spacing.md }} testID="complete-profile" />
          ) : !user.identity_verified ? (
            <Button title="Vérifier mon identité (simulation)" kind="secondary" onPress={doKyc} loading={busy} style={{ marginTop: spacing.md }} testID="kyc-btn" />
          ) : null}
        </View>

        {/* Stats */}
        <View style={styles.stats}>
          <Stat label="Ventes" value={user.completed_sales} />
          <Stat label="Note" value={user.rating_average ? `${user.rating_average}/5` : "—"} />
          <Stat label="Abonnés" value={user.followers} />
        </View>

        {/* Theme */}
        <View style={styles.card}>
          <Text variant="h3" style={{ marginBottom: spacing.md }}>Apparence</Text>
          <View style={{ flexDirection: "row", gap: spacing.sm }}>
            {([["light", "☀️ Clair"], ["dark", "🌙 Sombre"], ["system", "⚙️ Auto"]] as [ThemePref, string][]).map(([k, label]) => (
              <Pressable key={k} testID={`theme-${k}`} onPress={() => setThemePref(k)} style={[styles.themeOpt, pref === k && { backgroundColor: colors.brandPrimary, borderColor: colors.brandPrimary }]}>
                <Text variant="small" color={pref === k ? colors.onBrandPrimary : colors.onSurface} style={{ fontFamily: pref === k ? fonts.textBold : fonts.text }}>{label}</Text>
              </Pressable>
            ))}
          </View>
        </View>

        {/* Menu */}
        <View style={[styles.card, { padding: 0, overflow: "hidden" }]}>
          {menu.map((m, i) => (
            <Pressable key={m.route} testID={`menu-${m.route}`} onPress={() => router.push(m.route as any)} style={[styles.menuRow, i < menu.length - 1 && { borderBottomWidth: 1, borderBottomColor: colors.divider }]}>
              <View style={styles.menuIcon}><Icon name={m.icon} size={20} color={colors.brandPrimary} /></View>
              <Text variant="label" style={{ flex: 1 }}>{m.label}</Text>
              <Icon name="chevron-right" size={22} color={colors.muted} />
            </Pressable>
          ))}
        </View>

        <Button title="Se déconnecter" kind="ghost" icon="logout" onPress={() => { signOut(); qc.clear(); }} style={{ marginTop: spacing.lg }} testID="logout" />
      </ScrollView>

      {/* Edit modal */}
      <Modal visible={editOpen} transparent animationType="slide" onRequestClose={() => setEditOpen(false)}>
        <Pressable style={styles.backdrop} onPress={() => setEditOpen(false)} />
        <View style={[styles.sheet, { paddingBottom: insets.bottom + spacing.lg }]}>
          <View style={styles.handle} />
          <Text variant="h2" style={{ marginBottom: spacing.lg }}>Modifier mon profil</Text>
          <View style={{ gap: spacing.md }}>
            <Field label="Nom complet" value={name} onChangeText={setName} testID="edit-name" />
            <Text variant="label">Ville</Text>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
              {(meta.data?.cities || []).map((c: string) => (
                <Pressable key={c} onPress={() => setCity(c)} style={{ paddingHorizontal: spacing.md, paddingVertical: 8, borderRadius: radius.pill, backgroundColor: city === c ? colors.brandPrimary : colors.surfaceTertiary }}>
                  <Text variant="small" color={city === c ? colors.onBrandPrimary : colors.onSurfaceTertiary}>{c}</Text>
                </Pressable>
              ))}
            </View>
            <Button title="Enregistrer" onPress={saveProfile} loading={busy} full testID="save-profile" style={{ marginTop: spacing.md }} />
          </View>
        </View>
      </Modal>
    </View>
  );
}

function Stat({ label, value }: { label: string; value: any }) {
  const styles = useStyles();
  return (
    <View style={styles.stat}>
      <Text variant="h2">{value}</Text>
      <Text variant="caption" muted>{label}</Text>
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  profile: { flexDirection: "row", alignItems: "center", gap: spacing.md, marginBottom: spacing.lg },
  avatar: { width: 64, height: 64, borderRadius: 32, backgroundColor: colors.brandPrimary, alignItems: "center", justifyContent: "center", overflow: "hidden" },
  card: { backgroundColor: colors.surfaceSecondary, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, padding: spacing.lg, marginBottom: spacing.lg },
  tstep: { flexDirection: "row", alignItems: "center", gap: spacing.md, paddingVertical: 6 },
  tdot: { width: 26, height: 26, borderRadius: 13, borderWidth: 1, alignItems: "center", justifyContent: "center" },
  stats: { flexDirection: "row", gap: spacing.md, marginBottom: spacing.lg },
  stat: { flex: 1, backgroundColor: colors.surfaceSecondary, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, padding: spacing.lg, alignItems: "center", gap: 2 },
  menuRow: { flexDirection: "row", alignItems: "center", gap: spacing.md, padding: spacing.lg },
  themeOpt: { flex: 1, minHeight: 44, alignItems: "center", justifyContent: "center", borderRadius: radius.sm, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surfaceTertiary },
  menuIcon: { width: 38, height: 38, borderRadius: radius.sm, backgroundColor: colors.brandTertiary, alignItems: "center", justifyContent: "center" },
  backdrop: { flex: 1, backgroundColor: "rgba(0,0,0,0.4)" },
  sheet: { backgroundColor: colors.surface, borderTopLeftRadius: radius.lg, borderTopRightRadius: radius.lg, padding: spacing.lg },
  handle: { width: 40, height: 4, borderRadius: 2, backgroundColor: colors.border, alignSelf: "center", marginBottom: spacing.lg },
}));
