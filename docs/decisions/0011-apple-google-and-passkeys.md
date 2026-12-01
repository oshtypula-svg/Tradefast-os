# 0011: Apple, Google and passkey sign-in, built but off

- Status: Accepted (part of the Phase 02 plan the owner approved on 2026-12-01, Decision 1)
- Date: 2026-12-01

## Context

The security baseline asks for email and password, Apple and Google, and
passkeys where supported. Apple needs an Apple Developer account ($99 a year)
and Google needs a Google Cloud project, which are the owner's accounts to
create. No paid services are added without approval.

## Decision

- **Everything is built; nothing shows until it is turned on twice:** on the
  Auth server, and in the apps (`AUTH_EXTRA_METHODS` on web, read at run time;
  `EXPO_PUBLIC_AUTH_EXTRA_METHODS` on mobile). Before sending anyone to a
  provider, the apps also ask the Auth server whether it is on, so a half-on
  setup shows "That sign-in option isn't available yet" instead of an error
  page.
- **Apple and Google use Supabase Auth's OAuth with PKCE.** Web sends the person
  to the provider from the server and swaps the returned code at
  `/auth/callback`, so the session stays in server-only cookies. Mobile opens
  the provider in the system browser and swaps the code on the device. On
  iPhone, Apple sign-in uses Apple's own sheet (required by App Store rules)
  with a hashed nonce, then Supabase checks the identity token.
- **Passkeys use Supabase Auth's WebAuthn passkeys.** On web, the server
  starts and finishes each ceremony and the browser only runs the prompt, so
  tokens never reach page scripts. People add and remove passkeys on the
  Security page. The mobile web build can sign in with a passkey; native iOS
  and Android passkeys need the domain linked to the app and a native module,
  and come when a hosted domain exists.
- **Locally, the Auth server allows passkeys** for `localhost` so the flow is
  tested end to end with Chromium's virtual authenticator. Apple and Google
  stay off locally.
- **A passkey or provider sign-in is a first step only.** Owners and
  accountants still enter their authenticator code (decision 0010).

## Consequences

- Turning a method on is configuration, not code: see docs/SETUP.md.
- Accounts are matched by email by Supabase Auth. Before turning Apple or
  Google on in production, confirm the linking rules with the owner (an
  unverified provider email must never take over an existing account).
- Rollback is turning the setting off; no data migration is involved.
