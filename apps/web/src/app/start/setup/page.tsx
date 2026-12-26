"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, Circle, Clock, Scissors, ShoppingBag, UtensilsCrossed, XCircle } from "lucide-react";
import { locatePostcode, toE164, unwrap, type Schemas } from "@plug/api-client";
import { AccountForm } from "@/components/AccountForm";
import { MarketingHeader } from "@/components/marketing/MarketingHeader";
import { Loading } from "@/components/ui";
import { useAuth } from "@/lib/auth";
import { webHost } from "@/lib/config";

type SellType = "service" | "food" | "products";
type Setup = "solo" | "team" | "multi_location";
type Membership = { business: Schemas["BusinessDirectoryBusinessInfo"]; role: string };
type Summary = Schemas["GoLiveServiceVerificationSummary"];

const TYPES: { key: SellType; title: string; sub: string; icon: typeof Scissors }[] = [
  { key: "service", title: "Services", sub: "Hair, nails, barbering, tutoring, photography, training", icon: Scissors },
  { key: "food", title: "Food", sub: "Home cooking, cakes, meal prep", icon: UtensilsCrossed },
  { key: "products", title: "Products", sub: "Clothing, jewellery, handmade, beauty products", icon: ShoppingBag },
];
const SETUPS: { key: Setup; label: string }[] = [
  { key: "solo", label: "Just me" },
  { key: "team", label: "Me and a team" },
  { key: "multi_location", label: "More than one place" },
];
const LABEL: Record<string, string> = {
  phone: "Phone number", email: "Email", id_document: "ID document", selfie: "Selfie", address: "Proof of address",
  bank: "Payout account", licence: "Licence", food_registration: "Food hygiene certificate", location: "Where you work", food_safety: "Food safety details",
};
const STEPS = ["What you sell", "Your business", "Where you work", "Checks"];
const slugify = (s: string) => s.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "").slice(0, 30);

function errorText(e: unknown) {
  return e instanceof Error ? e.message : "Something went wrong. Try again.";
}

/** Set up a business on the web: the same steps as the phone app, ending in the checks and "Submit for review". */
export default function SetupPage() {
  return (
    <Suspense fallback={<Loading />}>
      <Setup />
    </Suspense>
  );
}

function Setup() {
  const { api, me, loading, signedIn } = useAuth();
  const mine = useQuery({
    queryKey: ["mine"],
    queryFn: () => unwrap(api.GET("/v1/business/mine")) as unknown as Promise<Membership[]>,
    enabled: signedIn,
  });
  const params = useSearchParams();
  const [step, setStep] = useState(0);
  const [type, setType] = useState<SellType>("service");
  const [categories, setCategories] = useState<string[]>([]);
  const [setup, setSetup] = useState<Setup>("solo");

  const draft = mine.data?.find((m) => m.business.status !== "live")?.business;
  const live = mine.data?.find((m) => m.business.status === "live");
  // Coming back from the ID check or payouts, or with a draft already made: go straight to the checks.
  useEffect(() => {
    if (draft && (params.get("step") === "checks" || step === 0)) setStep(draft.status === "draft" && params.get("step") !== "checks" ? 1 : 3);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draft?.id]);

  if (loading || (signedIn && mine.isLoading)) return <Loading />;
  if (!signedIn)
    return (
      <Frame>
        <Steps current={0} />
        <div className="setup-account">
          <AccountForm
            initialMode="sign-up"
            title="Set up your business"
            intro="Start with your own account. Setting up takes about five minutes, and nothing goes public until we have checked it."
            oauthNext="/start/setup"
            onDone={() => undefined}
          />
        </div>
      </Frame>
    );
  if (live && !draft)
    return (
      <Frame>
        <div className="stack gap-12">
          <h1 className="display">{live.business.name} is already live</h1>
          <p className="body muted">Run it from your dashboard. To open another business, contact us at admin@kerbstall.com.</p>
          <Link href="/dashboard" className="btn btn-primary">Open the dashboard</Link>
        </div>
      </Frame>
    );

  return (
    <Frame>
      <Steps current={step + 1} />
      {step === 0 && (
        <Sell type={type} setType={setType} categories={categories} setCategories={setCategories} setup={setup} setSetup={setSetup} next={() => setStep(1)} />
      )}
      {step === 1 && (
        <Details
          draft={draft}
          type={type}
          categories={categories}
          setup={setup}
          country={me?.country ?? "GB"}
          defaults={{ phone: me?.phone ?? "", email: me?.email ?? "" }}
          back={draft ? undefined : () => setStep(0)}
          next={() => setStep(2)}
        />
      )}
      {step === 2 && draft && <Where businessId={draft.id!} country={draft.country ?? "GB"} back={() => setStep(1)} next={() => setStep(3)} />}
      {step === 3 && draft && <Checks business={draft} edit={() => setStep(1)} where={() => setStep(2)} />}
      {step >= 2 && !draft && <Loading label="Saving" />}
    </Frame>
  );
}

/** Your account, then the four steps of the business itself, as a bar split into parts. */
function Steps({ current }: { current: number }) {
  return (
    <ol className="setup-steps" aria-label={`Step ${current + 1} of ${STEPS.length + 1}`}>
      {["Your account", ...STEPS].map((s, i) => (
        <li key={s} aria-current={i === current ? "step" : undefined} className={i < current ? "done" : ""}>
          {s}
        </li>
      ))}
    </ol>
  );
}

function Frame({ children }: { children: ReactNode }) {
  return (
    <>
      <MarketingHeader />
      <main className="setup">{children}</main>
    </>
  );
}

function Sell(props: {
  type: SellType; setType: (t: SellType) => void; categories: string[]; setCategories: (c: string[]) => void;
  setup: Setup; setSetup: (s: Setup) => void; next: () => void;
}) {
  const { api } = useAuth();
  const cats = useQuery({ queryKey: ["categories"], queryFn: () => unwrap(api.GET("/v1/public/categories")), staleTime: Infinity });
  const options = (cats.data ?? []).filter((c) => c.kind === props.type);
  const toggle = (key: string) =>
    props.setCategories(props.categories.includes(key) ? props.categories.filter((c) => c !== key) : [...props.categories, key].slice(0, 5));
  return (
    <section className="stack gap-24">
      <div className="stack gap-8">
        <h1 className="display">What do you sell?</h1>
        <p className="body muted">Pick the closest. You can change it later.</p>
      </div>
      <div className="choice-grid" role="radiogroup" aria-label="What you sell">
        {TYPES.map((t) => (
          <button key={t.key} type="button" role="radio" aria-checked={props.type === t.key} className="choice" data-testid={`type-${t.key}`}
            onClick={() => { props.setType(t.key); props.setCategories([]); }}>
            <t.icon size={22} strokeWidth={1.6} aria-hidden="true" />
            <strong>{t.title}</strong>
            <span className="small muted">{t.sub}</span>
          </button>
        ))}
      </div>
      <div className="stack gap-8">
        <p className="label-like">What kind? Choose up to five.</p>
        <div className="row wrap gap-8">
          {options.map((c) => (
            <button key={c.key} type="button" className="chip" aria-pressed={props.categories.includes(c.key ?? "")} onClick={() => toggle(c.key ?? "")}>
              {c.label}
            </button>
          ))}
        </div>
      </div>
      <div className="stack gap-8">
        <p className="label-like">How is it set up?</p>
        <div className="row wrap gap-8">
          {SETUPS.map((s) => (
            <button key={s.key} type="button" className="chip" aria-pressed={props.setup === s.key} onClick={() => props.setSetup(s.key)}>
              {s.label}
            </button>
          ))}
        </div>
      </div>
      <div className="row gap-12">
        <button className="btn btn-primary" disabled={props.categories.length === 0} onClick={props.next} data-testid="sell-continue">
          Continue
        </button>
      </div>
    </section>
  );
}

function Details(props: {
  draft?: Schemas["BusinessDirectoryBusinessInfo"]; type: SellType; categories: string[]; setup: Setup; country: string;
  defaults: { phone: string; email: string }; back?: () => void; next: () => void;
}) {
  const { api } = useAuth();
  const qc = useQueryClient();
  const d = props.draft;
  const [name, setName] = useState(d?.name ?? "");
  const [slug, setSlug] = useState(d?.slug ?? "");
  const [slugTouched, setSlugTouched] = useState(!!d);
  const [phone, setPhone] = useState(d?.phone ?? props.defaults.phone);
  const [email, setEmail] = useState(d?.email ?? props.defaults.email);
  const [bio, setBio] = useState(d?.bio ?? "");
  const [debounced, setDebounced] = useState(slug);
  useEffect(() => { if (!slugTouched) setSlug(slugify(name)); }, [name, slugTouched]);
  useEffect(() => { const t = setTimeout(() => setDebounced(slug), 350); return () => clearTimeout(t); }, [slug]);

  const available = useQuery({
    queryKey: ["slug", debounced],
    queryFn: () => unwrap(api.GET("/v1/business/slug-available", { params: { query: { slug: debounced } } })) as Promise<{ available: boolean }>,
    enabled: debounced.length >= 3 && debounced !== d?.slug,
  });
  const slugOk = slug === d?.slug || (slug === debounced && available.data?.available === true);
  const country = (d?.country ?? props.country) as string;
  const e164 = toE164(phone, country);
  const emailOk = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());

  const save = useMutation({
    mutationFn: async () => {
      const body = { name: name.trim(), slug, phone: e164!, email: email.trim().toLowerCase() };
      let id = d?.id;
      if (id) {
        await unwrap(api.PATCH("/v1/business/{businessId}", { params: { path: { businessId: id } }, body: { ...body, bio: bio.trim() } }));
      } else {
        const b = await unwrap(api.POST("/v1/business", {
          body: { ...body, type: props.type, setup: props.setup, categories: props.categories, country: country as "GB" | "NG" | "GH" },
        }));
        id = b.id!;
        if (bio.trim()) await unwrap(api.PATCH("/v1/business/{businessId}", { params: { path: { businessId: id } }, body: { bio: bio.trim() } }));
      }
      if (!d || d.email !== body.email) await api.POST("/v1/business/{businessId}/verification/email/start", { params: { path: { businessId: id } } });
      if (!d || d.phone !== body.phone) await api.POST("/v1/business/{businessId}/verification/phone/start", { params: { path: { businessId: id } } });
      return id;
    },
    onSuccess: async (id) => {
      window.localStorage.setItem("plug.business", id);
      await qc.invalidateQueries({ queryKey: ["mine"] });
      props.next();
    },
  });

  return (
    <form className="stack gap-16" onSubmit={(e) => { e.preventDefault(); save.mutate(); }} noValidate>
      <div className="stack gap-8">
        <h1 className="display">Your business</h1>
        <p className="body muted">This is what customers see on your page.</p>
      </div>
      <div className="field">
        <label htmlFor="biz-name">Business name</label>
        <input id="biz-name" className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="Ivy Hair Studio" maxLength={80} autoFocus data-testid="biz-name" />
      </div>
      <div className="field">
        <label htmlFor="biz-slug">Your link</label>
        <div className="input-with-prefix">
          <span>{webHost()}/</span>
          <input id="biz-slug" className="input" value={slug} maxLength={30} autoCapitalize="none" spellCheck={false}
            onChange={(e) => { setSlugTouched(true); setSlug(slugify(e.target.value)); }} data-testid="biz-slug" />
        </div>
        {slug.length >= 3 && slug !== d?.slug && (
          <p className={`small ${available.data && !available.data.available ? "field-error" : "muted"}`} aria-live="polite">
            {available.isFetching || slug !== debounced ? "Checking" : available.data?.available ? "Available" : available.data ? "Taken. Try another." : ""}
          </p>
        )}
      </div>
      <div className="grid-2 setup-pair">
        <div className="field">
          <label htmlFor="biz-phone">Mobile number</label>
          <input id="biz-phone" className="input" type="tel" autoComplete="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="07700 900123"
            aria-invalid={!!phone && !e164} data-testid="biz-phone" />
          {phone && !e164 ? <p className="field-error">Enter a full mobile number.</p> : <p className="caption faint">We text a code to confirm it.</p>}
        </div>
        <div className="field">
          <label htmlFor="biz-email">Email</label>
          <input id="biz-email" className="input" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} data-testid="biz-email" />
          <p className="caption faint">We email a code to confirm it.</p>
        </div>
      </div>
      <div className="field">
        <label htmlFor="biz-bio">Describe what you do</label>
        <textarea id="biz-bio" className="textarea" value={bio} onChange={(e) => setBio(e.target.value)} maxLength={600} placeholder="Knotless braids, cornrows and locs near campus in Selly Oak." />
      </div>
      {save.isError && <p className="field-error" role="alert">{errorText(save.error)}</p>}
      <div className="row gap-12">
        {props.back && <button type="button" className="btn btn-secondary" onClick={props.back}>Back</button>}
        <button className="btn btn-primary" disabled={!name.trim() || !slugOk || !e164 || !emailOk || save.isPending} aria-busy={save.isPending} data-testid="details-continue">
          {save.isPending ? "Saving" : "Continue"}
        </button>
      </div>
    </form>
  );
}

type WhereKind = "premises" | "travel" | "both";

function Where({ businessId, country, back, next }: { businessId: string; country: string; back: () => void; next: () => void }) {
  const { api } = useAuth();
  const p = { path: { businessId } };
  const locations = useQuery({ queryKey: ["locations", businessId], queryFn: () => unwrap(api.GET("/v1/business/{businessId}/locations", { params: p })) });
  const main = (locations.data ?? []).find((l) => l.main) ?? locations.data?.[0];
  const [where, setWhere] = useState<WhereKind>("premises");
  const [line1, setLine1] = useState("");
  const [city, setCity] = useState("");
  const [postcode, setPostcode] = useState("");
  const [radius, setRadius] = useState("8");
  useEffect(() => {
    if (!main) return;
    setWhere(main.mobile ? (main.addressLine1 ? "both" : "travel") : "premises");
    setLine1(main.addressLine1 ?? "");
    setCity(main.city ?? "");
    setPostcode(main.postcode ?? "");
  }, [main?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const uk = country === "GB";
  const needsAddress = where !== "travel";

  const save = useMutation({
    mutationFn: async () => {
      const found = postcode.trim() ? await locatePostcode(postcode) : null;
      if (uk && !found) throw new Error("We could not find that postcode. Check it and try again.");
      if (!found) throw new Error("Add a postcode so customers can find you.");
      const outward = postcode.trim().toUpperCase().split(/\s+/)[0];
      const travel = where !== "premises";
      const body = {
        name: main?.name ?? "Main",
        main: true,
        mobile: travel,
        travelRadiusKm: travel ? Number(radius) || 8 : undefined,
        addressLine1: needsAddress ? line1.trim() : undefined,
        city: city.trim(),
        postcode: postcode.trim(),
        areaLabel: [city.trim(), outward].filter(Boolean).join(" "),
        lat: found.lat,
        lng: found.lng,
      };
      if (main?.id) await unwrap(api.PATCH("/v1/business/{businessId}/locations/{locationId}", { params: { path: { businessId, locationId: main.id } }, body }));
      else await unwrap(api.POST("/v1/business/{businessId}/locations", { params: p, body }));
    },
    onSuccess: next,
  });
  const ready = !!city.trim() && !!postcode.trim() && (!needsAddress || !!line1.trim());

  return (
    <form className="stack gap-16" onSubmit={(e) => { e.preventDefault(); save.mutate(); }} noValidate>
      <div className="stack gap-8">
        <h1 className="display">Where do you work?</h1>
        <p className="body muted">Customers see your area. Your full address is only shared once they book.</p>
      </div>
      <div className="segmented" role="radiogroup" aria-label="Where you work">
        {([["premises", "At my place"], ["travel", "I travel to them"], ["both", "Both"]] as [WhereKind, string][]).map(([k, l]) => (
          <button key={k} type="button" role="radio" aria-checked={where === k} className={where === k ? "on" : ""} onClick={() => setWhere(k)}>{l}</button>
        ))}
      </div>
      {needsAddress && (
        <div className="field">
          <label htmlFor="line1">Address</label>
          <input id="line1" className="input" autoComplete="street-address" value={line1} onChange={(e) => setLine1(e.target.value)} placeholder="14 Hall Street" data-testid="address-line1" />
        </div>
      )}
      <div className="grid-2 setup-pair">
        <div className="field">
          <label htmlFor="city">Town or city</label>
          <input id="city" className="input" value={city} onChange={(e) => setCity(e.target.value)} placeholder="Birmingham" />
        </div>
        <div className="field">
          <label htmlFor="postcode">Postcode</label>
          <input id="postcode" className="input" autoComplete="postal-code" value={postcode} onChange={(e) => setPostcode(e.target.value.toUpperCase())} placeholder="B29 6BD" data-testid="postcode" />
        </div>
      </div>
      {where !== "premises" && (
        <div className="field" style={{ maxWidth: 220 }}>
          <label htmlFor="radius">How far you travel (km)</label>
          <input id="radius" className="input num" inputMode="numeric" value={radius} onChange={(e) => setRadius(e.target.value.replace(/\D/g, ""))} />
        </div>
      )}
      {save.isError && <p className="field-error" role="alert">{errorText(save.error)}</p>}
      <div className="row gap-12">
        <button type="button" className="btn btn-secondary" onClick={back}>Back</button>
        <button className="btn btn-primary" disabled={!ready || save.isPending} aria-busy={save.isPending} data-testid="location-continue">
          {save.isPending ? "Saving" : "Continue"}
        </button>
      </div>
    </form>
  );
}

function Checks({ business, edit, where }: { business: Schemas["BusinessDirectoryBusinessInfo"]; edit: () => void; where: () => void }) {
  const { api } = useAuth();
  const qc = useQueryClient();
  const router = useRouter();
  const p = { path: { businessId: business.id! } };
  const v = useQuery({
    queryKey: ["verification", business.id],
    queryFn: () => unwrap(api.GET("/v1/business/{businessId}/verification", { params: p })) as unknown as Promise<{ summary: Summary }>,
    refetchInterval: 5000,
  });
  const s = v.data?.summary;
  const status = s?.businessStatus ?? business.status;
  useEffect(() => { if (status === "live") router.replace("/dashboard"); }, [status, router]);

  const back = () => `${window.location.origin}/start/setup?step=checks`;
  const idCheck = useMutation({
    mutationFn: async () => {
      const r = await unwrap(api.POST("/v1/business/{businessId}/verification/id-check", { params: p, body: { returnUrl: back() } }));
      if (!r.url) throw new Error("The ID check could not start. Try again.");
      window.location.assign(r.url);
    },
  });
  const payouts = useMutation({
    mutationFn: async () => {
      const r = await unwrap(api.POST("/v1/business/{businessId}/payments/accounts", { params: p, body: { provider: "stripe", returnUrl: back() } })) as { url?: string };
      if (r.url) window.location.assign(r.url);
      else await qc.invalidateQueries({ queryKey: ["verification"] });
    },
  });
  const submit = useMutation({
    mutationFn: () => unwrap(api.POST("/v1/business/{businessId}/submit", { params: p })),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ["verification"] }),
  });

  if (v.isLoading) return <Loading label="Loading your checks" />;
  const rows = [
    ...(s?.checks ?? []).map((c) => ({ type: c.type!, status: c.status! })),
    ...(s?.missing ?? []).filter((m) => m === "location" || m === "food_safety").map((m) => ({ type: m, status: "missing" })),
  ];
  const submitted = status === "in_review";

  return (
    <section className="stack gap-24">
      <div className="stack gap-8">
        <h1 className="display">{submitted ? "We're checking your details" : "Nearly there"}</h1>
        <p className="body muted">
          {submitted
            ? "Most businesses are checked within a day. Add your services while you wait; nothing goes public until you are live."
            : "We check every business before it goes live, so customers can trust who they book. Finish these, then send them to us."}
        </p>
      </div>
      <ul className="list setup-checks">
        {rows.map((r) => {
          const ok = r.status === "approved";
          const waiting = r.status === "pending";
          const bad = r.status === "rejected" || r.status === "needs_info";
          const Icon = ok ? CheckCircle2 : waiting ? Clock : bad ? XCircle : Circle;
          return (
            <li key={r.type} className="list-row" data-testid={`check-${r.type}`}>
              <Icon size={20} strokeWidth={1.6} aria-hidden="true" color={bad ? "var(--danger)" : ok ? "var(--ink)" : "var(--ink3)"} />
              <div className="grow stack gap-2">
                <span className="heading">{LABEL[r.type] ?? r.type}</span>
                {!ok && !waiting && r.type === "email" && <CodeEntry kind="email" businessId={business.id!} to={business.email} />}
                {!ok && !waiting && r.type === "phone" && <CodeEntry kind="phone" businessId={business.id!} to={business.phone} />}
              </div>
              <span className={`small ${bad ? "field-error" : "muted"}`}>
                {ok ? "Done" : waiting ? "Checking" : bad ? "Needs fixing" : ""}
              </span>
              {!ok && !waiting && (r.type === "id_document" || r.type === "selfie") && (
                <button className="btn btn-secondary btn-small" onClick={() => idCheck.mutate()} disabled={idCheck.isPending}>Start ID check</button>
              )}
              {!ok && !waiting && r.type === "bank" && (
                <button className="btn btn-secondary btn-small" onClick={() => payouts.mutate()} disabled={payouts.isPending}>Add payout account</button>
              )}
              {!ok && !waiting && r.type === "location" && <button className="btn btn-secondary btn-small" onClick={where}>Add</button>}
              {!ok && !waiting && ["address", "licence", "food_registration", "food_safety"].includes(r.type) && (
                <span className="small muted">Add in the Kerbstall app</span>
              )}
            </li>
          );
        })}
      </ul>
      {[idCheck, payouts, submit].map((m, i) => m.isError && <p key={i} className="field-error" role="alert">{errorText(m.error)}</p>)}
      <div className="row wrap gap-12">
        {submitted ? (
          <Link href="/dashboard/services" className="btn btn-primary">{business.type === "service" ? "Add your services" : "Add what you sell"}</Link>
        ) : (
          <button className="btn btn-primary" disabled={!s?.canSubmit || submit.isPending} onClick={() => submit.mutate()} data-testid="submit-review">
            Submit for review
          </button>
        )}
        <button className="btn btn-ghost" onClick={edit}>Edit details</button>
        <Link href="/dashboard" className="btn btn-ghost">Go to the dashboard</Link>
      </div>
    </section>
  );
}

function CodeEntry({ kind, businessId, to }: { kind: "email" | "phone"; businessId: string; to?: string }) {
  const { api } = useAuth();
  const qc = useQueryClient();
  const [code, setCode] = useState("");
  const p = { path: { businessId } };
  const confirm = useMutation({
    mutationFn: () =>
      kind === "email"
        ? unwrap(api.POST("/v1/business/{businessId}/verification/email/confirm", { params: p, body: { code } }))
        : unwrap(api.POST("/v1/business/{businessId}/verification/phone/confirm", { params: p, body: { code } })),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ["verification"] }),
  });
  const resend = useMutation({
    mutationFn: () =>
      kind === "email"
        ? api.POST("/v1/business/{businessId}/verification/email/start", { params: p })
        : api.POST("/v1/business/{businessId}/verification/phone/start", { params: p }),
  });
  return (
    <form className="row wrap gap-8" style={{ marginTop: 6 }} onSubmit={(e) => { e.preventDefault(); confirm.mutate(); }}>
      <label className="sr-only" htmlFor={`${kind}-code`}>Code sent to {to}</label>
      <input id={`${kind}-code`} className="input num" style={{ width: 140, height: 38 }} inputMode="numeric" autoComplete="one-time-code" placeholder="6-digit code"
        value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))} data-testid={`${kind}-code`} />
      <button className="btn btn-primary btn-small" disabled={code.length !== 6 || confirm.isPending}>Confirm</button>
      <button type="button" className="link-btn small" onClick={() => resend.mutate()}>{resend.isSuccess ? "Sent again" : "Send a new code"}</button>
      {to && <span className="caption faint" style={{ flexBasis: "100%" }}>Sent to {to}</span>}
      {confirm.isError && <span className="field-error" style={{ flexBasis: "100%" }}>{errorText(confirm.error)}</span>}
    </form>
  );
}
