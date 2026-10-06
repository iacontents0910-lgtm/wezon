import React from "react";
import { View, Pressable } from "react-native";
import { Image } from "expo-image";
import { useRouter } from "expo-router";
import { makeStyles, radius, spacing, fonts, useTheme } from "@/src/theme";
import { Text, Pill } from "@/src/components/ui";
import { Icon } from "@/src/components/Icon";
import { fcfa, CATEGORY_ICON, CONDITION_LABEL } from "@/src/format";
import { fileUrl } from "@/src/api";

export type Listing = any;

export function ListingCard({ item, width }: { item: Listing; width?: number }) {
  const router = useRouter();
  const styles = useStyles();
  const { colors } = useTheme();
  const photo = fileUrl(item.photos?.[0]);
  const verified = item.seller?.identity_verified;
  return (
    <Pressable
      testID={`listing-card-${item.listing_id}`}
      onPress={() => router.push(`/annonce/${item.listing_id}`)}
      style={[styles.card, width ? { width } : { flex: 1 }]}
    >
      <View style={styles.thumb}>
        {photo ? (
          <Image source={{ uri: photo }} style={styles.img} contentFit="cover" transition={200} />
        ) : (
          <View style={styles.ph}>
            <Icon name={CATEGORY_ICON[item.category] || "image-outline"} size={44} color={colors.brandPrimary} />
          </View>
        )}
        {item.condition === "new" ? (
          <View style={styles.tag}>
            <Text variant="caption" color={colors.onBrandPrimary} style={{ fontFamily: fonts.textBold }}>Neuf</Text>
          </View>
        ) : null}
        {item.sold ? (
          <View style={styles.sold}>
            <Text variant="caption" color="#fff" style={{ fontFamily: fonts.textBold }}>Vendu</Text>
          </View>
        ) : null}
      </View>
      <View style={styles.body}>
        <Text variant="price" numberOfLines={1}>{fcfa(item.price)}</Text>
        {item.original_price ? (
          <Text variant="caption" muted style={{ textDecorationLine: "line-through" }}>{fcfa(item.original_price)}</Text>
        ) : null}
        <Text variant="small" numberOfLines={2} style={{ marginTop: 2 }}>{item.title}</Text>
        <View style={styles.meta}>
          <Icon name="map-marker-outline" size={13} color={colors.muted} />
          <Text variant="caption" muted numberOfLines={1} style={{ flex: 1 }}>{item.city}</Text>
          {verified ? <Icon name="check-decagram" size={15} color={colors.brandSecondary} /> : null}
        </View>
      </View>
    </Pressable>
  );
}

const useStyles = makeStyles((colors) => ({
  card: {
    backgroundColor: colors.surfaceSecondary,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: "hidden",
  },
  thumb: { aspectRatio: 1, backgroundColor: colors.surfaceTertiary },
  img: { width: "100%", height: "100%" },
  ph: { flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: colors.brandTertiary },
  tag: { position: "absolute", top: 8, left: 8, backgroundColor: colors.brandPrimary, paddingHorizontal: 8, paddingVertical: 3, borderRadius: radius.pill },
  sold: { position: "absolute", top: 8, right: 8, backgroundColor: colors.accentSecondary, paddingHorizontal: 8, paddingVertical: 3, borderRadius: radius.pill },
  body: { padding: spacing.md, gap: 1 },
  meta: { flexDirection: "row", alignItems: "center", gap: 3, marginTop: 4 },
}));
