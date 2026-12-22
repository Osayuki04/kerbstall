import * as ImagePicker from "expo-image-picker";
import type { Schemas } from "@plug/api-client";
import { api, unwrap } from "./api";

type Purpose = Schemas["UploadControllerUploadRequest"]["purpose"];
const MAX_BYTES = 10 * 1024 * 1024;

/**
 * Lets the person choose a photo, then sends it straight to storage through a signed URL from POST /v1/uploads.
 * The API checks type and size before it signs; we check here too so people get a fast answer.
 * Returns the stored file's URL (or path, for private documents), or null when they backed out.
 */
export async function pickAndUpload(purpose: Purpose, opts: { camera?: boolean; square?: boolean } = {}): Promise<{ url: string; path: string; contentType: string } | null> {
  const perm = opts.camera ? await ImagePicker.requestCameraPermissionsAsync() : await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!perm.granted) throw new Error(opts.camera ? "Allow camera access in Settings to take a photo." : "Allow photo access in Settings to add a photo.");
  const pick = opts.camera ? ImagePicker.launchCameraAsync : ImagePicker.launchImageLibraryAsync;
  const r = await pick({ mediaTypes: ["images"], quality: 0.8, allowsEditing: !!opts.square, aspect: opts.square ? [1, 1] : undefined, exif: false });
  if (r.canceled || !r.assets[0]) return null;
  const asset = r.assets[0];
  const contentType = asset.mimeType === "image/png" || asset.mimeType === "image/webp" ? asset.mimeType : "image/jpeg";
  const blob = await (await fetch(asset.uri)).blob();
  if (blob.size > MAX_BYTES) throw new Error("That photo is over 10 MB. Choose a smaller one.");
  const signed = await unwrap(api.POST("/v1/uploads", { body: { purpose, contentType, size: blob.size } }));
  const put = await fetch(signed.uploadUrl!, { method: signed.method ?? "PUT", headers: { "Content-Type": contentType }, body: blob });
  if (!put.ok) throw new Error("The photo did not upload. Try again.");
  return { url: signed.publicUrl ?? signed.path!, path: signed.path!, contentType };
}
