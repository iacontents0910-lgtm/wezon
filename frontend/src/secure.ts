import { Platform } from "react-native";
import * as WebBrowser from "expo-web-browser";
import { api } from "@/src/api";

/** Asks the backend for a short-lived signed link (authorization checked server-side), then opens it. */
export async function openSecureDocument(linkEndpoint: string) {
  // On web, open the tab synchronously to avoid popup blockers, then point it to the signed URL.
  const win = Platform.OS === "web" && typeof window !== "undefined" ? window.open("", "_blank") : null;
  try {
    const r = await api.get<{ url: string }>(linkEndpoint);
    const url = api.base.replace(/\/api$/, "") + r.url;
    if (Platform.OS === "web") {
      if (win) win.location.href = url;
      else window.location.assign(url);
    } else {
      await WebBrowser.openBrowserAsync(url);
    }
  } catch (e) {
    win?.close();
    throw e;
  }
}
