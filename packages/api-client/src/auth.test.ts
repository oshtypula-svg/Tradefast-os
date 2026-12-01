import { AuthApiError, AuthRetryableFetchError } from "@supabase/supabase-js";
import { describe, expect, it, vi } from "vitest";
import {
  AUTH_ERROR_MESSAGES,
  authErrorCode,
  createAuthFlows,
  fetchAuthServerMethods,
} from "./auth";

const urls = { confirmEmail: "http://app/auth/confirm", resetPassword: "http://app/auth/reset" };

function fakeSupabase(overrides: Record<string, unknown> = {}) {
  const ok = { data: { session: null, user: null }, error: null };
  const auth = {
    signUp: vi.fn(async () => ok),
    signInWithPassword: vi.fn(async () => ok),
    signInWithOtp: vi.fn(async () => ok),
    verifyOtp: vi.fn(async () => ok),
    resetPasswordForEmail: vi.fn(async () => ({ data: {}, error: null })),
    updateUser: vi.fn(async () => ok),
    signOut: vi.fn(async () => ({ error: null })),
    ...overrides,
  };
  return { supabase: { auth } as never, auth };
}

describe("error codes", () => {
  it("maps Supabase codes", () => {
    expect(authErrorCode(new AuthApiError("x", 400, "invalid_credentials"))).toBe(
      "invalid_credentials",
    );
    expect(authErrorCode(new AuthApiError("x", 429, "over_email_send_rate_limit"))).toBe(
      "rate_limited",
    );
    expect(authErrorCode(new AuthApiError("x", 403, "otp_expired"))).toBe("code_invalid");
    expect(authErrorCode(new AuthRetryableFetchError("x", 0))).toBe("network_error");
    expect(authErrorCode(new AuthApiError("x", 500, "something_new"))).toBe("unknown");
  });

  it("never reveals whether an account exists", () => {
    for (const message of Object.values(AUTH_ERROR_MESSAGES)) {
      expect(message.toLowerCase()).not.toMatch(
        /no account|not registered|doesn't exist|does not exist/,
      );
    }
  });
});

describe("flows", () => {
  it("signs up with the display name and confirmation link", async () => {
    const { supabase, auth } = fakeSupabase();
    expect(
      await createAuthFlows(supabase, urls).signUp({
        displayName: "Avery",
        email: "a@b.co",
        password: "p",
      }),
    ).toEqual({
      needsConfirmation: true,
    });
    expect(auth.signUp).toHaveBeenCalledWith({
      email: "a@b.co",
      password: "p",
      options: { data: { display_name: "Avery" }, emailRedirectTo: urls.confirmEmail },
    });
  });

  it("throws a coded error on a wrong password", async () => {
    const { supabase } = fakeSupabase({
      signInWithPassword: async () => ({
        data: {},
        error: new AuthApiError("x", 400, "invalid_credentials"),
      }),
    });
    await expect(
      createAuthFlows(supabase, urls).signIn({ email: "a@b.co", password: "p" }),
    ).rejects.toMatchObject({
      code: "invalid_credentials",
    });
  });

  it("does not create accounts from the email-code form, and hides unknown emails", async () => {
    const { supabase, auth } = fakeSupabase({
      signInWithOtp: vi.fn(async () => ({
        data: {},
        error: new AuthApiError("x", 422, "user_not_found"),
      })),
    });
    await expect(
      createAuthFlows(supabase, urls).sendEmailCode("ghost@b.co"),
    ).resolves.toBeUndefined();
    expect(auth.signInWithOtp).toHaveBeenCalledWith({
      email: "ghost@b.co",
      options: { shouldCreateUser: false },
    });
  });

  it("signs out this device by default", async () => {
    const { supabase, auth } = fakeSupabase();
    await createAuthFlows(supabase, urls).signOut();
    expect(auth.signOut).toHaveBeenCalledWith({ scope: "local" });
  });
});

describe("two-step sign-in", () => {
  it("maps wrong app codes and missing two-step sign-in", () => {
    expect(authErrorCode(new AuthApiError("x", 422, "mfa_verification_failed"))).toBe(
      "code_invalid",
    );
    expect(authErrorCode(new AuthApiError("x", 403, "insufficient_aal"))).toBe("two_step_needed");
  });

  it("reports the level and only verified apps", async () => {
    const mfa = {
      getAuthenticatorAssuranceLevel: vi.fn(async () => ({
        data: { currentLevel: "aal1", nextLevel: "aal2" },
        error: null,
      })),
      listFactors: vi.fn(async () => ({
        data: {
          totp: [
            { id: "f1", status: "verified", friendly_name: "Phone", created_at: "2026-12-01" },
            { id: "f2", status: "unverified", friendly_name: "Old", created_at: "2026-12-01" },
          ],
        },
        error: null,
      })),
    };
    const { supabase } = fakeSupabase({ mfa });
    const status = await createAuthFlows(supabase, urls).twoStepStatus();
    expect(status).toEqual({
      level: "aal1",
      enabled: true,
      factors: [{ id: "f1", name: "Phone", createdAt: "2026-12-01" }],
    });
  });

  it("clears an abandoned setup before starting a new one", async () => {
    const mfa = {
      listFactors: vi.fn(async () => ({
        data: { all: [{ id: "old", status: "unverified" }] },
        error: null,
      })),
      unenroll: vi.fn(async () => ({ data: {}, error: null })),
      enroll: vi.fn(async () => ({
        data: {
          id: "new",
          totp: { qr_code: "data:image/svg+xml;x", secret: "S", uri: "otpauth://x" },
        },
        error: null,
      })),
    };
    const { supabase } = fakeSupabase({ mfa });
    const setup = await createAuthFlows(supabase, urls).startTwoStepSetup();
    expect(mfa.unenroll).toHaveBeenCalledWith({ factorId: "old" });
    expect(setup).toEqual({
      factorId: "new",
      qrCode: "data:image/svg+xml;x",
      secret: "S",
      uri: "otpauth://x",
    });
  });

  it("accepts a code from any of the person's apps", async () => {
    const mfa = {
      listFactors: vi.fn(async () => ({
        data: {
          totp: [
            { id: "lost", status: "verified" },
            { id: "pending", status: "unverified" },
            { id: "backup", status: "verified" },
          ],
        },
        error: null,
      })),
      challengeAndVerify: vi.fn(async ({ factorId }: { factorId: string }) => ({
        data: null,
        error: factorId === "backup" ? null : new AuthApiError("x", 422, "mfa_verification_failed"),
      })),
    };
    const { supabase } = fakeSupabase({ mfa });
    await createAuthFlows(supabase, urls).verifyAnyTwoStep("123456");
    expect(mfa.challengeAndVerify.mock.calls.map((c) => c[0].factorId)).toEqual(["lost", "backup"]);
  });

  it("reports a wrong code when no app accepts it", async () => {
    const mfa = {
      listFactors: vi.fn(async () => ({
        data: { totp: [{ id: "a", status: "verified" }] },
        error: null,
      })),
      challengeAndVerify: vi.fn(async () => ({
        data: null,
        error: new AuthApiError("x", 422, "mfa_verification_failed"),
      })),
    };
    const { supabase } = fakeSupabase({ mfa });
    await expect(createAuthFlows(supabase, urls).verifyAnyTwoStep("000000")).rejects.toMatchObject({
      code: "code_invalid",
    });
  });
});

describe("Apple, Google and passkeys", () => {
  it("maps turned-off providers and failed passkey prompts", () => {
    expect(authErrorCode(new AuthApiError("x", 400, "provider_disabled"))).toBe(
      "provider_unavailable",
    );
    const webauthn = Object.assign(new Error("cancelled"), { name: "WebAuthnError" });
    expect(authErrorCode(webauthn)).toBe("passkey_failed");
    expect(AUTH_ERROR_MESSAGES.provider_unavailable).toMatch(/isn't available yet/);
  });

  it("builds the provider page without leaving the server", async () => {
    const signInWithOAuth = vi.fn(async () => ({
      data: { provider: "google", url: "http://auth/authorize?provider=google" },
      error: null,
    }));
    const { supabase } = fakeSupabase({ signInWithOAuth });
    const url = await createAuthFlows(supabase, urls).providerSignInUrl(
      "google",
      "http://app/auth/callback",
    );
    expect(url).toBe("http://auth/authorize?provider=google");
    expect(signInWithOAuth).toHaveBeenCalledWith({
      provider: "google",
      options: { redirectTo: "http://app/auth/callback", skipBrowserRedirect: true },
    });
  });

  it("lists passkeys with friendly names", async () => {
    const passkey = {
      list: vi.fn(async () => ({
        data: [{ id: "p1", created_at: "2026-12-01T00:00:00Z" }],
        error: null,
      })),
    };
    const { supabase } = fakeSupabase({ passkey });
    expect(await createAuthFlows(supabase, urls).passkeys()).toEqual([
      { id: "p1", name: "Passkey", createdAt: "2026-12-01T00:00:00Z", lastUsedAt: null },
    ]);
  });

  it("reads which methods the Auth server has on, and treats errors as off", async () => {
    const ok = vi.fn(async () =>
      Response.json({ external: { apple: false, google: true }, passkeys_enabled: true }),
    );
    expect(await fetchAuthServerMethods("http://sb/", "key", ok as never)).toEqual({
      apple: false,
      google: true,
      passkey: true,
    });
    expect(ok).toHaveBeenCalledWith("http://sb/auth/v1/settings", { headers: { apikey: "key" } });
    const down = vi.fn(async () => {
      throw new TypeError("offline");
    });
    expect(await fetchAuthServerMethods("http://sb", "key", down as never)).toEqual({
      apple: false,
      google: false,
      passkey: false,
    });
  });
});
