import { Lock } from "lucide-react";
import { webHost } from "@/lib/config";

/** The quiet address strip at the top of public pages, so people can see and trust where they are. */
export function UrlBar({ path }: { path: string }) {
  return (
    <div className="urlbar" aria-hidden="true">
      <Lock size={13} strokeWidth={1.75} />
      {webHost()}
      {path}
    </div>
  );
}
