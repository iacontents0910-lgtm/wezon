import React, { useRef, useState } from "react";
import { View, ScrollView, Pressable, type ScrollViewInstance } from "react-native";
import { Text, Notice } from "@/src/components/ui";
import { Icon } from "@/src/components/Icon";
import { LegalLink } from "@/src/components/LegalLink";
import { shortDate } from "@/src/labels";
import { makeStyles, useTheme, spacing, radius, fonts } from "@/src/theme";

function Body({ text }: { text: string }) {
  const { colors } = useTheme();
  return (
    <View style={{ gap: spacing.sm }}>
      {text.split(/\n\n+/).map((block, i) => {
        const lines = block.split("\n");
        if (lines.every((l) => l.startsWith("- "))) {
          return (
            <View key={i} style={{ gap: 6 }}>
              {lines.map((l, j) => (
                <View key={j} style={{ flexDirection: "row", gap: spacing.sm }}>
                  <Text variant="body" color={colors.accentPrimary}>•</Text>
                  <Text variant="body" style={{ flex: 1, lineHeight: 22 }}>{l.slice(2)}</Text>
                </View>
              ))}
            </View>
          );
        }
        return <Text key={i} variant="body" style={{ lineHeight: 22 }}>{block}</Text>;
      })}
    </View>
  );
}

/** Mobile-first legal document: header, clickable table of contents, accordions, review flags, contact. */
export function LegalDocument({ doc, embedded }: { doc: any; embedded?: boolean }) {
  const styles = useStyles();
  const { colors } = useTheme();
  const scroll = useRef<ScrollViewInstance>(null);
  const ys = useRef<Record<string, number>>({});
  const [open, setOpen] = useState<Record<string, boolean>>({ [doc.sections[0]?.id]: true });

  const goTo = (id: string) => {
    setOpen((o) => ({ ...o, [id]: true }));
    setTimeout(() => scroll.current?.scrollTo({ y: Math.max(0, (ys.current[id] || 0) - 8), animated: true }), 50);
  };

  const content = (
    <View style={{ gap: spacing.md }}>
      <Text variant="h1">{doc.title}</Text>
      <Text variant="caption" muted testID="legal-updated">Version {doc.version} · Dernière mise à jour : {shortDate(doc.updated_at).split(" ").slice(0, 3).join(" ")} · En vigueur depuis le {shortDate(doc.effective_at).split(" ").slice(0, 3).join(" ")}</Text>
      {!embedded ? <LegalLink slug={doc.slug} /> : null}
      {doc.draft_notice ? <Notice tone="warning" icon="scale-balance">{doc.draft_notice}</Notice> : null}
      {!embedded ? (
        <View style={styles.toc}>
          <Text variant="label" style={{ marginBottom: spacing.xs }}>Sommaire</Text>
          {doc.sections.map((s: any) => (
            <Pressable key={s.id} onPress={() => goTo(s.id)} style={{ paddingVertical: 6 }} testID={`toc-${s.id}`}>
              <Text variant="small" color={colors.brandPrimary}>{s.title}</Text>
            </Pressable>
          ))}
        </View>
      ) : null}
      {doc.sections.map((s: any) => {
        const isOpen = !!open[s.id];
        return (
          <View key={s.id} onLayout={(e) => (ys.current[s.id] = e.nativeEvent.layout.y)} style={styles.section}>
            <Pressable testID={`section-${s.id}`} accessibilityRole="button" accessibilityState={{ expanded: isOpen }}
              onPress={() => setOpen((o) => ({ ...o, [s.id]: !isOpen }))} style={styles.sectionHead}>
              <Text variant="h3" style={{ flex: 1 }}>{s.title}</Text>
              <Icon name={isOpen ? "chevron-up" : "chevron-down"} size={22} color={colors.muted} />
            </Pressable>
            {isOpen ? (
              <View style={{ paddingHorizontal: spacing.md, paddingBottom: spacing.md, gap: spacing.sm }}>
                {s.review ? (
                  <View style={styles.review}><Icon name="scale-balance" size={14} color={colors.warning} /><Text variant="caption" color={colors.warning}>Passage à valider par un juriste au Bénin</Text></View>
                ) : null}
                <Body text={s.body} />
              </View>
            ) : null}
          </View>
        );
      })}
      <View style={styles.contact}>
        <Text variant="label">Une question ?</Text>
        <Text variant="small" muted>{doc.contact}</Text>
      </View>
    </View>
  );
  if (embedded) return content;
  return <ScrollView ref={scroll} contentContainerStyle={{ padding: spacing.lg, paddingBottom: spacing["2xl"] }}>{content}</ScrollView>;
}

const useStyles = makeStyles((colors) => ({
  toc: { padding: spacing.md, borderRadius: radius.md, backgroundColor: colors.brandTertiary },
  section: { borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surfaceSecondary, overflow: "hidden" },
  sectionHead: { flexDirection: "row", alignItems: "center", gap: spacing.sm, padding: spacing.md, minHeight: 48 },
  review: { flexDirection: "row", alignItems: "center", gap: 6, alignSelf: "flex-start", backgroundColor: colors.warningBg, paddingHorizontal: spacing.sm, paddingVertical: 4, borderRadius: radius.pill },
  contact: { padding: spacing.md, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, gap: 4, fontFamily: fonts.text },
}));
