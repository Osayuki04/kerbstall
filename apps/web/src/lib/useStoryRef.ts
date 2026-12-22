"use client";

import { useEffect, useState } from "react";
import { config } from "./config";

/** Looks up the story link behind ?ref= without counting another click, so the sale can be credited to it. */
export function useStoryRef(ref?: string): string | undefined {
  const [linkId, setLinkId] = useState<string>();
  useEffect(() => {
    if (!ref || !/^[A-Za-z0-9]{4,12}$/.test(ref)) return;
    fetch(`${config.apiUrl}/v1/s/${ref}?preview=true`)
      .then((r) => (r.ok ? r.json() : null))
      .then((b: { linkId?: string } | null) => b?.linkId && setLinkId(b.linkId))
      .catch(() => undefined);
  }, [ref]);
  return linkId;
}
