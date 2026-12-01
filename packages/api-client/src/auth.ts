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
  | "two_step_needed"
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
  two_step_needed: "Enter a code from your authenticator app first.",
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
    case "mfa_verification_failed":
    case "mfa_challenge_expired":
      return "code_invalid";
    case "insufficient_aal":
      return "two_step_needed";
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
  /** Two-step sign-in state for the signed-in person. */
  twoStepStatus(): Promise<TwoStepStatus>;
  /** Starts adding an authenticator app. Show the QR code or secret, then call verifyTwoStep. */
  startTwoStepSetup(): Promise<TwoStepSetup>;
  /** Checks a 6-digit app code. On success this session passes two-step sign-in. */
  verifyTwoStep(factorId: string, code: string): Promise<void>;
  /**
   * Checks a 6-digit code against each of the person's authenticator apps, so
   * a backup app works at sign-in too.
   */
  verifyAnyTwoStep(code: string): Promise<void>;
  /** Fetches a new token, for example after a recovery code removed the apps. */
  refreshSession(): Promise<void>;
  /** Removes an authenticator app (needs a session that passed two-step sign-in). */
  removeTwoStep(factorId: string): Promise<void>;
}

export interface TwoStepStatus {
  /** "aal2" once this session passed two-step sign-in. */
  level: "aal1" | "aal2";
  /** True when the account has an authenticator app, so the session can reach aal2. */
  enabled: boolean;
  /** The verified authenticator apps. */
  factors: { id: string; name: string; createdAt: string }[];
}

export interface TwoStepSetup {
  factorId: string;
  /** An SVG image as a data: URL, for web. */
  qrCode: string;
  /** The key to type into an authenticator app by hand. */
  secret: string;
  /** otpauth:// link that opens an authenticator app on the same phone. */
  uri: string;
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
    async twoStepStatus() {
      const [aal, factors] = await Promise.all([
        supabase.auth.mfa.getAuthenticatorAssuranceLevel(),
        supabase.auth.mfa.listFactors(),
      ]);
      fail(aal.error);
      fail(factors.error);
      const verified = (factors.data?.totp ?? []).filter((f) => f.status === "verified");
      return {
        level: aal.data?.currentLevel === "aal2" ? "aal2" : "aal1",
        enabled: aal.data?.nextLevel === "aal2",
        factors: verified.map((f) => ({
          id: f.id,
          name: f.friendly_name ?? "Authenticator app",
          createdAt: f.created_at,
        })),
      };
    },
    async startTwoStepSetup() {
      // A setup someone walked away from leaves an unverified app behind; clear it.
      const existing = await supabase.auth.mfa.listFactors();
      fail(existing.error);
      for (const f of existing.data?.all ?? []) {
        if (f.status === "unverified") await supabase.auth.mfa.unenroll({ factorId: f.id });
      }
      const { data, error } = await supabase.auth.mfa.enroll({
        factorType: "totp",
        issuer: "TradeFast",
        friendlyName: `Authenticator app ${new Date().toISOString().slice(0, 10)} ${Math.random().toString(36).slice(2, 6)}`,
      });
      fail(error);
      if (!data) throw new AuthFlowError("unknown");
      return {
        factorId: data.id,
        qrCode: data.totp.qr_code,
        secret: data.totp.secret,
        uri: data.totp.uri,
      };
    },
    async verifyTwoStep(factorId, code) {
      const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId, code });
      fail(error);
    },
    async verifyAnyTwoStep(code) {
      const factors = await supabase.auth.mfa.listFactors();
      fail(factors.error);
      const verified = (factors.data?.totp ?? []).filter((f) => f.status === "verified");
      if (verified.length === 0) throw new AuthFlowError("code_invalid");
      let last: AuthError | null = null;
      for (const f of verified) {
        const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId: f.id, code });
        if (!error) return;
        last = error;
        // Only a wrong code is worth trying on the next app.
        if (authErrorCode(error) !== "code_invalid") break;
      }
      fail(last);
    },
    async refreshSession() {
      const { error } = await supabase.auth.refreshSession();
      fail(error);
    },
    async removeTwoStep(factorId) {
      const { error } = await supabase.auth.mfa.unenroll({ factorId });
      fail(error);
    },
  };
}
