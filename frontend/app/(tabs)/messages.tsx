import React from "react";
import { View, FlatList, Pressable, RefreshControl } from "react-native";
import { useRouter } from "expo-router";
import { Image } from "expo-image";
import { useQuery } from "@tanstack/react-query";
import { AppHeader, useBottomPad } from "@/src/components/AppHeader";
import { Text, EmptyState, Button } from "@/src/components/ui";
import { Icon } from "@/src/components/Icon";
import { api, fileUrl } from "@/src/api";
import { fcfa, timeAgo } from "@/src/format";
import { makeStyles, useTheme, spacing, radius, fonts } from "@/src/theme";

export default function Messages() {
  const router = useRouter();
  const styles = useStyles();
  const { colors } = useTheme();
  const bottomPad = useBottomPad();
  const q = useQuery({ queryKey: ["conversations"], queryFn: () => api.get("/conversations"), refetchInterval: 10000 });
  const convs = q.data || [];

  return (
    <View style={{ flex: 1, backgroundColor: colors.surface }}>
      <AppHeader title="Messages" />
      <FlatList
        data={convs}
        keyExtractor={(c: any) => c.conversation_id}
        contentContainerStyle={{ paddingBottom: bottomPad, flexGrow: 1 }}
        refreshControl={<RefreshControl refreshing={q.isFetching} onRefresh={() => { q.refetch(); }} tintColor={colors.brandPrimary} />}
        ListEmptyComponent={
          q.isLoading ? undefined : (
            <EmptyState
              icon="chat-outline"
              title="Aucun message"
              subtitle="Contactez un vendeur depuis une annonce pour démarrer une conversation."
              action={<Button title="Explorer les annonces" onPress={() => router.push("/recherche")} />}
            />
          )
        }
        renderItem={({ item }) => {
          const photo = fileUrl(item.listing?.photos?.[0]);
          return (
            <Pressable testID={`conv-${item.conversation_id}`} onPress={() => router.push(`/chat/${item.conversation_id}`)} style={styles.row}>
              <View style={styles.thumb}>
                {photo ? <Image source={{ uri: photo }} style={{ width: "100%", height: "100%" }} contentFit="cover" /> : <Icon name="image-outline" size={22} color={colors.muted} />}
              </View>
              <View style={{ flex: 1, gap: 2 }}>
                <View style={{ flexDirection: "row", alignItems: "center" }}>
                  <Text variant="h3" style={{ flex: 1 }} numberOfLines={1}>{item.other?.name}</Text>
                  <Text variant="caption" muted>{timeAgo(item.updated_at)}</Text>
                </View>
                <Text variant="caption" color={colors.brandSecondary} style={{ fontFamily: fonts.textBold }} numberOfLines={1}>{item.listing?.title} · {fcfa(item.listing?.price)}</Text>
                <Text variant="small" muted numberOfLines={1}>{item.last_message || "Démarrez la conversation"}</Text>
              </View>
              {item.unread > 0 ? <View style={styles.badge}><Text variant="caption" color={colors.onAccentPrimary}>{item.unread}</Text></View> : null}
            </Pressable>
          );
        }}
      />
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  row: { flexDirection: "row", gap: spacing.md, alignItems: "center", paddingHorizontal: spacing.lg, paddingVertical: spacing.md, borderBottomWidth: 1, borderBottomColor: colors.divider },
  thumb: { width: 54, height: 54, borderRadius: radius.sm, backgroundColor: colors.surfaceTertiary, overflow: "hidden", alignItems: "center", justifyContent: "center" },
  badge: { minWidth: 22, height: 22, borderRadius: 11, backgroundColor: colors.accentPrimary, alignItems: "center", justifyContent: "center", paddingHorizontal: 6 },
}));
