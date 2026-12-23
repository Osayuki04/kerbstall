import { describe, expect, it, vi } from "vitest";
import { createAuthSession, passwordProblem, usernameProblem, type SessionStore } from "./auth";

function memoryStore(): SessionStore & { value: string | null } {
  return {
    value: null,
    get() {
      return this.value;
    },
    set(v: string) {
      this.value = v;
    },
    remove() {
      this.value = null;
    },
  };
}

const tokens = (n: number) => ({
  accessToken: `access-${n}`,
  tokenType: "bearer",
  expiresIn: 900,
  refreshToken: `refresh-${n}`,
  refreshExpiresIn: 2_592_000,
  userId: "u1",
});

function json(status: number, body: unknown) {
  return new Response(body === undefined ? null : JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

describe("createAuthSession", () => {
  it("signs in, stores both tokens and hands out the access token", async () => {
    const store = memoryStore();
    const fetch = vi.fn(async (_url: string | URL | Request, _init?: RequestInit) => json(200, tokens(1)));
    const auth = createAuthSession({ baseUrl: "http://api", store, fetch });
    await auth.signIn("  maya ", "secret-pass");
    expect(fetch).toHaveBeenCalledWith("http://api/v1/auth/sign-in", expect.objectContaining({ body: JSON.stringify({ login: "maya", password: "secret-pass" }) }));
    expect(await auth.accessToken()).toBe("access-1");
    expect(JSON.parse(store.value!).refreshToken).toBe("refresh-1");
  });

  it("refreshes once near expiry, even when many requests ask at the same time", async () => {
    let clock = 0;
    const store = memoryStore();
    const fetch = vi.fn(async (url: string | URL | Request, _init?: RequestInit) => (String(url).endsWith("/sign-in") ? json(200, tokens(1)) : json(200, tokens(2))));
    const auth = createAuthSession({ baseUrl: "http://api", store, fetch, now: () => clock });
    await auth.signIn("maya", "secret-pass");
    clock = 900_000 - 30_000; // inside the last minute
    const all = await Promise.all([auth.accessToken(), auth.accessToken(), auth.accessToken()]);
    expect(all).toEqual(["access-2", "access-2", "access-2"]);
    expect(fetch.mock.calls.filter(([u]) => String(u).endsWith("/refresh"))).toHaveLength(1);
  });

  it("two tabs sharing storage and a lock spend the refresh token only once", async () => {
    let clock = 0;
    const store = memoryStore();
    let n = 1;
    const fetch = vi.fn(async (_url: string | URL | Request, _init?: RequestInit) => json(200, tokens(n++)));
    let tail = Promise.resolve<unknown>(undefined);
    const lock = <T,>(fn: () => Promise<T>): Promise<T> => {
      const next = tail.then(fn);
      tail = next.catch(() => undefined);
      return next;
    };
    const tabA = createAuthSession({ baseUrl: "http://api", store, fetch, now: () => clock, lock });
    const tabB = createAuthSession({ baseUrl: "http://api", store, fetch, now: () => clock, lock });
    await tabA.signIn("maya", "secret-pass");
    await tabB.isSignedIn();
    clock = 899_000;
    const [a, b] = await Promise.all([tabA.accessToken(), tabB.accessToken()]);
    expect(a).toBe("access-2");
    expect(b).toBe("access-2");
    expect(fetch.mock.calls.filter(([u]) => String(u).endsWith("/refresh"))).toHaveLength(1);
  });

  it("signs out when the refresh token is refused, but not when offline", async () => {
    let clock = 0;
    let mode: "offline" | "refused" = "offline";
    const store = memoryStore();
    const fetch = vi.fn(async (url: string | URL | Request, _init?: RequestInit) => {
      if (String(url).endsWith("/sign-in")) return json(200, tokens(1));
      if (mode === "offline") throw new TypeError("Network request failed");
      return json(401, { code: "signed-out", detail: "Your session has ended." });
    });
    const changes: boolean[] = [];
    const auth = createAuthSession({ baseUrl: "http://api", store, fetch, now: () => clock });
    auth.onChange((s) => changes.push(s));
    await auth.signIn("maya", "secret-pass");
    clock = 10_000_000;
    expect(await auth.accessToken()).toBeNull();
    expect(await auth.isSignedIn()).toBe(true);
    mode = "refused";
    expect(await auth.accessToken()).toBeNull();
    expect(await auth.isSignedIn()).toBe(false);
    expect(store.value).toBeNull();
    expect(changes).toEqual([true, false]);
  });

  it("turns API problems into ApiError with the code", async () => {
    const auth = createAuthSession({
      baseUrl: "http://api",
      store: memoryStore(),
      fetch: async () => json(401, { code: "bad-credentials", detail: "That username or password is not right" }),
    });
    await expect(auth.signIn("maya", "nope-nope")).rejects.toMatchObject({ status: 401, code: "bad-credentials" });
  });

  it("sign-out clears the session even when the API can't be reached", async () => {
    const store = memoryStore();
    let up = true;
    const auth = createAuthSession({
      baseUrl: "http://api",
      store,
      fetch: async () => {
        if (!up) throw new TypeError("offline");
        return json(200, tokens(1));
      },
    });
    await auth.signIn("maya", "secret-pass");
    up = false;
    await auth.signOut();
    expect(store.value).toBeNull();
  });
});

describe("form checks", () => {
  it("match the API's username rules", () => {
    expect(usernameProblem("ab")).not.toBeNull();
    expect(usernameProblem("@Maya_J")).toBeNull();
    expect(usernameProblem("_maya")).not.toBeNull();
    expect(usernameProblem("maya j")).not.toBeNull();
  });

  it("match the API's password rules", () => {
    expect(passwordProblem("short")).not.toBeNull();
    expect(passwordProblem("aaaaaaaaaa")).not.toBeNull();
    expect(passwordProblem("maya-is-great", "maya")).not.toBeNull();
    expect(passwordProblem("braids-and-fades-42", "maya")).toBeNull();
  });
});

describe("oauth helpers", () => {
  it("builds the Supabase authorize URL", async () => {
    const { oauthUrl } = await import("./auth");
    const url = new URL(oauthUrl("https://x.supabase.co/", "azure", "plug://auth-callback"));
    expect(url.pathname).toBe("/auth/v1/authorize");
    expect(url.searchParams.get("provider")).toBe("azure");
    expect(url.searchParams.get("redirect_to")).toBe("plug://auth-callback");
    expect(url.searchParams.get("scopes")).toBe("email");
  });
  it("reads the token or the error from the redirect", async () => {
    const { tokenFromRedirect } = await import("./auth");
    expect(tokenFromRedirect("plug://auth-callback#access_token=abc&token_type=bearer")).toEqual({ token: "abc" });
    expect(tokenFromRedirect("https://p.app/auth/callback?error=access_denied&error_description=Denied")).toEqual({ error: "Denied" });
  });
  it("shows Google only unless Microsoft is listed", async () => {
    const { oauthProviders } = await import("./auth");
    expect(oauthProviders(undefined)).toEqual(["google"]);
    expect(oauthProviders("google, Azure")).toEqual(["google", "azure"]);
    expect(oauthProviders("azure,facebook")).toEqual(["azure"]);
    expect(oauthProviders("")).toEqual([]);
  });
});
