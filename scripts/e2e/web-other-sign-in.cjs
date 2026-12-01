// Browser test of Apple, Google and passkey sign-in on web (Phase 02 step 8).
// Run twice against the local stack (pnpm db:start, wrangler dev):
//   web app started normally:                       node web-other-sign-in.cjs <dir> off
//   web app started with AUTH_EXTRA_METHODS=apple,google,passkey:
//                                                   node web-other-sign-in.cjs <dir> on
// The "on" run also opens the mobile web export on http://localhost:8082, built
// with EXPO_PUBLIC_AUTH_EXTRA_METHODS=google,passkey.
// Passkeys use Chromium's virtual authenticator, and need the app opened on
// http://localhost:3000 because a passkey belongs to a domain name.
const { chromium } = require("playwright");
const path = require("path");
const { totp } = require("./totp.cjs");
const MAIL = "http://127.0.0.1:54324";
const BASE = "http://localhost:3000";
const AXE = require.resolve("axe-core/axe.min.js", {
  paths: [path.join(__dirname, "../../packages/ui")],
});
const shots = process.argv[2];
const mode = process.argv[3] ?? "off";
const PASSWORD = "passkey test password 1";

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

(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1200, height: 900 } });
  const p = await ctx.newPage();
  globalThis.__p = p;
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));

  if (mode === "off") {
    await p.goto(BASE + "/sign-in");
    await p.getByRole("heading", { name: "Sign in" }).waitFor();
    ok(
      "no other sign-in options while they are off",
      (await p.getByRole("heading", { name: "Or" }).count()) === 0,
    );
    ok(
      "no Apple, Google or passkey buttons",
      (await p.getByRole("button", { name: /Apple|Google|passkey/ }).count()) === 0,
    );
    await p.goto(BASE + "/auth/callback?code=forged");
    await p.waitForURL(/\/sign-in\?error=provider/);
    ok(
      "a forged provider code is refused with a friendly message",
      await p.getByText("That sign-in option isn't available yet").isVisible(),
    );
  } else {
    await p.goto(BASE + "/sign-in");
    await p.getByRole("button", { name: "Continue with Google" }).waitFor();
    ok(
      "Apple and Google buttons show when turned on",
      await p.getByRole("button", { name: "Continue with Apple" }).isVisible(),
    );
    ok(
      "the passkey button shows",
      await p.getByRole("button", { name: "Sign in with a passkey" }).isVisible(),
    );
    await axe(p, "sign in with other options");
    await p.screenshot({ path: `${shots}/web-sign-in-options.png`, fullPage: true });
    await p.getByRole("button", { name: "Continue with Google" }).click();
    await p.waitForURL(/\/sign-in\?error=provider/);
    ok(
      "Google, still off on the Auth server, explains itself instead of failing",
      await p.getByText("That sign-in option isn't available yet").isVisible(),
    );

    // An owner signs up, sets up two-step sign-in, then adds a passkey.
    const email = `passkey-${Date.now()}@example.test`;
    await p.goto(BASE + "/sign-up");
    await p.getByLabel("Your name").fill("Rowan Vale");
    await p.getByLabel("Email").fill(email);
    await p.getByLabel("Password").fill(PASSWORD);
    await p.getByRole("button", { name: "Create account" }).click();
    await p.waitForURL(/check-email/);
    await p.getByLabel("6-digit code").fill(await mailCode(email));
    await p.getByRole("button", { name: "Sign in" }).click();
    await p.waitForURL(/\/setup\/company/);
    await p.locator("input[name=name]").fill("Vale Mechanical");
    await p.getByLabel("New construction and remodel").check();
    await p.locator("select[name=timeZone]").selectOption("America/Denver");
    await p.getByRole("button", { name: "Create company" }).click();
    await p.waitForURL(/\/two-step/);
    const secret = await p.getByTestId("totp-secret").innerText();
    await p.getByLabel("6-digit code").fill(await freshCode(secret));
    await p.getByRole("button", { name: "Turn on two-step sign-in" }).click();
    await p.getByRole("link", { name: "I saved my codes, continue" }).click();
    await p.waitForURL(BASE + "/");

    const cdp = await ctx.newCDPSession(p);
    await cdp.send("WebAuthn.enable");
    await cdp.send("WebAuthn.addVirtualAuthenticator", {
      options: {
        protocol: "ctap2",
        transport: "internal",
        hasResidentKey: true,
        hasUserVerification: true,
        isUserVerified: true,
        automaticPresenceSimulation: true,
      },
    });
    await p.goto(BASE + "/security");
    await p.getByRole("heading", { name: "Passkeys" }).waitFor();
    await p.getByRole("button", { name: "Add a passkey" }).click();
    await p.getByTestId("passkey-row").first().waitFor({ timeout: 15000 });
    ok(
      "a passkey can be added from the security page",
      (await p.getByTestId("passkey-row").count()) === 1,
    );
    await axe(p, "security page with passkeys");
    await p.screenshot({ path: `${shots}/web-security-passkeys.png`, fullPage: true });

    // Signed out, the passkey signs in; two-step sign-in still follows for an owner.
    await ctx.clearCookies();
    await p.goto(BASE + "/sign-in");
    await p.getByRole("button", { name: "Sign in with a passkey" }).click();
    await p.waitForURL(/\/two-step/, { timeout: 15000 });
    ok("a passkey signs in, and an owner still enters the app code", true);
    await p.getByLabel("6-digit code").fill(await freshCode(secret));
    await p.getByRole("button", { name: "Confirm" }).click();
    await p.waitForURL(BASE + "/");
    ok("then the workspace opens", true);

    // The same passkey works in the mobile app's web build (same domain name).
    // Needs the export built with EXPO_PUBLIC_AUTH_EXTRA_METHODS=google,passkey.
    await p.goto("http://localhost:8082/sign-in");
    await p.getByRole("button", { name: "Continue with Google" }).click();
    await p.getByText("That sign-in option isn't available yet").waitFor();
    ok("the mobile app explains that Google is still off", true);
    await p.getByRole("button", { name: "Sign in with a passkey" }).click();
    await p.getByText("Enter your app code").waitFor({ timeout: 15000 });
    await p.getByLabel("6-digit code", { exact: true }).fill(await freshCode(secret));
    await p.getByRole("button", { name: "Confirm" }).click();
    await p.getByTestId("home-screen").first().waitFor({ timeout: 15000 });
    ok("the passkey signs in to the mobile app too, then the app code", true);
    await p.goto(BASE + "/");

    await p.goto(BASE + "/security");
    await p.getByRole("button", { name: "Remove passkey" }).click();
    await p.waitForLoadState("networkidle");
    await p.reload();
    await p.getByRole("heading", { name: "Passkeys" }).waitFor();
    ok("a passkey can be removed", (await p.getByTestId("passkey-row").count()) === 0);

    await ctx.clearCookies();
    await p.goto(BASE + "/sign-in");
    await p.getByRole("button", { name: "Sign in with a passkey" }).click();
    await p.locator(".tf-auth__other [role=alert]").waitFor({ timeout: 15000 });
    ok("a removed passkey no longer signs in", p.url().includes("/sign-in"));
  }

  ok("no page errors", errors.length === 0, errors.join(" | "));
  console.log(results.join("\n"));
  await b.close();
})().catch(async (e) => {
  await globalThis.__p?.screenshot({ path: `${shots}/web-other-sign-in-fail.png` }).catch(() => {});
  console.log(results.join("\n"));
  console.error("ERROR", e.message.split("\n")[0]);
  process.exit(1);
});
