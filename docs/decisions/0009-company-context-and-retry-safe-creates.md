# 0009: Company in use, and retry-safe creates

- Status: Accepted (part of the Phase 02 plan the owner approved on 2026-12-01)
- Date: 2026-12-01

## Context

One account can belong to several companies (owners with two businesses,
accountants, consultants). Every request has to say which company it is for,
and the server has to decide whether that is allowed. Field crews also work on
poor connections, so a request that times out is often sent again.

## Decision

- **The client names the company; the server decides.** Web and mobile send the
  company id in the `X-Company-Id` header. The API checks an active membership
  on every request (decision 0008), and row-level security checks again.
- **The choice is remembered per device, not per account.** Web keeps it in an
  HttpOnly, SameSite=Lax cookie (`tf_company`); mobile keeps it in the device's
  secure store. A remembered id the person no longer belongs to (or a forged
  one) is ignored and the first company is used instead.
- **Everyone works inside a company.** A signed-in person with no company sees
  only company setup, on web and mobile.
- **Creates carry an idempotency key.** `POST /v1/companies` requires an
  `Idempotency-Key` (UUID). `create_company` stores the key in
  `private.company_requests`, unique per person, and returns the existing
  company for a repeated key. The same pattern applies to later creates
  (jobs, invoices, payments), and to offline replays in Phase 07.
- **API bodies are validated with the shared schemas** and limited to 16 KB.
  Field problems come back as `422 invalid_input` with one message per field.
- **Profile edits are checked twice:** the API allows only owners and general
  managers, and the database policy does the same.

## Consequences

- Switching company on one device does not change other devices. If people
  ask for that, a `last_company_id` on the profile can be added later.
- Every create endpoint needs a key from the client; the API client and the
  forms generate one per form, so a retry reuses it.
- Rollback of this step keeps every company and loses only the stored keys.
