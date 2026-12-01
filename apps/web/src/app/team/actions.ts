"use server";

import { ApiClientError } from "@tradefast/api-client";
import { isPermission } from "@tradefast/permissions";
import { fieldErrors, inviteInput, inviteToken, memberUpdateInput } from "@tradefast/validation";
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
  member_not_found: "That person is no longer on the team. Refresh the page.",
};

const MEMBER_MESSAGES: Partial<Record<string, string>> = {
  ...MESSAGES,
  seat_limit_reached:
    "Every seat on your plan is in use. Remove someone or cancel an invite first. Subcontractors don't use a seat.",
  not_allowed: "You can't make that change. You can only give access you have yourself.",
};

function memberError(error: unknown, values: Record<string, string>): FormState {
  if (error instanceof ApiClientError) {
    if (error.code === "invalid_input") {
      const fields = error.fields ?? {};
      const first = Object.values(fields)[0];
      return { fields, values, ...(first ? { error: first } : {}) };
    }
    const message = MEMBER_MESSAGES[error.code];
    if (message) return { error: message, values };
  }
  throw error;
}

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

/** Changes a person's role and which records they see. */
export async function updateMemberAction(_prev: FormState, form: FormData): Promise<FormState> {
  const id = text(form, "membershipId");
  const values = { role: text(form, "role"), recordScope: text(form, "recordScope") };
  const parsed = memberUpdateInput.safeParse({
    role: values.role,
    recordScope: values.recordScope === "" ? null : values.recordScope,
  });
  if (!parsed.success) return { fields: fieldErrors(parsed.error), values };
  try {
    await (await serverApi()).updateMember(await currentCompanyId(), id, parsed.data);
  } catch (error) {
    return memberError(error, values);
  }
  revalidatePath("/team", "layout");
  return { notice: "Saved.", values };
}

const STATUS_NOTICES: Record<string, string> = {
  active: "They can sign in to this company again.",
  suspended: "Suspended. They can't use this company until you reactivate them.",
};

/** Suspends, reactivates or removes a person. Removal goes back to the team list. */
export async function setMemberStatusAction(_prev: FormState, form: FormData): Promise<FormState> {
  const id = text(form, "membershipId");
  const parsed = memberUpdateInput.safeParse({ status: text(form, "status") });
  if (!parsed.success || !parsed.data.status) return { error: "Choose what to do." };
  const status = parsed.data.status;
  if (status === "removed" && text(form, "confirm") !== "yes") {
    return { error: "Confirm the removal first." };
  }
  try {
    await (await serverApi()).updateMember(await currentCompanyId(), id, { status });
  } catch (error) {
    return memberError(error, {});
  }
  revalidatePath("/team", "layout");
  if (status === "removed") redirect("/team?removed=1");
  return { notice: STATUS_NOTICES[status] ?? "Saved." };
}

/**
 * Saves per-person permissions. The form sends one field per permission
 * ("role", "grant" or "deny") and the current value; only changes are sent.
 */
export async function saveOverridesAction(_prev: FormState, form: FormData): Promise<FormState> {
  const id = text(form, "membershipId");
  const changes: [string, "grant" | "deny" | null][] = [];
  for (const [key, value] of form.entries()) {
    if (!key.startsWith("p:") || typeof value !== "string") continue;
    const permission = key.slice(2);
    if (!isPermission(permission)) continue;
    const was = text(form, `was:${permission}`);
    if (value === was) continue;
    if (value === "role") changes.push([permission, null]);
    else if (value === "grant" || value === "deny") changes.push([permission, value]);
  }
  if (changes.length === 0) return { notice: "Nothing changed." };
  const api = await serverApi();
  const companyId = await currentCompanyId();
  try {
    for (const [permission, effect] of changes) {
      await api.setMemberOverride(companyId, id, permission, effect);
    }
  } catch (error) {
    revalidatePath("/team", "layout");
    return memberError(error, {});
  }
  revalidatePath("/team", "layout");
  return {
    notice: changes.length === 1 ? "1 permission saved." : `${changes.length} permissions saved.`,
  };
}
