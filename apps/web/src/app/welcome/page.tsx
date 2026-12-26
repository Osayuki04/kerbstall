"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { unwrap } from "@plug/api-client";
import { MarketingHeader } from "@/components/marketing/MarketingHeader";
import { AuthPhoto } from "@/components/marketing/AuthPhoto";
import { Loading } from "@/components/ui";
import { useAuth } from "@/lib/auth";
import { CAMPUSES } from "@/lib/campuses";
import { demoPhoto } from "@/lib/photos";

/** What a new customer can say they are into, each shown with a photo of a business that does it. */
const INTERESTS = [
  { key: "braids", label: "Hair and braids", photo: "ivyhair/cover.jpg" },
  { key: "barber", label: "Barbers", photo: "fadefactory/cover.jpg" },
  { key: "nails", label: "Nails", photo: "glosstheory/cover.jpg" },
  { key: "lashes", label: "Lashes and brows", photo: "lashedbyzara/cover.jpg" },
  { key: "skincare", label: "Skincare", photo: "theglowroom/cover.jpg" },
  { key: "tutoring", label: "Tutoring", photo: "topmarkstutoring/cover.jpg" },
  { key: "photography", label: "Photos", photo: "framebytobi/cover.jpg" },
  { key: "fitness", label: "Fitness", photo: "liftlab/cover.jpg" },
  { key: "home_cooking", label: "Home cooking", photo: "mamats/cover.jpg" },
  { key: "cakes", label: "Cakes", photo: "sugarrushbakes/cover.jpg" },
  { key: "clothing", label: "Clothing", photo: "northstitch/cover.jpg" },
  { key: "jewellery", label: "Jewellery", photo: "kikigems/cover.jpg" },
];

type Where = { campus?: string; lat?: number; lng?: number } | null;

/**
 * Two short questions for a new customer: where they study, so explore opens on businesses near them, and what
 * they are into, so the home feed shows those first. Both can be skipped.
 */
export default function Welcome() {
  const router = useRouter();
  const { api, me, loading, signedIn, refresh } = useAuth();
  const [step, setStep] = useState(0);
  const [where, setWhere] = useState<Where>(null);
  const [locating, setLocating] = useState(false);
  const [picked, setPicked] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!loading && !signedIn) router.replace("/sign-in?role=customer&mode=sign-up");
  }, [loading, signedIn, router]);
  useEffect(() => window.scrollTo(0, 0), [step]);
  useEffect(() => {
    if (me?.interests?.length) setPicked(me.interests);
  }, [me?.interests]);

  if (loading || !signedIn) return <Loading />;

  function locate() {
    if (!navigator.geolocation) return setError("Your browser cannot share where you are. Pick a university instead.");
    setLocating(true);
    setError(null);
    navigator.geolocation.getCurrentPosition(
      (p) => {
        setLocating(false);
        setWhere({ lat: p.coords.latitude, lng: p.coords.longitude });
      },
      () => {
        setLocating(false);
        setError("We could not get your location. Pick a university instead.");
      },
      { timeout: 10000 },
    );
  }

  async function finish(skipInterests = false) {
    setBusy(true);
    setError(null);
    const campus = CAMPUSES.find((c) => c.key === where?.campus);
    const lat = campus?.lat ?? where?.lat;
    const lng = campus?.lng ?? where?.lng;
    try {
      await unwrap(
        api.PATCH("/v1/me", {
          body: { ...(lat != null && lng != null ? { homeLat: lat, homeLng: lng } : {}), ...(skipInterests ? {} : { interests: picked }) },
        }),
      );
      await refresh();
      router.replace(campus ? `/explore?campus=${campus.key}` : "/explore");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong. Try again.");
      setBusy(false);
    }
  }

  const first = me?.name?.split(" ")[0];
  return (
    <>
      <MarketingHeader />
      <main className="auth-split">
        <div className="auth-form">
          <div className="stack gap-24">
            <div className="ob-progress" aria-label={`Step ${step + 1} of 2`}>
              <span className="on" />
              <span className={step === 1 ? "on" : undefined} />
            </div>

            {step === 0 ? (
              <>
                <div className="stack gap-8">
                  <h1 className="auth-title">{first ? `Welcome, ${first}. Where do you study?` : "Where do you study?"}</h1>
                  <p className="body muted">We show you businesses near your campus first. You can change this any time.</p>
                </div>
                <div className="ob-list" role="radiogroup" aria-label="University">
                  {CAMPUSES.map((c) => (
                    <button key={c.key} type="button" role="radio" aria-checked={where?.campus === c.key} className="ob-row"
                      onClick={() => setWhere({ campus: c.key })} data-testid={`campus-${c.key}`}>
                      <span className="stack gap-2">
                        <strong>{c.name}</strong>
                        <span>{c.city}</span>
                      </span>
                      <span className="ob-dot" aria-hidden="true" />
                    </button>
                  ))}
                  <button type="button" role="radio" aria-checked={where?.lat != null} className="ob-row" onClick={locate} disabled={locating}>
                    <span className="stack gap-2">
                      <strong>{locating ? "Finding you" : "Somewhere else"}</strong>
                      <span>{where?.lat != null ? "Using where you are now" : "Use where I am now"}</span>
                    </span>
                    <span className="ob-dot" aria-hidden="true" />
                  </button>
                </div>
                {error && <p className="field-error" role="alert">{error}</p>}
                <div className="stack gap-12">
                  <button type="button" className="btn btn-primary btn-block" disabled={!where} onClick={() => setStep(1)} data-testid="where-continue">
                    Continue
                  </button>
                  <button type="button" className="btn btn-ghost btn-block" onClick={() => { setWhere(null); setStep(1); }}>
                    Skip for now
                  </button>
                </div>
              </>
            ) : (
              <>
                <button type="button" className="auth-back" onClick={() => setStep(0)}>
                  <ArrowLeft size={16} aria-hidden="true" /> Back
                </button>
                <div className="stack gap-8">
                  <h1 className="auth-title">What are you into?</h1>
                  <p className="body muted">Pick as many as you like. We put these first when you browse.</p>
                </div>
                <div className="ob-tiles">
                  {INTERESTS.map((t) => {
                    const on = picked.includes(t.key);
                    return (
                      <button key={t.key} type="button" className="ob-tile" aria-pressed={on} data-testid={`interest-${t.key}`}
                        onClick={() => setPicked((p) => (on ? p.filter((k) => k !== t.key) : [...p, t.key]))}>
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={demoPhoto(t.photo)} alt="" loading="lazy" />
                        <span>{t.label}</span>
                      </button>
                    );
                  })}
                </div>
                {error && <p className="field-error" role="alert">{error}</p>}
                <div className="stack gap-12">
                  <button type="button" className="btn btn-primary btn-block" disabled={busy || !picked.length} onClick={() => finish()} data-testid="welcome-done">
                    {busy ? "Saving" : "Show me businesses"}
                  </button>
                  <button type="button" className="btn btn-ghost btn-block" disabled={busy} onClick={() => finish(true)}>
                    Skip for now
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
        <AuthPhoto />
      </main>
    </>
  );
}
