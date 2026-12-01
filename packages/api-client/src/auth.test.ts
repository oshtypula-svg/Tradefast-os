import { AuthApiError, AuthRetryableFetchError } from "@supabase/supabase-js";
import { describe, expect, it, vi } from "vitest";
import { AUTH_ERROR_MESSAGES, authErrorCode, createAuthFlows } from "./auth";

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
