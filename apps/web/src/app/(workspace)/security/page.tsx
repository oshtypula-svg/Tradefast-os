import { describeDevice } from "@tradefast/ui";
import { Badge, Button, PageHeader, Panel } from "@tradefast/ui/web";
import { requiresMfa } from "@tradefast/types";
import type { Metadata } from "next";
import Link from "next/link";
import { extraSignInMethods } from "../../../lib/env";
import { getTwoStep, getWorkspace, serverApi, serverAuthFlows } from "../../../lib/workspace";
import { signOutAction } from "../../(auth)/actions";
import { AddPasskeyButton } from "../../security/AddPasskeyButton";
import {
  removePasskeyAction,
  removeTwoStepAction,
  revokeSessionAction,
} from "../../security/actions";

export const metadata: Metadata = { title: "Security" };

const when = new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeStyle: "short" });

export default async function SecurityPage() {
  const api = await serverApi();
  const passkeysOn = extraSignInMethods().includes("passkey");
  const [workspace, twoStep, sessions, codesLeft, passkeys] = await Promise.all([
    getWorkspace(),
    getTwoStep(),
    api.sessions(),
    api.recoveryCodesLeft(),
    passkeysOn ? (await serverAuthFlows()).passkeys().catch(() => null) : Promise.resolve(null),
  ]);
  // Owners and accountants keep at least one app.
  const mustKeep = workspace?.memberships.some((m) => requiresMfa(m.role)) ?? false;
  const canRemove = !mustKeep || twoStep.factors.length > 1;

  return (
    <div className="tf-company-page">
      <PageHeader
        title="Security"
        description="Two-step sign-in and the devices signed in to your account."
      />
      <div className="tf-security">
        <Panel
          title="Two-step sign-in"
          actions={
            twoStep.enabled ? <Badge tone="success">On</Badge> : <Badge tone="neutral">Off</Badge>
          }
        >
          {twoStep.factors.length === 0 ? (
            <p className="tf-security__lead">
              Ask for a code from an authenticator app when you sign in on a new device.
            </p>
          ) : (
            <ul className="tf-security__list">
              {twoStep.factors.map((f) => (
                <li key={f.id} className="tf-security__row">
                  <span>
                    <strong>{f.name}</strong>
                    <br />
                    <span className="tf-security__muted">
                      Added {when.format(new Date(f.createdAt))}
                    </span>
                  </span>
                  {canRemove && (
                    <form action={removeTwoStepAction}>
                      <input type="hidden" name="factorId" value={f.id} />
                      <Button type="submit" variant="ghost" size="sm">
                        Remove
                      </Button>
                    </form>
                  )}
                </li>
              ))}
            </ul>
          )}
          {mustKeep && (
            <p className="tf-security__muted">
              Owners and accountants must keep two-step sign-in on. Add a second app as a backup
              before removing one.
            </p>
          )}
          <Link className="tf-security__action" href="/two-step?add=1">
            {twoStep.enabled ? "Add another authenticator app" : "Turn on two-step sign-in"}
          </Link>
        </Panel>

        {twoStep.enabled && (
          <Panel
            title="Recovery codes"
            actions={
              <Badge tone={codesLeft > 2 ? "neutral" : "warning"}>{`${codesLeft} left`}</Badge>
            }
          >
            <p className="tf-security__lead">
              Each code signs you in once if you lose your phone.{" "}
              {codesLeft <= 2 && "Make new ones before you run out."}
            </p>
            <Link className="tf-security__action" href="/two-step/codes?next=security">
              Make new recovery codes
            </Link>
          </Panel>
        )}

        {passkeysOn && (
          <Panel title="Passkeys">
            <p className="tf-security__lead">
              Sign in with your fingerprint, face or screen lock instead of a password.
            </p>
            {passkeys === null ? (
              <p className="tf-security__muted">Can&apos;t load your passkeys right now.</p>
            ) : (
              passkeys.length > 0 && (
                <ul className="tf-security__list">
                  {passkeys.map((k) => (
                    <li key={k.id} className="tf-security__row" data-testid="passkey-row">
                      <span>
                        <strong>{k.name}</strong>
                        <br />
                        <span className="tf-security__muted">
                          Added {when.format(new Date(k.createdAt))}
                          {k.lastUsedAt
                            ? ` · Last used ${when.format(new Date(k.lastUsedAt))}`
                            : ""}
                        </span>
                      </span>
                      <form action={removePasskeyAction}>
                        <input type="hidden" name="passkeyId" value={k.id} />
                        <Button type="submit" variant="ghost" size="sm">
                          Remove passkey
                        </Button>
                      </form>
                    </li>
                  ))}
                </ul>
              )
            )}
            <AddPasskeyButton />
          </Panel>
        )}

        <Panel title="Signed-in devices">
          <ul className="tf-security__list">
            {sessions.map((s) => (
              <li key={s.id} className="tf-security__row" data-testid="session-row">
                <span>
                  <strong>{describeDevice(s.userAgent)}</strong>{" "}
                  {s.current && <Badge tone="info">This device</Badge>}
                  <br />
                  <span className="tf-security__muted">
                    Last active {when.format(new Date(s.lastActiveAt))}
                    {s.ip ? ` · ${s.ip}` : ""}
                  </span>
                </span>
                {!s.current && (
                  <form action={revokeSessionAction}>
                    <input type="hidden" name="sessionId" value={s.id} />
                    <Button type="submit" variant="secondary" size="sm">
                      Sign out
                    </Button>
                  </form>
                )}
              </li>
            ))}
          </ul>
          <form action={signOutAction}>
            <input type="hidden" name="scope" value="others" />
            <Button type="submit" variant="ghost">
              Sign out all other devices
            </Button>
          </form>
        </Panel>
      </div>
    </div>
  );
}
