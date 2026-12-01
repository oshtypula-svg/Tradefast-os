import { createClient } from "@supabase/supabase-js";
import { describe, expect, it } from "vitest";
import { createApiClient } from "./api";
import { createAuthFlows } from "./auth";

/**
 * Runs against the local stack. Set SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY
 * (printed by `pnpm db:start`); API_URL as well to include the Worker.
 */
const url = process.env["SUPABASE_URL"];
const key = process.env["SUPABASE_PUBLISHABLE_KEY"];
const apiUrl = process.env["API_URL"];
const urls = {
  confirmEmail: "http://localhost:3000/auth/confirm",
  resetPassword: "http://localhost:3000/auth/reset",
};

describe.skipIf(!url || !key)("auth flows against local Supabase", () => {
  const client = () =>
    createClient(url as string, key as string, { auth: { persistSession: false } });
  const email = `flows-${Date.now()}@example.test`;
  const password = "integration pass 1";

  it("signs up, signs in, rejects a wrong password, and signs out", async () => {
    const supabase = client();
    const flows = createAuthFlows(supabase, urls);
    await flows.signUp({ displayName: "Flow Test", email, password });

    await flows.signIn({ email, password });
    expect((await supabase.auth.getSession()).data.session).not.toBeNull();

    if (apiUrl) {
      const api = createApiClient({
        baseUrl: apiUrl,
        getAccessToken: async () =>
          (await supabase.auth.getSession()).data.session?.access_token ?? null,
      });
      const me = await api.me();
      expect(me.user.email).toBe(email);
      expect(me.memberships).toEqual([]);
    }

    await flows.signOut();
    expect((await supabase.auth.getSession()).data.session).toBeNull();

    await expect(
      createAuthFlows(client(), urls).signIn({ email, password: "wrong password 1" }),
    ).rejects.toMatchObject({
      code: "invalid_credentials",
    });
  });

  it("answers the same for unknown emails asking for a code", async () => {
    await expect(
      createAuthFlows(client(), urls).sendEmailCode(`ghost-${Date.now()}@example.test`),
    ).resolves.toBeUndefined();
  });
});
