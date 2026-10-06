import React from "react";
import { View, Pressable } from "react-native";
import { useRouter } from "expo-router";
import { Text, Pill } from "@/src/components/ui";
import { Icon } from "@/src/components/Icon";
import { fcfa } from "@/src/format";
import { shortDate } from "@/src/labels";
import { makeStyles, useTheme, spacing, radius } from "@/src/theme";

/** Compact order row for admin lists; opens the shared order screen (staff view). */
export function OrderRow({ o }: { o: any }) {
  const router = useRouter();
  const styles = useStyles();
  const { colors } = useTheme();
  return (
    <Pressable testID={`order-${o.order_id}`} onPress={() => router.push(`/commande/${o.order_id}`)} style={styles.row}>
      <View style={{ flex: 1, gap: 4 }}>
        <Text variant="label" numberOfLines={1}>{o.listing?.title}</Text>
        <Text variant="caption" muted>{o.order_id} · {o.buyer?.name} → {o.seller?.name} · {shortDate(o.created_at)}</Text>
        <View style={{ flexDirection: "row", gap: 6, flexWrap: "wrap" }}>
          <Pill label={o.status_label} tone={o.receipt_confirmed ? "verified" : "accent"} icon={o.funds_locked ? "lock-outline" : "check"} />
          <Pill label={fcfa(o.breakdown?.buyerTotal || o.item_price)} tone="muted" />
        </View>
      </View>
      <Icon name="chevron-right" size={22} color={colors.muted} />
    </Pressable>
  );
}

const useStyles = makeStyles((colors) => ({
  row: { flexDirection: "row", alignItems: "center", gap: spacing.md, padding: spacing.md, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surfaceSecondary },
}));
