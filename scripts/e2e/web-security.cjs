// Browser test of two-step sign-in and the signed-in devices list on web.
// Needs: pnpm db:start, the API on http://127.0.0.1:8787 (wrangler dev), the
// web app on http://127.0.0.1:3000 (next start), and Playwright with Chromium.
// Run: node scripts/e2e/web-security.cjs <screenshot-dir>
// Reads emails from the local Mailpit inbox. Creates fictional accounts.
const { chromium } = require("playwright");
const path = require("path");
const { totp } = require("./totp.cjs");
const MAIL = "http://127.0.0.1:54324";
const BASE = "http://127.0.0.1:3000";
const AXE = require.resolve("axe-core/axe.min.js", {
  paths: [path.join(__dirname, "../../packages/ui")],
});
const shots = process.argv[2];
const PASSWORD = "security test password 1";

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

async function axe(p, name) {
  await p.addScriptTag({ path: AXE });
  const v = await p.evaluate(async () =>
    (await window.axe.run(document, { resultTypes: ["violations"] })).violations.map(
      (v) => `${v.id}(${v.nodes.map((n) => n.target.join(" ")).join(";")})`,
    ),
  );
  ok(`axe: ${name}`, v.length === 0, v.join(","));
}

async function signIn(p, email) {
  await p.goto(BASE + "/sign-in");
  await p.getByLabel("Email").fill(email);
  await p.getByLabel("Password").fill(PASSWORD);
  await p.getByRole("button", { name: "Sign in" }).click();
}

(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1200, height: 900 } });
  const p = await ctx.newPage();
  globalThis.__p = p;
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  const email = `sec-${Date.now()}@example.test`;

  // An owner sets up the company, then must turn on two-step sign-in.
  await p.goto(BASE + "/sign-up");
  await p.getByLabel("Your name").fill("Harper Quinn");
  await p.getByLabel("Email").fill(email);
  await p.getByLabel("Password").fill(PASSWORD);
  await p.getByRole("button", { name: "Create account" }).click();
  await p.waitForURL(/check-email/);
  await p.getByLabel("6-digit code").fill(await mailCode(email));
  await p.getByRole("button", { name: "Sign in" }).click();
  await p.waitForURL(/\/setup\/company/);
  await p.locator("input[name=name]").fill("Quinn Climate");
  await p.getByLabel("Commercial").check();
  await p.locator("select[name=timeZone]").selectOption("America/Chicago");
  await p.getByRole("button", { name: "Create company" }).click();
  await p.waitForURL(/\/two-step/);
  await p.getByRole("heading", { name: "Turn on two-step sign-in" }).waitFor();
  ok("an owner is asked to turn on two-step sign-in", true);
  const secret = await p.getByTestId("totp-secret").innerText();
  ok("a QR code is shown", await p.getByAltText("QR code for your authenticator app").isVisible());
  await p.getByLabel("6-digit code").fill("000000");
  await p.getByRole("button", { name: "Turn on two-step sign-in" }).click();
  await p.locator(".tf-auth__message--error").waitFor();
  ok("a wrong app code is refused", true);
  await p.getByLabel("6-digit code").fill(await freshCode(secret));
  await p.getByRole("button", { name: "Turn on two-step sign-in" }).click();
  await p.waitForURL(/\/two-step\/codes/);
  await p.getByTestId("recovery-codes").waitFor();
  const codes = await p.getByTestId("recovery-codes").locator("code").allInnerTexts();
  ok(
    "the right code turns it on and shows 10 recovery codes",
    codes.length === 10 && codes.every((c) => /^[A-Z2-9]{5}-[A-Z2-9]{5}$/.test(c)),
    codes.join(" "),
  );
  await axe(p, "recovery codes");
  await p.screenshot({ path: `${shots}/web-recovery-codes.png`, fullPage: true });
  await p.getByRole("link", { name: "I saved my codes, continue" }).click();
  await p.waitForURL(BASE + "/");
  ok("then the workspace opens", true);

  // A second browser: password, then the app code, and the deep link is kept.
  const ctx2 = await b.newContext({
    viewport: { width: 1200, height: 900 },
    userAgent:
      "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1",
  });
  const p2 = await ctx2.newPage();
  p2.on("pageerror", (e) => errors.push(e.message));
  await p2.goto(BASE + "/estimates/sample");
  await p2.waitForURL(/sign-in/);
  await p2.getByLabel("Email").fill(email);
  await p2.getByLabel("Password").fill(PASSWORD);
  await p2.getByRole("button", { name: "Sign in" }).click();
  await p2.waitForURL(/\/two-step/);
  await p2.getByRole("heading", { name: "Enter your app code" }).waitFor();
  ok("a new device asks for the app code after the password", true);
  await axe(p2, "two-step code");
  const other = await ctx2.newPage();
  await other.goto(BASE + "/schedule");
  ok("pages stay closed until the code is entered", other.url().includes("/two-step"), other.url());
  await other.close();
  await p2.getByLabel("6-digit code").fill(await freshCode(secret));
  await p2.getByRole("button", { name: "Confirm" }).click();
  await p2.waitForURL(BASE + "/estimates/sample");
  ok("after the code, the page asked for opens", true);

  // The first browser lists both devices and signs the phone out.
  await p.goto(BASE + "/security");
  await p.getByRole("heading", { name: "Security" }).waitFor();
  const rows = p.getByTestId("session-row");
  ok("both devices are listed", (await rows.count()) >= 2, String(await rows.count()));
  ok("the phone is named", await p.getByText("Safari on iPhone").first().isVisible());
  ok("this device is marked", await p.getByText("This device").isVisible());
  ok("two-step sign-in shows as on", await p.getByText("On", { exact: true }).isVisible());
  ok("all 10 recovery codes are left", await p.getByText("10 left").isVisible());
  ok(
    "an owner with one app cannot remove it",
    (await p.getByRole("button", { name: "Remove" }).count()) === 0,
  );
  await axe(p, "security page");
  await p.screenshot({ path: `${shots}/web-security.png`, fullPage: true });
  await rows
    .filter({ hasText: "Safari on iPhone" })
    .getByRole("button", { name: "Sign out" })
    .first()
    .click();
  await p.waitForLoadState("networkidle");
  await p2.goto(BASE + "/schedule");
  await p2.waitForURL(/sign-in/);
  ok(
    "the signed-out phone is sent to sign-in at once, with a notice",
    await p2.getByText("You were signed out on this device").isVisible(),
  );

  // Add a backup app; then either app can be removed.
  await p.getByRole("link", { name: "Add another authenticator app" }).click();
  await p.getByRole("heading", { name: "Add an authenticator app" }).waitFor();
  const secret2 = await p.getByTestId("totp-secret").innerText();
  await p.getByLabel("6-digit code").fill(await freshCode(secret2));
  await p.getByRole("button", { name: "Turn on two-step sign-in" }).click();
  await p.waitForURL(/\/security/);
  ok("a backup app can be added", (await p.getByRole("button", { name: "Remove" }).count()) === 2);
  // With two apps, a code from either one works at sign-in.
  for (const [label, key] of [
    ["the backup app", secret2],
    ["the first app", secret],
  ]) {
    const ctx3 = await b.newContext({ viewport: { width: 1200, height: 900 } });
    const p3 = await ctx3.newPage();
    globalThis.__p = p3;
    p3.on("pageerror", (e) => errors.push(e.message));
    await signIn(p3, email);
    await p3.waitForURL(/\/two-step/);
    await p3.getByLabel("6-digit code").fill(await freshCode(key));
    await p3.getByRole("button", { name: "Confirm" }).click();
    await p3.waitForURL(BASE + "/");
    ok(`a code from ${label} works at sign-in`, true);
    await ctx3.close();
  }
  globalThis.__p = p;
  await p.reload();
  await p.getByRole("button", { name: "Remove" }).first().click();
  await p.waitForLoadState("networkidle");
  await p.reload();
  ok(
    "with a backup, one app can be removed",
    (await p.getByRole("button", { name: "Remove" }).count()) === 0,
  );

  // Lost phone: password, then a recovery code, then a new app.
  const ctx4 = await b.newContext({ viewport: { width: 390, height: 844 } });
  const p4 = await ctx4.newPage();
  globalThis.__p = p4;
  p4.on("pageerror", (e) => errors.push(e.message));
  await signIn(p4, email);
  await p4.waitForURL(/\/two-step/);
  await p4.getByRole("link", { name: "Lost your phone? Use a recovery code" }).click();
  await p4.getByRole("heading", { name: "Use a recovery code" }).waitFor();
  await axe(p4, "recovery code sign-in");
  await p4.getByLabel("Recovery code").fill("ZZZZZ-ZZZZZ");
  await p4.getByRole("button", { name: "Use recovery code" }).click();
  await p4.getByText("That code is wrong or already used.").waitFor();
  ok("a wrong recovery code is refused", true);
  await p4.getByLabel("Recovery code").fill(codes[0].toLowerCase());
  await p4.getByRole("button", { name: "Use recovery code" }).click();
  await p4.getByRole("heading", { name: "Turn on two-step sign-in" }).waitFor();
  ok(
    "a right code removes the lost apps and asks for a new one",
    await p4.getByText("Recovery code accepted").isVisible(),
  );
  const secret3 = await p4.getByTestId("totp-secret").innerText();
  await p4.getByLabel("6-digit code").fill(await freshCode(secret3));
  await p4.getByRole("button", { name: "Turn on two-step sign-in" }).click();
  await p4.getByTestId("recovery-codes").waitFor();
  const codes2 = await p4.getByTestId("recovery-codes").locator("code").allInnerTexts();
  ok("a new set of codes is shown", codes2.length === 10 && !codes2.includes(codes[1]));
  await p4.getByRole("link", { name: "I saved my codes, continue" }).click();
  await p4.waitForURL(BASE + "/");
  await p4.goto(BASE + "/security");
  ok(
    "only the new app is listed",
    (await p4
      .locator(".tf-security__row strong")
      .filter({ hasText: "Authenticator app" })
      .count()) === 1,
  );
  const hasOverflow = await p4.evaluate(
    () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
  );
  ok("the security page fits a phone screen", !hasOverflow);
  await ctx4.close();

  ok("no page errors", errors.length === 0, errors.join(" | "));
  console.log(results.join("\n"));
  await b.close();
})().catch(async (e) => {
  await globalThis.__p?.screenshot({ path: `${shots}/web-security-fail.png` }).catch(() => {});
  console.log(results.join("\n"));
  console.error("ERROR", e.message.split("\n")[0]);
  process.exit(1);
});
