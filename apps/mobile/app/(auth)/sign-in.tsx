import { Button, TextField } from "@tradefast/ui/native";
import { fieldErrors, signInInput } from "@tradefast/validation";
import { router } from "expo-router";
import { useState } from "react";
import { AuthScreen, FormMessage } from "../../src/auth/AuthScreen";
import { OtherSignIn } from "../../src/auth/OtherSignIn";
import { authConfigured, authFlows } from "../../src/auth/supabase";
import { useSubmit } from "../../src/auth/useSubmit";

export default function SignIn() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fields, setFields] = useState<Record<string, string>>({});
  const { busy, error, run } = useSubmit();

  const submit = () =>
    run(async () => {
      const parsed = signInInput.safeParse({ email, password });
      setFields(parsed.success ? {} : fieldErrors(parsed.error));
      if (parsed.success) await authFlows.signIn(parsed.data);
      // On success the session changes and the app shows My Work.
    });

  return (
    <AuthScreen title="Sign in">
      <FormMessage
        error={
          error ??
          (authConfigured
            ? null
            : "Sign-in is not set up on this build (missing Supabase settings).")
        }
      />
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
      <TextField
        label="Password"
        value={password}
        onChangeText={setPassword}
        secureTextEntry
        autoComplete="current-password"
        textContentType="password"
        onSubmitEditing={() => void submit()}
        error={fields["password"]}
      />
      <Button size="lg" fullWidth loading={busy} onPress={() => void submit()}>
        Sign in
      </Button>
      <Button variant="ghost" fullWidth onPress={() => router.push("/code")}>
        Email me a sign-in code instead
      </Button>
      <Button variant="ghost" fullWidth onPress={() => router.push("/forgot")}>
        Forgot your password?
      </Button>
      <Button variant="secondary" fullWidth onPress={() => router.push("/sign-up")}>
        Create an account
      </Button>
      <OtherSignIn />
    </AuthScreen>
  );
}
