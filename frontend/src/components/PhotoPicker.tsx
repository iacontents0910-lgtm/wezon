import React, { useState } from "react";
import { View, Pressable, Platform, Linking, ActivityIndicator } from "react-native";
import { Image } from "expo-image";
import * as ImagePicker from "expo-image-picker";
import { Text, Button, Notice } from "@/src/components/ui";
import { Icon } from "@/src/components/Icon";
import { fileUrl } from "@/src/api";
import { compressImage, uploadWithProgress } from "@/src/upload";
import { makeStyles, spacing, radius } from "@/src/theme";

export type PhotoItem = { key: string; uri: string; status: "uploading" | "done" | "error"; progress: number; path?: string; error?: string };
export const MAX_PHOTOS = 8;
const ACCEPTED = ["image/jpeg", "image/jpg", "image/png", "image/webp", "image/heic", "image/heif"];

type Perm = "ok" | "denied" | "blocked";
async function ensurePermission(kind: "camera" | "library"): Promise<Perm> {
  if (Platform.OS === "web") return "ok";
  const get = kind === "camera" ? ImagePicker.getCameraPermissionsAsync : ImagePicker.getMediaLibraryPermissionsAsync;
  const req = kind === "camera" ? ImagePicker.requestCameraPermissionsAsync : ImagePicker.requestMediaLibraryPermissionsAsync;
  let p = await get();
  if (p.granted) return "ok";
  if (p.canAskAgain) {
    p = await req();
    if (p.granted) return "ok";
  }
  return p.canAskAgain ? "denied" : "blocked";
}

export function PhotoPicker({ items, setItems }: { items: PhotoItem[]; setItems: React.Dispatch<React.SetStateAction<PhotoItem[]>> }) {
  const styles = useStyles();
  const [perm, setPerm] = useState<{ kind: "camera" | "library"; state: Perm } | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const update = (key: string, patch: Partial<PhotoItem>) => setItems((arr) => arr.map((x) => (x.key === key ? { ...x, ...patch } : x)));

  const uploadOne = async (key: string, uri: string) => {
    update(key, { status: "uploading", progress: 0, error: undefined });
    try {
      const r = await uploadWithProgress("/upload", { uri, name: `photo_${Date.now()}.jpg`, type: "image/jpeg" }, {}, (p) => update(key, { progress: p }));
      update(key, { status: "done", progress: 1, path: r.path });
    } catch (e: any) {
      update(key, { status: "error", error: e.message || "Échec de l'envoi." });
    }
  };

  const addAssets = async (assets: ImagePicker.ImagePickerAsset[]) => {
    const room = MAX_PHOTOS - items.length;
    const rejected = assets.filter((a) => a.mimeType && !ACCEPTED.includes(a.mimeType.toLowerCase()));
    const ok = assets.filter((a) => !rejected.includes(a)).slice(0, room);
    if (rejected.length) setErr("Certains fichiers ont été ignorés : formats acceptés JPEG, PNG, WebP.");
    if (assets.length - rejected.length > room) setErr(`Maximum ${MAX_PHOTOS} photos par annonce.`);
    // compress first, then upload one by one (gentler on slow mobile connections)
    const prepared: { key: string; uri: string }[] = [];
    for (const a of ok) {
      const key = `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
      setItems((arr) => [...arr, { key, uri: a.uri, status: "uploading", progress: 0 }]);
      const uri = await compressImage(a.uri, a.width, a.height);
      update(key, { uri });
      prepared.push({ key, uri });
    }
    for (const p of prepared) await uploadOne(p.key, p.uri);
  };

  const pick = async (kind: "camera" | "library") => {
    setErr(null);
    const state = await ensurePermission(kind);
    if (state !== "ok") return setPerm({ kind, state });
    setPerm(null);
    const opts: ImagePicker.ImagePickerOptions = { mediaTypes: ["images"], quality: 1 };
    const res = kind === "camera"
      ? await ImagePicker.launchCameraAsync(opts)
      : await ImagePicker.launchImageLibraryAsync({ ...opts, allowsMultipleSelection: true, selectionLimit: MAX_PHOTOS - items.length, orderedSelection: true });
    if (res.canceled || !res.assets?.length) return;
    addAssets(res.assets);
  };

  const move = (i: number) => setItems((arr) => {
    const c = [...arr];
    [c[i - 1], c[i]] = [c[i], c[i - 1]];
    return c;
  });

  const full = items.length >= MAX_PHOTOS;
  return (
    <View style={{ gap: spacing.md }}>
      <Text variant="h3">Photos ({items.length}/{MAX_PHOTOS})</Text>
      <Text variant="small" muted>La 1re photo sert de couverture. Photos compressées automatiquement (JPEG, PNG, WebP acceptés).</Text>
      {err ? <Notice tone="warning" icon="alert-outline">{err}</Notice> : null}
      {perm ? (
        <View style={{ gap: spacing.sm }}>
          <Notice tone="warning" icon="lock-outline">
            {perm.kind === "camera" ? "KWABO a besoin de l'appareil photo pour photographier vos articles." : "KWABO a besoin de vos photos pour illustrer vos annonces."}
            {perm.state === "blocked" ? " L'accès est bloqué : activez-le dans les réglages." : " Autorisez l'accès pour continuer."}
          </Notice>
          {perm.state === "blocked" ? (
            <Button title="Ouvrir les réglages" kind="secondary" icon="cog-outline" onPress={() => Linking.openSettings()} testID="open-settings" />
          ) : (
            <Button title="Réessayer" kind="secondary" onPress={() => pick(perm.kind)} testID="retry-permission" />
          )}
        </View>
      ) : null}
      <View style={styles.grid}>
        {items.map((p, i) => (
          <View key={p.key} style={styles.photo} testID={`photo-${i}`}>
            <Image source={{ uri: p.path ? fileUrl(p.path) : p.uri }} style={{ width: "100%", height: "100%" }} contentFit="cover" />
            {i === 0 ? <View style={styles.cover}><Text variant="caption" color="#fff" style={{ fontSize: 10 }}>Couverture</Text></View> : null}
            {p.status === "uploading" ? (
              <View style={styles.overlay}>
                <ActivityIndicator color="#fff" size="small" />
                <Text variant="caption" color="#fff">{Math.round(p.progress * 100)} %</Text>
                <View style={styles.bar}><View style={[styles.barFill, { width: `${Math.round(p.progress * 100)}%` }]} /></View>
              </View>
            ) : null}
            {p.status === "error" ? (
              <Pressable testID={`retry-photo-${i}`} style={styles.overlay} onPress={() => uploadOne(p.key, p.uri)}>
                <Icon name="refresh" size={22} color="#fff" />
                <Text variant="caption" color="#fff" style={{ textAlign: "center", fontSize: 10 }}>Réessayer</Text>
              </Pressable>
            ) : null}
            <Pressable testID={`remove-photo-${i}`} hitSlop={8} onPress={() => setItems((arr) => arr.filter((x) => x.key !== p.key))} style={[styles.mini, { right: 4 }]}>
              <Icon name="close" size={14} color="#fff" />
            </Pressable>
            {i > 0 ? (
              <Pressable testID={`move-photo-${i}`} hitSlop={8} onPress={() => move(i)} style={[styles.mini, { left: 4 }]}>
                <Icon name="arrow-left" size={14} color="#fff" />
              </Pressable>
            ) : null}
          </View>
        ))}
      </View>
      {items.some((x) => x.status === "error") ? <Notice tone="error" icon="alert-circle-outline">{items.find((x) => x.status === "error")?.error} Touchez la photo pour relancer l'envoi.</Notice> : null}
      {!full ? (
        <View style={{ flexDirection: "row", gap: spacing.md }}>
          <Button title="Galerie" kind="secondary" icon="image-multiple-outline" onPress={() => pick("library")} style={{ flex: 1 }} testID="add-photo" />
          <Button title="Appareil photo" kind="secondary" icon="camera-outline" onPress={() => pick("camera")} style={{ flex: 1 }} testID="take-photo" />
        </View>
      ) : null}
      <Text variant="caption" muted>Vous pouvez ajouter d'autres photos : celles déjà choisies sont conservées.</Text>
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  grid: { flexDirection: "row", flexWrap: "wrap", gap: spacing.md },
  photo: { width: 100, height: 100, borderRadius: radius.sm, overflow: "hidden", backgroundColor: colors.surfaceTertiary },
  overlay: { ...{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }, backgroundColor: "rgba(0,0,0,0.5)", alignItems: "center", justifyContent: "center", gap: 2, padding: 6 },
  bar: { width: "80%", height: 4, borderRadius: 2, backgroundColor: "rgba(255,255,255,0.3)", overflow: "hidden" },
  barFill: { height: "100%", backgroundColor: "#fff" },
  mini: { position: "absolute", top: 4, backgroundColor: "rgba(0,0,0,0.6)", borderRadius: 12, width: 24, height: 24, alignItems: "center", justifyContent: "center" },
  cover: { position: "absolute", bottom: 0, left: 0, right: 0, backgroundColor: "rgba(10,61,56,0.85)", alignItems: "center", paddingVertical: 2 },
}));
