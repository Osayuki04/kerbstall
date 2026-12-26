"use client";

import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import { ApiError, oauthUrl, passwordProblem, unwrap, usernameProblem, type OAuthProvider } from "@plug/api-client";
import { config } from "@/lib/config";
import { useAuth } from "@/lib/auth";
import { toE164 } from "@/lib/format";

export type AccountMode = "sign-in" | "sign-up";
type Mode = AccountMode;

/** sessionStorage key for the page to return to after Google or Microsoft sign-in. */
export const OAUTH_NEXT = "plug.oauth.next";

/**
 * Sign in with a username (or email) and password, or create an account. Used by checkout, the dashboard, admin and
 * /sign-in. With `askPhone`, new accounts can add a mobile number for text confirmations and reminders.
 */
export function AccountForm({
  title,
  intro,
  copy,
  allowSignUp = true,
  initialMode = "sign-in",
  askPhone = false,
  country = "GB",
  onDone,
  oauthNext,
  switchLine,
}: {
  title?: string;
  intro?: string;
  /** Heading and line under it for each mode, used when title is not given. */
  copy?: { signIn: [string, string?]; signUp: [string, string?] };
  /** Sign-in only forms, like the admin one, have no way to create an account. */
  allowSignUp?: boolean;
  initialMode?: Mode;
  askPhone?: boolean;
  country?: string;
  /** Gets the account that just signed in, when there is one. */
  onDone: (me?: { defaultMode?: string } | null, mode?: Mode) => void;
  /** Where Google or Microsoft sign-in comes back to. Defaults to this page. */
  oauthNext?: string;
  /** Replaces the line under the form that switches between signing in and creating an account. */
  switchLine?: React.ReactNode;
}) {
  const { api, signIn, signUp, refresh } = useAuth();
  const [mode, setMode] = useState<Mode>(initialMode);
  const [login, setLogin] = useState("");
  const [name, setName] = useState("");
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  // Until the page's scripts run, a submit would post the form as a plain page load and lose what was typed.
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    const found: Record<string, string> = {};
    let e164: string | null = null;
    if (mode === "sign-in") {
      if (!login.trim()) found.login = "Enter your username or email";
      if (!password) found.password = "Enter your password";
    } else {
      if (name.trim().length < 2) found.name = "Add the name businesses should use";
      const u = usernameProblem(username);
      if (u) found.username = u;
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.trim())) found.email = "That email does not look right";
      const p = passwordProblem(password, username, email);
      if (p) found.password = p;
      if (askPhone && phone.trim()) {
        e164 = toE164(phone, country);
        if (!e164) found.phone = "Enter a mobile number, like 07700 900123";
      }
    }
    setErrors(found);
    if (Object.keys(found).length) return;
    setBusy(true);
    try {
      let who: { defaultMode?: string } | null = null;
      if (mode === "sign-in") {
        who = await signIn(login, password);
      } else {
        who = await signUp({ username, email, password, name: name.trim(), country: country as "GB" | "NG" | "GH" });
        if (e164) {
          await unwrap(api.PATCH("/v1/me", { body: { phone: e164 } })).catch(() => undefined);
          await refresh();
        }
      }
      onDone(who, mode);
    } catch (err) {
      if (err instanceof ApiError && err.code === "username-taken") setErrors({ username: err.message });
      else if (err instanceof ApiError && err.code === "email-taken") setErrors({ email: err.message });
      else if (err instanceof ApiError && err.code === "weak-password") setErrors({ password: err.message });
      else setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const field = (id: string, label: string, input: React.ReactNode, hint?: string) => (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      {input}
      {errors[id] ? (
        <p className="field-error" id={`${id}-error`}>
          {errors[id]}
        </p>
      ) : (
        hint && <p className="caption faint">{hint}</p>
      )}
    </div>
  );

  function continueWith(provider: OAuthProvider) {
    sessionStorage.setItem(OAUTH_NEXT, oauthNext ?? window.location.pathname + window.location.search);
    window.location.assign(oauthUrl(config.supabaseUrl, provider, `${window.location.origin}/auth/callback`));
  }

  const signingIn = mode === "sign-in";
  const fallback = signingIn ? ["Sign in", undefined] : ["Create your account", undefined];
  const [heading, sub] = title ? [title, intro] : copy ? (signingIn ? copy.signIn : copy.signUp) : [fallback[0], intro];
  return (
    <form className="stack gap-16" onSubmit={submit} noValidate data-testid="account-form">
      <fieldset disabled={!ready} className="stack gap-16" style={{ border: 0, margin: 0, padding: 0, minWidth: 0 }}>
      <div className="stack gap-8">
        <h2 className="auth-title">{heading}</h2>
        {sub && <p className="body muted">{sub}</p>}
      </div>

      {config.supabaseUrl && config.oauthProviders.length > 0 && (
        <>
          <div className="stack gap-8">
            {config.oauthProviders.includes("google") && (
              <button type="button" className="btn btn-secondary btn-block" onClick={() => continueWith("google")} data-testid="oauth-google">
                <GoogleLogo />
                Continue with Google
              </button>
            )}
            {config.oauthProviders.includes("azure") && (
              <button type="button" className="btn btn-secondary btn-block" onClick={() => continueWith("azure")} data-testid="oauth-microsoft">
                <MicrosoftLogo />
                Continue with Microsoft
              </button>
            )}
          </div>
          <p className="auth-or"><span>or</span></p>
        </>
      )}

      {signingIn ? (
        field(
          "login",
          "Username or email",
          <input id="login" className="input" autoComplete="username" autoCapitalize="none" spellCheck={false} value={login}
            onChange={(e) => setLogin(e.target.value)} aria-invalid={!!errors.login} data-testid="login" autoFocus />,
        )
      ) : (
        <>
          {field("name", "Full name", <input id="name" className="input" autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} aria-invalid={!!errors.name} data-testid="name" autoFocus />)}
          {field(
            "username",
            "Username",
            <input id="username" className="input" autoComplete="username" autoCapitalize="none" spellCheck={false} value={username}
              onChange={(e) => setUsername(e.target.value.replace(/\s/g, "").toLowerCase())} aria-invalid={!!errors.username} data-testid="username" />,
            "Letters, numbers, dots and underscores",
          )}
          {field("email", "Email", <input id="email" className="input" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} aria-invalid={!!errors.email} data-testid="email" />, "For receipts and password resets")}
          {askPhone &&
            field("phone", "Mobile number (optional)", <input id="phone" className="input" type="tel" inputMode="tel" autoComplete="tel" placeholder="07700 900123" value={phone} onChange={(e) => setPhone(e.target.value)} aria-invalid={!!errors.phone} data-testid="phone" />, "We text your confirmation and a reminder")}
        </>
      )}

      {field(
        "password",
        "Password",
        <div className="input-with-action">
          <input id="password" className="input" type={show ? "text" : "password"} autoComplete={signingIn ? "current-password" : "new-password"}
            value={password} onChange={(e) => setPassword(e.target.value)} aria-invalid={!!errors.password} data-testid="password" />
          <button type="button" className="input-action" onClick={() => setShow((s) => !s)} aria-pressed={show}>
            {show ? "Hide" : "Show"}
          </button>
        </div>,
        signingIn ? undefined : "At least 8 characters",
      )}

      {error && <p className="field-error" role="alert">{error}</p>}
      <button className="btn btn-primary btn-block" disabled={busy} data-testid="submit-account">
        {busy ? (signingIn ? "Signing in" : "Creating account") : signingIn ? "Sign in" : "Create account"}
      </button>
      {signingIn ? (
        <Link href="/forgot-password" className="caption link-quiet" style={{ textAlign: "center" }}>
          Forgot your password?
        </Link>
      ) : (
        <p className="caption faint" style={{ textAlign: "center" }}>
          By creating an account, you agree to our <Link href="/terms" className="link-quiet">terms</Link> and <Link href="/privacy" className="link-quiet">privacy policy</Link>.
        </p>
      )}
      {switchLine ? <p className="auth-switch">{switchLine}</p> : allowSignUp && (
        <p className="auth-switch">
          {signingIn ? "New to Kerbstall?" : "Already have an account?"}{" "}
          <button type="button" onClick={() => { setMode(signingIn ? "sign-up" : "sign-in"); setErrors({}); }} data-testid={signingIn ? "tab-sign-up" : "tab-sign-in"}>
            {signingIn ? "Create an account" : "Sign in"}
          </button>
        </p>
      )}
      </fieldset>
    </form>
  );
}

/** Google's "G" in its own colours, as Google's sign-in branding asks for. */
function GoogleLogo() {
  return (
    <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true">
      <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
      <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C36.9 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
    </svg>
  );
}

function MicrosoftLogo() {
  return (
    <svg width="16" height="16" viewBox="0 0 21 21" aria-hidden="true">
      <rect x="1" y="1" width="9" height="9" fill="#F25022" />
      <rect x="11" y="1" width="9" height="9" fill="#7FBA00" />
      <rect x="1" y="11" width="9" height="9" fill="#00A4EF" />
      <rect x="11" y="11" width="9" height="9" fill="#FFB900" />
    </svg>
  );
}
