import React, { useEffect } from "react";
import { View, FlatList, Pressable, RefreshControl } from "react-native";
import { useRouter } from "expo-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { AppHeader } from "@/src/components/AppHeader";
import { Text, EmptyState } from "@/src/components/ui";
import { Icon } from "@/src/components/Icon";
import { api } from "@/src/api";
import { timeAgo } from "@/src/format";
import { makeStyles, useTheme, spacing, radius } from "@/src/theme";

export default function Notifications() {
  const router = useRouter();
  const styles = useStyles();
  const { colors } = useTheme();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["notifications"], queryFn: () => api.get("/notifications") });

  useEffect(() => {
    (async () => {
      await api.post("/notifications/read");
      qc.invalidateQueries({ queryKey: ["notif-count"] });
    })();
  }, [qc]);

  const data = q.data?.notifications || [];
  return (
    <View style={{ flex: 1, backgroundColor: colors.surface }}>
      <AppHeader title="Notifications" back />
      <FlatList
        data={data}
        keyExtractor={(n: any) => n.notif_id}
        contentContainerStyle={{ flexGrow: 1 }}
        refreshControl={<RefreshControl refreshing={q.isFetching} onRefresh={() => { q.refetch(); }} tintColor={colors.brandPrimary} />}
        ListEmptyComponent={q.isLoading ? undefined : <EmptyState icon="bell-outline" title="Aucune notification" subtitle="Vos alertes de ventes, offres et commandes arriveront ici." />}
        renderItem={({ item }) => (
          <Pressable onPress={() => item.link && router.push(item.link)} style={[styles.row, !item.read && { backgroundColor: colors.brandTertiary }]}>
            <View style={styles.dot}><Icon name="bell-outline" size={18} color={colors.brandPrimary} /></View>
            <View style={{ flex: 1, gap: 2 }}>
              <Text variant="label">{item.title}</Text>
              <Text variant="small" muted>{item.body}</Text>
              <Text variant="caption" muted>{timeAgo(item.created_at)}</Text>
            </View>
          </Pressable>
        )}
      />
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  row: { flexDirection: "row", gap: spacing.md, padding: spacing.lg, borderBottomWidth: 1, borderBottomColor: colors.divider },
  dot: { width: 40, height: 40, borderRadius: radius.sm, backgroundColor: colors.brandTertiary, alignItems: "center", justifyContent: "center" },
}));
