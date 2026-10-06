import React, { useState } from "react";
import { View, ScrollView, Pressable, RefreshControl } from "react-native";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { AppHeader } from "@/src/components/AppHeader";
import { Text, Button, Field, Pill, Notice, useToast } from "@/src/components/ui";
import { Icon } from "@/src/components/Icon";
import { api } from "@/src/api";
import { useAuth } from "@/src/auth";
import { makeStyles, useTheme, spacing, radius, fonts } from "@/src/theme";

const ROLES = [
  ["moderator", "Modérateur"],
  ["finance", "Finance"],
  ["admin", "Administrateur"],
  ["super_admin", "Super admin"],
];
const ROLE_LABEL: Record<string, string> = Object.fromEntries(ROLES);

export default function Equipe() {
  const styles = useStyles();
  const { colors } = useTheme();
  const { user } = useAuth();
  const qc = useQueryClient();
  const toast = useToast();
  const q = useQuery({ queryKey: ["admin-team"], queryFn: () => api.get("/admin/team") });
  const [email, setEmail] = useState("");
  const [role, setRole] = useState("moderator");
  const [busy, setBusy] = useState(false);
  const isSuper = user?.role === "super_admin";

  const assign = async (targetEmail: string, newRole: string) => {
    setBusy(true);
    try {
      await api.post("/admin/team/assign", { email: targetEmail.trim().toLowerCase(), role: newRole });
      qc.invalidateQueries({ queryKey: ["admin-team"] });
      setEmail("");
      toast("Rôle mis à jour");
    } catch (e: any) { toast(e.message || "Impossible"); }
    finally { setBusy(false); }
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.surface }}>
      <AppHeader title="Équipe & rôles" back />
      <ScrollView contentContainerStyle={{ padding: spacing.lg }} refreshControl={<RefreshControl refreshing={q.isFetching} onRefresh={() => q.refetch()} tintColor={colors.brandPrimary} />}>
        {isSuper ? (
          <View style={styles.card}>
            <Text variant="h3" style={{ marginBottom: spacing.md }}>Attribuer un rôle</Text>
            <Field label="E-mail du membre" value={email} onChangeText={setEmail} placeholder="membre@kwabo.bj" autoCapitalize="none" keyboardType="email-address" testID="team-email" />
            <Text variant="label" style={{ marginTop: spacing.md, marginBottom: spacing.sm }}>Rôle</Text>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
              {ROLES.map(([v, l]) => (
                <Pressable key={v} onPress={() => setRole(v)} style={[styles.chip, role === v && { backgroundColor: colors.brandPrimary }]}>
                  <Text variant="small" color={role === v ? colors.onBrandPrimary : colors.onSurfaceTertiary} style={{ fontFamily: role === v ? fonts.textBold : fonts.text }}>{l}</Text>
                </Pressable>
              ))}
            </View>
            <Button title="Attribuer" onPress={() => assign(email, role)} loading={busy} full style={{ marginTop: spacing.lg }} testID="assign-role" />
          </View>
        ) : (
          <Notice tone="info" icon="information-outline">Seul le super administrateur peut modifier les rôles.</Notice>
        )}

        <Text variant="h3" style={{ marginTop: spacing.xl, marginBottom: spacing.md }}>Membres de l'équipe</Text>
        {(q.data || []).map((m: any) => (
          <View key={m.user_id} style={styles.member}>
            <View style={styles.avatar}><Text variant="label" color={colors.onBrandPrimary}>{m.name?.[0]}</Text></View>
            <View style={{ flex: 1 }}>
              <Text variant="label">{m.name}</Text>
              <Text variant="caption" muted>{m.email}</Text>
            </View>
            <Pill label={ROLE_LABEL[m.role] || m.role} tone={m.role === "super_admin" ? "accent" : "verified"} icon="shield-account-outline" />
            {isSuper && m.user_id !== user?.user_id ? (
              <Pressable testID={`revoke-${m.user_id}`} onPress={() => assign(m.email, "user")} hitSlop={8}><Icon name="account-remove-outline" size={22} color={colors.error} /></Pressable>
            ) : null}
          </View>
        ))}
      </ScrollView>
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  card: { backgroundColor: colors.surfaceSecondary, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, padding: spacing.lg },
  chip: { paddingHorizontal: spacing.md, paddingVertical: 8, borderRadius: radius.pill, backgroundColor: colors.surfaceTertiary },
  member: { flexDirection: "row", alignItems: "center", gap: spacing.md, padding: spacing.md, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surfaceSecondary, marginBottom: spacing.sm },
  avatar: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.brandPrimary, alignItems: "center", justifyContent: "center" },
}));
