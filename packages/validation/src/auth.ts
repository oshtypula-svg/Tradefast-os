import { z } from "zod";

/**
 * Password rules. Length matters most (NIST SP 800-63B): at least 10
 * characters, at most 72 bytes (the limit of the bcrypt hash Supabase Auth
 * uses), no composition rules. Keep MIN in sync with
 * auth.minimum_password_length in supabase/config.jsonc.
 */
export const PASSWORD_MIN_LENGTH = 10;
export const PASSWORD_MAX_BYTES = 72;

/** UTF-8 byte length, without relying on TextEncoder (not in every runtime). */
export function utf8Length(value: string): number {
  let bytes = 0;
  for (const char of value) {
    const code = char.codePointAt(0) ?? 0;
    bytes += code < 0x80 ? 1 : code < 0x800 ? 2 : code < 0x10000 ? 3 : 4;
  }
  return bytes;
}

export const email = z
  .string()
  .trim()
  .toLowerCase()
  .max(254, "Email address is too long")
  .pipe(z.email("Enter a valid email address"));

export const password = z
  .string()
  .min(PASSWORD_MIN_LENGTH, `Use at least ${PASSWORD_MIN_LENGTH} characters`)
  .refine((value) => utf8Length(value) <= PASSWORD_MAX_BYTES, "Password is too long")
  .refine((value) => value.trim().length > 0, "Password cannot be only spaces");

export const displayName = z.string().trim().min(1, "Enter your name").max(120, "Name is too long");

export const signUpInput = z.object({ displayName, email, password });
export type SignUpInput = z.infer<typeof signUpInput>;

export const signInInput = z.object({ email, password: z.string().min(1, "Enter your password") });
export type SignInInput = z.infer<typeof signInInput>;

export const resetPasswordRequestInput = z.object({ email });
export type ResetPasswordRequestInput = z.infer<typeof resetPasswordRequestInput>;

export const newPasswordInput = z
  .object({ password, confirm: z.string() })
  .refine((v) => v.password === v.confirm, {
    message: "Passwords do not match",
    path: ["confirm"],
  });
export type NewPasswordInput = z.infer<typeof newPasswordInput>;

/** One-time code sent by email (6 digits by default in Supabase Auth). */
export const emailCode = z
  .string()
  .trim()
  .regex(/^\d{6}$/, "Enter the 6-digit code");

/** A two-step recovery code, such as "ABCDE-FGHJK". Case and dashes don't matter. */
export const recoveryCode = z
  .string()
  .trim()
  .transform((v) => v.toUpperCase().replace(/[^A-Z0-9]/g, ""))
  .pipe(z.string().regex(/^[A-Z0-9]{10}$/, "Enter a 10-character recovery code"));

/** Body of POST /v1/recovery-codes/use. */
export const useRecoveryCodeInput = z.object({ code: recoveryCode });
