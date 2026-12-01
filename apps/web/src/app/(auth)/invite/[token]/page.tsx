import { ApiClientError, createApiClient } from "@tradefast/api-client";
import { COMPANY_ROLE_LABELS, type InvitePreview } from "@tradefast/types";
import { inviteToken } from "@tradefast/validation";
import type { Metadata } from "next";
import Link from "next/link";
import { apiBaseUrl } from "../../../../lib/env";
import { getSignedInUser } from "../../../../lib/supabase/server";
import { serverApi } from "../../../../lib/workspace";
import { signOutAction } from "../../actions";
import { AcceptInviteForm } from "../../../team/AcceptInviteForm";
import { forgetInviteAction } from "../../../team/actions";

export const metadata: Metadata = { title: "Join a team · TradeFast OS" };

const day = new Intl.DateTimeFormat("en-US", { dateStyle: "long" });

async function preview(token: string): Promise<InvitePreview | null> {
  if (!inviteToken.safeParse(token).success) return null;
  // Signed out, no token is sent; the invite token itself is the secret.
  const api = (await getSignedInUser())
    ? await serverApi()
    : createApiClient({ baseUrl: apiBaseUrl(), getAccessToken: async () => null });
  try {
    return await api.previewInvite(token);
  } catch (error) {
    if (error instanceof ApiClientError && error.code === "invite_not_found") return null;
    throw error;
  }
}

export default async function InvitePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const [invite, user] = await Promise.all([preview(token), getSignedInUser()]);

  if (!invite || invite.state !== "open") {
    const why = !invite
      ? "This invite link doesn't work. Check that you copied all of it."
      : invite.state === "accepted"
        ? "This invite was already used."
        : invite.state === "expired"
          ? "This invite has expired."
          : "This invite was cancelled.";
    return (
      <>
        <h1>Invite unavailable</h1>
        <p className="tf-auth__lead">{why} Ask whoever invited you to send a new one.</p>
        {user && (
          <form action={forgetInviteAction}>
            <button type="submit" className="tf-btn tf-btn--secondary tf-btn--md tf-btn--full">
              Continue to TradeFast
            </button>
          </form>
        )}
      </>
    );
  }

  const role = invite.customRoleName ?? COMPANY_ROLE_LABELS[invite.role];
  const article = /^[aeiou]/i.test(role) ? "an" : "a";
  const lead = `${invite.invitedBy ? `${invite.invitedBy} invited you` : "You're invited"} to join ${invite.companyName} as ${article} ${role.toLowerCase()}. The invite is for ${invite.email} and expires ${day.format(new Date(invite.expiresAt))}.`;
  const next = encodeURIComponent(`/invite/${token}`);

  if (!user) {
    return (
      <>
        <h1>Join {invite.companyName}</h1>
        <p className="tf-auth__lead">{lead}</p>
        <Link
          className="tf-btn tf-btn--primary tf-btn--lg tf-btn--full"
          href={`/sign-up?invited=1&email=${encodeURIComponent(invite.email)}`}
        >
          Create your account
        </Link>
        <p className="tf-auth__lead">
          Already use TradeFast? <Link href={`/sign-in?next=${next}`}>Sign in</Link>
        </p>
      </>
    );
  }

  if (user.email.toLowerCase() !== invite.email) {
    return (
      <>
        <h1>Join {invite.companyName}</h1>
        <p className="tf-auth__lead">{lead}</p>
        <p className="tf-auth__message tf-auth__message--error" role="alert">
          You&apos;re signed in as {user.email}. Sign out, then sign in or create an account with{" "}
          {invite.email}.
        </p>
        <form action={signOutAction}>
          <button type="submit" className="tf-btn tf-btn--secondary tf-btn--md tf-btn--full">
            Sign out
          </button>
        </form>
      </>
    );
  }

  return (
    <>
      <h1>Join {invite.companyName}</h1>
      <p className="tf-auth__lead">{lead}</p>
      <AcceptInviteForm token={token} companyName={invite.companyName} />
    </>
  );
}
