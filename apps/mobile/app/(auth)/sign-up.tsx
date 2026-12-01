import { Button, TextField } from "@tradefast/ui/native";
import { PASSWORD_MIN_LENGTH, fieldErrors, signUpInput } from "@tradefast/validation";
import { router } from "expo-router";
import { useState } from "react";
import { AuthScreen, FormMessage } from "../../src/auth/AuthScreen";
import { authFlows } from "../../src/auth/supabase";
import { useSubmit } from "../../src/auth/useSubmit";

export default function SignUp() {
  const [displayName, setDisplayName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fields, setFields] = useState<Record<string, string>>({});
  const { busy, error, run } = useSubmit();

  const submit = () =>
    run(async () => {
      const parsed = signUpInput.safeParse({ displayName, email, password });
      setFields(parsed.success ? {} : fieldErrors(parsed.error));
      if (!parsed.success) return;
      const { needsConfirmation } = await authFlows.signUp(parsed.data);
      if (needsConfirmation) {
        router.replace({ pathname: "/code", params: { email: parsed.data.email, confirm: "1" } });
      }
    });

  return (
    <AuthScreen title="Create your account" lead="You'll set up your company next.">
      <FormMessage error={error} />
      <TextField
        label="Your name"
        value={displayName}
        onChangeText={setDisplayName}
        autoComplete="name"
        textContentType="name"
        error={fields["displayName"]}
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
        autoComplete="new-password"
        textContentType="newPassword"
        hint={`At least ${PASSWORD_MIN_LENGTH} characters. A short sentence works well.`}
        error={fields["password"]}
      />
      <Button size="lg" fullWidth loading={busy} onPress={() => void submit()}>
        Create account
      </Button>
      <Button variant="ghost" fullWidth onPress={() => router.back()}>
        I already have an account
      </Button>
    </AuthScreen>
  );
}
