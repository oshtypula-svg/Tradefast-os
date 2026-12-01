"use server";

import { ApiClientError } from "@tradefast/api-client";
import { fieldErrors, inviteInput, inviteToken } from "@tradefast/validation";
import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { INVITE_COOKIE } from "../../lib/env";
import { getWorkspace, rememberCompany, serverApi } from "../../lib/workspace";
import type { FormState } from "../(auth)/actions";

function text(form: FormData, key: string): string {
  const value = form.get(key);
  return typeof value === "string" ? value : "";
}

const MESSAGES: Partial<Record<string, string>> = {
  seat_limit_reached:
    "Every seat on your plan is in use. Cancel an invite or remove someone first. Subcontractors don't use a seat.",
  already_on_team: "That person is already on the team.",
  already_invited: "That email already has an open invite. Send it again from the list below.",
  not_allowed: "You can't invite someone to that role.",
  invite_not_found: "That invite is gone. Refresh the page.",
};

function teamError(error: unknown, values: Record<string, string>): FormState {
  if (error instanceof ApiClientError) {
    if (error.code === "invalid_input") return { fields: error.fields, values };
    const message = MESSAGES[error.code];
    if (message) return { error: message, values };
  }
  throw error;
}

async function currentCompanyId(): Promise<string> {
  const workspace = await getWorkspace();
  if (!workspace?.current) redirect("/");
  return workspace.current.companyId;
}

/** Invites someone; the link is shown so it can also be shared another way. */
export async function inviteAction(_prev: FormState, form: FormData): Promise<FormState> {
  const values = { email: text(form, "email"), role: text(form, "role") };
  const parsed = inviteInput.safeParse(values);
  if (!parsed.success) return { fields: fieldErrors(parsed.error), values };
  const requestKey = text(form, "requestKey");
  let sent;
  try {
    sent = await (await serverApi()).invite(await currentCompanyId(), parsed.data, requestKey);
  } catch (error) {
    return teamError(error, values);
  }
  revalidatePath("/team");
  return {
    notice: sent.emailSent
      ? `Invite sent to ${sent.email}.`
      : `Invite made for ${sent.email}. Email isn't set up, so share the link below.`,
    values: { link: sent.link, sentTo: sent.email },
  };
}

export async function resendInviteAction(_prev: FormState, form: FormData): Promise<FormState> {
  try {
    const sent = await (await serverApi()).resendInvite(await currentCompanyId(), text(form, "id"));
    revalidatePath("/team");
    return {
      notice: sent.emailSent ? `Sent again to ${sent.email}.` : `New link for ${sent.email}.`,
      values: { link: sent.link, sentTo: sent.email },
    };
  } catch (error) {
    return teamError(error, {});
  }
}

export async function cancelInviteAction(form: FormData): Promise<void> {
  try {
    await (await serverApi()).cancelInvite(await currentCompanyId(), text(form, "id"));
  } catch (error) {
    if (!(error instanceof ApiClientError && error.code === "invite_not_found")) throw error;
  }
  revalidatePath("/team");
}

/** Joins the company and switches to it. */
export async function acceptInviteAction(_prev: FormState, form: FormData): Promise<FormState> {
  const token = inviteToken.safeParse(text(form, "token"));
  if (!token.success) return { error: "This invite link isn't complete." };
  let companyId: string;
  try {
    companyId = await (await serverApi()).acceptInvite(token.data);
  } catch (error) {
    if (error instanceof ApiClientError) {
      if (error.code === "invite_wrong_account") {
        return {
          error: "This invite is for a different email address. Sign out and use that one.",
        };
      }
      if (error.code === "invite_closed" || error.code === "invite_not_found") {
        return { error: "This invite has expired or was cancelled. Ask for a new one." };
      }
    }
    throw error;
  }
  await rememberCompany(companyId);
  (await cookies()).delete(INVITE_COOKIE);
  redirect("/");
}

/** Drops a remembered invite that can't be used, so setup can continue. */
export async function forgetInviteAction(): Promise<void> {
  (await cookies()).delete(INVITE_COOKIE);
  redirect("/");
}
