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
  await p.waitForURL(BASE + "/");
  ok("the right code turns it on and opens the workspace", true);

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
  await p.getByRole("button", { name: "Remove" }).first().click();
  await p.waitForLoadState("networkidle");
  await p.reload();
  ok(
    "with a backup, one app can be removed",
    (await p.getByRole("button", { name: "Remove" }).count()) === 0,
  );

  ok("no page errors", errors.length === 0, errors.join(" | "));
  console.log(results.join("\n"));
  await b.close();
})().catch(async (e) => {
  await globalThis.__p?.screenshot({ path: `${shots}/web-security-fail.png` }).catch(() => {});
  console.log(results.join("\n"));
  console.error("ERROR", e.message.split("\n")[0]);
  process.exit(1);
});
