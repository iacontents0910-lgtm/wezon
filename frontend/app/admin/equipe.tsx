import React, { useState } from "react";
import { View, ScrollView, Pressable, RefreshControl, Modal, KeyboardAvoidingView, Platform, TextInput } from "react-native";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AppHeader } from "@/src/components/AppHeader";
import { Text, Button, Field, Pill, Notice, EmptyState, useToast } from "@/src/components/ui";
import { Icon } from "@/src/components/Icon";
import { api } from "@/src/api";
import { useAuth } from "@/src/auth";
import { shortDate } from "@/src/labels";
import { makeStyles, useTheme, spacing, radius, fonts } from "@/src/theme";

const ROLE_LABEL: Record<string, string> = { super_admin: "Super Admin", admin: "Administrateur", moderator: "Modérateur", finance: "Finance" };
const INVITABLE: [string, string][] = [["admin", "Administrateur"], ["moderator", "Modérateur"], ["finance", "Finance"]];
const INV_STATUS: Record<string, [string, "brand" | "verified" | "muted" | "accent"]> = {
  PENDING: ["En attente", "accent"], ACCEPTED: ["Acceptée", "verified"], EXPIRED: ["Expirée", "muted"], REVOKED: ["Révoquée", "muted"], CANCELLED: ["Annulée", "muted"],
};
const ACTION_LABEL: Record<string, string> = {
  "access.invitation.created": "Invitation envoyée", "access.invitation.send_failed": "Échec d'envoi de l'invitation", "access.invitation.resent": "Invitation renvoyée", "access.invitation.cancelled": "Invitation annulée",
  "access.invitation.accepted": "Invitation acceptée", "access.account.created": "Compte créé", "access.account.activated": "Compte activé",
  "access.revoked": "Accès révoqué", "access.reactivated": "Accès réactivé", "access.role.changed": "Rôle modifié",
  "access.migration.role": "Migration de rôle", "access.migration.super_admin_created": "Super Admin préparé",
  "auth.login.success": "Connexion réussie", "auth.login.failed": "Connexion échouée", "auth.login.blocked": "Connexion bloquée",
  "auth.sessions.revoked": "Sessions révoquées", "2fa.enabled": "2FA activée", "2fa.disabled": "2FA désactivée",
  "2fa.verify.failed": "Code 2FA invalide", "2fa.recovery.used": "Code de récupération utilisé", "2fa.recovery.regenerated": "Codes de récupération régénérés",
  "2fa.reauth.failed": "Réauthentification échouée",
};
const TABS: [string, string][] = [["members", "Membres actifs"], ["invites", "Invitations"], ["history", "Historique"]];
const HKINDS: [string, string][] = [["", "Tout"], ["invitations", "Invitations"], ["access", "Accès & rôles"], ["auth", "Connexions"], ["2fa", "2FA"]];

export default function GestionAcces() {
  const styles = useStyles();
  const { colors } = useTheme();
  const { user } = useAuth();
  const qc = useQueryClient();
  const toast = useToast();
  const isSuper = user?.role === "super_admin";
  const [tab, setTab] = useState("members");
  const [hKind, setHKind] = useState("");
  const [hRole, setHRole] = useState("");
  const [hQ, setHQ] = useState("");
  const [invStatus, setInvStatus] = useState("");
  const [inviteOpen, setInviteOpen] = useState(false);
  const [action, setAction] = useState<{ kind: "revoke" | "reactivate" | "role"; m: any } | null>(null);
  const [detail, setDetail] = useState<any>(null);

  const mq = useQuery({ queryKey: ["access-members"], queryFn: () => api.get("/access/members") });
  const iq = useQuery({ queryKey: ["access-invites", invStatus], queryFn: () => api.get(`/access/invitations?status=${invStatus}`), enabled: tab === "invites" });
  const hq = useQuery({ queryKey: ["access-history", hKind, hRole, hQ], queryFn: () => api.get(`/access/history?kind=${hKind}&role=${hRole}&q=${encodeURIComponent(hQ)}`), enabled: tab === "history" });
  const refreshAll = () => { qc.invalidateQueries({ queryKey: ["access-members"] }); qc.invalidateQueries({ queryKey: ["access-invites"] }); qc.invalidateQueries({ queryKey: ["access-history"] }); };
  const act = async (fn: () => Promise<any>, ok: string) => {
    try { await fn(); toast(ok); refreshAll(); } catch (e: any) { toast(e.message || "Impossible"); }
  };
  const current = tab === "members" ? mq : tab === "invites" ? iq : hq;

  if (!["admin", "super_admin"].includes(user?.role || "")) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.surface }}>
        <AppHeader title="Équipe" back />
        <EmptyState icon="lock-outline" title="Accès refusé" subtitle="Cette rubrique est réservée à l'administration KWABO." />
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: colors.surface }}>
      <AppHeader title={isSuper ? "Gestion des accès" : "Équipe"} back />
      <View style={styles.tabs}>
        {TABS.map(([k, l]) => (
          <Pressable key={k} onPress={() => setTab(k)} style={[styles.tab, tab === k && { borderBottomColor: colors.brandPrimary }]} testID={`tab-${k}`}>
            <Text variant="small" color={tab === k ? colors.brandPrimary : colors.muted} style={{ fontFamily: tab === k ? fonts.textBold : fonts.text }}>{l}</Text>
          </Pressable>
        ))}
      </View>
      <ScrollView contentContainerStyle={{ padding: spacing.lg, gap: spacing.sm }} refreshControl={<RefreshControl refreshing={current.isFetching} onRefresh={() => { current.refetch(); }} tintColor={colors.brandPrimary} />}>
        {isSuper ? (
          <Button title="Inviter un membre" icon="account-plus-outline" onPress={() => setInviteOpen(true)} full testID="invite-open" style={{ marginBottom: spacing.sm }} />
        ) : (
          <Notice tone="info" icon="eye-outline">Lecture seule. Seul le Super Admin peut inviter des membres, attribuer les rôles et révoquer les accès.</Notice>
        )}

        {tab === "members" ? (mq.data?.members || []).map((m: any) => (
          <View key={m.user_id} style={[styles.row, m.status === "revoked" && { opacity: 0.7 }]} testID={`member-${m.email}`}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.md }}>
              <View style={[styles.avatar, m.is_super && { backgroundColor: colors.accentPrimary }]}><Text variant="label" color={colors.onBrandPrimary}>{(m.name || "?")[0]}</Text></View>
              <View style={{ flex: 1 }}>
                <Text variant="label">{m.name}</Text>
                <Text variant="caption" muted>{m.email}</Text>
              </View>
              <Pill label={ROLE_LABEL[m.role] || m.role} tone={m.is_super ? "accent" : "verified"} icon="shield-account-outline" />
            </View>
            <View style={styles.meta}>
              <Text variant="caption" muted>Statut : {m.status === "revoked" ? "🔴 Accès révoqué" : m.status === "pending_activation" ? "⏳ Activation en attente" : "🟢 Actif"}</Text>
              {m.invited_at ? <Text variant="caption" muted>Invité le {shortDate(m.invited_at)}</Text> : null}
              {m.accepted_at ? <Text variant="caption" muted>Activé le {shortDate(m.accepted_at)}</Text> : null}
              {isSuper ? <Text variant="caption" muted>Dernière connexion : {m.last_login_at ? shortDate(m.last_login_at) : "—"} · 2FA : {m.totp_enabled ? "✅ activée" : "❌ inactive"}</Text> : null}
            </View>
            {isSuper && !m.is_super ? (
              <View style={styles.actions}>
                <Button title="Historique" kind="ghost" icon="history" onPress={() => setDetail(m)} testID={`hist-${m.email}`} />
                {m.status === "revoked" ? (
                  <Button title="Réactiver" kind="ghost" icon="account-reactivate-outline" onPress={() => setAction({ kind: "reactivate", m })} testID={`reactivate-${m.email}`} />
                ) : (
                  <>
                    <Button title="Rôle" kind="ghost" icon="account-switch-outline" onPress={() => setAction({ kind: "role", m })} testID={`role-${m.email}`} />
                    <Button title="Révoquer l'accès" kind="ghost" icon="account-cancel-outline" onPress={() => setAction({ kind: "revoke", m })} testID={`revoke-${m.email}`} />
                  </>
                )}
              </View>
            ) : null}
          </View>
        )) : null}

        {tab === "invites" ? (
          <>
            <Chips value={invStatus} onChange={setInvStatus} items={[["", "Toutes"], ["PENDING", "En attente"], ["ACCEPTED", "Acceptées"], ["EXPIRED", "Expirées"], ["CANCELLED", "Annulées"], ["REVOKED", "Révoquées"]]} />
            {(iq.data || []).length === 0 && !iq.isLoading ? <EmptyState icon="email-outline" title="Aucune invitation" /> : null}
            {(iq.data || []).map((i: any) => (
              <View key={i.invitation_id} style={styles.row} testID={`invite-${i.email}`}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
                  <Text variant="label" style={{ flex: 1 }}>{i.email}</Text>
                  <Pill label={INV_STATUS[i.status]?.[0] || i.status} tone={INV_STATUS[i.status]?.[1] || "muted"} />
                </View>
                <Text variant="caption" muted>Rôle : {ROLE_LABEL[i.role]} · Envoyée le {shortDate(i.sent_at || i.created_at)} par {i.invited_by_name}</Text>
                <Text variant="caption" muted>Expire le {shortDate(i.expires_at)}{i.accepted_at ? ` · Acceptée le ${shortDate(i.accepted_at)}` : ""}</Text>
                <Text variant="caption" color={i.email_status === "FAILED" ? colors.error : colors.success}>
                  E-mail : {i.email_status === "SENT" ? `✅ envoyé (${i.send_count} envoi${i.send_count > 1 ? "s" : ""})` : `❌ échec — ${i.email_error || "inconnu"}`}
                </Text>
                {isSuper && ["PENDING", "EXPIRED"].includes(i.status) ? (
                  <View style={styles.actions}>
                    <Button title="Renvoyer (48 h)" kind="ghost" icon="email-sync-outline" onPress={() => act(() => api.post(`/access/invitations/${i.invitation_id}/resend`), "Nouvelle invitation envoyée")} testID={`resend-${i.email}`} />
                    {i.status === "PENDING" ? <Button title="Annuler" kind="ghost" icon="close-circle-outline" onPress={() => act(() => api.post(`/access/invitations/${i.invitation_id}/cancel`), "Invitation annulée")} testID={`cancel-${i.email}`} /> : null}
                  </View>
                ) : null}
              </View>
            ))}
          </>
        ) : null}

        {tab === "history" ? (
          <>
            <Field value={hQ} onChangeText={setHQ} placeholder="Rechercher (e-mail, nom…)" autoCapitalize="none" testID="hist-search" />
            <Chips value={hKind} onChange={setHKind} items={HKINDS} />
            <Chips value={hRole} onChange={setHRole} items={[["", "Tous rôles"], ...INVITABLE, ["super_admin", "Super Admin"]]} />
            <HistoryList rows={hq.data || []} />
          </>
        ) : null}
      </ScrollView>

      {isSuper ? <InviteSheet visible={inviteOpen} onClose={() => setInviteOpen(false)} onDone={refreshAll} /> : null}
      {action ? <ActionSheet action={action} onClose={() => setAction(null)} onDone={refreshAll} /> : null}
      {detail ? <MemberHistory member={detail} onClose={() => setDetail(null)} /> : null}
    </View>
  );
}

function Chips({ value, onChange, items }: { value: string; onChange: (v: string) => void; items: [string, string][] }) {
  const styles = useStyles();
  const { colors } = useTheme();
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: spacing.sm, paddingVertical: 4 }}>
      {items.map(([v, l]) => (
        <Pressable key={v || "all"} onPress={() => onChange(v)} style={[styles.chip, value === v && { backgroundColor: colors.brandPrimary }]}>
          <Text variant="small" color={value === v ? colors.onBrandPrimary : colors.onSurfaceTertiary}>{l}</Text>
        </Pressable>
      ))}
    </ScrollView>
  );
}

function HistoryList({ rows }: { rows: any[] }) {
  const styles = useStyles();
  if (!rows.length) return <EmptyState icon="history" title="Aucun événement" />;
  return (
    <>
      {rows.map((r) => (
        <View key={r.audit_id} style={styles.row}>
          <Text variant="label">{ACTION_LABEL[r.action] || r.action}</Text>
          <Text variant="caption" muted>
            {shortDate(r.created_at)} · par {r.actor_name || "système"}
            {r.after?.email ? ` · ${r.after.email}` : ""}{r.after?.role ? ` · ${ROLE_LABEL[r.after.role] || r.after.role}` : ""}
            {r.after?.method ? ` · via ${r.after.method}` : ""}{r.after?.reason ? ` · « ${r.after.reason} »` : ""}{r.after?.ip ? ` · IP ${r.after.ip}` : ""}
          </Text>
        </View>
      ))}
    </>
  );
}

function Sheet({ children, onClose, visible = true }: { children: React.ReactNode; onClose: () => void; visible?: boolean }) {
  const styles = useStyles();
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <Pressable style={{ flex: 1, backgroundColor: "rgba(0,0,0,0.45)" }} onPress={onClose} />
        <View style={[styles.sheet, { paddingBottom: insets.bottom + spacing.lg }]}>
          <ScrollView contentContainerStyle={{ gap: spacing.md }} keyboardShouldPersistTaps="handled">{children}</ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

function InviteSheet({ visible, onClose, onDone }: { visible: boolean; onClose: () => void; onDone: () => void }) {
  const styles = useStyles();
  const { colors } = useTheme();
  const toast = useToast();
  const [email, setEmail] = useState("");
  const [role, setRole] = useState("moderator");
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const send = async () => {
    setBusy(true); setErr(null);
    try {
      const r: any = await api.post("/access/invitations", { email: email.trim().toLowerCase(), role, message: msg.trim() });
      onDone();
      if (r.email_status === "SENT") {
        toast("Invitation envoyée par e-mail");
        setEmail(""); setMsg(""); onClose();
      } else setErr(`L'invitation est créée mais l'e-mail n'a pas pu partir : ${r.email_error}. Utilisez « Renvoyer » plus tard.`);
    } catch (e: any) { setErr(e.message || "Envoi impossible"); }
    finally { setBusy(false); }
  };
  return (
    <Sheet visible={visible} onClose={onClose}>
      <Text variant="h2">Inviter un membre</Text>
      <Text variant="small" muted>Un lien personnel, à usage unique et valable 48 heures sera envoyé à cette adresse.</Text>
      {err ? <Notice tone="error" icon="alert-circle-outline">{err}</Notice> : null}
      <Field label="Adresse e-mail du destinataire" value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" placeholder="membre@exemple.com" testID="invite-email" />
      <Text variant="label">Rôle à attribuer</Text>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
        {INVITABLE.map(([v, l]) => (
          <Pressable key={v} onPress={() => setRole(v)} style={[styles.chip, role === v && { backgroundColor: colors.brandPrimary }]} testID={`invite-role-${v}`}>
            <Text variant="small" color={role === v ? colors.onBrandPrimary : colors.onSurfaceTertiary}>{l}</Text>
          </Pressable>
        ))}
      </View>
      <TextInput value={msg} onChangeText={setMsg} multiline placeholder="Message facultatif" placeholderTextColor={colors.muted} style={styles.input} testID="invite-message" maxLength={500} />
      <Button title="Envoyer l'invitation" onPress={send} loading={busy} disabled={!/^\S+@\S+\.\S+$/.test(email.trim())} full testID="invite-send" />
    </Sheet>
  );
}

function ActionSheet({ action, onClose, onDone }: { action: { kind: "revoke" | "reactivate" | "role"; m: any }; onClose: () => void; onDone: () => void }) {
  const styles = useStyles();
  const { colors } = useTheme();
  const toast = useToast();
  const { m, kind } = action;
  const [reason, setReason] = useState("");
  const [code, setCode] = useState("");
  const [role, setRole] = useState(m.role);
  const [confirmed, setConfirmed] = useState(false);
  const [busy, setBusy] = useState(false);
  const submit = async () => {
    setBusy(true);
    try {
      if (kind === "role") await api.post(`/access/members/${m.user_id}/role`, { role, code: code.trim() });
      else await api.post(`/access/members/${m.user_id}/${kind}`, { reason: reason.trim(), code: code.trim() });
      toast(kind === "revoke" ? "Accès révoqué, sessions fermées" : kind === "reactivate" ? "Accès réactivé" : "Rôle modifié");
      onDone(); onClose();
    } catch (e: any) { toast(e.message || "Impossible"); }
    finally { setBusy(false); }
  };
  const title = kind === "revoke" ? "Révoquer l'accès" : kind === "reactivate" ? "Réactiver l'accès" : "Modifier le rôle";
  return (
    <Sheet onClose={onClose}>
      <Text variant="h2">{title}</Text>
      <Text variant="small" muted>{m.name} · {m.email}</Text>
      {kind === "revoke" ? (
        <Notice tone="error" icon="alert-outline">Le compte sera désactivé immédiatement : toutes ses sessions seront fermées, ses invitations en attente annulées et aucune nouvelle connexion ne sera possible. Son historique (commandes, actions) est conservé.</Notice>
      ) : null}
      {kind === "role" ? (
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
          {INVITABLE.map(([v, l]) => (
            <Pressable key={v} onPress={() => setRole(v)} style={[styles.chip, role === v && { backgroundColor: colors.brandPrimary }]}>
              <Text variant="small" color={role === v ? colors.onBrandPrimary : colors.onSurfaceTertiary}>{l}</Text>
            </Pressable>
          ))}
        </View>
      ) : (
        <Field label="Motif" value={reason} onChangeText={setReason} placeholder="Motif (journalisé)" testID="action-reason" />
      )}
      <Field label="Code de votre application 2FA" value={code} onChangeText={setCode} keyboardType="number-pad" maxLength={6} placeholder="123456" testID="action-code" />
      {kind === "revoke" ? (
        <Pressable onPress={() => setConfirmed(!confirmed)} style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm, minHeight: 44 }} testID="action-confirm">
          <Icon name={confirmed ? "checkbox-marked" : "checkbox-blank-outline"} size={22} color={confirmed ? colors.error : colors.muted} />
          <Text variant="small" style={{ flex: 1 }}>Je confirme vouloir révoquer l'accès de ce membre.</Text>
        </Pressable>
      ) : null}
      <Button title={title} onPress={submit} loading={busy} disabled={code.trim().length !== 6 || (kind !== "role" && !reason.trim()) || (kind === "revoke" && !confirmed) || (kind === "role" && role === m.role)} full testID="action-submit" />
    </Sheet>
  );
}

function MemberHistory({ member, onClose }: { member: any; onClose: () => void }) {
  const q = useQuery({ queryKey: ["member-history", member.user_id], queryFn: () => api.get(`/access/members/${member.user_id}/history`) });
  return (
    <Sheet onClose={onClose}>
      <Text variant="h2">Historique de sécurité</Text>
      <Text variant="small" muted>{member.name} · {member.email}</Text>
      <HistoryList rows={q.data || []} />
    </Sheet>
  );
}

const useStyles = makeStyles((colors) => ({
  tabs: { flexDirection: "row", borderBottomWidth: 1, borderBottomColor: colors.border, paddingHorizontal: spacing.md },
  tab: { flex: 1, alignItems: "center", paddingVertical: spacing.md, minHeight: 44, borderBottomWidth: 2, borderBottomColor: "transparent" },
  row: { gap: 4, padding: spacing.md, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surfaceSecondary },
  meta: { marginTop: spacing.sm, gap: 2 },
  actions: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm, marginTop: spacing.sm },
  avatar: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.brandPrimary, alignItems: "center", justifyContent: "center" },
  chip: { paddingHorizontal: spacing.md, paddingVertical: 8, minHeight: 36, justifyContent: "center", borderRadius: radius.pill, backgroundColor: colors.surfaceTertiary },
  sheet: { maxHeight: "90%", backgroundColor: colors.surface, borderTopLeftRadius: radius.lg, borderTopRightRadius: radius.lg, padding: spacing.lg },
  input: { backgroundColor: colors.surfaceTertiary, borderRadius: radius.sm, borderWidth: 1, borderColor: colors.border, padding: spacing.md, minHeight: 72, textAlignVertical: "top", color: colors.onSurface, fontFamily: fonts.text, fontSize: 15 },
}));
