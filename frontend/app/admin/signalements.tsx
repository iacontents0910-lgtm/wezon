import React, { useState } from "react";
import { View, FlatList, Pressable, RefreshControl } from "react-native";
import { useRouter } from "expo-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { AppHeader } from "@/src/components/AppHeader";
import { Text, Pill, EmptyState, useToast } from "@/src/components/ui";
import { FilterChips } from "@/src/components/FilterChips";
import { ReasonSheet } from "@/src/components/ReasonSheet";
import { api } from "@/src/api";
import { shortDate } from "@/src/labels";
import { makeStyles, useTheme, spacing, radius } from "@/src/theme";

const FILTERS: [string, string][] = [["open", "Ouverts"], ["examining", "En examen"], ["escalated", "Escaladés"], ["actioned", "Traités"], ["dismissed", "Classés"], ["", "Tous"]];
const ACTIONS: [string, string, boolean][] = [
  ["examine", "Examiner", false], ["request_docs", "Demander docs", true], ["suspend", "Suspendre", true],
  ["reactivate", "Réactiver", false], ["remove", "Retirer", true], ["escalate", "Escalader", true], ["dismiss", "Classer", true],
];
const STATUS_LABEL: Record<string, string> = { open: "Ouvert", examining: "En examen", escalated: "Escaladé", actioned: "Traité", resolved: "Résolu", dismissed: "Classé" };

export default function Signalements() {
  const router = useRouter();
  const styles = useStyles();
  const { colors } = useTheme();
  const toast = useToast();
  const qc = useQueryClient();
  const [filter, setFilter] = useState("open");
  const [pending, setPending] = useState<{ rid: string; a: [string, string, boolean] } | null>(null);
  const [busy, setBusy] = useState(false);
  const q = useQuery({ queryKey: ["reports", filter], queryFn: () => api.get(`/admin/reports?status=${filter}`) });

  const run = async (reason: string) => {
    if (!pending) return;
    setBusy(true);
    try {
      await api.post(`/admin/reports/${pending.rid}/action`, { action: pending.a[0], reason: reason || undefined });
      toast(`${pending.a[1]} : fait`);
      setPending(null);
      qc.invalidateQueries({ queryKey: ["reports"] });
      qc.invalidateQueries({ queryKey: ["admin-stats"] });
    } catch (e: any) { toast(e.message || "Action impossible"); }
    finally { setBusy(false); }
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.surface }}>
      <AppHeader title="Signalements" back />
      <FilterChips options={FILTERS} value={filter} onChange={setFilter} />
      <FlatList
        data={q.data || []}
        keyExtractor={(r: any) => r.report_id}
        contentContainerStyle={{ padding: spacing.lg, gap: spacing.md, flexGrow: 1 }}
        refreshControl={<RefreshControl refreshing={q.isFetching} onRefresh={() => { q.refetch(); }} tintColor={colors.brandPrimary} />}
        ListEmptyComponent={q.isLoading ? undefined : <EmptyState icon="flag-outline" title="Aucun signalement" subtitle="Rien à traiter ici." />}
        renderItem={({ item }) => (
          <View style={styles.card}>
            <Pressable onPress={() => router.push(`/admin/dossier/${item.listing_id}`)}>
              <Text variant="label" numberOfLines={1}>{item.listing_title}</Text>
            </Pressable>
            <View style={{ flexDirection: "row", gap: 6, marginVertical: 4 }}>
              <Pill label={item.reason_label} tone="accent" icon="flag-outline" />
              <Pill label={STATUS_LABEL[item.status] || item.status} tone="muted" />
            </View>
            {item.details ? <Text variant="small" muted>{item.details}</Text> : null}
            <Text variant="caption" muted>{item.reporter_name} · {shortDate(item.created_at)}</Text>
            <View style={styles.actions}>
              {ACTIONS.map((a) => (
                <Pressable key={a[0]} testID={`rep-${a[0]}-${item.report_id}`} onPress={() => setPending({ rid: item.report_id, a })} style={styles.act}>
                  <Text variant="caption">{a[1]}</Text>
                </Pressable>
              ))}
            </View>
          </View>
        )}
      />
      <ReasonSheet visible={!!pending} title={pending?.a[1] || ""} required={pending?.a[2]} busy={busy} onClose={() => setPending(null)} onConfirm={run} />
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  card: { padding: spacing.md, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surfaceSecondary, gap: 2 },
  actions: { flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: spacing.sm },
  act: { paddingHorizontal: spacing.md, minHeight: 36, justifyContent: "center", borderRadius: radius.pill, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surfaceTertiary },
}));
