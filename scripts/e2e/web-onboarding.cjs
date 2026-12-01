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
    await p.getByText("Finish setting up (1 of 6)").isVisible(),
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
  await p.waitForURL(/\/onboarding\/workspace/);
  ok("saving goes on to the workspace step", true);
  ok(
    "the owner starts in Professional",
    await p.getByLabel("Use my role's default (Professional)", { exact: true }).isChecked(),
  );
  await axe(p, "workspace step");
  await p.getByLabel("Advanced", { exact: true }).check();
  await p.getByRole("button", { name: "Save and continue" }).click();
  await p.waitForURL(/\/onboarding\/team/);
  ok("choosing a mode goes on to the team step", true);
  ok(
    "Advanced mode is in use",
    (await p.locator("[data-interface-mode]").getAttribute("data-interface-mode")) === "advanced",
  );
  await p.screenshot({ path: `${shots}/web-onboarding-team.png`, fullPage: true });

  // Team: skip for now.
  await p.getByRole("button", { name: "Skip for now" }).click();
  await p.waitForURL(/\/onboarding\/import/);
  ok("skipping goes on to the next step", true);

  // Import: a CSV of team invites with one good row and two bad ones.
  await p.getByRole("link", { name: "Import team invites" }).click();
  await p.waitForURL(/\/imports\/new/);
  const csv = [
    'Name,"E-mail",Job title',
    `"Lee, Jr.",lee-${run}@example.test,Technician`,
    "Bad,not-an-email,Technician",
    `Own,own-${run}@example.test,Owner`,
  ].join("\r\n");
  await p.getByLabel("CSV file", { exact: true }).setInputFiles({
    name: "team.csv",
    mimeType: "text/csv",
    buffer: Buffer.from(csv),
  });
  await p.getByTestId("import-summary").waitFor();
  ok(
    "columns are matched by name",
    (await p.getByLabel("Email", { exact: true }).inputValue()) === "1" &&
      (await p.getByLabel("Role", { exact: true }).inputValue()) === "2",
  );
  ok(
    "the preview finds the problem rows before importing",
    (await p.getByTestId("import-summary").innerText()).startsWith(
      "1 row is ready. 2 rows have problems",
    ),
  );
  ok(
    "with the reason on each row",
    await p.getByRole("cell", { name: '"Owner" isn\'t a role here' }).isVisible(),
  );
  await p.getByLabel("Role", { exact: true }).selectOption("-1");
  ok(
    "a required column can't be left out",
    await p.getByText("Choose the column with role").isVisible(),
  );
  await p.getByLabel("Role", { exact: true }).selectOption("2");
  await axe(p, "import preview");
  await p.screenshot({ path: `${shots}/web-import-preview.png`, fullPage: true });
  await p.getByRole("button", { name: "Import 1 row" }).click();
  await p.waitForURL(/\/imports\/[0-9a-f-]{36}/);
  ok(
    "the run shows what came in and what was skipped",
    (await p.getByTestId("import-errors").locator("li").count()) === 2,
  );
  await axe(p, "import result");
  await p.goto(BASE + "/team");
  ok(
    "the imported invite is on the team page",
    await p.getByText(`lee-${run}@example.test`).isVisible(),
  );
  await p.goto(BASE + "/imports");
  ok("the history lists the import", await p.getByRole("link", { name: "team.csv" }).isVisible());
  await p.goto(BASE + "/onboarding/import");
  await p.getByRole("button", { name: "Continue" }).click();
  await p.waitForURL(/\/onboarding\/settings/);
  ok("the import step can be finished", true);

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
  ok("the checklist counts progress", await p.getByText("Finish setting up (5 of 6)").isVisible());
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

  // Owner workspace: the business dashboard, quick create and the palette.
  ok(
    "an owner's home is the business dashboard",
    await p.getByText("Revenue this month").isVisible(),
  );
  await p.getByText("New", { exact: true }).click();
  const create = p.getByRole("group", { name: "Create" });
  ok(
    "quick create offers what an owner may make",
    (await create.getByRole("link").allTextContents()).join(",") ===
      "New job,New estimate,New customer,New invoice,Invite someone",
  );
  await create.getByRole("link", { name: "Invite someone" }).click();
  await p.waitForURL(/\/team/);
  ok("quick create opens the right place", true);
  await p.getByRole("button", { name: /Search or jump to/ }).click();
  await p.keyboard.type("interface");
  ok(
    "Advanced adds settings to the command palette",
    await p.getByText("Interface mode: Advanced").isVisible(),
  );
  await p.keyboard.press("Escape");
  await p.goto(BASE + "/settings");
  await p.getByLabel("Simple", { exact: true }).check();
  await p.getByRole("button", { name: "Save" }).click();
  await p.getByText("Saved. Your workspace now uses this mode.").waitFor();
  const owned = (await p.locator('nav[aria-label="Main"] a').allTextContents()).map((x) =>
    x.trim(),
  );
  ok(
    "an owner in Simple keeps the owner essentials",
    owned.includes("Financials") && owned.includes("Team") && !owned.includes("Marketing"),
    owned.join(","),
  );
  await p.screenshot({ path: `${shots}/web-settings-simple.png`, fullPage: true });

  // Business settings: hours, tax and formats.
  await p.getByRole("link", { name: /Business settings/ }).click();
  await p.waitForURL(/\/settings\/business/);
  ok(
    "weekday hours are suggested until saved",
    (await p.getByLabel("Open Monday", { exact: true }).isChecked()) &&
      !(await p.getByLabel("Open Sunday", { exact: true }).isChecked()) &&
      (await p.getByLabel("Monday opens", { exact: true }).inputValue()) === "08:00",
  );
  await p.getByLabel("Open Saturday", { exact: true }).check();
  await p.getByLabel("Saturday opens", { exact: true }).fill("09:00");
  await p.getByLabel("Saturday closes", { exact: true }).fill("08:00");
  await p.getByLabel("Default tax rate (%)", { exact: true }).fill("8.255");
  await p.getByRole("button", { name: "Save", exact: true }).click();
  await p.getByText("Close after you open").waitFor();
  ok("closing before opening is refused", true);
  ok(
    "a rate with three decimals is refused",
    await p.getByText("Use a percent like 8.25").isVisible(),
  );
  ok("what was typed stays", await p.getByLabel("Open Saturday", { exact: true }).isChecked());
  await p.getByLabel("Saturday closes", { exact: true }).fill("13:00");
  await p.getByLabel("Default tax rate (%)", { exact: true }).fill("8.25");
  await p.getByLabel("Tax name", { exact: true }).fill("GST");
  await p.getByLabel("Currency", { exact: true }).selectOption("CAD");
  await p.getByLabel("Day first (31/12/2026)", { exact: true }).check();
  await p.getByLabel("Monday", { exact: true }).check();
  await axe(p, "business settings");
  await p.getByRole("button", { name: "Save", exact: true }).click();
  await p.getByText("Saved.", { exact: true }).waitFor();
  await p.reload();
  ok(
    "business settings are saved",
    (await p.getByLabel("Saturday closes", { exact: true }).inputValue()) === "13:00" &&
      (await p.getByLabel("Default tax rate (%)", { exact: true }).inputValue()) === "8.25" &&
      (await p.getByLabel("Tax name", { exact: true }).inputValue()) === "GST" &&
      (await p.getByLabel("Currency", { exact: true }).inputValue()) === "CAD" &&
      (await p.getByLabel("Day first (31/12/2026)", { exact: true }).isChecked()) &&
      (await p.getByLabel("Monday", { exact: true }).isChecked()),
  );
  await p.screenshot({ path: `${shots}/web-business-settings.png`, fullPage: true });

  ok("no page errors", errors.length === 0, errors.join(" | "));
  console.log(results.join("\n"));
  await b.close();
})().catch(async (e) => {
  await globalThis.__p?.screenshot({ path: `${shots}/web-onboarding-fail.png` }).catch(() => {});
  console.log(results.join("\n"));
  console.error("ERROR", e.message.split("\n")[0]);
  process.exit(1);
});
