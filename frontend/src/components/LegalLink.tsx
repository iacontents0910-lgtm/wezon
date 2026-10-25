import React from "react";
import { Pressable, View } from "react-native";
import * as Clipboard from "expo-clipboard";
import { Text, useToast } from "@/src/components/ui";
import { Icon } from "@/src/components/Icon";
import { makeStyles, useTheme, spacing, radius } from "@/src/theme";

export const legalUrl = (slug: string) => `${(process.env.EXPO_PUBLIC_BACKEND_URL || "").replace(/\/$/, "")}/legal/${slug}`;

/** Public link of a legal page with one-tap copy. */
export function LegalLink({ slug }: { slug: string }) {
  const styles = useStyles();
  const { colors } = useTheme();
  const toast = useToast();
  const url = legalUrl(slug);
  const copy = async () => {
    await Clipboard.setStringAsync(url);
    toast("Lien copié");
  };
  return (
    <View style={styles.box}>
      <Icon name="link-variant" size={16} color={colors.muted} />
      <Text variant="caption" muted numberOfLines={1} selectable style={{ flex: 1 }} testID={`legal-url-${slug}`}>{url}</Text>
      <Pressable onPress={copy} hitSlop={8} style={styles.btn} testID={`legal-copy-${slug}`} accessibilityLabel="Copier le lien">
        <Icon name="content-copy" size={16} color={colors.brandPrimary} />
        <Text variant="caption" color={colors.brandPrimary}>Copier</Text>
      </Pressable>
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  box: { flexDirection: "row", alignItems: "center", gap: spacing.sm, paddingLeft: spacing.md, borderRadius: radius.sm, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surfaceTertiary },
  btn: { flexDirection: "row", alignItems: "center", gap: 4, minHeight: 40, paddingHorizontal: spacing.md },
}));
