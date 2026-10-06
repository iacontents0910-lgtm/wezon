import React from "react";
import { View, FlatList, Pressable, RefreshControl } from "react-native";
import { useRouter } from "expo-router";
import { Image } from "expo-image";
import { useQuery } from "@tanstack/react-query";
import { AppHeader } from "@/src/components/AppHeader";
import { Text, EmptyState, Pill, Button } from "@/src/components/ui";
import { Icon } from "@/src/components/Icon";
import { api, fileUrl } from "@/src/api";
import { fcfa } from "@/src/format";
import { makeStyles, useTheme, spacing, radius } from "@/src/theme";

const STATUS: Record<string, { label: string; tone: any }> = {
  pending: { label: "En modération", tone: "accent" },
  approved: { label: "En ligne", tone: "verified" },
  rejected: { label: "Refusée", tone: "muted" },
};

export default function MesAnnonces() {
  const router = useRouter();
  const styles = useStyles();
  const { colors } = useTheme();
  const q = useQuery({ queryKey: ["my-listings"], queryFn: () => api.get("/me/listings") });
  const data = q.data || [];
  return (
    <View style={{ flex: 1, backgroundColor: colors.surface }}>
      <AppHeader title="Mes annonces" back />
      <FlatList
        data={data}
        keyExtractor={(l: any) => l.listing_id}
        contentContainerStyle={{ padding: spacing.lg, flexGrow: 1, gap: spacing.md }}
        refreshControl={<RefreshControl refreshing={q.isFetching} onRefresh={() => q.refetch()} tintColor={colors.brandPrimary} />}
        ListEmptyComponent={q.isLoading ? null : <EmptyState icon="tag-outline" title="Aucune annonce" subtitle="Publiez votre premier article à vendre." action={<Button title="Vendre un article" onPress={() => router.push("/vendre")} />} />}
        renderItem={({ item }) => {
          const st = STATUS[item.status] || STATUS.approved;
          return (
            <Pressable onPress={() => item.status === "approved" && router.push(`/annonce/${item.listing_id}`)} style={styles.row}>
              <View style={styles.thumb}>{item.photos?.[0] ? <Image source={{ uri: fileUrl(item.photos[0]) }} style={{ width: "100%", height: "100%" }} contentFit="cover" /> : <Icon name="image-outline" size={20} color={colors.muted} />}</View>
              <View style={{ flex: 1, gap: 4 }}>
                <Text variant="label" numberOfLines={1}>{item.title}</Text>
                <Text variant="price" color={colors.brandSecondary}>{fcfa(item.price)}</Text>
                <View style={{ flexDirection: "row", gap: 6 }}>
                  <Pill label={item.sold ? "Vendu" : st.label} tone={item.sold ? "muted" : st.tone} />
                  <Pill label={`${item.views} vues`} tone="muted" icon="eye-outline" />
                </View>
                {item.status === "rejected" && item.reject_reason ? <Text variant="caption" color={colors.error}>{item.reject_reason}</Text> : null}
              </View>
            </Pressable>
          );
        }}
      />
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  row: { flexDirection: "row", alignItems: "center", gap: spacing.md, padding: spacing.md, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surfaceSecondary },
  thumb: { width: 60, height: 60, borderRadius: radius.sm, backgroundColor: colors.surfaceTertiary, overflow: "hidden", alignItems: "center", justifyContent: "center" },
}));
