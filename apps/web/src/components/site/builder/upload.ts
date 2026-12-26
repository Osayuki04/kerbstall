import { unwrap, type Schemas } from "@plug/api-client";
import type { useAuth } from "@/lib/auth";

type Api = ReturnType<typeof useAuth>["api"];
type Purpose = Schemas["UploadControllerUploadRequest"]["purpose"];

export const PHOTO_TYPES = ["image/jpeg", "image/png", "image/webp"];
export const MAX_PHOTO_BYTES = 10 * 1024 * 1024;

/** Why this file cannot be a site photo, or null when it can. Checked here too so people get a fast answer. */
export function photoProblem(file: File): string | null {
  if (!PHOTO_TYPES.includes(file.type)) return `${file.name} is not a JPG, PNG or WebP photo`;
  if (file.size > MAX_PHOTO_BYTES) return `${file.name} is over 10 MB`;
  return null;
}

/** Sends a photo straight to storage through a signed URL from POST /v1/uploads and returns its public URL. */
export async function uploadSitePhoto(api: Api, file: File): Promise<string> {
  const problem = photoProblem(file);
  if (problem) throw new Error(problem);
  const signed = await unwrap(
    api.POST("/v1/uploads", { body: { purpose: "site_photo" as Purpose, contentType: file.type, size: file.size } }),
  );
  const put = await fetch(signed.uploadUrl!, { method: signed.method ?? "PUT", headers: { "Content-Type": file.type }, body: file });
  if (!put.ok) throw new Error(`${file.name} did not upload. Try again.`);
  if (!signed.publicUrl) throw new Error("The photo uploaded but has no public address");
  return signed.publicUrl;
}
