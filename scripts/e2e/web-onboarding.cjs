// Browser test of onboarding on web: after making a company, the owner works
// through services, team and settings, skipping one, and the dashboard
// checklist follows along. Needs the services of web-companies.cjs.
// Run: node scripts/e2e/web-onboarding.cjs <screenshot-dir>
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
  const p = await (await b.newContext({ viewport: { width: 1200, height: 900 } })).newPage();
  globalThis.__p = p;
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  const run = Date.now();
  const email = `una-${run}@example.test`;

  // Sign up and make a company; owners set up two-step sign-in first.
  await p.goto(BASE + "/sign-up");
  await p.getByLabel("Your name").fill("Una Park");
  await p.getByLabel("Email").fill(email);
  await p.getByLabel("Password").fill("company test password 1");
  await p.getByRole("button", { name: "Create account" }).click();
  await p.waitForURL(/check-email/);
  await p.getByLabel("6-digit code").fill(await mailCode(email));
  await p.getByRole("button", { name: "Sign in" }).click();
  await p.waitForURL(/\/setup\/company/);
  await p.locator("input[name=name]").fill(`Park Mechanical ${run}`);
  await p.getByLabel("Residential service").check();
  await p.getByRole("button", { name: "Create company" }).click();
  await p.waitForURL(/\/two-step/);
  const secret = await p.getByTestId("totp-secret").innerText();
  await p.getByLabel("6-digit code").fill(totp(secret));
  await p.getByRole("button", { name: "Turn on two-step sign-in" }).click();
  await p.getByRole("link", { name: "I saved my codes, continue" }).click();
  await p.waitForURL(BASE + "/");

  // The dashboard shows what's left.
  const checklist = p.getByTestId("onboarding-checklist");
  await checklist.waitFor();
  ok(
    "the dashboard shows the setup checklist",
    await p.getByText("Finish setting up (1 of 4)").isVisible(),
  );
  await p.getByRole("link", { name: "Continue setup" }).click();
  await p.waitForURL(/\/onboarding\/services/);
  ok("continue opens the first step still to do", true);
  ok(
    "the kinds of work chosen with the company are kept",
    await p.getByLabel("Residential service").isChecked(),
  );
  await axe(p, "services step");

  // Services: a bad code, then a good save.
  await p.getByLabel("Commercial", { exact: true }).check();
  await p.getByLabel("Service radius (miles)").fill("40.5");
  await p.getByLabel("ZIP or postal codes you serve").fill("78701, <b>");
  await p.getByRole("button", { name: "Save and continue" }).click();
  await p.getByText("Use whole miles").waitFor();
  ok("a part-mile radius is refused", true);
  ok("a bad postal code is refused", await p.getByText("Use ZIP or postal codes like").isVisible());
  ok("what was typed stays", await p.getByLabel("Commercial", { exact: true }).isChecked());
  await p.getByLabel("Service radius (miles)").fill("40");
  await p.getByLabel("ZIP or postal codes you serve").fill("78701, 78702\n78703");
  await p.getByRole("button", { name: "Save and continue" }).click();
  await p.waitForURL(/\/onboarding\/team/);
  ok("saving goes on to the team step", true);
  await p.screenshot({ path: `${shots}/web-onboarding-team.png`, fullPage: true });

  // Team: skip for now.
  await p.getByRole("button", { name: "Skip for now" }).click();
  await p.waitForURL(/\/onboarding\/settings/);
  ok("skipping goes on to the next step", true);

  // Settings.
  await p.getByLabel("Business phone").fill("call us");
  await p.getByRole("button", { name: "Save and continue" }).click();
  await p.getByText("Use digits, spaces and + ( ) - only").waitFor();
  ok("a bad phone number is refused", true);
  await p.getByLabel("Business phone").fill("(512) 555-0100");
  await p.getByLabel("Website").fill("parkmech.example");
  await p.getByLabel("Metric", { exact: false }).check();
  await axe(p, "settings step");
  await p.getByRole("button", { name: "Save and continue" }).click();
  await p.getByRole("heading", { name: "You're set up" }).waitFor();
  ok("with every step done or skipped, setup says so", true);
  ok("the skipped step is marked", await p.getByText("· Skipped").isVisible());
  await p.goto(BASE + "/onboarding/settings");
  ok(
    "settings were saved, with https added to the website",
    (await p.getByLabel("Website").inputValue()) === "https://parkmech.example" &&
      (await p.getByLabel("Metric", { exact: false }).isChecked()),
  );
  await p.goto(BASE + "/onboarding/services");
  ok(
    "the service area was saved",
    (await p.getByLabel("ZIP or postal codes you serve").inputValue()) === "78701\n78702\n78703",
  );

  await p.goto(BASE + "/");
  ok("the checklist counts progress", await p.getByText("Finish setting up (3 of 4)").isVisible());
  ok(
    "and shows the skipped step",
    await p.getByRole("link", { name: "Skipped, finish now" }).isVisible(),
  );
  await p.screenshot({ path: `${shots}/web-onboarding-dashboard.png` });
  await p.goto(BASE + "/onboarding/team");
  await p.getByRole("button", { name: "Continue" }).click();
  await p.getByRole("heading", { name: "You're set up" }).waitFor();
  ok("a skipped step can be finished later", true);
  await p.goto(BASE + "/");
  await p.getByRole("heading", { level: 1 }).first().waitFor();
  ok("and the checklist goes away", (await p.getByTestId("onboarding-checklist").count()) === 0);

  ok("no page errors", errors.length === 0, errors.join(" | "));
  console.log(results.join("\n"));
  await b.close();
})().catch(async (e) => {
  await globalThis.__p?.screenshot({ path: `${shots}/web-onboarding-fail.png` }).catch(() => {});
  console.log(results.join("\n"));
  console.error("ERROR", e.message.split("\n")[0]);
  process.exit(1);
});
