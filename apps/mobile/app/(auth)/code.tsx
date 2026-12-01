import { Button, TextField } from "@tradefast/ui/native";
import { emailCode, resetPasswordRequestInput } from "@tradefast/validation";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { AuthScreen, FormMessage } from "../../src/auth/AuthScreen";
import { authFlows } from "../../src/auth/supabase";
import { useSubmit } from "../../src/auth/useSubmit";

/**
 * Sign in with an emailed 6-digit code. Also confirms a new account: after
 * sign-up the code is already on its way, so the screen starts at step two.
 */
export default function CodeSignIn() {
  const params = useLocalSearchParams<{ email?: string; confirm?: string }>();
  const confirming = params.confirm === "1";
  const [email, setEmail] = useState(params.email ?? "");
  const [code, setCode] = useState("");
  const [step, setStep] = useState<"email" | "code">(confirming && params.email ? "code" : "email");
  const [notice, setNotice] = useState<string | null>(
    confirming ? `We sent a 6-digit code to ${params.email ?? "your email"}.` : null,
  );
  const [fieldError, setFieldError] = useState<string | undefined>();
  const { busy, error, run } = useSubmit();

  const send = () =>
    run(async () => {
      const parsed = resetPasswordRequestInput.safeParse({ email });
      setFieldError(parsed.success ? undefined : "Enter a valid email address");
      if (!parsed.success) return;
      await authFlows.sendEmailCode(parsed.data.email);
      setEmail(parsed.data.email);
      setNotice(`If ${parsed.data.email} has a TradeFast account, we sent it a 6-digit code.`);
      setStep("code");
    });

  const verify = () =>
    run(async () => {
      const parsed = emailCode.safeParse(code);
      setFieldError(parsed.success ? undefined : "Enter the 6-digit code");
      if (parsed.success) await authFlows.verifyEmailCode(email, parsed.data);
    });

  return (
    <AuthScreen
      title={confirming ? "Check your email" : "Sign in with a code"}
      lead={
        confirming ? "Enter the code from the email to finish creating your account." : undefined
      }
    >
      <FormMessage error={error} notice={notice} />
      {step === "email" ? (
        <>
          <TextField
            label="Email"
            value={email}
            onChangeText={setEmail}
            autoCapitalize="none"
            autoComplete="email"
            keyboardType="email-address"
            textContentType="emailAddress"
            error={fieldError}
          />
          <Button size="lg" fullWidth loading={busy} onPress={() => void send()}>
            Email me a code
          </Button>
        </>
      ) : (
        <>
          <TextField
            label="6-digit code"
            value={code}
            onChangeText={setCode}
            keyboardType="number-pad"
            autoComplete="one-time-code"
            textContentType="oneTimeCode"
            maxLength={6}
            error={fieldError}
          />
          <Button size="lg" fullWidth loading={busy} onPress={() => void verify()}>
            {confirming ? "Confirm and sign in" : "Sign in"}
          </Button>
          <Button variant="ghost" fullWidth onPress={() => setStep("email")}>
            Send a new code
          </Button>
        </>
      )}
      <Button variant="ghost" fullWidth onPress={() => router.replace("/sign-in")}>
        Back to sign in
      </Button>
    </AuthScreen>
  );
}
