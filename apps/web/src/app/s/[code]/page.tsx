import { notFound, redirect } from "next/navigation";
import { serverApiUrl } from "@/lib/config";

export const dynamic = "force-dynamic";

/**
 * Story and QR links: kerbstall.com/s/{code}. Counts the click, then sends the person to the page the link points at
 * with ?ref= so checkout can credit the sale to the link. Guests check out there with phone OTP.
 */
export default async function StoryLink({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  if (!/^[A-Za-z0-9]{4,12}$/.test(code)) notFound();
  const res = await fetch(`${serverApiUrl()}/v1/s/${code}`, { cache: "no-store" });
  if (!res.ok) notFound();
  const { path } = (await res.json()) as { path: string };
  if (!path?.startsWith("/")) notFound();
  redirect(path);
}
