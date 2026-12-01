import React from "react";
import { View, FlatList, RefreshControl } from "react-native";
import { useQuery } from "@tanstack/react-query";
import { AppHeader } from "@/src/components/AppHeader";
import { Text, EmptyState, Pill } from "@/src/components/ui";
import { Icon } from "@/src/components/Icon";
import { api } from "@/src/api";
import { timeAgo } from "@/src/format";
import { makeStyles, useTheme, spacing, radius } from "@/src/theme";

const ICON: Record<string, string> = {
  listing: "clipboard-check-outline", dispute: "scale-balance", payout: "cash-multiple",
  role: "account-cog-outline", settings: "tune", category: "shape-outline", subcategory: "shape-outline",
};

export default function Audit() {
  const styles = useStyles();
  const { colors } = useTheme();
  const q = useQuery({ queryKey: ["admin-audit"], queryFn: () => api.get("/admin/audit"), refetchInterval: 12000 });
  const data = q.data || [];

  return (
    <View style={{ flex: 1, backgroundColor: colors.surface }}>
      <AppHeader title="Journal d'audit" back />
      <FlatList
        data={data}
        keyExtractor={(a: any) => a.audit_id}
        contentContainerStyle={{ padding: spacing.lg, flexGrow: 1, gap: spacing.sm }}
        refreshControl={<RefreshControl refreshing={q.isFetching} onRefresh={() => { q.refetch(); }} tintColor={colors.brandPrimary} />}
        ListEmptyComponent={q.isLoading ? undefined : <EmptyState icon="history" title="Journal vide" subtitle="Les actions des administrateurs seront tracées ici." />}
        renderItem={({ item }) => (
          <View style={styles.row}>
            <View style={styles.icon}><Icon name={ICON[item.action.split(".")[0]] || "history"} size={18} color={colors.brandPrimary} /></View>
            <View style={{ flex: 1 }}>
              <Text variant="label">{item.action}</Text>
              <Text variant="caption" muted>{item.actor_name} · {item.table} · {timeAgo(item.created_at)}</Text>
            </View>
          </View>
        )}
      />
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  row: { flexDirection: "row", alignItems: "center", gap: spacing.md, padding: spacing.md, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surfaceSecondary },
  icon: { width: 38, height: 38, borderRadius: radius.sm, backgroundColor: colors.brandTertiary, alignItems: "center", justifyContent: "center" },
}));
