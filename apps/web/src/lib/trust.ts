import type { Schemas } from "@plug/api-client";

type Profile = Schemas["ProfileServiceProfile"];
type Trust = Schemas["TrustServiceTrust"];

/** The trades where people judge by the finished look, so photos of past work come first. */
const LOOK = ["hair", "braids", "locs", "barber", "nails", "lashes", "brows", "makeup", "skincare", "aesthetics", "tattoo", "piercing", "photography"];

export const isLookTrade = (p: Profile) => (p.categories ?? []).some((c) => LOOK.includes(c));

export type Fact = { value: string; label: string };
export type Check = { title: string; body: string };

const monthYear = (iso?: string) => (iso ? new Date(iso).toLocaleDateString("en-GB", { month: "short", year: "numeric" }) : "");

/** The numbers along the top: only the ones big enough to mean something. */
export function trackRecord(p: Profile, t: Trust | null): Fact[] {
  const out: Fact[] = [];
  if (!t) return out;
  const done = (t.bookingsDone ?? 0) + (t.ordersDone ?? 0);
  if (done >= 5) out.push({ value: String(done), label: (t.bookingsDone ?? 0) >= (t.ordersDone ?? 0) ? "bookings done" : "orders done" });
  if ((t.regulars ?? 0) >= 2) out.push({ value: String(t.regulars), label: "regulars who came back" });
  if (t.hygieneRating) out.push({ value: `${t.hygieneRating}/5`, label: "food hygiene rating" });
  if (p.replyMinutes) out.push({ value: p.replyMinutes < 60 ? `${Math.max(5, Math.round(p.replyMinutes / 5) * 5)} min` : `${Math.round(p.replyMinutes / 60)} hr`, label: "usual reply time" });
  if (t.memberSince) out.push({ value: monthYear(t.memberSince), label: "on Kerbstall since" });
  return out.slice(0, 4);
}

function licenceBody(kind: string): string {
  const k = kind.toLowerCase();
  if (k.includes("dbs")) return "Checked as safe to work with young people. Kerbstall saw the certificate.";
  if (k.includes("insurance")) return "Covered if something goes wrong while they work for you.";
  return "Kerbstall saw the certificate and checked it is theirs.";
}

/** What Kerbstall has checked, in the order a customer cares about for this kind of business. */
export function checks(p: Profile, t: Trust | null): Check[] {
  const by = new Map<string, Schemas["TrustServiceCheck"][]>();
  for (const c of t?.checks ?? []) by.set(c.type!, [...(by.get(c.type!) ?? []), c]);
  const first = p.team?.[0]?.split(" ")[0];
  const out: Check[] = [];

  // Trade first: a DBS check or a hygiene rating is what people look for before anything else.
  if (by.has("food_registration") || t?.foodCouncil) {
    out.push({
      title: "Registered food business",
      body: `Registered with ${t?.foodCouncil ?? "the council"}${t?.hygieneRating ? `, with a food hygiene rating of ${t.hygieneRating} out of 5` : ""}. Every dish lists its allergens.`,
    });
  }
  for (const c of t?.checks ?? []) if (c.type === "licence" && c.detail) out.push({ title: c.detail, body: licenceBody(c.detail) });

  if (by.has("id_document")) {
    out.push({ title: "ID checked", body: `${first ? `${first}’s` : "Their"} photo ID ${by.has("selfie") ? "was matched to a live selfie" : "was checked"} by Kerbstall.` });
  }
  if (by.has("address")) {
    out.push({ title: "Address checked", body: p.place?.mobile ? "Kerbstall knows where they are based, even though they come to you." : "Kerbstall confirmed where they work. You get the exact address when you book." });
  }
  if (by.has("bank")) {
    out.push({ title: "You pay through Kerbstall", body: "Your money goes to a checked bank account in their name. Never send a bank transfer to someone you met online." });
  }
  if (by.has("phone") || by.has("email")) {
    out.push({ title: "Phone and email confirmed", body: "You can reach them, and so can Kerbstall if anything goes wrong." });
  }
  return out;
}

/** One short line for the booking card. */
export function checkedLine(p: Profile, t: Trust | null): string | null {
  const bits: string[] = [];
  if ((t?.checks ?? []).some((c) => c.type === "id_document")) bits.push("ID");
  for (const c of t?.checks ?? []) if (c.type === "licence" && c.detail) bits.push(c.detail);
  if (t?.foodCouncil) bits.push("council registration");
  return bits.length ? `Checked by Kerbstall: ${bits.join(", ")}` : null;
}
