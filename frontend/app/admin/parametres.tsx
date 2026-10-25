import React, { useState, useEffect } from "react";
import { View, ScrollView } from "react-native";
import { useQuery } from "@tanstack/react-query";
import { AppHeader } from "@/src/components/AppHeader";
import { Text, Button, Field, Notice, useToast } from "@/src/components/ui";
import { api } from "@/src/api";
import { useAuth } from "@/src/auth";
import { makeStyles, useTheme, spacing, radius } from "@/src/theme";

const FIELDS: [string, string, string][] = [
  ["commission_bps", "Commission KWABO", "points de base (500 = 5 %)"],
  ["collection_bps", "Frais Mobile Money", "points de base (195 = 1,95 %)"],
  ["floor_bps", "Plancher de négociation", "points de base (5000 = 50 %)"],
  ["max_rounds", "Tours de négociation max", "nombre"],
  ["seller_delay_hours", "Délai vendeur (h)", "heures avant expédition"],
  ["protection_hours", "Fenêtre de protection (h)", "heures avant libération auto"],
  ["four_eyes_threshold", "Seuil double validation", "FCFA pour versements"],
  ["contact_permission_hours", "Durée d'autorisation des coordonnées", "heures (défaut 72)"],
];
const TEXT_FIELDS: [string, string][] = [
  ["company_name", "Raison sociale"], ["company_sigle", "Sigle"], ["company_legal_form", "Forme juridique"],
  ["company_rccm", "RCCM"], ["company_rccm_office", "Greffe du RCCM"], ["company_ifu", "IFU"], ["company_manager", "Gérant"],
  ["company_address", "Adresse"], ["company_phone", "Téléphone"], ["company_email", "E-mail"],
  ["terms_version", "Version des CGU applicables"],
];

export default function Parametres() {
  const styles = useStyles();
  const { colors } = useTheme();
  const { user } = useAuth();
  const toast = useToast();
  const q = useQuery({ queryKey: ["admin-settings"], queryFn: () => api.get("/admin/settings") });
  const [vals, setVals] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const isSuper = ["admin", "super_admin"].includes(user?.role || "");

  useEffect(() => {
    if (q.data) {
      const v: Record<string, string> = {};
      FIELDS.forEach(([k]) => (v[k] = String(q.data[k])));
      TEXT_FIELDS.forEach(([k]) => (v[k] = q.data[k] ?? ""));
      setVals(v);
    }
  }, [q.data]);

  const save = async () => {
    setBusy(true);
    try {
      const body: Record<string, number | string> = {};
      FIELDS.forEach(([k]) => (body[k] = parseInt(vals[k], 10)));
      TEXT_FIELDS.forEach(([k]) => (body[k] = vals[k] || ""));
      await api.patch("/admin/settings", body);
      toast("Paramètres enregistrés");
      q.refetch();
    } catch (e: any) { toast(e.message || "Impossible"); }
    finally { setBusy(false); }
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.surface }}>
      <AppHeader title="Paramètres" back />
      <ScrollView contentContainerStyle={{ padding: spacing.lg }}>
        <View style={{ marginBottom: spacing.lg }}>
          <Notice tone="info" icon="information-outline">Version actuelle : {q.data?.version}. Chaque modification est tracée dans le journal d'audit.</Notice>
        </View>
        {!isSuper ? <View style={{ marginBottom: spacing.lg }}><Notice tone="warning" icon="lock-outline">Lecture seule — réservé au super administrateur.</Notice></View> : null}
        <View style={{ gap: spacing.md }}>
          {FIELDS.map(([k, label, hint]) => (
            <View key={k}>
              <Field label={label} value={vals[k] || ""} onChangeText={(t) => setVals((v) => ({ ...v, [k]: t.replace(/\D/g, "") }))} keyboardType="number-pad" editable={isSuper} testID={`setting-${k}`} />
              <Text variant="caption" muted style={{ marginTop: 2 }}>{hint}</Text>
            </View>
          ))}
        </View>
        <Text variant="h3" style={{ marginTop: spacing.xl, marginBottom: spacing.sm }}>Informations légales (déclarations vendeur)</Text>
        <Text variant="caption" muted style={{ marginBottom: spacing.md }}>Imprimées sur chaque déclaration générée. Les CGU/CGV finales doivent être validées par un juriste compétent au Bénin.</Text>
        <View style={{ gap: spacing.md }}>
          {TEXT_FIELDS.map(([k, label]) => (
            <Field key={k} label={label} value={vals[k] || ""} onChangeText={(t) => setVals((v) => ({ ...v, [k]: t }))} editable={isSuper} testID={`setting-${k}`} />
          ))}
        </View>
        {isSuper ? <Button title="Enregistrer les paramètres" onPress={save} loading={busy} full style={{ marginTop: spacing.xl }} testID="save-settings" /> : null}
      </ScrollView>
    </View>
  );
}

const useStyles = makeStyles(() => ({}));
