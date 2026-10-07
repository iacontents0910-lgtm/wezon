import React from "react";
import {
  Text as RNText,
  View,
  Pressable,
  ActivityIndicator,
  TextInput,
  TextProps,
  PressableProps,
  ViewStyle,
  StyleProp,
} from "react-native";
import * as Haptics from "expo-haptics";
import { makeStyles, useTheme, spacing, radius, fonts } from "@/src/theme";
import { Icon } from "@/src/components/Icon";

/* ---------------- Text ---------------- */
type Variant = "display" | "h1" | "h2" | "h3" | "price" | "body" | "small" | "label" | "caption";
const SIZES: Record<Variant, { size: number; font: string; line: number }> = {
  display: { size: 30, font: fonts.displayBold, line: 36 },
  h1: { size: 24, font: fonts.displayBold, line: 30 },
  h2: { size: 20, font: fonts.displayBold, line: 26 },
  h3: { size: 16, font: fonts.textBold, line: 22 },
  price: { size: 20, font: fonts.displayBold, line: 24 },
  body: { size: 15, font: fonts.text, line: 22 },
  small: { size: 13, font: fonts.text, line: 18 },
  label: { size: 14, font: fonts.textMedium, line: 18 },
  caption: { size: 12, font: fonts.text, line: 16 },
};

export function Text({
  variant = "body",
  color,
  muted,
  style,
  children,
  ...rest
}: TextProps & { variant?: Variant; color?: string; muted?: boolean }) {
  const { colors } = useTheme();
  const s = SIZES[variant];
  return (
    <RNText
      style={[
        { fontSize: s.size, lineHeight: s.line, fontFamily: s.font, color: color || (muted ? colors.muted : colors.onSurface) },
        style,
      ]}
      {...rest}
    >
      {children}
    </RNText>
  );
}

/* ---------------- Button ---------------- */
type BtnKind = "primary" | "secure" | "secondary" | "ghost" | "accent";
export function Button({
  title,
  onPress,
  kind = "primary",
  icon,
  loading,
  disabled,
  style,
  testID,
  full,
}: {
  title: string;
  onPress?: () => void;
  kind?: BtnKind;
  icon?: string;
  loading?: boolean;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
  testID?: string;
  full?: boolean;
}) {
  const { colors } = useTheme();
  const map: Record<BtnKind, { bg: string; fg: string; border?: string }> = {
    primary: { bg: colors.brandPrimary, fg: colors.onBrandPrimary },
    secure: { bg: colors.brandPrimary, fg: colors.onBrandPrimary },
    accent: { bg: colors.accentPrimary, fg: colors.onAccentPrimary },
    secondary: { bg: colors.brandTertiary, fg: colors.onBrandTertiary },
    ghost: { bg: "transparent", fg: colors.onSurface, border: colors.border },
  };
  const c = map[kind];
  const handle = () => {
    if (disabled || loading) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    onPress?.();
  };
  return (
    <Pressable
      testID={testID}
      onPress={handle}
      disabled={disabled || loading}
      style={[
        {
          backgroundColor: c.bg,
          borderWidth: c.border ? 1 : 0,
          borderColor: c.border,
          borderRadius: radius.sm,
          paddingVertical: 14,
          paddingHorizontal: spacing.lg,
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "center",
          gap: spacing.sm,
          opacity: disabled ? 0.5 : 1,
          minHeight: 48,
          alignSelf: full ? "stretch" : undefined,
        },
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={c.fg} />
      ) : (
        <>
          {kind === "secure" ? <Icon name="shield-check" size={18} color={c.fg} /> : icon ? <Icon name={icon} size={18} color={c.fg} /> : null}
          <RNText style={{ color: c.fg, fontFamily: fonts.textBold, fontSize: 15 }}>{title}</RNText>
        </>
      )}
    </Pressable>
  );
}

/* ---------------- Card ---------------- */
export function Card({ children, style, onPress, testID }: { children: React.ReactNode; style?: StyleProp<ViewStyle>; onPress?: () => void; testID?: string }) {
  const { colors } = useTheme();
  const base: ViewStyle = {
    backgroundColor: colors.surfaceSecondary,
    borderRadius: radius.md,
    padding: spacing.lg,
    borderWidth: 1,
    borderColor: colors.border,
  };
  if (onPress)
    return (
      <Pressable testID={testID} onPress={onPress} style={[base, style]}>
        {children}
      </Pressable>
    );
  return <View style={[base, style]}>{children}</View>;
}

/* ---------------- Pill / Badge ---------------- */
export function Pill({ label, icon, tone = "brand" }: { label: string; icon?: string; tone?: "brand" | "verified" | "muted" | "accent" }) {
  const { colors } = useTheme();
  const tones = {
    brand: { bg: colors.brandTertiary, fg: colors.onBrandTertiary },
    verified: { bg: colors.brandTertiary, fg: colors.brandSecondary },
    muted: { bg: colors.surfaceTertiary, fg: colors.onSurfaceTertiary },
    accent: { bg: colors.accentTint, fg: colors.accentSecondary },
  }[tone];
  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: 4,
        backgroundColor: tones.bg,
        paddingHorizontal: 10,
        paddingVertical: 5,
        borderRadius: radius.pill,
      }}
    >
      {icon ? <Icon name={icon} size={13} color={tones.fg} /> : null}
      <RNText style={{ color: tones.fg, fontSize: 12, fontFamily: fonts.textMedium }}>{label}</RNText>
    </View>
  );
}

/* ---------------- Notice ---------------- */
export function Notice({ children, tone = "brand", icon }: { children: React.ReactNode; tone?: "brand" | "warning" | "info" | "success" | "error"; icon?: string }) {
  const { colors } = useTheme();
  const map = {
    brand: { bg: colors.brandTertiary, fg: colors.brandPrimary },
    warning: { bg: colors.warningBg, fg: colors.warning },
    info: { bg: colors.infoBg, fg: colors.info },
    success: { bg: colors.successBg, fg: colors.success },
    error: { bg: colors.errorBg, fg: colors.error },
  }[tone];
  return (
    <View style={{ flexDirection: "row", gap: spacing.sm, backgroundColor: map.bg, padding: spacing.md, borderRadius: radius.sm }}>
      {icon ? <Icon name={icon} size={18} color={map.fg} /> : null}
      <RNText style={{ flex: 1, color: map.fg, fontSize: 13, lineHeight: 19, fontFamily: fonts.text }}>{children}</RNText>
    </View>
  );
}

/* ---------------- Field ---------------- */
export const useFieldStyles = makeStyles((colors) => ({
  wrap: { gap: 6 },
  label: { color: colors.onSurfaceSecondary, fontFamily: fonts.textMedium, fontSize: 13 },
  input: {
    backgroundColor: colors.surfaceTertiary,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: spacing.md,
    paddingVertical: 12,
    color: colors.onSurface,
    fontFamily: fonts.text,
    fontSize: 15,
    minHeight: 48,
  },
  err: { borderColor: colors.error },
  errText: { color: colors.error, fontSize: 12, fontFamily: fonts.text },
}));

export function Field({
  label,
  error,
  ...props
}: React.ComponentProps<typeof TextInput> & { label?: string; error?: string }) {
  const styles = useFieldStyles();
  const { colors } = useTheme();
  const isPassword = !!props.secureTextEntry;
  const [visible, setVisible] = React.useState(false);
  return (
    <View style={styles.wrap}>
      {label ? <RNText style={styles.label}>{label}</RNText> : null}
      <View>
        <TextInput
          placeholderTextColor={colors.muted}
          style={[styles.input, error ? styles.err : null, props.multiline ? { minHeight: 96, textAlignVertical: "top" } : null, isPassword ? { paddingRight: 52 } : null]}
          {...props}
          secureTextEntry={isPassword && !visible}
        />
        {isPassword ? (
          <Pressable
            testID={props.testID ? `${props.testID}-toggle` : "password-toggle"}
            onPress={() => setVisible((v) => !v)}
            accessibilityRole="button"
            accessibilityLabel={visible ? "Masquer le mot de passe" : "Afficher le mot de passe"}
            aria-label={visible ? "Masquer le mot de passe" : "Afficher le mot de passe"}
            focusable
            hitSlop={8}
            style={{ position: "absolute", right: 4, top: 0, bottom: 0, width: 44, alignItems: "center", justifyContent: "center" }}
          >
            <Icon name={visible ? "eye-off-outline" : "eye-outline"} size={22} color={colors.onSurfaceSecondary} />
          </Pressable>
        ) : null}
      </View>
      {error ? <RNText style={styles.errText}>{error}</RNText> : null}
    </View>
  );
}

/* ---------------- EmptyState ---------------- */
export function EmptyState({ icon = "inbox-outline", title, subtitle, action }: { icon?: string; title: string; subtitle?: string; action?: React.ReactNode }) {
  const { colors } = useTheme();
  return (
    <View style={{ alignItems: "center", padding: spacing["2xl"], gap: spacing.sm }}>
      <View style={{ width: 72, height: 72, borderRadius: radius.pill, backgroundColor: colors.brandTertiary, alignItems: "center", justifyContent: "center" }}>
        <Icon name={icon} size={34} color={colors.brandPrimary} />
      </View>
      <Text variant="h3" style={{ marginTop: spacing.sm, textAlign: "center" }}>{title}</Text>
      {subtitle ? <Text variant="small" muted style={{ textAlign: "center" }}>{subtitle}</Text> : null}
      {action ? <View style={{ marginTop: spacing.md }}>{action}</View> : null}
    </View>
  );
}

/* ---------------- Toast (simple context) ---------------- */
const ToastCtx = React.createContext<(msg: string) => void>(() => {});
export const useToast = () => React.useContext(ToastCtx);

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [msg, setMsg] = React.useState<string | null>(null);
  const { colors } = useTheme();
  const show = React.useCallback((m: string) => {
    setMsg(m);
    setTimeout(() => setMsg(null), 2600);
  }, []);
  return (
    <ToastCtx.Provider value={show}>
      {children}
      {msg ? (
        <View pointerEvents="none" style={{ position: "absolute", bottom: 90, left: spacing.lg, right: spacing.lg, alignItems: "center", zIndex: 9999 }}>
          <View style={{ backgroundColor: colors.surfaceInverse, paddingHorizontal: spacing.lg, paddingVertical: spacing.md, borderRadius: radius.pill, maxWidth: "100%" }}>
            <RNText style={{ color: colors.onSurfaceInverse, fontFamily: fonts.textMedium, fontSize: 14, textAlign: "center" }}>{msg}</RNText>
          </View>
        </View>
      ) : null}
    </ToastCtx.Provider>
  );
}
