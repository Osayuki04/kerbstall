import { config } from "@/lib/config";

/**
 * Photos on Kerbstall's own pages: real work by the demo businesses (Unsplash images in the public "demo" bucket in
 * Supabase Storage, uploaded by infra/demo-photos/upload.py). Sized by Supabase when image transforms are on.
 */
export function demoPhoto(path: string): string {
  const base = (process.env.NEXT_PUBLIC_DEMO_PHOTO_BASE ?? `${config.supabaseUrl || "http://localhost:54321"}/storage/v1/object/public/demo`).replace(/\/$/, "");
  return `${base}/${path}`;
}
