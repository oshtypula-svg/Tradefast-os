// Accessibility of the Phase 02 screens in every theme (Phase 02 step 9).
// Web: light, dark and outdoor (high contrast). Mobile web build: light and
// dark (the device setting); outdoor on mobile is covered by the style guide.
// Needs the local stack: pnpm db:start, the API on :8787, the web app on
// 127.0.0.1:3000 and the mobile web export on localhost:8082.
// Run: node scripts/e2e/a11y-themes.cjs <screenshot-dir>
const { chromium, devices } = require("playwright");
const path = require("path");
const { totp } = require("./totp.cjs");
const MAIL = "http://127.0.0.1:54324";
const WEB = "http://127.0.0.1:3000";
const MOBILE = "http://localhost:8082";
const PASSWORD = "theme check password 1";
const AXE = require.resolve("axe-core/axe.min.js", {
  paths: [path.join(__dirname, "../../packages/ui")],
});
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

async function axe(p) {
  if (!(await p.evaluate(() => Boolean(window.axe)))) await p.addScriptTag({ path: AXE });
  return p.evaluate(async () =>
    (await window.axe.run(document, { resultTypes: ["violations"] })).violations.map(
      (v) => `${v.id}(${v.nodes.map((n) => n.target.join(" ")).join(";")})`,
    ),
  );
}

/** Web: the same page in each theme, set the way the app sets it. */
async function webThemes(p, name) {
  for (const theme of ["light", "dark", "outdoor"]) {
    await p.evaluate((t) => document.documentElement.setAttribute("data-theme", t), theme);
    await p.waitForTimeout(100);
    const v = await axe(p);
    ok(`web ${name} (${theme})`, v.length === 0, v.join(","));
  }
  await p.evaluate(() => document.documentElement.removeAttribute("data-theme"));
}

/** Mobile web build: follows the device's light or dark setting. */
async function mobileThemes(p, name) {
  for (const scheme of ["light", "dark"]) {
    await p.emulateMedia({ colorScheme: scheme });
    await p.waitForTimeout(300);
    const v = await axe(p);
    ok(`mobile ${name} (${scheme})`, v.length === 0, v.join(","));
    if (scheme === "dark" && name === "app code") {
      await p.screenshot({ path: `${shots}/mobile-two-step-dark.png` });
    }
  }
  await p.emulateMedia({ colorScheme: "light" });
}

(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1200, height: 900 } });
  const p = await ctx.newPage();
  globalThis.__p = p;

  for (const [route, name] of [
    ["/sign-in", "sign in"],
    ["/sign-up", "sign up"],
    ["/sign-in/code", "email code"],
    ["/forgot-password", "forgot password"],
  ]) {
    await p.goto(WEB + route);
    await p.locator("h1").waitFor();
    await webThemes(p, name);
  }

  const email = `themes-${Date.now()}@example.test`;
  await p.goto(WEB + "/sign-up");
  await p.getByLabel("Your name").fill("Sky Moreno");
  await p.getByLabel("Email").fill(email);
  await p.getByLabel("Password").fill(PASSWORD);
  await p.getByRole("button", { name: "Create account" }).click();
  await p.waitForURL(/check-email/);
  await webThemes(p, "check email");
  await p.getByLabel("6-digit code").fill(await mailCode(email));
  await p.getByRole("button", { name: "Sign in" }).click();
  await p.waitForURL(/\/setup\/company/);
  await webThemes(p, "company setup");
  await p.locator("input[name=name]").fill("Moreno Comfort");
  await p.getByLabel("Installation and replacement").check();
  await p.locator("select[name=timeZone]").selectOption("America/Phoenix");
  await p.getByRole("button", { name: "Create company" }).click();
  await p.waitForURL(/\/two-step/);
  await p.getByTestId("totp-secret").waitFor();
  await webThemes(p, "two-step setup");
  const secret = await p.getByTestId("totp-secret").innerText();
  await p.getByLabel("6-digit code").fill(await freshCode(secret));
  await p.getByRole("button", { name: "Turn on two-step sign-in" }).click();
  await p.getByTestId("recovery-codes").waitFor();
  await webThemes(p, "recovery codes");
  await p.getByRole("link", { name: "I saved my codes, continue" }).click();
  await p.waitForURL(WEB + "/");
  for (const [route, heading] of [
    ["/company", "Company profile"],
    ["/security", "Security"],
    ["/settings", "Settings"],
    ["/settings/business", "Business settings"],
    ["/imports/new", "Import team invites"],
  ]) {
    await p.goto(WEB + route);
    await p.getByRole("heading", { name: heading }).first().waitFor();
    await webThemes(p, heading.toLowerCase());
  }

  // A second browser: password, then the app code screen and recovery screen.
  const ctx2 = await b.newContext({ viewport: { width: 1200, height: 900 } });
  const p2 = await ctx2.newPage();
  globalThis.__p = p2;
  await p2.goto(WEB + "/sign-in");
  await p2.getByLabel("Email").fill(email);
  await p2.getByLabel("Password").fill(PASSWORD);
  await p2.getByRole("button", { name: "Sign in" }).click();
  await p2.waitForURL(/\/two-step/);
  await webThemes(p2, "app code");
  await p2.getByRole("link", { name: "Lost your phone? Use a recovery code" }).click();
  await p2.getByRole("heading", { name: "Use a recovery code" }).waitFor();
  await webThemes(p2, "recovery code sign-in");

  // Mobile web build.
  const mctx = await b.newContext({ ...devices["iPhone 13"] });
  const m = await mctx.newPage();
  globalThis.__p = m;
  const field = (label) => m.getByLabel(label, { exact: true }).filter({ visible: true });
  await m.goto(MOBILE + "/sign-in");
  await m.getByRole("button", { name: "Sign in" }).waitFor();
  await mobileThemes(m, "sign in");
  await m.waitForTimeout(400);
  await field("Email").fill(email);
  await field("Password").fill(PASSWORD);
  await m.getByRole("button", { name: "Sign in" }).click();
  await m.getByText("Enter your app code").waitFor({ timeout: 15000 });
  await mobileThemes(m, "app code");
  await m.getByRole("button", { name: "Lost your phone? Use a recovery code" }).click();
  await m.getByText("Use a recovery code", { exact: true }).waitFor();
  await mobileThemes(m, "recovery code sign-in");
  await m.getByRole("button", { name: "Use an app code instead" }).click();
  await field("6-digit code").fill(await freshCode(secret));
  await m.getByRole("button", { name: "Confirm" }).click();
  await m.getByTestId("home-screen").first().waitFor({ timeout: 15000 });
  await m
    .getByRole("tab", { name: /More/ })
    .or(m.getByRole("link", { name: /More/ }))
    .filter({ visible: true })
    .first()
    .click();
  await m.getByText("Signed-in devices").filter({ visible: true }).first().waitFor();
  await mobileThemes(m, "More with security");
  await m.getByRole("button", { name: "Make new recovery codes" }).click();
  await m.getByTestId("recovery-codes").filter({ visible: true }).waitFor();
  await m
    .getByText(/[A-Z2-9]{5}-[A-Z2-9]{5}/)
    .first()
    .waitFor();
  await mobileThemes(m, "new recovery codes");

  console.log(results.join("\n"));
  await b.close();
})().catch(async (e) => {
  await globalThis.__p?.screenshot({ path: `${shots}/a11y-themes-fail.png` }).catch(() => {});
  console.log(results.join("\n"));
  console.error("ERROR", e.message.split("\n")[0]);
  process.exit(1);
});
