import React, { useEffect, useState } from "react";
import { View, Modal, Pressable, TextInput, KeyboardAvoidingView, Platform } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Text, Button } from "@/src/components/ui";
import { makeStyles, useTheme, spacing, radius, fonts } from "@/src/theme";

/** Bottom sheet asking for a reason before a sensitive moderation action. */
export function ReasonSheet({
  visible, title, required, busy, onClose, onConfirm,
}: { visible: boolean; title: string; required?: boolean; busy?: boolean; onClose: () => void; onConfirm: (reason: string) => void }) {
  const styles = useStyles();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const [reason, setReason] = useState("");
  useEffect(() => { if (visible) setReason(""); }, [visible]);
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <Pressable style={styles.backdrop} onPress={onClose} />
        <View style={[styles.sheet, { paddingBottom: insets.bottom + spacing.lg }]}>
          <View style={styles.handle} />
          <Text variant="h2">{title}</Text>
          <Text variant="small" muted style={{ marginTop: 4, marginBottom: spacing.md }}>
            {required ? "Motif obligatoire — il sera communiqué au vendeur et conservé dans l'historique." : "Motif (facultatif) — conservé dans l'historique."}
          </Text>
          <TextInput testID="reason-input" value={reason} onChangeText={setReason} placeholder="Motif…" placeholderTextColor={colors.muted} multiline style={styles.input} />
          <Button title="Confirmer" onPress={() => onConfirm(reason.trim())} disabled={required && !reason.trim()} loading={busy} full style={{ marginTop: spacing.md }} testID="reason-confirm" />
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const useStyles = makeStyles((colors) => ({
  backdrop: { flex: 1, backgroundColor: "rgba(0,0,0,0.45)" },
  sheet: { backgroundColor: colors.surface, borderTopLeftRadius: radius.lg, borderTopRightRadius: radius.lg, padding: spacing.lg },
  handle: { width: 40, height: 4, borderRadius: 2, backgroundColor: colors.border, alignSelf: "center", marginBottom: spacing.lg },
  input: { backgroundColor: colors.surfaceTertiary, borderRadius: radius.sm, borderWidth: 1, borderColor: colors.border, padding: spacing.md, minHeight: 90, textAlignVertical: "top", color: colors.onSurface, fontFamily: fonts.text, fontSize: 15 },
}));
