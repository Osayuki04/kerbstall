import { File, Paths } from "expo-file-system";
import * as Print from "expo-print";
import * as Sharing from "expo-sharing";
import { Share } from "react-native";

/** Downloads a picture the web app draws (story cards, QR posters) into the cache. */
export async function downloadImage(url: string, name: string): Promise<string> {
  const file = new File(Paths.cache, name.endsWith(".png") ? name : `${name}.png`);
  if (file.exists) file.delete();
  const saved = await File.downloadFileAsync(url, file);
  return saved.uri;
}

/**
 * Opens the share sheet with the picture, so it can go to Snapchat, Instagram Stories, WhatsApp or Photos.
 * Falls back to sharing the link as text where files cannot be shared.
 */
export async function shareImage(url: string, name: string, link?: string): Promise<void> {
  if (await Sharing.isAvailableAsync()) {
    const uri = await downloadImage(url, name);
    await Sharing.shareAsync(uri, { mimeType: "image/png", UTI: "public.png", dialogTitle: "Share" });
    return;
  }
  await Share.share({ message: link ?? url, url: link ?? url });
}

/** Prints a poster picture full page. */
export async function printImage(url: string): Promise<void> {
  await Print.printAsync({
    html: `<html><body style="margin:0;display:flex;align-items:center;justify-content:center"><img src="${url.replace(/"/g, "&quot;")}" style="max-width:100%;max-height:100vh"/></body></html>`,
  });
}
