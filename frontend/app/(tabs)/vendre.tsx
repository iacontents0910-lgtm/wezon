import React, { useState } from "react";
import { View, ScrollView, Pressable, Platform, KeyboardAvoidingView } from "react-native";
import { Image } from "expo-image";
import { useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { AppHeader } from "@/src/components/AppHeader";
import { Text, Button, Field, Notice, useToast } from "@/src/components/ui";
import { Icon } from "@/src/components/Icon";
import { PhotoPicker, PhotoItem } from "@/src/components/PhotoPicker";
import { SellerDeclaration, ProofDoc } from "@/src/components/SellerDeclaration";
import { useAuth } from "@/src/auth";
import { api, fileUrl } from "@/src/api";
import { fcfa } from "@/src/format";
import { makeStyles, useTheme, spacing, radius, fonts } from "@/src/theme";

const STEPS = ["Catégorie", "Infos", "État", "Photos", "Lieu", "Déclaration", "Résumé"];

export default function Vendre() {
  const router = useRouter();
  const styles = useStyles();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { user } = useAuth();
  const qc = useQueryClient();
  const toast = useToast();
  const meta = useQuery({ queryKey: ["meta"], queryFn: () => api.get("/meta") });

  const [step, setStep] = useState(0);
  const [category, setCategory] = useState("");
  const [subcategory, setSubcategory] = useState("");
  const [title, setTitle] = useState("");
  const [brand, setBrand] = useState("");
  const [model, setModel] = useState("");
  const [description, setDescription] = useState("");
  const [price, setPrice] = useState("");
  const [condition, setCondition] = useState<"new" | "used" | "">("");
  const [grade, setGrade] = useState("");
  const [note, setNote] = useState("");
  const [items, setItems] = useState<PhotoItem[]>([]);
  const photos = items.filter((x) => x.status === "done" && x.path).map((x) => x.path as string);
  const [serial, setSerial] = useState("");
  const [accepted, setAccepted] = useState<Record<string, boolean>>({});
  const [proofs, setProofs] = useState<ProofDoc[]>([]);
  const [city, setCity] = useState(user?.city || "");
  const [modes, setModes] = useState<string[]>(["hand"]);
  const [fee, setFee] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const cats = meta.data?.categories || [];
  const cities = meta.data?.cities || [];
  const activeCat = cats.find((c: any) => c.slug === category);
  const allAccepted = ["ownership", "responsibility", "legality"].every((k) => accepted[k]);

  const validate = (): string | null => {
    if (step === 0 && (!category || !subcategory)) return "Choisissez une catégorie et une sous-catégorie.";
    if (step === 1) {
      if (title.trim().length < 5) return "Titre trop court (5 caractères min).";
      if (description.trim().length < 20) return "Décrivez l'article (20 caractères min).";
      const p = parseInt(price.replace(/\D/g, ""), 10);
      if (!p || p < 500) return "Indiquez un prix valide (500 FCFA min).";
    }
    if (step === 2) {
      if (!condition) return "Indiquez l'état de l'article.";
      if (condition === "used" && !grade) return "Choisissez l'état précis.";
    }
    if (step === 3) {
      if (items.some((x) => x.status === "uploading")) return "Patientez : envoi des photos en cours.";
      if (photos.length < 1) return "Ajoutez au moins une photo envoyée avec succès.";
    }
    if (step === 4) {
      if (!city) return "Choisissez la ville.";
      if (modes.length === 0) return "Choisissez un mode de remise.";
    }
    if (step === 5 && !allAccepted) return "Cochez les trois déclarations obligatoires pour continuer.";
    return null;
  };

  const next = () => {
    const e = validate();
    if (e) return setErr(e);
    setErr(null);
    setStep((s) => Math.min(s + 1, STEPS.length - 1));
  };

  const publish = async () => {
    if (!allAccepted) return setErr("Les trois déclarations du vendeur sont obligatoires.");
    setBusy(true);
    setErr(null);
    try {
      await api.post("/listings", {
        title: title.trim(), category, subcategory, brand, model, serial_number: serial.trim(),
        price: parseInt(price.replace(/\D/g, ""), 10),
        city, hood: "", condition, grade: condition === "used" ? grade : null, note,
        description: description.trim(), delivery_modes: modes,
        delivery_fee: modes.includes("local") ? parseInt(fee.replace(/\D/g, ""), 10) || 0 : 0,
        attributes: {}, photos, quantity: 1,
        declarations: accepted, proof_doc_ids: proofs.map((p) => p.doc_id),
      });
      qc.invalidateQueries({ queryKey: ["my-listings"] });
      toast("Annonce envoyée en modération · déclaration générée");
      reset();
      router.push("/mes-annonces");
    } catch (e: any) {
      setErr(e.message || "Publication impossible.");
    } finally {
      setBusy(false);
    }
  };

  const reset = () => {
    setStep(0); setCategory(""); setSubcategory(""); setTitle(""); setBrand(""); setModel("");
    setDescription(""); setPrice(""); setCondition(""); setGrade(""); setNote(""); setItems([]); setModes(["hand"]); setFee("");
    setSerial(""); setAccepted({}); setProofs([]);
  };

  const toggleMode = (m: string) => setModes((cur) => (cur.includes(m) ? cur.filter((x) => x !== m) : [...cur, m]));

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: colors.surface }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <AppHeader title="Vendre un article" />
      {/* Progress */}
      <View style={styles.progress}>
        {STEPS.map((s, i) => (
          <View key={s} style={{ flex: 1, alignItems: "center", gap: 4 }}>
            <View style={[styles.pdot, { backgroundColor: i <= step ? colors.brandPrimary : colors.surfaceTertiary }]}>
              {i < step ? <Icon name="check" size={12} color={colors.onBrandPrimary} /> : <Text variant="caption" color={i <= step ? colors.onBrandPrimary : colors.muted}>{i + 1}</Text>}
            </View>
            <Text variant="caption" color={i === step ? colors.brandPrimary : colors.muted} style={{ fontSize: 10 }}>{s}</Text>
          </View>
        ))}
      </View>

      <ScrollView contentContainerStyle={{ padding: spacing.lg, paddingBottom: insets.bottom + 100 }} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        {err ? <View style={{ marginBottom: spacing.md }}><Notice tone="error" icon="alert-circle-outline">{err}</Notice></View> : null}

        {step === 0 && (
          <View style={{ gap: spacing.md }}>
            <Text variant="h3">Catégorie</Text>
            <View style={styles.wrapChips}>
              {cats.map((c: any) => (
                <Chip key={c.slug} label={c.name} active={category === c.slug} onPress={() => { setCategory(c.slug); setSubcategory(""); }} />
              ))}
            </View>
            {activeCat ? (
              <>
                <Text variant="h3" style={{ marginTop: spacing.md }}>Sous-catégorie</Text>
                <View style={styles.wrapChips}>
                  {activeCat.subs.map((s: any) => (
                    <Chip key={s.slug} label={s.name} active={subcategory === s.slug} onPress={() => setSubcategory(s.slug)} />
                  ))}
                </View>
              </>
            ) : null}
          </View>
        )}

        {step === 1 && (
          <View style={{ gap: spacing.md }}>
            <Field label="Titre de l'annonce" value={title} onChangeText={setTitle} placeholder="iPhone 13 128 Go bleu" testID="sell-title" />
            <View style={{ flexDirection: "row", gap: spacing.md }}>
              <View style={{ flex: 1 }}><Field label="Marque" value={brand} onChangeText={setBrand} placeholder="Apple" /></View>
              <View style={{ flex: 1 }}><Field label="Modèle" value={model} onChangeText={setModel} placeholder="iPhone 13" /></View>
            </View>
            <Field label="Description" value={description} onChangeText={setDescription} placeholder="Décrivez l'article, les accessoires…" multiline testID="sell-desc" />
            <Field label="Prix (FCFA)" value={price} onChangeText={setPrice} placeholder="285000" keyboardType="number-pad" testID="sell-price" />
            <Field label="Numéro de série (facultatif)" value={serial} onChangeText={setSerial} placeholder="IMEI, n° de châssis…" testID="sell-serial" />
          </View>
        )}

        {step === 2 && (
          <View style={{ gap: spacing.md }}>
            <Text variant="h3">État de l'article</Text>
            <View style={{ flexDirection: "row", gap: spacing.md }}>
              <ChoiceCard label="Neuf" active={condition === "new"} onPress={() => setCondition("new")} icon="star-four-points-outline" />
              <ChoiceCard label="Occasion" active={condition === "used"} onPress={() => setCondition("used")} icon="recycle" />
            </View>
            {condition === "used" && (
              <>
                <Text variant="label" style={{ marginTop: spacing.sm }}>Niveau d'usure</Text>
                <View style={styles.wrapChips}>
                  {["Comme neuf", "Très bon état", "Bon état", "État correct"].map((g) => (
                    <Chip key={g} label={g} active={grade === g} onPress={() => setGrade(g)} />
                  ))}
                </View>
                <Field label="Précisions sur l'état" value={note} onChangeText={setNote} placeholder="Rayures, batterie, accessoires…" multiline />
              </>
            )}
          </View>
        )}

        {step === 3 && <PhotoPicker items={items} setItems={setItems} />}

        {step === 4 && (
          <View style={{ gap: spacing.md }}>
            <Text variant="h3">Localisation</Text>
            <View style={styles.wrapChips}>
              {cities.map((c: string) => <Chip key={c} label={c} active={city === c} onPress={() => setCity(c)} />)}
            </View>
            <Text variant="h3" style={{ marginTop: spacing.sm }}>Remise</Text>
            <ChoiceRow label="Remise en main propre" active={modes.includes("hand")} onPress={() => toggleMode("hand")} />
            <ChoiceRow label="Livraison locale" active={modes.includes("local")} onPress={() => toggleMode("local")} />
            {modes.includes("local") ? <Field label="Frais de livraison (FCFA)" value={fee} onChangeText={setFee} placeholder="0 si offerte" keyboardType="number-pad" /> : null}
          </View>
        )}

        {step === 5 && <SellerDeclaration accepted={accepted} setAccepted={setAccepted} proofs={proofs} setProofs={setProofs} />}

        {step === 6 && (
          <View style={{ gap: spacing.md }}>
            <Text variant="h3">Résumé</Text>
            {photos[0] ? <Image source={{ uri: fileUrl(photos[0]) }} style={styles.summaryImg} contentFit="cover" /> : null}
            <SummaryRow label="Titre" value={title} />
            <SummaryRow label="Prix" value={fcfa(parseInt(price.replace(/\D/g, ""), 10) || 0)} />
            <SummaryRow label="État" value={condition === "new" ? "Neuf" : grade} />
            <SummaryRow label="Photos" value={`${photos.length}`} />
            <SummaryRow label="Ville" value={city} />
            <SummaryRow label="Remise" value={modes.map((m) => (m === "hand" ? "Main propre" : "Livraison")).join(" · ")} />
            <SummaryRow label="Déclarations" value={allAccepted ? "3/3 acceptées" : "Incomplètes"} />
            <SummaryRow label="Justificatif" value={proofs.length ? `${proofs.length} document(s) privé(s)` : "Déclaration seule"} />
            <Notice tone="info" icon="clock-outline">Votre annonce sera visible après validation par la modération KWABO. Une déclaration du vendeur (PDF) sera générée et conservée.</Notice>
          </View>
        )}
      </ScrollView>

      {/* Sticky footer */}
      <View style={[styles.footer, { paddingBottom: (insets.bottom || spacing.md) + 64 }]}>
        {step > 0 ? <Button title="Retour" kind="ghost" onPress={() => { setErr(null); setStep((s) => s - 1); }} style={{ flex: 1 }} /> : null}
        {step < STEPS.length - 1 ? (
          <Button title="Suivant" onPress={next} style={{ flex: 2 }} testID="sell-next" />
        ) : (
          <Button title="Publier l'annonce" kind="secure" onPress={publish} loading={busy} disabled={!allAccepted} style={{ flex: 2 }} testID="sell-publish" />
        )}
      </View>
    </KeyboardAvoidingView>
  );
}

function Chip({ label, active, onPress }: { label: string; active: boolean; onPress: () => void }) {
  const { colors } = useTheme();
  return (
    <Pressable onPress={onPress} style={{ paddingHorizontal: spacing.md, paddingVertical: 10, borderRadius: radius.pill, backgroundColor: active ? colors.brandPrimary : colors.surfaceTertiary, borderWidth: 1, borderColor: active ? colors.brandPrimary : colors.border }}>
      <Text variant="small" color={active ? colors.onBrandPrimary : colors.onSurfaceTertiary} style={{ fontFamily: active ? fonts.textBold : fonts.text }}>{label}</Text>
    </Pressable>
  );
}
function ChoiceCard({ label, active, onPress, icon }: { label: string; active: boolean; onPress: () => void; icon: string }) {
  const { colors } = useTheme();
  return (
    <Pressable onPress={onPress} style={{ flex: 1, alignItems: "center", gap: 6, paddingVertical: spacing.lg, borderRadius: radius.md, backgroundColor: active ? colors.brandTertiary : colors.surfaceSecondary, borderWidth: 1.5, borderColor: active ? colors.brandPrimary : colors.border }}>
      <Icon name={icon} size={26} color={active ? colors.brandPrimary : colors.muted} />
      <Text variant="label" color={active ? colors.brandPrimary : colors.onSurface}>{label}</Text>
    </Pressable>
  );
}
function ChoiceRow({ label, active, onPress }: { label: string; active: boolean; onPress: () => void }) {
  const { colors } = useTheme();
  return (
    <Pressable onPress={onPress} style={{ flexDirection: "row", alignItems: "center", gap: spacing.md, padding: spacing.md, borderRadius: radius.sm, backgroundColor: colors.surfaceSecondary, borderWidth: 1, borderColor: active ? colors.brandPrimary : colors.border }}>
      <Icon name={active ? "checkbox-marked" : "checkbox-blank-outline"} size={22} color={active ? colors.brandPrimary : colors.muted} />
      <Text variant="label">{label}</Text>
    </Pressable>
  );
}
function SummaryRow({ label, value }: { label: string; value: string }) {
  const { colors } = useTheme();
  return (
    <View style={{ flexDirection: "row", justifyContent: "space-between", paddingVertical: 6, borderBottomWidth: 1, borderBottomColor: colors.divider }}>
      <Text variant="small" muted>{label}</Text>
      <Text variant="label" style={{ flex: 1, textAlign: "right" }} numberOfLines={1}>{value || "—"}</Text>
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  progress: { flexDirection: "row", paddingHorizontal: spacing.md, paddingVertical: spacing.md, borderBottomWidth: 1, borderBottomColor: colors.border },
  pdot: { width: 26, height: 26, borderRadius: 13, alignItems: "center", justifyContent: "center" },
  wrapChips: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
  summaryImg: { width: "100%", height: 180, borderRadius: radius.md, backgroundColor: colors.surfaceTertiary },
  footer: { flexDirection: "row", gap: spacing.md, padding: spacing.lg, borderTopWidth: 1, borderTopColor: colors.border, backgroundColor: colors.surface },
}));
