// Browser test of the mobile sign-in flows (Expo web export, phone viewport)
// against the local stack. Needs: pnpm db:start, the mobile web export served
// as a single-page app on http://localhost:8082, and Playwright with Chromium.
// Run: node scripts/e2e/mobile-auth.cjs <screenshot-dir>
// Reads emails from the local Mailpit inbox. Creates fictional accounts.
// Native-only behaviour (SecureStore, biometrics) is not covered here.
const { chromium, devices } = require("playwright");
const { totp } = require("./totp.cjs");
const MAIL = "http://127.0.0.1:54324";
const BASE = "http://localhost:8082";
const AXE = require.resolve("axe-core/axe.min.js", {
  paths: [require("path").join(__dirname, "../../packages/ui")],
});
async function mailCode(to, subjectPart) {
  for (let i = 0; i < 30; i++) {
    const r = await (
      await fetch(`${MAIL}/api/v1/search?query=${encodeURIComponent("to:" + to)}`)
    ).json();
    const m = (r.messages || []).find((m) => m.Subject.includes(subjectPart));
    if (m) {
      const full = await (await fetch(`${MAIL}/api/v1/message/${m.ID}`)).json();
      return /letter-spacing:4px">(\d{6})</.exec(full.HTML)[1];
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error("no mail " + subjectPart);
}
// Codes already used, so a test never sends the same code twice.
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
const ok = (n, c, x = "") => results.push(`${c ? "ok  " : "FAIL"} ${n} ${x}`);
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ ...devices["iPhone 13"] });
  const p = await ctx.newPage();
  globalThis.__p = p;
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  const axe = async (name) => {
    await p.addScriptTag({ path: AXE });
    const v = await p.evaluate(async () =>
      (await axe.run(document, { resultTypes: ["violations"] })).violations.map(
        (v) => `${v.id}(${v.nodes.map((n) => n.target.join(" ")).join(";")})`,
      ),
    );
    ok(`axe: ${name}`, v.length === 0, v.join(","));
  };
  const field = (label) => p.getByLabel(label, { exact: true }).filter({ visible: true });
  const email = `mobile-${Date.now()}@example.test`;
  const pw = "mobile password 123";
  let secret = "";
  // After a password or reset sign-in, enter the authenticator code.
  const passTwoStep = async () => {
    await p
      .getByText("Enter your app code")
      .filter({ visible: true })
      .first()
      .waitFor({ timeout: 15000 });
    await field("6-digit code").fill(await freshCode(secret));
    await p.getByRole("button", { name: "Confirm" }).filter({ visible: true }).click();
  };

  await p.goto(BASE);
  await p.getByText("Sign in", { exact: true }).first().waitFor();
  ok("signed-out app opens on sign in", (await p.url()).includes("/sign-in"), p.url());
  await p.screenshot({ path: `${process.argv[2]}/mobile-sign-in.png` });
  ok(
    "no Apple, Google or passkey buttons while they are off",
    (await p.getByRole("button", { name: /Apple|Google|passkey/ }).count()) === 0,
  );
  await p.getByRole("button", { name: "Sign in" }).click();
  await p.getByText("Enter a valid email address").waitFor();
  await axe("sign in with errors");

  await p.getByRole("button", { name: "Create an account" }).click();
  await p.getByText("Create your account").waitFor();
  await p.waitForTimeout(600);
  await field("Your name").fill("Riley Chen");
  await field("Email").fill(email);
  await field("Password").fill(pw);
  await axe("sign up");
  await p.getByRole("button", { name: "Create account" }).click();
  await p.getByText("Check your email").waitFor();
  ok("sign-up moves to the code step", true);
  const signOut = async () => {
    await p.waitForTimeout(800);
    await p
      .getByRole("tab", { name: /More/ })
      .or(p.getByRole("link", { name: /More/ }))
      .filter({ visible: true })
      .first()
      .click();
    await p.getByText("Riley Chen").filter({ visible: true }).first().waitFor();
    await p
      .getByRole("button", { name: "Sign out", exact: true })
      .filter({ visible: true })
      .click();
    await p
      .getByRole("button", { name: "Email me a sign-in code instead" })
      .filter({ visible: true })
      .waitFor();
  };
  await field("6-digit code").fill(await mailCode(email, "Confirm"));
  await p.getByRole("button", { name: "Confirm and sign in" }).click();
  await p.getByText("Set up your company").waitFor({ timeout: 15000 });
  ok("code confirms the account and opens company setup", true);
  await p.getByRole("button", { name: "Create company" }).click();
  await p.getByText("Enter the company name").waitFor();
  ok(
    "company setup shows field errors",
    await p.getByText("Choose at least one kind of work").isVisible(),
  );
  await axe("company setup");
  await p.screenshot({ path: `${process.argv[2]}/mobile-company-setup.png` });
  await field("Company name").fill("Riley Air");
  await p.getByRole("checkbox", { name: "Residential service" }).click();
  await p.getByRole("button", { name: "Create company" }).click();
  await p.getByTestId("totp-secret").waitFor({ timeout: 15000 });
  ok("owners are asked to turn on two-step sign-in", true);
  await axe("two-step setup");
  await p.screenshot({ path: `${process.argv[2]}/mobile-two-step-setup.png` });
  secret = (await p.getByTestId("totp-secret").innerText()).trim();
  await field("6-digit code").fill("000000");
  await p.getByRole("button", { name: "Turn on two-step sign-in" }).click();
  await p.getByText(/wrong or has expired/).waitFor();
  ok("a wrong app code is refused", true);
  await field("6-digit code").fill(await freshCode(secret));
  await p.getByRole("button", { name: "Turn on two-step sign-in" }).click();
  await p.getByTestId("recovery-codes").waitFor({ timeout: 15000 });
  await p.waitForFunction(
    () =>
      (
        document
          .querySelector("[data-testid=recovery-codes]")
          ?.innerText.match(/[A-Z2-9]{5}-[A-Z2-9]{5}/g) ?? []
      ).length === 10,
  );
  const codes = (await p.getByTestId("recovery-codes").innerText()).match(
    /[A-Z2-9]{5}-[A-Z2-9]{5}/g,
  );
  ok("turning on two-step shows 10 recovery codes", codes && codes.length === 10, String(codes));
  await axe("recovery codes");
  await p.screenshot({ path: `${process.argv[2]}/mobile-recovery-codes.png` });
  await p.getByRole("button", { name: "I saved my codes, continue" }).click();
  await p.getByTestId("home-screen").first().waitFor({ timeout: 15000 });
  ok("creating the company and turning on two-step opens the home screen", true);

  await p
    .getByRole("tab", { name: /More/ })
    .or(p.getByRole("link", { name: /More/ }))
    .first()
    .click();
  await p.getByText("Riley Chen").waitFor();
  ok("More shows the signed-in person", true);
  await p.getByText("Signed-in devices").filter({ visible: true }).first().waitFor();
  await p.getByTestId("session-row").first().waitFor();
  ok(
    "More shows two-step on and this device",
    (await p.getByText("On", { exact: true }).filter({ visible: true }).count()) > 0 &&
      (await p
        .getByText(/This device/)
        .filter({ visible: true })
        .count()) === 1,
  );
  await p.getByText("10 left").filter({ visible: true }).first().waitFor();
  ok("More shows 10 recovery codes left", true);
  ok(
    "owners can't remove their only authenticator app",
    (await p.getByRole("button", { name: "Remove" }).filter({ visible: true }).count()) === 0,
  );
  ok(
    "More shows the company in use",
    await p.getByText("Riley Air").filter({ visible: true }).first().isVisible(),
  );

  // The owner's team screen: invite someone.
  await p.getByRole("button", { name: /^Team/ }).filter({ visible: true }).click();
  await p
    .getByText(/1 of 5 seats used/)
    .filter({ visible: true })
    .first()
    .waitFor({ timeout: 15000 });
  ok("owners see the team and seats", true);
  await p.waitForTimeout(400);
  await field("Email").fill(`helper-${Date.now()}@example.test`);
  await p.getByRole("radio", { name: "Dispatcher" }).filter({ visible: true }).click();
  await p.getByRole("button", { name: "Send invite" }).filter({ visible: true }).click();
  await p
    .getByText(/Invite sent to helper-/)
    .filter({ visible: true })
    .first()
    .waitFor({ timeout: 15000 });
  ok(
    "owners invite from the app",
    await p.getByText("Open invites (1)").filter({ visible: true }).first().isVisible(),
  );
  await axe("team");
  await p.screenshot({ path: `${process.argv[2]}/mobile-team.png` });
  await p.getByRole("button", { name: "Back" }).filter({ visible: true }).click();
  await p.getByText("Riley Chen").filter({ visible: true }).first().waitFor();

  // Add a second company, then switch back
  await p.getByRole("button", { name: "Add a company" }).click();
  await p.getByText("Add a company").filter({ visible: true }).first().waitFor();
  await p.waitForTimeout(600);
  await field("Company name").fill("Riley North");
  await p.getByRole("checkbox", { name: "Commercial" }).filter({ visible: true }).click();
  await p.getByRole("button", { name: "Create company" }).filter({ visible: true }).click();
  await p.getByTestId("home-screen").filter({ visible: true }).first().waitFor({ timeout: 15000 });
  await p
    .getByRole("tab", { name: /More/ })
    .or(p.getByRole("link", { name: /More/ }))
    .filter({ visible: true })
    .first()
    .click();
  await p.getByText("Switch company").filter({ visible: true }).first().waitFor();
  ok(
    "the new company is in use",
    await p.getByText("Riley North").filter({ visible: true }).first().isVisible(),
  );
  await p.screenshot({ path: `${process.argv[2]}/mobile-more-company.png` });
  await axe("More with companies");
  await p.getByText("Riley Air").filter({ visible: true }).first().click();
  await p.waitForFunction(
    () =>
      document.body.innerText.includes("Riley North") &&
      document.body.innerText.indexOf("Riley Air") < document.body.innerText.indexOf("Riley North"),
  );
  ok("switching puts the other company in use", true);
  await p.reload();
  // The app reopens on the screen it was showing (More).
  await p.getByText("Switch company").filter({ visible: true }).first().waitFor({ timeout: 15000 });
  await p
    .getByRole("tab", { name: /More/ })
    .or(p.getByRole("link", { name: /More/ }))
    .filter({ visible: true })
    .first()
    .click();
  await p.getByText("Switch company").filter({ visible: true }).first().waitFor();
  const order = await p.evaluate(() => document.body.innerText);
  ok("the choice survives a reload", order.indexOf("Riley Air") < order.indexOf("Riley North"));
  ok("no biometric toggle on web", !(await p.getByText("Unlock with Face ID").isVisible()));
  await p.screenshot({ path: `${process.argv[2]}/mobile-more-account.png` });
  await p.getByRole("button", { name: "Sign out", exact: true }).filter({ visible: true }).click();
  await p.getByRole("button", { name: "Email me a sign-in code instead" }).waitFor();
  ok("sign out returns to sign in", true);

  await p.reload();
  await p.getByRole("button", { name: "Email me a sign-in code instead" }).waitFor();
  ok("signed out stays signed out after reload", true);

  await field("Email").fill(email);
  await field("Password").fill("wrong password 99");
  await p.getByRole("button", { name: "Sign in" }).click();
  await p.getByText("don't match").waitFor();
  ok("wrong password shows the friendly error", true);
  await field("Password").fill(pw);
  await p.getByRole("button", { name: "Sign in" }).click();
  await p.getByText("Enter your app code").waitFor({ timeout: 15000 });
  ok("right password asks for the app code", true);
  await axe("two-step verify");
  await passTwoStep();
  await p.getByTestId("home-screen").first().waitFor({ timeout: 15000 });
  ok("right password and app code sign in", true);
  await p.reload();
  await p.getByTestId("home-screen").first().waitFor({ timeout: 15000 });
  ok("session survives a reload", true);

  // Sign out, then reset with a code
  await signOut();
  await p.getByRole("button", { name: "Forgot your password?" }).click();
  await p.getByText("Reset your password").waitFor();
  await p.waitForTimeout(600);
  await field("Email").fill(email);
  await p.getByRole("button", { name: "Email me a code" }).click();
  await field("6-digit code").waitFor();
  await field("6-digit code").fill(await mailCode(email, "Reset"));
  await field("New password").fill("mobile password 456");
  await field("Confirm new password").fill("mobile password 456");
  await axe("reset password");
  await p.getByRole("button", { name: "Save new password" }).click();
  await passTwoStep();
  await p.getByTestId("home-screen").first().waitFor({ timeout: 15000 });
  // The new password works on its own (and the old one doesn't).
  await signOut();
  await field("Email").fill(email);
  await field("Password").fill(pw);
  await p.getByRole("button", { name: "Sign in" }).click();
  await p.getByText("don't match").waitFor();
  await field("Password").fill("mobile password 456");
  await p.getByRole("button", { name: "Sign in" }).click();
  await passTwoStep();
  await p.getByTestId("home-screen").first().waitFor({ timeout: 15000 });
  ok("reset by code signs in with the new password", true);

  // Lost phone: password, then a recovery code, then a new app.
  await signOut();
  await field("Email").fill(email);
  await field("Password").fill("mobile password 456");
  await p.getByRole("button", { name: "Sign in" }).click();
  await p.getByText("Enter your app code").waitFor({ timeout: 15000 });
  await p.getByRole("button", { name: "Lost your phone? Use a recovery code" }).click();
  await p.getByText("Use a recovery code", { exact: true }).waitFor();
  await axe("recovery code sign-in");
  await field("Recovery code").fill("ZZZZZ-ZZZZZ");
  await p.getByRole("button", { name: "Use recovery code" }).click();
  await p.getByText("That code is wrong or already used.").waitFor();
  ok("a wrong recovery code is refused", true);
  await field("Recovery code").fill(codes[0].toLowerCase());
  await p.getByRole("button", { name: "Use recovery code" }).click();
  await p.getByText("Recovery code accepted").waitFor({ timeout: 15000 });
  ok("a right code removes the lost app and asks for a new one", true);
  await p.getByTestId("totp-secret").waitFor();
  secret = (await p.getByTestId("totp-secret").innerText()).trim();
  await field("6-digit code").fill(await freshCode(secret));
  await p.getByRole("button", { name: "Turn on two-step sign-in" }).click();
  await p.getByTestId("recovery-codes").waitFor({ timeout: 15000 });
  await p.getByRole("button", { name: "I saved my codes, continue" }).click();
  await p.getByTestId("home-screen").first().waitFor({ timeout: 15000 });
  ok("after a new app and new codes, the home screen opens", true);

  // Code sign-in for an unknown email
  await signOut();
  await p.getByRole("button", { name: "Email me a sign-in code instead" }).click();
  await p.getByText("Sign in with a code").waitFor();
  await p.waitForTimeout(600);
  await field("Email").fill(`ghost-${Date.now()}@example.test`);
  await p.getByRole("button", { name: "Email me a code" }).click();
  await p.getByText(/If .* has a TradeFast account/).waitFor();
  ok("unknown email gets the neutral message", true);

  ok("no page errors", errors.length === 0, errors.join(" | "));
  console.log(results.join("\n"));
  await b.close();
})().catch(async (e) => {
  try {
    await globalThis.__p.screenshot({ path: process.argv[2] + "/mobile-fail.png" });
  } catch {}
  console.log(results.join("\n"));
  console.error("ERROR", e.message.split("\n")[0]);
  process.exit(1);
});
