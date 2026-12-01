import React, { useState } from "react";
import { View, FlatList, Pressable, RefreshControl } from "react-native";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { AppHeader } from "@/src/components/AppHeader";
import { Text, Pill, EmptyState, useToast } from "@/src/components/ui";
import { FilterChips } from "@/src/components/FilterChips";
import { ReasonSheet } from "@/src/components/ReasonSheet";
import { api } from "@/src/api";
import { shortDate } from "@/src/labels";
import { makeStyles, useTheme, spacing, radius } from "@/src/theme";

const FILTERS: [string, string][] = [["open", "À examiner"], ["escalated", "Escaladés"], ["reviewed", "Traités"], ["false_positive", "Faux positifs"], ["", "Tous"]];
const ACTIONS: [string, string][] = [["reviewed", "Examiné"], ["false_positive", "Faux positif"], ["lift", "Lever la suspension"], ["extend", "Prolonger 24 h"], ["escalate", "Escalader"]];
const DECISION: Record<string, string> = { USER_SUSPENDED: "Messagerie suspendue", BLOCKED_WARNING: "Message bloqué", BLOCKED: "Message bloqué", REVIEW_REQUIRED: "Envoyé — à vérifier" };
const CONTEXT: Record<string, string> = { chat: "Messagerie", dispute: "Litige" };

export default function Securite() {
  const styles = useStyles();
  const { colors } = useTheme();
  const toast = useToast();
  const qc = useQueryClient();
  const [filter, setFilter] = useState("open");
  const [pending, setPending] = useState<{ id: string; a: [string, string] } | null>(null);
  const [busy, setBusy] = useState(false);
  const q = useQuery({ queryKey: ["security-attempts", filter], queryFn: () => api.get(`/admin/security/attempts?status=${filter}`) });

  const run = async (reason: string) => {
    if (!pending) return;
    setBusy(true);
    try {
      await api.post(`/admin/security/attempts/${pending.id}/action`, { action: pending.a[0], reason: reason || undefined, hours: 24 });
      toast(`${pending.a[1]} : fait`);
      setPending(null);
      qc.invalidateQueries({ queryKey: ["security-attempts"] });
    } catch (e: any) { toast(e.message || "Action impossible"); }
    finally { setBusy(false); }
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.surface }}>
      <AppHeader title="Sécurité · Contournements" back />
      <FilterChips options={FILTERS} value={filter} onChange={setFilter} />
      <FlatList
        data={q.data || []}
        keyExtractor={(r: any) => r.attempt_id}
        contentContainerStyle={{ padding: spacing.lg, gap: spacing.md, flexGrow: 1 }}
        refreshControl={<RefreshControl refreshing={q.isFetching} onRefresh={() => { q.refetch(); }} tintColor={colors.brandPrimary} />}
        ListEmptyComponent={q.isLoading ? undefined : <EmptyState icon="shield-check-outline" title="Aucune tentative" subtitle="Rien à examiner." />}
        renderItem={({ item }) => (
          <View style={styles.card} testID={`attempt-${item.attempt_id}`}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
              <Text variant="label" style={{ flex: 1 }}>{item.user_name}</Text>
              <Text variant="caption" muted>{shortDate(item.created_at)}</Text>
            </View>
            <View style={{ flexDirection: "row", gap: 6, flexWrap: "wrap", marginVertical: 4 }}>
              <Pill label={DECISION[item.decision] || item.decision} tone={item.decision === "USER_SUSPENDED" ? "accent" : "muted"} />
              <Pill label={`Confiance ${Math.round(item.risk_score * 100)} %`} tone="muted" />
              <Pill label={CONTEXT[item.context] || item.context} tone="muted" />
              {item.user_risk_level ? <Pill label={`Risque ${item.user_risk_level}`} tone="accent" /> : null}
            </View>
            <Text variant="small">{item.labels.join(" · ")}</Text>
            <View style={styles.content}><Text variant="small" muted>« {item.content} »</Text></View>
            <Text variant="caption" muted>
              {item.action_taken}{item.suspension_ends_at ? ` · jusqu'au ${shortDate(item.suspension_ends_at)}` : ""} · {item.previous_attempts} tentative(s) récente(s) · {item.user_suspension_count} suspension(s){item.conversation_id ? ` · ${item.conversation_id}` : ""}{item.order_id ? ` · ${item.order_id}` : ""}
            </Text>
            {item.user_suspended_until ? <Text variant="caption" color={colors.error}>Messagerie suspendue jusqu'au {shortDate(item.user_suspended_until)}</Text> : null}
            <View style={styles.actions}>
              {ACTIONS.map((a) => (
                <Pressable key={a[0]} testID={`sec-${a[0]}-${item.attempt_id}`} onPress={() => setPending({ id: item.attempt_id, a })} style={styles.act}>
                  <Text variant="caption">{a[1]}</Text>
                </Pressable>
              ))}
            </View>
          </View>
        )}
      />
      <ReasonSheet visible={!!pending} title={pending?.a[1] || ""} required={pending?.a[0] === "escalate"} busy={busy} onClose={() => setPending(null)} onConfirm={run} />
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  card: { padding: spacing.md, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surfaceSecondary, gap: 4 },
  content: { padding: spacing.sm, borderRadius: radius.sm, backgroundColor: colors.surfaceTertiary },
  actions: { flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: spacing.sm },
  act: { paddingHorizontal: spacing.md, minHeight: 36, justifyContent: "center", borderRadius: radius.pill, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surfaceTertiary },
}));
