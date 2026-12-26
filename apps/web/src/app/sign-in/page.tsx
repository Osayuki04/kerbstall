"use client";

import Link from "next/link";
import { Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { AccountForm } from "@/components/AccountForm";
import { MarketingHeader } from "@/components/marketing/MarketingHeader";
import { AuthPhoto } from "@/components/marketing/AuthPhoto";
import { demoPhoto } from "@/lib/photos";

type Role = "customer" | "business";
type Mode = "sign-in" | "sign-up";

/**
 * Sign in or create an account. First you say how you use Kerbstall: customers then sign in or sign up here (new
 * ones go on to /welcome), and businesses sign in here or set their business up at /start/setup. A page that sent
 * you here with ?next= is a customer page, or the dashboard, so the choice is made for you.
 */
export default function SignIn() {
  return (
    <>
      <MarketingHeader />
      <Suspense>
        <Flow />
      </Suspense>
    </>
  );
}

function Split({ children, forBusiness }: { children: React.ReactNode; forBusiness?: boolean }) {
  return (
    <main className="auth-split">
      <div className="auth-form">{children}</div>
      <AuthPhoto forBusiness={forBusiness} />
    </main>
  );
}

function safePath(p: string | null) {
  return p && p.startsWith("/") && !p.startsWith("//") ? p : null;
}

function Flow() {
  const params = useSearchParams();
  const next = safePath(params.get("next"));
  const mode: Mode = params.get("mode") === "sign-up" ? "sign-up" : "sign-in";
  const asked = params.get("role");
  const role: Role | null =
    asked === "customer" || asked === "business" ? asked : next ? (next.startsWith("/dashboard") ? "business" : "customer") : null;
  return (
    <Split forBusiness={role === "business"}>
      {!role ? <PickRole mode={mode} /> : role === "business" ? <BusinessSignIn next={next} picked={!next} /> : <CustomerAccount mode={mode} next={next} picked={!next} />}
    </Split>
  );
}

/** "Book and order" or "Run a business": each one a photo and a line, the whole row a link. */
function PickRole({ mode }: { mode: Mode }) {
  const signingUp = mode === "sign-up";
  const customerHref = `/sign-in?role=customer${signingUp ? "&mode=sign-up" : ""}`;
  const businessHref = signingUp ? "/start/setup" : "/sign-in?role=business";
  return (
    <div className="stack gap-24">
      <div className="stack gap-8">
        <h1 className="auth-title">{signingUp ? "Join Kerbstall" : "Sign in to Kerbstall"}</h1>
        <p className="body muted">{signingUp ? "First, how will you use it?" : "Which account are you signing in to?"}</p>
      </div>
      <div className="auth-roles">
        <Link href={customerHref} className="auth-role" data-testid="role-customer">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={demoPhoto("glosstheory/cover.jpg")} alt="" />
          <span className="auth-role-copy">
            <strong>I want to book and order</strong>
            <span>Haircuts, nails, tutoring, food and things people make.</span>
          </span>
          <ArrowRight size={18} aria-hidden="true" />
        </Link>
        <Link href={businessHref} className="auth-role" data-testid="role-business">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={demoPhoto("fadefactory/1.jpg")} alt="" />
          <span className="auth-role-copy">
            <strong>I run a business</strong>
            <span>{signingUp ? "Take bookings and orders, and get paid to your bank." : "Your bookings, orders, messages and money."}</span>
          </span>
          <ArrowRight size={18} aria-hidden="true" />
        </Link>
      </div>
      <p className="auth-switch">
        {signingUp ? "Already have an account?" : "New to Kerbstall?"}{" "}
        <Link href={signingUp ? "/sign-in" : "/sign-in?mode=sign-up"}>{signingUp ? "Sign in" : "Create an account"}</Link>
      </p>
    </div>
  );
}

function Back({ mode }: { mode: Mode }) {
  return (
    <Link href={mode === "sign-up" ? "/sign-in?mode=sign-up" : "/sign-in"} className="auth-back">
      <ArrowLeft size={16} aria-hidden="true" /> Back
    </Link>
  );
}

function CustomerAccount({ mode, next, picked }: { mode: Mode; next: string | null; picked: boolean }) {
  const router = useRouter();
  return (
    <div className="stack gap-24">
      {picked && <Back mode={mode} />}
      <AccountForm
        key={mode}
        initialMode={mode}
        copy={{
          signIn: ["Welcome back", "Sign in to see your bookings, orders and messages."],
          signUp: ["Create your account", "Book and order from student businesses near you."],
        }}
        oauthNext={next ?? "/explore"}
        onDone={(me, done) => {
          // New customers say where they study and what they like first, unless a page is waiting for them.
          if (done === "sign-up") router.replace(next ?? "/welcome");
          else router.replace(next ?? (me?.defaultMode === "business" ? "/dashboard" : "/explore"));
        }}
      />
    </div>
  );
}

function BusinessSignIn({ next, picked }: { next: string | null; picked: boolean }) {
  const router = useRouter();
  return (
    <div className="stack gap-24">
      {picked && <Back mode="sign-in" />}
      <AccountForm
        initialMode="sign-in"
        allowSignUp={false}
        copy={{ signIn: ["Sign in to your business", "See today's bookings, orders and messages."], signUp: ["Set up your business"] }}
        oauthNext={next ?? "/dashboard"}
        onDone={() => router.replace(next ?? "/dashboard")}
        switchLine={
          <>
            Not on Kerbstall yet? <Link href="/start/setup">Set up your business</Link>
          </>
        }
      />
    </div>
  );
}
