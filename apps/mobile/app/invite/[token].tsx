import { ApiClientError } from "@tradefast/api-client";
import { COMPANY_ROLE_LABELS, type InvitePreview } from "@tradefast/types";
import { Button, Text } from "@tradefast/ui/native";
import { inviteToken } from "@tradefast/validation";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { AuthScreen, FormMessage } from "../../src/auth/AuthScreen";
import { useSession } from "../../src/auth/session";
import { deviceSettings } from "../../src/auth/storage";
import { authFlows } from "../../src/auth/supabase";
import { api, useCompany } from "../../src/company/CompanyContext";
import { INVITE_SETTING } from "../../src/team/invite";

/** An invite link: says which company and role, then joins it. */
export default function Invite() {
  const { token = "" } = useLocalSearchParams<{ token: string }>();
  const { session } = useSession();
  const { refresh } = useCompany();
  const [invite, setInvite] = useState<InvitePreview | null | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const valid = inviteToken.safeParse(token).success;

  useEffect(() => {
    if (!valid) {
      setInvite(null);
      return;
    }
    void deviceSettings.set(INVITE_SETTING, token);
    api
      .previewInvite(token)
      .then(setInvite)
      .catch(() => setInvite(null));
  }, [token, valid]);

  const forget = async () => {
    await deviceSettings.set(INVITE_SETTING, "");
    router.replace("/");
  };

  if (invite === undefined) return <AuthScreen title="Opening your invite">{null}</AuthScreen>;
  if (!invite || invite.state !== "open") {
    const why = !invite
      ? "This invite link doesn't work. Check that you copied all of it."
      : invite.state === "accepted"
        ? "This invite was already used."
        : invite.state === "expired"
          ? "This invite has expired."
          : "This invite was cancelled.";
    return (
      <AuthScreen
        title="Invite unavailable"
        lead={`${why} Ask whoever invited you to send a new one.`}
      >
        <Button variant="secondary" fullWidth onPress={() => void forget()}>
          Continue to TradeFast
        </Button>
      </AuthScreen>
    );
  }

  const role = invite.customRoleName ?? COMPANY_ROLE_LABELS[invite.role];
  const article = /^[aeiou]/i.test(role) ? "an" : "a";
  const lead = `${invite.invitedBy ? `${invite.invitedBy} invited you` : "You're invited"} to join ${invite.companyName} as ${article} ${role.toLowerCase()}. The invite is for ${invite.email}.`;
  const title = `Join ${invite.companyName}`;

  if (!session) {
    return (
      <AuthScreen title={title} lead={lead}>
        <Button size="lg" fullWidth onPress={() => router.push("/sign-up")}>
          Create your account
        </Button>
        <Button variant="ghost" fullWidth onPress={() => router.push("/sign-in")}>
          I already use TradeFast
        </Button>
      </AuthScreen>
    );
  }

  if ((session.user.email ?? "").toLowerCase() !== invite.email) {
    return (
      <AuthScreen title={title} lead={lead}>
        <FormMessage
          error={`You're signed in as ${session.user.email ?? "another account"}. Sign out, then use ${invite.email}.`}
        />
        <Button variant="secondary" fullWidth onPress={() => void authFlows.signOut()}>
          Sign out
        </Button>
      </AuthScreen>
    );
  }

  const accept = async () => {
    setBusy(true);
    setError(null);
    try {
      const companyId = await api.acceptInvite(token);
      await deviceSettings.set(INVITE_SETTING, "");
      await refresh(companyId);
      router.replace("/");
    } catch (e) {
      setError(
        e instanceof ApiClientError && (e.code === "invite_closed" || e.code === "invite_not_found")
          ? "This invite has expired or was cancelled. Ask for a new one."
          : "We couldn't reach TradeFast. Check your connection and try again.",
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthScreen title={title} lead={lead}>
      <FormMessage error={error} />
      <Text color="textMuted">You can switch between your companies from More.</Text>
      <Button size="lg" fullWidth loading={busy} onPress={() => void accept()}>
        {title}
      </Button>
    </AuthScreen>
  );
}
