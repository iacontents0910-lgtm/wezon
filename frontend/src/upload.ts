import { Platform } from "react-native";
import { manipulateAsync, SaveFormat } from "expo-image-manipulator";
import { api, loadToken } from "@/src/api";

const MAX_SIDE = 1600;

/** Resize (max 1600px) + JPEG 0.75: keeps good quality, converts HEIC/PNG/WebP, cuts upload size. */
export async function compressImage(uri: string, width?: number, height?: number): Promise<string> {
  const big = Math.max(width || 0, height || 0) > MAX_SIDE;
  const resize = big ? [{ resize: (width || 0) >= (height || 0) ? { width: MAX_SIDE } : { height: MAX_SIDE } }] : [];
  try {
    const r = await manipulateAsync(uri, resize, { compress: 0.75, format: SaveFormat.JPEG });
    return r.uri;
  } catch {
    return uri; // fall back to the original if the device can't process it
  }
}

export type LocalFile = { uri: string; name: string; type: string };

/** Multipart upload with real progress (XHR), timeout and explicit French errors. */
export async function uploadWithProgress(
  endpoint: string,
  file: LocalFile,
  fields: Record<string, string> = {},
  onProgress?: (p: number) => void,
): Promise<any> {
  const form = new FormData();
  Object.entries(fields).forEach(([k, v]) => form.append(k, v));
  if (Platform.OS === "web") {
    const blob = await (await fetch(file.uri)).blob();
    form.append("file", new File([blob], file.name, { type: file.type }));
  } else {
    form.append("file", { uri: file.uri, name: file.name, type: file.type } as any);
  }
  const token = await loadToken();
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", api.base + endpoint);
    if (token) xhr.setRequestHeader("Authorization", `Bearer ${token}`);
    xhr.timeout = 180000;
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable) onProgress?.(e.loaded / e.total);
    };
    xhr.onload = () => {
      let data: any = null;
      try {
        data = JSON.parse(xhr.responseText);
      } catch {}
      if (xhr.status >= 200 && xhr.status < 300) {
        onProgress?.(1);
        resolve(data);
      } else {
        reject(new Error((data && typeof data.detail === "string" && data.detail) || `Échec de l'envoi (erreur ${xhr.status}).`));
      }
    };
    xhr.onerror = () => reject(new Error("Connexion interrompue. Touchez pour réessayer."));
    xhr.ontimeout = () => reject(new Error("Connexion trop lente. Touchez pour réessayer."));
    xhr.send(form as any);
  });
}
