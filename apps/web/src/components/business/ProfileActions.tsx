"use client";

import { Bell, BellRing, Bookmark, Share } from "lucide-react";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import { unwrap } from "@plug/api-client";
import { useAuth } from "@/lib/auth";

/** Follow, save and share on a business's Kerbstall page. Signed-out visitors are sent to sign in and brought back. */
export function ProfileActions({ businessId, name, following, saved }: { businessId: string; name: string; following: boolean; saved: boolean }) {
  const { api, signedIn } = useAuth();
  const router = useRouter();
  const path = usePathname();
  const [isFollowing, setFollowing] = useState(following);
  const [isSaved, setSaved] = useState(saved);
  const [copied, setCopied] = useState(false);

  function needSignIn() {
    if (signedIn) return false;
    router.push(`/sign-in?next=${encodeURIComponent(path)}`);
    return true;
  }

  async function toggleFollow() {
    if (needSignIn()) return;
    const next = !isFollowing;
    setFollowing(next);
    const opts = { params: { path: { businessId } } };
    try {
      await unwrap(next ? api.PUT("/v1/me/following/{businessId}", opts) : api.DELETE("/v1/me/following/{businessId}", opts));
    } catch {
      setFollowing(!next);
    }
  }

  async function toggleSave() {
    if (needSignIn()) return;
    const next = !isSaved;
    setSaved(next);
    const opts = { params: { path: { businessId } } };
    try {
      await unwrap(next ? api.PUT("/v1/me/favourites/{businessId}", opts) : api.DELETE("/v1/me/favourites/{businessId}", opts));
    } catch {
      setSaved(!next);
    }
  }

  async function share() {
    const url = window.location.href;
    if (navigator.share) {
      await navigator.share({ title: name, url }).catch(() => {});
      return;
    }
    await navigator.clipboard.writeText(url);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  }

  return (
    <div className="bp-actions">
      <button type="button" onClick={toggleFollow} aria-pressed={isFollowing} className={isFollowing ? "on" : undefined}>
        {isFollowing ? <BellRing size={17} strokeWidth={1.8} aria-hidden="true" /> : <Bell size={17} strokeWidth={1.8} aria-hidden="true" />}
        {isFollowing ? "Following" : "Follow"}
      </button>
      <button type="button" onClick={toggleSave} aria-pressed={isSaved} className={isSaved ? "on" : undefined}>
        <Bookmark size={17} strokeWidth={1.8} fill={isSaved ? "currentColor" : "none"} aria-hidden="true" />
        {isSaved ? "Saved" : "Save"}
      </button>
      <button type="button" onClick={share}>
        <Share size={17} strokeWidth={1.8} aria-hidden="true" />
        {copied ? "Link copied" : "Share"}
      </button>
    </div>
  );
}
