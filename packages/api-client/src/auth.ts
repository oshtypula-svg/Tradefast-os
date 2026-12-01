import type { AuthError, SupabaseClient } from "@supabase/supabase-js";

/**
 * Sign-in flows shared by web and mobile, on top of Supabase Auth. Inputs are
 * assumed to be validated with @tradefast/validation first.
 */

export type AuthErrorCode =
  | "invalid_credentials"
  | "email_not_confirmed"
  | "weak_password"
  | "same_password"
  | "rate_limited"
  | "code_invalid"
  | "signups_disabled"
  | "network_error"
  | "unknown";

/** Friendly text for each code. Never says whether an account exists. */
export const AUTH_ERROR_MESSAGES: Record<AuthErrorCode, string> = {
  invalid_credentials: "That email and password don't match. Check them and try again.",
  email_not_confirmed: "Confirm your email first. We sent you a link when you signed up.",
  weak_password: "Choose a stronger password. Longer is better, and avoid common passwords.",
  same_password: "Choose a password you haven't used for this account.",
  rate_limited: "Too many tries. Wait a minute and try again.",
  code_invalid: "That code is wrong or has expired. Request a new one.",
  signups_disabled: "New accounts can't be created right now.",
  network_error: "Can't reach TradeFast. Check your connection and try again.",
  unknown: "Something went wrong. Try again.",
};

export class AuthFlowError extends Error {
  constructor(readonly code: AuthErrorCode) {
    super(AUTH_ERROR_MESSAGES[code]);
    this.name = "AuthFlowError";
  }
}

export function authErrorCode(error: AuthError | Error): AuthErrorCode {
  const code = "code" in error ? (error as AuthError).code : undefined;
  const status = "status" in error ? (error as AuthError).status : undefined;
  switch (code) {
    case "invalid_credentials":
      return "invalid_credentials";
    case "email_not_confirmed":
      return "email_not_confirmed";
    case "weak_password":
      return "weak_password";
    case "same_password":
      return "same_password";
    case "over_request_rate_limit":
    case "over_email_send_rate_limit":
      return "rate_limited";
    case "otp_expired":
    case "otp_disabled":
      return "code_invalid";
    case "signup_disabled":
      return "signups_disabled";
    // An unknown email asking for a code is reported like a wrong code, so
    // the form never reveals whether an account exists.
    case "user_not_found":
      return "code_invalid";
  }
  if (status === 429) return "rate_limited";
  if (error.name === "AuthRetryableFetchError" || status === 0) return "network_error";
  return "unknown";
}

function fail(error: AuthError | null): void {
  if (error) throw new AuthFlowError(authErrorCode(error));
}

export interface AuthFlows {
  /** Returns whether the person must confirm their email before signing in. */
  signUp(input: {
    displayName: string;
    email: string;
    password: string;
  }): Promise<{ needsConfirmation: boolean }>;
  signIn(input: { email: string; password: string }): Promise<void>;
  /** Emails a 6-digit sign-in code to an existing account. */
  sendEmailCode(email: string): Promise<void>;
  verifyEmailCode(email: string, code: string): Promise<void>;
  requestPasswordReset(email: string): Promise<void>;
  /** Signs in with the 6-digit code from a reset email (mobile), before updatePassword. */
  verifyRecoveryCode(email: string, code: string): Promise<void>;
  /** Sets a new password for the signed-in person (also ends a reset). */
  updatePassword(password: string): Promise<void>;
  /** "local" signs out this device; "others" every other device; "global" all. */
  signOut(scope?: "local" | "others" | "global"): Promise<void>;
}

export function createAuthFlows(
  supabase: Pick<SupabaseClient, "auth">,
  urls: { confirmEmail: string; resetPassword: string },
): AuthFlows {
  return {
    async signUp({ displayName, email, password }) {
      const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options: { data: { display_name: displayName }, emailRedirectTo: urls.confirmEmail },
      });
      fail(error);
      return { needsConfirmation: data.session === null };
    },
    async signIn({ email, password }) {
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      fail(error);
    },
    async sendEmailCode(email) {
      const { error } = await supabase.auth.signInWithOtp({
        email,
        options: { shouldCreateUser: false },
      });
      // Unknown emails look like success, so the form can't be used to find accounts.
      if (error && authErrorCode(error) !== "code_invalid") fail(error);
    },
    async verifyEmailCode(email, code) {
      const { error } = await supabase.auth.verifyOtp({ email, token: code, type: "email" });
      fail(error);
    },
    async requestPasswordReset(email) {
      const { error } = await supabase.auth.resetPasswordForEmail(email, {
        redirectTo: urls.resetPassword,
      });
      fail(error);
    },
    async verifyRecoveryCode(email, code) {
      const { error } = await supabase.auth.verifyOtp({ email, token: code, type: "recovery" });
      fail(error);
    },
    async updatePassword(password) {
      const { error } = await supabase.auth.updateUser({ password });
      fail(error);
    },
    async signOut(scope = "local") {
      const { error } = await supabase.auth.signOut({ scope });
      fail(error);
    },
  };
}
