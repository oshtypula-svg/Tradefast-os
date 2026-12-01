// Browser test of team invitations on web: invite, email, sign up from the
// link, join, permissions as a technician, send again and cancel.
// Needs the same services as web-companies.cjs, with the API's MAIL_API_URL
// pointing at Mailpit. Run: node scripts/e2e/web-team.cjs <screenshot-dir>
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

/** The newest invite email to this address: its link, pointed at this test's host. */
async function inviteLink(to, after = 0) {
  for (let i = 0; i < 30; i++) {
    const r = await (
      await fetch(`${MAIL}/api/v1/search?query=${encodeURIComponent("to:" + to)}`)
    ).json();
    const m = (r.messages || []).find(
      (m) => m.Subject.startsWith("Join ") && new Date(m.Created).getTime() > after,
    );
    if (m) {
      const full = await (await fetch(`${MAIL}/api/v1/message/${m.ID}`)).json();
      const link = /https?:\/\/[^\s"<]+\/invite\/[A-Za-z0-9_-]{43}/.exec(full.Text)[0];
      return { link: link.replace(/^https?:\/\/[^/]+/, BASE), subject: m.Subject };
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error("no invite mail for " + to);
}

(async () => {
  const b = await chromium.launch();
  const owner = await b.newContext({ viewport: { width: 1200, height: 900 } });
  const p = await owner.newPage();
  globalThis.__p = p;
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  const run = Date.now();
  const company = `Ridge Air ${run}`;
  const tech = `teo-${run}@example.test`;

  // An owner with a company.
  await signUp(p, "Robin Vale", `robin-${run}@example.test`);
  await createCompany(p, company);
  await p.goto(BASE + "/team");
  await p.getByRole("heading", { name: "Team", level: 1 }).waitFor();
  ok("the team page shows seats", await p.getByText("1 of 5 seats used").isVisible());
  ok("and the owner", (await p.getByTestId("member-row").count()) === 1);

  // Inviting: field errors, then a real invite.
  await p.getByLabel("Email").fill("not-an-email");
  await p.getByRole("button", { name: "Send invite" }).click();
  await p.getByText("Enter a valid email address").waitFor();
  ok("a bad email is refused", true);
  await p.getByLabel("Email").fill(tech.toUpperCase());
  await p.getByLabel("Role").selectOption("technician");
  const before = Date.now() - 2000;
  await p.getByRole("button", { name: "Send invite" }).click();
  await p.getByText(`Invite sent to ${tech}.`).waitFor();
  ok("the invite is sent", true);
  const shown = await p.getByTestId("invite-link").first().innerText();
  const mail = await inviteLink(tech, before);
  ok("the email carries the same link", shown.replace(/^https?:\/\/[^/]+/, BASE) === mail.link);
  ok("the email names the company", mail.subject === `Join ${company} on TradeFast`);
  await p.goto(BASE + "/team");
  ok("the invite is listed and uses a seat", await p.getByText("2 of 5 seats used").isVisible());
  ok("one open invite", (await p.getByTestId("invite-row").count()) === 1);
  await axe(p, "team page");
  await p.screenshot({ path: `${shots}/web-team.png`, fullPage: true });

  await p.getByLabel("Email").fill(tech);
  await p.getByRole("button", { name: "Send invite" }).click();
  await p.getByText("That email already has an open invite").waitFor();
  ok("a second invite to the same email is refused", true);

  // The technician opens the link signed out, creates an account and joins.
  const t = await (await b.newContext({ viewport: { width: 390, height: 844 } })).newPage();
  t.on("pageerror", (e) => errors.push(e.message));
  await t.goto(mail.link);
  await t.getByRole("heading", { name: `Join ${company}` }).waitFor();
  ok(
    "signed out, the link says which company and role",
    await t.getByText("as a technician").isVisible(),
  );
  await axe(t, "invite page");
  await t.screenshot({ path: `${shots}/web-invite.png`, fullPage: true });
  await t.getByRole("link", { name: "Create your account" }).click();
  await t.waitForURL(/\/sign-up/);
  ok("sign-up starts with the invited email", (await t.getByLabel("Email").inputValue()) === tech);
  await t.getByLabel("Your name").fill("Teo Marsh");
  await t.getByLabel("Password").fill("company test password 1");
  await t.getByRole("button", { name: "Create account" }).click();
  await t.waitForURL(/check-email/);
  await t.getByLabel("6-digit code").fill(await mailCode(tech));
  await t.getByRole("button", { name: "Sign in" }).click();
  await t.getByRole("button", { name: `Join ${company}` }).waitFor();
  ok("after confirming, the person is back on the invite", t.url().includes("/invite/"));
  await t.getByRole("button", { name: `Join ${company}` }).click();
  await t.waitForURL(BASE + "/");
  ok("joining opens the workspace", true);
  // Field workspace in Simple mode: their own day and a short menu.
  const navText = async () =>
    (await t.locator('nav[aria-label="Main"] a').allTextContents()).map((x) => x.trim());
  await t.getByText("Current job").waitFor();
  ok(
    "a technician's home is their own work",
    await t.getByText("Your work for today.").isVisible(),
  );
  let links = await navText();
  ok(
    "Simple mode shows a short menu",
    links.includes("My work") && links.includes("Jobs") && !links.includes("Inventory"),
    links.join(","),
  );
  ok(
    "money and team areas aren't in the menu",
    !links.includes("Financials") && !links.includes("Team"),
  );
  await t.goto(BASE + "/financials");
  ok(
    "opening a money area directly says it isn't for their role",
    await t.getByText("Financials isn't part of your role").isVisible(),
  );
  await t.goto(BASE + "/settings");
  ok(
    "settings show the field workspace and the role's default",
    (await t.getByText("Field workspace.").isVisible()) &&
      (await t.getByLabel("Use my role's default (Simple)", { exact: true }).isChecked()),
  );
  await axe(t, "settings");
  await t.getByLabel("Professional", { exact: true }).check();
  await t.getByRole("button", { name: "Save" }).click();
  await t.getByText("Saved. Your workspace now uses this mode.").waitFor();
  links = await navText();
  ok(
    "Professional shows everything the role can open",
    links.includes("Inventory"),
    links.join(","),
  );
  ok("but still nothing it can't", !links.includes("Financials") && !links.includes("Team"));
  await t.getByLabel("Use my role's default (Simple)", { exact: true }).check();
  await t.getByRole("button", { name: "Save" }).click();
  await t.getByText("Saved. Your workspace now uses this mode.").waitFor();
  await t
    .locator('nav[aria-label="Main"] a', { hasText: "Inventory" })
    .waitFor({ state: "detached", timeout: 10000 })
    .catch(() => {});
  ok("going back to the default works", !(await navText()).includes("Inventory"));
  await t.goto(BASE + "/company");
  ok(
    "a technician sees the company profile read-only",
    await t.getByText("Ask the owner if you need to change these details.").isVisible(),
  );
  ok("with the fields disabled", await t.locator("input[name=name]").isDisabled());
  await t.goto(BASE + "/team");
  ok(
    "a technician doesn't see the team list",
    await t.getByText("The team list is for managers").isVisible(),
  );
  await t.goto(mail.link);
  ok("a used link says so", await t.getByText("This invite was already used.").isVisible());

  await p.goto(BASE + "/team");
  ok("the owner now sees two people", (await p.getByTestId("member-row").count()) === 2);
  ok("and no open invites", (await p.getByTestId("invite-row").count()) === 0);

  // Resend replaces the link; cancel closes it.
  const other = `sam-${run}@example.test`;
  await p.getByLabel("Email").fill(other);
  await p.getByLabel("Role").selectOption("subcontractor");
  await p.getByRole("button", { name: "Send invite" }).click();
  await p.getByText(`Invite sent to ${other}.`).waitFor();
  const first = await inviteLink(other);
  ok("subcontractors don't use a seat", await p.getByText("2 of 5 seats used").isVisible());
  await p.getByRole("button", { name: "Send again" }).click();
  await p.getByText(`Sent again to ${other}.`).waitFor();
  const second = (await p.getByTestId("invite-row").getByTestId("invite-link").innerText()).replace(
    /^https?:\/\/[^/]+/,
    BASE,
  );
  ok("sending again makes a new link", second !== first.link);
  await t.goto(first.link);
  ok("the old link stops working", await t.getByText("This invite link doesn't work").isVisible());
  await t.goto(second);
  ok(
    "a link for someone else asks to switch accounts",
    await t.getByText(`You're signed in as ${tech}`).isVisible(),
  );
  await p.getByRole("button", { name: `Cancel invite to ${other}` }).click();
  await p.getByTestId("invite-row").waitFor({ state: "detached" });
  await t.goto(second);
  ok(
    "a cancelled invite can't be used",
    await t.getByText("This invite was cancelled.").isVisible(),
  );

  // Managing Teo: role, one permission, suspend, reactivate and remove.
  await p.goto(BASE + "/team");
  await p.getByRole("link", { name: "Teo Marsh" }).click();
  await p.getByRole("heading", { name: "Teo Marsh", level: 1 }).waitFor();
  ok("the owner opens a member page from the list", p.url().includes("/team/"));
  await p.getByLabel("Role", { exact: true }).selectOption("dispatcher");
  await p.getByRole("button", { name: "Save role" }).click();
  await p.getByText("Saved.").waitFor();
  ok("the role changes to dispatcher", await p.getByText("· Dispatcher").isVisible());
  ok(
    "and the form keeps the saved role",
    (await p.getByLabel("Role", { exact: true }).inputValue()) === "dispatcher",
  );
  await p.getByLabel("Add and update jobs", { exact: true }).selectOption("deny");
  await p.getByLabel("See invoices", { exact: true }).selectOption("grant");
  await p.getByRole("button", { name: "Save permissions" }).click();
  await p.getByText("2 permissions saved.").waitFor();
  ok(
    "a blocked permission shows off",
    await p.getByTestId("perm-jobs.edit").getByText("Off").isVisible(),
  );
  ok(
    "and the choice stays after saving",
    (await p.getByLabel("Add and update jobs", { exact: true }).inputValue()) === "deny",
  );
  ok(
    "an allowed one shows on",
    await p.getByTestId("perm-invoices.view").getByText("On").isVisible(),
  );
  await axe(p, "member page");
  await p.screenshot({ path: `${shots}/web-member.png`, fullPage: true });

  await p.getByRole("button", { name: "Suspend" }).click();
  await p.getByText("Suspended. They can't use this company").waitFor();
  ok("the owner suspends Teo", true);
  // Without a company they go to setup, or to an invite link they opened earlier.
  await t.goto(BASE + "/");
  await t.waitForURL(/\/setup\/company|\/invite\//);
  ok("a suspended person can't use the company", true);
  await p.getByRole("button", { name: "Reactivate" }).click();
  await p.getByText("They can sign in to this company again.").waitFor();
  await t.goto(BASE + "/");
  await switcher(t).waitFor();
  ok("reactivating gives access back", !t.url().includes("/setup/"));
  // A custom role: made from technician, given to Teo, then deleted.
  const memberUrl = p.url();
  await p.goto(BASE + "/team/roles");
  await p.getByText("No custom roles yet").waitFor();
  ok("a new company has no custom roles", true);
  await p.getByRole("link", { name: "New role" }).click();
  await p.getByLabel("Role name").fill("Lead tech");
  await p.getByLabel("Made from").selectOption("technician");
  ok(
    "a new role starts with the built-in role's permissions",
    (await p.getByLabel("See jobs").isChecked()) &&
      !(await p.getByLabel("Void invoices").isChecked()),
  );
  await p.getByLabel("Send invoices to customers").check();
  await p.getByLabel("Spending limit ($)").fill("12.345");
  await p.getByRole("button", { name: "Make role" }).click();
  await p.getByText("Enter an amount like 500 or 499.99").waitFor();
  ok("a bad amount is refused with a message", true);
  await p.getByLabel("Spending limit ($)").fill("500");
  await p.getByRole("button", { name: "Make role" }).click();
  await p.getByText("Saved Lead tech.").waitFor();
  ok("the owner makes a role", (await p.getByTestId("role-row").count()) === 1);
  await axe(p, "roles page");
  await p.goto(memberUrl);
  await p.getByLabel("Role", { exact: true }).selectOption({ label: "Lead tech (Technician)" });
  await p.getByRole("button", { name: "Save role" }).click();
  await p.getByText("Saved.").waitFor();
  ok("the role can be given to someone", await p.getByText("· Lead tech").isVisible());
  await p.goto(BASE + "/team/roles");
  ok(
    "the role list counts them",
    await p.getByTestId("role-row").getByText("1 person").isVisible(),
  );
  await p.getByRole("link", { name: "Lead tech" }).click();
  ok(
    "the spending limit is kept",
    (await p.getByLabel("Spending limit ($)").inputValue()) === "500",
  );
  ok("a role in use stays with its built-in role", await p.getByLabel("Made from").isDisabled());
  await p.screenshot({ path: `${shots}/web-role.png`, fullPage: true });
  await p.getByRole("button", { name: "Delete role" }).click();
  await p.getByRole("button", { name: "Delete Lead tech" }).click();
  await p.getByText("Role deleted.").waitFor();
  await p.goto(memberUrl);
  ok(
    "deleting a role leaves its people on the built-in role",
    await p.getByText("· Technician").isVisible(),
  );

  await p.getByRole("button", { name: "Remove from team" }).click();
  await p.getByRole("button", { name: "Remove Teo Marsh" }).click();
  await p.waitForURL(/\/team\?removed=1/);
  ok("removing goes back to the team list", (await p.getByTestId("member-row").count()) === 1);
  await t.goto(BASE + "/");
  await t.waitForURL(/\/setup\/company|\/invite\//);
  ok("a removed person loses access", true);

  ok("no page errors", errors.length === 0, errors.join(" | "));
  console.log(results.join("\n"));
  await b.close();
})().catch(async (e) => {
  await globalThis.__p?.screenshot({ path: `${shots}/web-team-fail.png` }).catch(() => {});
  console.log(results.join("\n"));
  console.error("ERROR", e.message.split("\n")[0]);
  process.exit(1);
});
