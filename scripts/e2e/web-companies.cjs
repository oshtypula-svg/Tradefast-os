// Browser test of company setup, switching and the company profile on web.
// Needs: pnpm db:start, the API on http://127.0.0.1:8787 (wrangler dev), the
// web app on http://127.0.0.1:3000 (next start), and Playwright with Chromium.
// Run: node scripts/e2e/web-companies.cjs <screenshot-dir>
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

const results = [];
const ok = (name, cond, extra = "") => results.push(`${cond ? "ok  " : "FAIL"} ${name} ${extra}`);

async function axe(p, name) {
  // Next streams the page title; wait for it so the check sees the finished page.
  await p.waitForFunction(() => document.title !== "", null, { timeout: 5000 }).catch(() => {});
  await p.addScriptTag({ path: AXE });
  const v = await p.evaluate(async () =>
    (await window.axe.run(document, { resultTypes: ["violations"] })).violations.map(
      (v) => `${v.id}(${v.nodes.map((n) => n.target.join(" ")).join(";")})`,
    ),
  );
  ok(`axe: ${name}`, v.length === 0, v.join(","));
}

async function signUp(p, name, email) {
  await p.goto(BASE + "/sign-up");
  await p.getByLabel("Your name").fill(name);
  await p.getByLabel("Email").fill(email);
  await p.getByLabel("Password").fill("company test password 1");
  await p.getByRole("button", { name: "Create account" }).click();
  await p.waitForURL(/check-email/);
  await p.getByLabel("6-digit code").fill(await mailCode(email));
  await p.getByRole("button", { name: "Sign in" }).click();
  await p.waitForURL(/\/setup\/company/);
}

const switcher = (p) => p.locator("summary.tf-company-switcher__trigger");

/** Owners turn on two-step sign-in right after creating a company. */
async function turnOnTwoStep(p) {
  await p.waitForURL(/\/two-step/);
  const secret = await p.getByTestId("totp-secret").innerText();
  await p.getByLabel("6-digit code").fill(totp(secret));
  await p.getByRole("button", { name: "Turn on two-step sign-in" }).click();
  await p.getByRole("link", { name: "I saved my codes, continue" }).click();
  await p.waitForURL(BASE + "/");
  return secret;
}

async function createCompany(p, name) {
  await p.locator("input[name=name]").fill(name);
  await p.getByLabel("Residential service").check();
  await p.getByRole("button", { name: "Create company" }).click();
  // Owners without two-step sign-in yet are sent on to set it up.
  await switcher(p).or(p.getByTestId("totp-secret")).first().waitFor();
  if (p.url().includes("/two-step")) await turnOnTwoStep(p);
}

(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({
    viewport: { width: 1200, height: 900 },
    timezoneId: "America/Denver",
  });
  const p = await ctx.newPage();
  globalThis.__p = p;
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  const run = Date.now();

  // A new account must set up a company first
  await signUp(p, "Dana Ortiz", `dana-${run}@example.test`);
  await p.getByRole("heading", { name: "Set up your company" }).waitFor();
  ok("a new account lands on company setup", true);
  await p.goto(BASE + "/schedule");
  ok(
    "workspace pages send people without a company to setup",
    p.url().endsWith("/setup/company"),
    p.url(),
  );
  ok(
    "the time zone starts as this device's",
    (await p.locator("select[name=timeZone]").inputValue()) === "America/Denver",
  );
  await p.getByRole("button", { name: "Create company" }).click();
  await p.getByText("Enter the company name").waitFor();
  ok("setup shows field errors", await p.getByText("Choose at least one kind of work").isVisible());
  await axe(p, "company setup with errors");
  await p.screenshot({ path: `${shots}/web-company-setup.png`, fullPage: true });

  await p.locator("input[name=name]").fill("Delta Comfort");
  await p.getByLabel("Residential service").check();
  await p.getByLabel("Installation and replacement").check();
  await p.locator("input[name=addressLine1]").fill("12 Main St");
  await p.locator("input[name=city]").fill("Boulder");
  await p.locator("input[name=region]").fill("CO");
  await p.getByRole("button", { name: "Create company" }).click();
  await p.waitForURL(/\/two-step/);
  ok("a new owner is asked to turn on two-step sign-in", true);
  await p.getByTestId("totp-secret").waitFor();
  await axe(p, "two-step setup");
  await p.screenshot({ path: `${shots}/web-two-step-setup.png`, fullPage: true });
  await p.goto(BASE + "/company");
  ok("an owner cannot skip two-step setup", p.url().endsWith("/two-step"), p.url());
  await turnOnTwoStep(p);
  ok(
    "creating a company opens the workspace",
    (await switcher(p).innerText()).includes("Delta Comfort"),
  );

  // Add a second company, then switch between them
  await switcher(p).click();
  await p.getByRole("link", { name: "Add a company" }).click();
  await p.getByRole("heading", { name: "Add a company" }).waitFor();
  await createCompany(p, "Delta North");
  ok(
    "a second company becomes the one in use",
    (await switcher(p).innerText()).includes("Delta North"),
  );
  await switcher(p).click();
  ok(
    "the switcher lists both companies with roles",
    (await p.locator(".tf-company-switcher .tf-account__panel").innerText()).match(/Owner/g)
      ?.length === 2,
  );
  await axe(p, "workspace with switcher open");
  await p.screenshot({ path: `${shots}/web-company-switcher.png` });
  await p.getByRole("button", { name: /Delta Comfort/ }).click();
  await switcher(p).filter({ hasText: "Delta Comfort" }).waitFor();
  ok("switching changes the company in use", true);
  await p.reload();
  ok("the choice survives a reload", (await switcher(p).innerText()).includes("Delta Comfort"));

  // Company profile
  await p.goto(BASE + "/company");
  await p.getByRole("heading", { name: "Company profile" }).waitFor();
  ok(
    "the profile shows the saved address",
    (await p.locator("input[name=city]").inputValue()) === "Boulder",
  );
  ok(
    "the profile shows the chosen kinds of work",
    (await p.getByLabel("Installation and replacement").isChecked()) &&
      !(await p.getByLabel("Commercial").isChecked()),
  );
  await p.locator("input[name=countryCode]").fill("U1");
  await p.getByRole("button", { name: "Save changes" }).click();
  await p.getByText("Use a two-letter country code").waitFor();
  ok("the profile checks the country code", true);
  await p.locator("input[name=countryCode]").fill("us");
  await p.locator("input[name=legalName]").fill("Delta Comfort LLC");
  await p.locator("input[name=postalCode]").fill("80302");
  await p.getByRole("button", { name: "Save changes" }).click();
  await p.getByText("Company profile saved.").waitFor();
  await p.reload();
  ok(
    "profile changes are saved",
    (await p.locator("input[name=legalName]").inputValue()) === "Delta Comfort LLC" &&
      (await p.locator("input[name=countryCode]").inputValue()) === "US",
  );
  await axe(p, "company profile");
  await p.screenshot({ path: `${shots}/web-company-profile.png`, fullPage: true });

  // A forged company cookie cannot open someone else's company
  const ctx2 = await b.newContext({ viewport: { width: 1200, height: 900 } });
  const p2 = await ctx2.newPage();
  globalThis.__p = p2;
  p2.on("pageerror", (e) => errors.push(e.message));
  await signUp(p2, "Eli Park", `eli-${run}@example.test`);
  await createCompany(p2, "Echo Air");
  const danaCompany = (await ctx.cookies()).find((c) => c.name === "tf_company");
  await ctx2.addCookies([{ ...danaCompany }]);
  await p2.goto(BASE + "/company");
  await p2.getByRole("heading", { name: "Company profile" }).waitFor();
  ok(
    "a cookie naming another company falls back to your own",
    (await switcher(p2).innerText()).includes("Echo Air") &&
      (await p2.locator("input[name=name]").inputValue()) === "Echo Air",
  );
  const cookie = (await ctx.cookies()).find((c) => c.name === "tf_company");
  ok(
    "the company cookie is HttpOnly and SameSite=Lax",
    cookie.httpOnly && cookie.sameSite === "Lax",
  );
  await ctx2.close();

  // Mobile width: the switcher still fits
  await p.setViewportSize({ width: 390, height: 844 });
  await p.goto(BASE + "/");
  ok(
    "no horizontal overflow at phone width",
    await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
  );

  ok("no page errors", errors.length === 0, errors.join(" | "));
  console.log(results.join("\n"));
  await b.close();
})().catch(async (e) => {
  await globalThis.__p?.screenshot({ path: `${shots}/web-companies-fail.png` }).catch(() => {});
  console.log(results.join("\n"));
  console.error("ERROR", e.message.split("\n")[0]);
  process.exit(1);
});
