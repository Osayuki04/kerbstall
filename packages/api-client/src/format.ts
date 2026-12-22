/** Display helpers shared by the web and mobile apps. Times are shown in the business's own time zone. */
import { formatMoney } from "./index";

export const money = (minor: number | undefined | null, currency = "GBP") => formatMoney(minor ?? 0, currency);

/** "Wed 4 Nov · 1:30pm" in the business's own time zone. */
export function when(iso: string | undefined, timeZone = "Europe/London"): string {
  if (!iso) return "";
  const d = new Date(iso);
  const day = d.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone });
  return `${day} · ${time(iso, timeZone)}`;
}

/** "1:30pm", "11am". */
export function time(iso: string | undefined, timeZone = "Europe/London"): string {
  if (!iso) return "";
  const parts = new Intl.DateTimeFormat("en-GB", { hour: "numeric", minute: "2-digit", hour12: true, timeZone }).formatToParts(new Date(iso));
  const h = parts.find((p) => p.type === "hour")?.value ?? "";
  const m = parts.find((p) => p.type === "minute")?.value ?? "00";
  const ap = (parts.find((p) => p.type === "dayPeriod")?.value ?? "").toLowerCase().replace(/\./g, "").replace(" ", "");
  return m === "00" ? `${h}${ap}` : `${h}:${m}${ap}`;
}

export function dayLabel(date: string, timeZone = "Europe/London"): { weekday: string; day: string; month: string } {
  const d = new Date(`${date}T12:00:00Z`);
  return {
    weekday: d.toLocaleDateString("en-GB", { weekday: "short", timeZone }),
    day: d.toLocaleDateString("en-GB", { day: "numeric", timeZone }),
    month: d.toLocaleDateString("en-GB", { month: "short", timeZone }),
  };
}

export function duration(min: number | undefined): string {
  if (!min) return "";
  if (min < 60) return `${min} mins`;
  const h = Math.floor(min / 60);
  const m = min % 60;
  if (m === 0) return `${h} ${h === 1 ? "hr" : "hrs"}`;
  if (m === 30) return `${h}.5 hrs`;
  return `${h} hr ${m} mins`;
}

export function initials(name: string | undefined): string {
  if (!name) return "?";
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join("");
}

const DIAL: Record<string, string> = { GB: "44", NG: "234", GH: "233" };

/** Turns what a person types ("07700 900123") into E.164 ("+447700900123"), or null if it cannot be a phone number. */
export function toE164(raw: string, country = "GB"): string | null {
  const digits = raw.replace(/[^\d+]/g, "");
  let out: string;
  if (digits.startsWith("+")) out = digits;
  else if (digits.startsWith("00")) out = `+${digits.slice(2)}`;
  else if (digits.startsWith("0")) out = `+${DIAL[country] ?? "44"}${digits.slice(1)}`;
  else out = `+${DIAL[country] ?? "44"}${digits}`;
  return /^\+[1-9]\d{7,14}$/.test(out) ? out : null;
}
