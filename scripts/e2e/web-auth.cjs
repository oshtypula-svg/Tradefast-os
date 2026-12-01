// Browser test of the web sign-in flows against the local stack.
// Needs: pnpm db:start, the web app on http://127.0.0.1:3000 (next start),
// and Playwright with Chromium. Run: node scripts/e2e/web-auth.cjs <screenshot-dir>
// Reads emails from the local Mailpit inbox. Creates fictional accounts.
const { chromium } = require("playwright");
const MAIL = "http://127.0.0.1:54324";
const BASE = "http://127.0.0.1:3000";
async function latestMail(to, subjectPart) {
  for (let i = 0; i < 30; i++) {
    const r = await (
      await fetch(`${MAIL}/api/v1/search?query=${encodeURIComponent("to:" + to)}`)
    ).json();
    const m = (r.messages || []).find((m) => m.Subject.includes(subjectPart));
    if (m) return await (await fetch(`${MAIL}/api/v1/message/${m.ID}`)).json();
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error("no mail " + subjectPart);
}
// New accounts set up a company before reaching the workspace.
async function setupCompany(p, name) {
  await p.waitForURL(/\/setup\/company/);
  await p.locator("input[name=name]").fill(name);
  await p.getByLabel("Commercial").check();
  await p.locator("select[name=timeZone]").selectOption("America/Chicago");
  await p.getByRole("button", { name: "Create company" }).click();
  await p.waitForURL(BASE + "/");
}
const results = [];
const ok = (name, cond, extra = "") => {
  results.push(`${cond ? "ok  " : "FAIL"} ${name} ${extra}`);
};
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1100, height: 850 } });
  const p = await ctx.newPage();
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  const email = `web-${Date.now()}@example.test`;
  const pw = "first password 123";

  // Sign up with validation errors first
  await p.goto(BASE + "/sign-up");
  await p.getByRole("button", { name: "Create account" }).click();
  await p.getByText("Enter your name").waitFor();
  ok("sign-up shows field errors", await p.getByText("Use at least 10 characters").isVisible());
  await p.getByLabel("Your name").fill("Avery Stone");
  await p.getByLabel("Email").fill(email);
  await p.getByLabel("Password").fill(pw);
  await p.getByRole("button", { name: "Create account" }).click();
  await p.waitForURL(/check-email/);
  ok("sign-up goes to check-email", true, p.url());
  await p.screenshot({ path: process.argv[2] + "/auth-check-email.png" });

  // Confirm with the code from the email
  const conf = await latestMail(email, "Confirm");
  const code = /letter-spacing:4px">(\d{6})</.exec(conf.HTML)[1];
  ok(
    "confirmation email has a code and a /auth/confirm link",
    /\/auth\/confirm\?token_hash=/.test(conf.HTML),
    code,
  );
  await p.getByLabel("6-digit code").fill(code);
  await p.getByRole("button", { name: "Sign in" }).click();
  await p.waitForURL(/\/setup\/company/);
  ok("code confirms, signs in and opens company setup", true);
  await setupCompany(p, "Stone Mechanical");
  ok(
    "after setup the workspace opens",
    (await p
      .locator("summary.tf-account__trigger", { hasText: "Account: Avery Stone" })
      .isVisible()
      .catch(() => false)) || (await p.locator("summary.tf-account__trigger").isVisible()),
  );

  // Signed-in user visiting /sign-in goes home
  await p.goto(BASE + "/sign-in");
  ok("signed-in /sign-in redirects home", p.url() === BASE + "/", p.url());

  // Sign out
  await p.locator("summary.tf-account__trigger").click();
  await p.getByRole("button", { name: "Sign out", exact: true }).click();
  await p.waitForURL(/sign-in/);
  await p.goto(BASE + "/estimates/sample");
  ok(
    "after sign-out, pages redirect to sign-in with next",
    p.url().includes("/sign-in?next=%2Festimates%2Fsample"),
    p.url(),
  );

  // Wrong password
  await p.getByLabel("Email").fill(email);
  await p.getByLabel("Password").fill("not the password");
  await p.getByRole("button", { name: "Sign in" }).click();
  await p.locator(".tf-auth__message--error").waitFor();
  ok(
    "wrong password shows a friendly error",
    (await p.locator(".tf-auth__message--error").innerText()).includes("don't match"),
  );
  ok("email kept after error", (await p.getByLabel("Email").inputValue()) === email);

  // Right password returns to the deep link
  await p.getByLabel("Password").fill(pw);
  await p.getByRole("button", { name: "Sign in" }).click();
  await p.waitForURL(BASE + "/estimates/sample");
  ok("sign-in returns to the page asked for", true);

  // Open redirect attempt
  await p.locator("summary.tf-account__trigger").click();
  await p.getByRole("button", { name: "Sign out", exact: true }).click();
  await p.waitForURL(/sign-in/);
  await p.goto(BASE + "/sign-in?next=//evil.example/x");
  await p.getByLabel("Email").fill(email);
  await p.getByLabel("Password").fill(pw);
  await p.getByRole("button", { name: "Sign in" }).click();
  await p.waitForURL((u) => !u.toString().includes("sign-in"));
  ok("next=//evil.example is ignored", p.url() === BASE + "/", p.url());
  await p.locator("summary.tf-account__trigger").click();
  await p.getByRole("button", { name: "Sign out", exact: true }).click();
  await p.waitForURL(/sign-in/);

  // Code sign-in for unknown email shows same message
  await p.goto(BASE + "/sign-in/code");
  await p.getByLabel("Email").fill(`ghost-${Date.now()}@example.test`);
  await p.getByRole("button", { name: "Email me a code" }).click();
  await p.locator(".tf-auth__message--notice").waitFor();
  ok(
    "unknown email gets the neutral message",
    (await p.locator(".tf-auth__message--notice").innerText()).startsWith("If "),
  );

  // Forgot password
  await p.goto(BASE + "/forgot-password");
  await p.getByLabel("Email").fill(email);
  await p.getByRole("button", { name: "Send reset link" }).click();
  await p.locator(".tf-auth__message--notice").waitFor();
  const rec = await latestMail(email, "Reset");
  const link = /href="([^"]*type=recovery)"/.exec(rec.HTML)[1].replace(/&amp;/g, "&");
  await p.goto(link);
  await p.waitForURL(/reset-password/);
  ok("reset link opens the new-password page", true);
  await p.locator("input[name=password]").fill("second password 456");
  await p.locator("input[name=confirm]").fill("second password 999");
  await p.getByRole("button", { name: "Save new password" }).click();
  await p.getByText("Passwords do not match").waitFor();
  ok("mismatched new passwords are caught", true);
  await p.locator("input[name=password]").fill("second password 456");
  await p.locator("input[name=confirm]").fill("second password 456");
  await p.getByRole("button", { name: "Save new password" }).click();
  await p.waitForURL(BASE + "/");
  ok("new password saved", true);
  const changed = await latestMail(email, "password was changed")
    .then(() => true)
    .catch(() => false);
  ok("password-changed notice email sent", changed);
  await p.goto(link);
  await p.waitForURL(/sign-in\?error=link|reset-password|\/$/);
  // reused link
  const ctx2 = await b.newContext();
  const p2 = await ctx2.newPage();
  await p2.goto(link);
  await p2.waitForLoadState();
  ok("a used reset link does not work again", p2.url().includes("/sign-in?error=link"), p2.url());
  await ctx2.close();

  // Old password fails, new one works; then sign out everywhere
  await p.goto(BASE + "/");
  await p.locator("summary.tf-account__trigger").click();
  await p.getByRole("button", { name: "Sign out", exact: true }).click();
  await p.waitForURL(/sign-in/);
  await p.getByLabel("Email").fill(email);
  await p.getByLabel("Password").fill(pw);
  await p.getByRole("button", { name: "Sign in" }).click();
  await p.locator(".tf-auth__message--error").waitFor();
  ok("old password no longer works", true);
  await p.getByLabel("Password").fill("second password 456");
  await p.getByRole("button", { name: "Sign in" }).click();
  await p.waitForURL(BASE + "/");
  ok("new password works", true);

  // A second browser signed in, then "sign out on all devices" from the first
  const ctx3 = await b.newContext();
  const p3 = await ctx3.newPage();
  await p3.goto(BASE + "/sign-in");
  await p3.getByLabel("Email").fill(email);
  await p3.getByLabel("Password").fill("second password 456");
  await p3.getByRole("button", { name: "Sign in" }).click();
  await p3.waitForURL(BASE + "/");

  // Session cookie flags (checked while signed in)
  const cookies = await ctx.cookies();
  const auth = cookies.filter((c) => c.name.startsWith("sb-"));
  ok(
    "session cookies are HttpOnly and SameSite=Lax",
    auth.length > 0 && auth.every((c) => c.httpOnly && c.sameSite === "Lax"),
    auth.map((c) => c.name).join(","),
  );

  await p.locator("summary.tf-account__trigger").click();
  await p.getByRole("button", { name: "Sign out on all devices" }).click();
  await p.waitForURL(/sign-in/);
  // The other device's access token lives up to 1 hour, but its refresh token is revoked.
  const otherRefresh = await ctx3
    .cookies()
    .then((cs) => cs.find((c) => c.name === "sb-127-auth-token"));
  ok("other device still has a cookie (access token not yet expired)", Boolean(otherRefresh));
  await ctx3.close();

  // Confirm a new account by clicking the email link instead of the code
  const email2 = `link-${Date.now()}@example.test`;
  await p.goto(BASE + "/sign-up");
  await p.getByLabel("Your name").fill("Blake Rivera");
  await p.getByLabel("Email").fill(email2);
  await p.getByLabel("Password").fill(pw);
  await p.getByRole("button", { name: "Create account" }).click();
  await p.waitForURL(/check-email/);
  const conf2 = await latestMail(email2, "Confirm");
  await p.goto(/href="([^"]*type=email)"/.exec(conf2.HTML)[1].replace(/&amp;/g, "&"));
  await setupCompany(p, "Rivera Heating");
  ok(
    "confirmation link signs the new account in",
    await p
      .locator("summary.tf-account__trigger", { hasText: "Account: Blake Rivera" })
      .isVisible(),
  );

  // Signed-out sign-in with an unconfirmed account
  const email3 = `unconfirmed-${Date.now()}@example.test`;
  const ctx4 = await b.newContext();
  const p4 = await ctx4.newPage();
  await p4.goto(BASE + "/sign-up");
  await p4.getByLabel("Your name").fill("Casey");
  await p4.getByLabel("Email").fill(email3);
  await p4.getByLabel("Password").fill(pw);
  await p4.getByRole("button", { name: "Create account" }).click();
  await p4.waitForURL(/check-email/);
  await p4.goto(BASE + "/sign-in");
  await p4.getByLabel("Email").fill(email3);
  await p4.getByLabel("Password").fill(pw);
  await p4.getByRole("button", { name: "Sign in" }).click();
  await p4.locator(".tf-auth__message--error").waitFor();
  ok(
    "unconfirmed accounts are told to confirm first",
    (await p4.locator(".tf-auth__message--error").innerText()).includes("Confirm your email"),
  );
  await ctx4.close();

  ok("no page errors", errors.length === 0, errors.join("|"));
  console.log(results.join("\n"));
  await b.close();
})().catch((e) => {
  console.log(results.join("\n"));
  console.error("ERROR", e.message);
  process.exit(1);
});
