/**
 * Sends email from the API. Locally this is Mailpit's send API (nothing
 * leaves the machine). A real email provider needs the owner's approval and
 * a paid account, so none is chosen yet; without one, invites still work by
 * sharing the link.
 */
export interface MailMessage {
  to: string;
  subject: string;
  text: string;
  html: string;
}

export interface Mailer {
  /** True when the message was handed to the mail service. */
  send(message: MailMessage): Promise<boolean>;
}

export const noMailer: Mailer = { send: async () => false };

export function mailpitMailer(options: {
  url: string;
  from: string;
  fetch?: typeof fetch;
}): Mailer {
  const doFetch = options.fetch ?? fetch;
  return {
    async send(message) {
      try {
        const response = await doFetch(`${options.url.replace(/\/$/, "")}/api/v1/send`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            From: { Email: options.from, Name: "TradeFast" },
            To: [{ Email: message.to }],
            Subject: message.subject,
            Text: message.text,
            HTML: message.html,
          }),
        });
        return response.ok;
      } catch {
        return false;
      }
    },
  };
}

const escapeHtml = (s: string) =>
  s.replace(
    /[&<>"']/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c] ?? c,
  );

/** The invite email. Names come from people, so they are escaped. */
export function inviteEmail(input: {
  to: string;
  companyName: string;
  roleLabel: string;
  invitedBy: string | null;
  link: string;
}): MailMessage {
  const who = input.invitedBy ? `${input.invitedBy} invited you` : "You're invited";
  const line = `${who} to join ${input.companyName} on TradeFast as ${input.roleLabel}.`;
  return {
    to: input.to,
    subject: `Join ${input.companyName} on TradeFast`,
    text: `${line}\n\nOpen this link to accept. It works once and expires in 7 days:\n${input.link}\n\nIf you weren't expecting this, you can ignore it.`,
    html: `<p>${escapeHtml(line)}</p><p><a href="${escapeHtml(input.link)}">Accept the invite</a></p><p>The link works once and expires in 7 days. If you weren't expecting this, you can ignore it.</p>`,
  };
}
