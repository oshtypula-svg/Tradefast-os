// Cross-company checks on web and the mobile web build (Phase 02 step 9).
// Two owners each set up a company; then one tries every way the apps offer
// to reach the other's company. Needs the local stack: pnpm db:start, the API
// on :8787, the web app on 127.0.0.1:3000 and the mobile web export on
// localhost:8082. Run: node scripts/e2e/cross-company.cjs <screenshot-dir>
const { chromium, devices } = require("playwright");
const { totp } = require("./totp.cjs");
const MAIL = "http://127.0.0.1:54324";
const WEB = "http://127.0.0.1:3000";
const MOBILE = "http://localhost:8082";
const API = "http://127.0.0.1:8787";
const SUPABASE = "http://127.0.0.1:54321";
const PASSWORD = "cross company password 1";
const shots = process.argv[2];

async function mailCode(to) {
  for (let i = 0; i < 30; i++) {
    const r = await (
      await fetch(`${MAIL}/api/v1/search?query=${encodeURIComponent("to:" + to)}`)
    ).json();
    const m = (r.messages || []).find((m) => m.Subject.includes("Confirm"));
    if (m) {
      const full = await (await fetch(`${MAIL}/api/v1/message/${m.ID}`)).json();
      return /letter-spacing:4px">(\d{6})</.exec(full.HTML)[1];
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error("no mail for " + to);
}

const used = new Set();
async function freshCode(secret) {
  for (;;) {
    const code = totp(secret);
    if (!used.has(secret + code)) {
      used.add(secret + code);
      return code;
    }
    await new Promise((r) => setTimeout(r, 1000));
  }
}

const results = [];
const ok = (name, cond, extra = "") => results.push(`${cond ? "ok  " : "FAIL"} ${name} ${extra}`);

/** Signs up on web, sets up a company and two-step sign-in. */
async function owner(b, name, company) {
  const ctx = await b.newContext({ viewport: { width: 1200, height: 900 } });
  const p = await ctx.newPage();
  globalThis.__p = p;
  const email = `${name.toLowerCase()}-${Date.now()}@example.test`;
  await p.goto(WEB + "/sign-up");
  await p.getByLabel("Your name").fill(name);
  await p.getByLabel("Email").fill(email);
  await p.getByLabel("Password").fill(PASSWORD);
  await p.getByRole("button", { name: "Create account" }).click();
  await p.waitForURL(/check-email/);
  await p.getByLabel("6-digit code").fill(await mailCode(email));
  await p.getByRole("button", { name: "Sign in" }).click();
  await p.waitForURL(/\/setup\/company/);
  await p.locator("input[name=name]").fill(company);
  await p.getByLabel("Residential service").check();
  await p.locator("select[name=timeZone]").selectOption("America/New_York");
  await p.getByRole("button", { name: "Create company" }).click();
  await p.waitForURL(/\/two-step/);
  const secret = await p.getByTestId("totp-secret").innerText();
  await p.getByLabel("6-digit code").fill(await freshCode(secret));
  await p.getByRole("button", { name: "Turn on two-step sign-in" }).click();
  await p.getByRole("link", { name: "I saved my codes, continue" }).click();
  await p.waitForURL(WEB + "/");
  const companyId = (await ctx.cookies()).find((c) => c.name === "tf_company").value;
  return { ctx, p, email, secret, companyId };
}

(async () => {
  const b = await chromium.launch();
  const errors = [];
  const alpha = await owner(b, "Avery", "Alpha Heating");
  const bravo = await owner(b, "Blake", "Bravo Cooling");
  ok("two owners each have a company", alpha.companyId !== bravo.companyId);

  // Web: Avery names Bravo's company in the cookie.
  await alpha.ctx.addCookies([
    { name: "tf_company", value: bravo.companyId, url: WEB, httpOnly: true, sameSite: "Lax" },
  ]);
  await alpha.p.goto(WEB + "/company");
  await alpha.p.getByRole("heading", { name: "Company profile" }).waitFor();
  const webText = await alpha.p.locator("main").innerText();
  ok(
    "web: a cookie naming another company shows only your own",
    webText.includes("Alpha Heating") && !webText.includes("Bravo Cooling"),
  );

  // Mobile web build: Avery signs in, then names Bravo's company on the device.
  const mctx = await b.newContext({ ...devices["iPhone 13"] });
  const m = await mctx.newPage();
  globalThis.__p = m;
  m.on("pageerror", (e) => errors.push(e.message));
  const field = (label) => m.getByLabel(label, { exact: true }).filter({ visible: true });
  await m.goto(MOBILE + "/sign-in");
  await m.waitForTimeout(600);
  await field("Email").fill(alpha.email);
  await field("Password").fill(PASSWORD);
  await m.getByRole("button", { name: "Sign in" }).click();
  await m.getByText("Enter your app code").waitFor({ timeout: 15000 });
  await field("6-digit code").fill(await freshCode(alpha.secret));
  await m.getByRole("button", { name: "Confirm" }).click();
  await m.getByTestId("home-screen").first().waitFor({ timeout: 15000 });
  await m.evaluate((id) => localStorage.setItem("tf.setting.company", id), bravo.companyId);
  await m.reload();
  await m.getByTestId("home-screen").first().waitFor({ timeout: 15000 });
  await m
    .getByRole("tab", { name: /More/ })
    .or(m.getByRole("link", { name: /More/ }))
    .filter({ visible: true })
    .first()
    .click();
  await m.getByText("Two-step sign-in").filter({ visible: true }).first().waitFor();
  const moreText = await m.evaluate(() => document.body.innerText);
  ok(
    "mobile: a stored company id for another company shows only your own",
    moreText.includes("Alpha Heating") && !moreText.includes("Bravo Cooling"),
  );
  ok(
    "mobile: the device forgets the other company's id",
    (await m.evaluate(() => localStorage.getItem("tf.setting.company"))) === alpha.companyId,
  );
  await m.screenshot({ path: `${shots}/mobile-cross-company.png` });

  // Straight to the API and the Data API with Avery's own token.
  const probe = await m.evaluate(
    async ({ api, bravoId }) => {
      const key = Object.keys(localStorage).find(
        (k) => k.startsWith("sb-") && k.endsWith("-auth-token"),
      );
      const session = JSON.parse(localStorage.getItem(key));
      const auth = { authorization: `Bearer ${session.access_token}` };
      const company = await fetch(`${api}/v1/company`, {
        headers: { ...auth, "x-company-id": bravoId },
      });
      const patch = await fetch(`${api}/v1/company`, {
        method: "PATCH",
        headers: { ...auth, "x-company-id": bravoId, "content-type": "application/json" },
        body: JSON.stringify({
          name: "Taken over",
          timeZone: "UTC",
          categories: ["commercial"],
          countryCode: "US",
        }),
      });
      const more = {};
      for (const [method, path, body] of [
        ["GET", "/v1/onboarding"],
        ["GET", "/v1/workspace"],
        ["PUT", "/v1/workspace", { mode: "simple" }],
        ["GET", "/v1/imports"],
        ["GET", "/v1/company/business-settings"],
        [
          "PUT",
          "/v1/company/business-settings",
          {
            hours: null,
            tax: { label: "Tax", defaultRateBp: 0, registration: null, pricesIncludeTax: false },
            formats: { currency: "USD", dateFormat: "mdy", weekStartsOn: 0 },
          },
        ],
      ]) {
        const r = await fetch(`${api}${path}`, {
          method,
          headers: { ...auth, "x-company-id": bravoId, "content-type": "application/json" },
          body: body ? JSON.stringify(body) : undefined,
        });
        more[`${method} ${path}`] = r.status;
      }
      return { company: company.status, patch: patch.status, more, token: session.access_token };
    },
    { api: API, bravoId: bravo.companyId },
  );
  ok("API: reading another company is 404", probe.company === 404, String(probe.company));
  ok("API: changing another company is 404", probe.patch === 404, String(probe.patch));
  for (const [route, status] of Object.entries(probe.more)) {
    ok(`API: ${route} for another company is 404`, status === 404, String(status));
  }

  const key = process.env.SUPABASE_PUBLISHABLE_KEY;
  if (key) {
    const headers = { apikey: key, authorization: `Bearer ${probe.token}` };
    const rows = async (path) =>
      await (await fetch(`${SUPABASE}/rest/v1/${path}`, { headers })).json();
    ok(
      "Data API: another company's row is invisible",
      (await rows(`companies?id=eq.${bravo.companyId}`)).length === 0,
    );
    ok(
      "Data API: another company's members are invisible",
      (await rows(`company_memberships?company_id=eq.${bravo.companyId}`)).length === 0,
    );
    const update = await fetch(`${SUPABASE}/rest/v1/companies?id=eq.${bravo.companyId}`, {
      method: "PATCH",
      headers: { ...headers, "content-type": "application/json", prefer: "return=representation" },
      body: JSON.stringify({ name: "Taken over" }),
    });
    ok("Data API: another company can't be changed", (await update.json()).length === 0);
    const anon = await fetch(`${SUPABASE}/rest/v1/companies?select=id`, {
      headers: { apikey: key },
    });
    ok(
      "Data API: signed-out callers are refused",
      anon.status === 401 && Array.isArray(await anon.json()) === false,
      String(anon.status),
    );
  } else {
    ok("Data API checks need SUPABASE_PUBLISHABLE_KEY", false);
  }

  // Bravo's company is unchanged.
  await bravo.p.goto(WEB + "/company");
  await bravo.p.getByRole("heading", { name: "Company profile" }).waitFor();
  ok(
    "the other company is unchanged",
    (await bravo.p.locator("input[name=name]").inputValue()) === "Bravo Cooling",
  );

  ok("no page errors", errors.length === 0, errors.join(" | "));
  console.log(results.join("\n"));
  await b.close();
})().catch(async (e) => {
  await globalThis.__p?.screenshot({ path: `${shots}/cross-company-fail.png` }).catch(() => {});
  console.log(results.join("\n"));
  console.error("ERROR", e.message.split("\n")[0]);
  process.exit(1);
});
