import React, { useEffect, useState } from "react";
import { View } from "react-native";
import { Text } from "@/src/components/ui";
import { Icon } from "@/src/components/Icon";
import { shortDate } from "@/src/labels";
import { makeStyles, useTheme, spacing, radius, fonts } from "@/src/theme";

function left(ms: number) {
  const s = Math.max(0, Math.floor(ms / 1000));
  const d = Math.floor(s / 86400), h = Math.floor((s % 86400) / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60;
  return `${d ? `${d} j ` : ""}${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(sec).padStart(2, "0")}`;
}

/** Chat suspension notice with live countdown. Calls onEnd when the suspension expires. */
export function SuspensionBanner({ startedAt, endsAt, onEnd }: { startedAt?: string; endsAt: string; onEnd: () => void }) {
  const styles = useStyles();
  const { colors } = useTheme();
  const [now, setNow] = useState(Date.now());
  const end = new Date(endsAt).getTime();
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  useEffect(() => { if (now >= end) onEnd(); }, [now, end, onEnd]);
  return (
    <View style={styles.box} testID="chat-suspended">
      <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
        <Icon name="message-lock-outline" size={22} color={colors.error} />
        <Text variant="label" color={colors.error}>Messagerie temporairement suspendue</Text>
      </View>
      <Text variant="small">Une tentative de partage de coordonnées permettant de poursuivre un échange en dehors de KWABO a été détectée. Par mesure de sécurité, votre accès à la messagerie est temporairement suspendu.</Text>
      <Text variant="caption" muted>Début : {shortDate(startedAt)} · Fin prévue : {shortDate(endsAt)}</Text>
      <Text variant="h2" color={colors.error} style={{ fontFamily: fonts.displayBold }} testID="suspension-countdown">{left(end - now)}</Text>
      <Text variant="caption" muted>Pour vos transactions, utilisez les fonctionnalités sécurisées de KWABO.</Text>
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  box: { margin: spacing.lg, padding: spacing.md, gap: spacing.sm, borderRadius: radius.md, backgroundColor: colors.errorBg, borderWidth: 1, borderColor: colors.error },
}));
