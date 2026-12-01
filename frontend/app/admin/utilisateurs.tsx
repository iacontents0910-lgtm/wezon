import React, { useState } from "react";
import { View, FlatList, Pressable, RefreshControl, TextInput } from "react-native";
import { useRouter } from "expo-router";
import { useQuery } from "@tanstack/react-query";
import { AppHeader } from "@/src/components/AppHeader";
import { Text, Pill, EmptyState } from "@/src/components/ui";
import { Icon } from "@/src/components/Icon";
import { api } from "@/src/api";
import { makeStyles, useTheme, spacing, radius, fonts } from "@/src/theme";

export default function Utilisateurs() {
  const router = useRouter();
  const styles = useStyles();
  const { colors } = useTheme();
  const [search, setSearch] = useState("");
  const q = useQuery({ queryKey: ["admin-users", search], queryFn: () => api.get(`/admin/users?q=${encodeURIComponent(search)}`) });
  return (
    <View style={{ flex: 1, backgroundColor: colors.surface }}>
      <AppHeader title="Utilisateurs" back />
      <View style={{ paddingHorizontal: spacing.lg, paddingTop: spacing.md }}>
        <TextInput value={search} onChangeText={setSearch} placeholder="Nom, e-mail ou téléphone" placeholderTextColor={colors.muted} style={styles.search} testID="users-search" />
      </View>
      <FlatList
        data={q.data || []}
        keyExtractor={(u: any) => u.user_id}
        contentContainerStyle={{ padding: spacing.lg, gap: spacing.md, flexGrow: 1 }}
        refreshControl={<RefreshControl refreshing={q.isFetching} onRefresh={() => { q.refetch(); }} tintColor={colors.brandPrimary} />}
        ListEmptyComponent={q.isLoading ? undefined : <EmptyState icon="account-search-outline" title="Aucun utilisateur" />}
        renderItem={({ item }) => (
          <Pressable testID={`user-${item.user_id}`} onPress={() => router.push(`/vendeur/${item.user_id}`)} style={styles.row}>
            <View style={{ flex: 1, gap: 4 }}>
              <Text variant="label">{item.name}</Text>
              <Text variant="caption" muted>{item.email || item.phone || item.user_id}</Text>
              <View style={{ flexDirection: "row", gap: 6, flexWrap: "wrap" }}>
                <Pill label={item.role} tone="muted" />
                <Pill label={item.trust_label} tone="verified" />
                {item.suspended ? <Pill label="Suspendu" tone="accent" icon="account-cancel-outline" /> : null}
              </View>
            </View>
            <Icon name="chevron-right" size={22} color={colors.muted} />
          </Pressable>
        )}
      />
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  search: { minHeight: 48, borderRadius: radius.sm, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surfaceTertiary, paddingHorizontal: spacing.md, color: colors.onSurface, fontFamily: fonts.text, fontSize: 15 },
  row: { flexDirection: "row", alignItems: "center", gap: spacing.md, padding: spacing.md, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surfaceSecondary },
}));
