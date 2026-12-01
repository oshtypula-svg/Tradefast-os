import { Button, TextField } from "@tradefast/ui/native";
import {
  PASSWORD_MIN_LENGTH,
  emailCode,
  fieldErrors,
  newPasswordInput,
  resetPasswordRequestInput,
} from "@tradefast/validation";
import { router } from "expo-router";
import { useState } from "react";
import { AuthScreen, FormMessage } from "../../src/auth/AuthScreen";
import { useSession } from "../../src/auth/session";
import { authFlows } from "../../src/auth/supabase";
import { useSubmit } from "../../src/auth/useSubmit";

/** Reset in three steps: email, code from the email, new password. */
export default function ForgotPassword() {
  const [step, setStep] = useState<"email" | "code">("email");
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [fields, setFields] = useState<Record<string, string>>({});
  const [notice, setNotice] = useState<string | null>(null);
  const { busy, error, run } = useSubmit();
  const { setPendingPassword, finishPasswordReset } = useSession();

  const send = () =>
    run(async () => {
      const parsed = resetPasswordRequestInput.safeParse({ email });
      setFields(parsed.success ? {} : fieldErrors(parsed.error));
      if (!parsed.success) return;
      await authFlows.requestPasswordReset(parsed.data.email);
      setEmail(parsed.data.email);
      setNotice(`If ${parsed.data.email} has a TradeFast account, we sent it a code.`);
      setStep("code");
    });

  const save = () =>
    run(async () => {
      const parsedCode = emailCode.safeParse(code);
      const parsed = newPasswordInput.safeParse({ password, confirm });
      setFields({
        ...(parsedCode.success ? {} : { code: "Enter the 6-digit code" }),
        ...(parsed.success ? {} : fieldErrors(parsed.error)),
      });
      if (!parsedCode.success || !parsed.success) return;
      // With two-step sign-in on, the app code screen appears next and the
      // password is saved after it; otherwise it is saved right away.
      setPendingPassword(parsed.data.password);
      await authFlows.verifyRecoveryCode(email, parsedCode.data);
      const twoStep = await authFlows.twoStepStatus();
      if (!twoStep.enabled) await finishPasswordReset();
    });

  return (
    <AuthScreen title="Reset your password">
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
            error={fields["email"]}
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
            error={fields["code"]}
          />
          <TextField
            label="New password"
            value={password}
            onChangeText={setPassword}
            secureTextEntry
            autoComplete="new-password"
            textContentType="newPassword"
            hint={`At least ${PASSWORD_MIN_LENGTH} characters.`}
            error={fields["password"]}
          />
          <TextField
            label="Confirm new password"
            value={confirm}
            onChangeText={setConfirm}
            secureTextEntry
            autoComplete="new-password"
            textContentType="newPassword"
            error={fields["confirm"]}
          />
          <Button size="lg" fullWidth loading={busy} onPress={() => void save()}>
            Save new password
          </Button>
        </>
      )}
      <Button variant="ghost" fullWidth onPress={() => router.replace("/sign-in")}>
        Back to sign in
      </Button>
    </AuthScreen>
  );
}
