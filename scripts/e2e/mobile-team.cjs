// Browser test of joining a team from an invite link in the mobile app
// (Expo web export, phone viewport). The owner invites from the web app.
// Needs the services of web-team.cjs plus the mobile export on :8082.
// Run: node scripts/e2e/mobile-team.cjs <screenshot-dir>
const { chromium, devices } = require("playwright");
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

const MOBILE = "http://localhost:8082";

(async () => {
  const b = await chromium.launch();
  const p = await (await b.newContext({ viewport: { width: 1200, height: 900 } })).newPage();
  globalThis.__p = p;
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  const run = Date.now();
  const company = `Mesa Air ${run}`;
  const installer = `ines-${run}@example.test`;

  // An owner on the web invites an installer.
  await signUp(p, "Jo Mesa", `jo-${run}@example.test`);
  await createCompany(p, company);
  await p.goto(BASE + "/team");
  await p.getByLabel("Email").fill(installer);
  await p.getByLabel("Role").selectOption("installer");
  await p.getByRole("button", { name: "Send invite" }).click();
  await p.getByText(`Invite sent to ${installer}.`).waitFor();
  const { link } = await inviteLink(installer);
  const token = link.split("/invite/")[1];

  // The installer opens the link in the mobile app.
  const m = await (await b.newContext({ ...devices["iPhone 13"] })).newPage();
  globalThis.__p = m;
  m.on("pageerror", (e) => errors.push(e.message));
  const field = (label) => m.getByLabel(label, { exact: true }).filter({ visible: true });
  const axeM = async (name) => {
    await m.addScriptTag({ path: AXE });
    const v = await m.evaluate(async () =>
      (await window.axe.run(document, { resultTypes: ["violations"] })).violations.map(
        (v) => `${v.id}(${v.nodes.map((n) => n.target.join(" ")).join(";")})`,
      ),
    );
    ok(`axe: ${name}`, v.length === 0, v.join(","));
  };
  await m.goto(`${MOBILE}/invite/${token}`);
  await m
    .getByText(`Join ${company}`)
    .filter({ visible: true })
    .first()
    .waitFor({ timeout: 15000 });
  ok(
    "the app says which company and role",
    await m.getByText("as an installer").filter({ visible: true }).first().isVisible(),
  );
  await axeM("mobile invite");
  await m.screenshot({ path: `${shots}/mobile-invite.png` });
  await m.getByRole("button", { name: "Create your account" }).click();
  await m.getByText("Create your account").filter({ visible: true }).first().waitFor();
  await m.waitForTimeout(600);
  await field("Your name").fill("Ines Roa");
  await field("Email").fill(installer);
  await field("Password").fill("mobile password 123");
  await m.getByRole("button", { name: "Create account" }).click();
  await m.getByText("Check your email").waitFor();
  await field("6-digit code").fill(await mailCode(installer));
  await m.getByRole("button", { name: "Confirm and sign in" }).click();
  await m
    .getByRole("button", { name: `Join ${company}` })
    .filter({ visible: true })
    .waitFor({ timeout: 15000 });
  ok("after confirming, the app goes back to the invite", true);
  await m
    .getByRole("button", { name: `Join ${company}` })
    .filter({ visible: true })
    .click();
  await m.waitForTimeout(800);
  await m
    .getByRole("tab", { name: /More/ })
    .or(m.getByRole("link", { name: /More/ }))
    .filter({ visible: true })
    .first()
    .click();
  await m.getByTestId("company-role").filter({ visible: true }).waitFor({ timeout: 15000 });
  ok(
    "joined as an installer",
    (await m.getByTestId("company-role").filter({ visible: true }).innerText()) === "Installer",
  );
  ok(
    "installers don't get the team screen",
    (await m.getByRole("button", { name: /^Team/ }).filter({ visible: true }).count()) === 0,
  );
  // Field workspace on the phone: Simple mode keeps More short.
  const modeRow = m.getByRole("button", { name: /^Interface mode/ }).filter({ visible: true });
  ok("an installer starts in Simple mode", (await modeRow.innerText()).includes("Simple"));
  ok(
    "Simple keeps More to the essentials",
    (await m.getByText("Style guide").filter({ visible: true }).count()) === 0,
  );
  await modeRow.click();
  await m.getByRole("radio", { name: "Professional" }).filter({ visible: true }).click();
  await m.getByRole("button", { name: "Save", exact: true }).filter({ visible: true }).click();
  await m.getByText("Saved.").filter({ visible: true }).waitFor();
  ok("they can choose their own mode on the phone", true);
  await axeM("mobile interface mode");
  await m
    .getByRole("radio", { name: /My role's default/ })
    .filter({ visible: true })
    .click();
  await m.getByRole("button", { name: "Save", exact: true }).filter({ visible: true }).click();
  await m.getByText("Saved.").filter({ visible: true }).waitFor();
  await m.goto(`${MOBILE}/team`);
  await m
    .getByText("The team list is for managers")
    .filter({ visible: true })
    .first()
    .waitFor({ timeout: 15000 });
  ok("opening the team screen directly says it's for managers", true);

  await p.goto(BASE + "/team");
  ok("the owner sees the installer on the team", await p.getByText("Ines Roa").isVisible());

  // Managing on mobile: the owner makes Ines general manager on the web and
  // invites Pat, who joins on the web. Ines then changes Pat on the phone.
  await p.getByRole("link", { name: "Ines Roa" }).click();
  await p.getByRole("heading", { name: "Ines Roa", level: 1 }).waitFor();
  await p.getByLabel("Role", { exact: true }).selectOption("general_manager");
  await p.getByRole("button", { name: "Save role" }).click();
  await p.getByText("Saved.").waitFor();
  ok("the owner makes Ines general manager", await p.getByText("· General manager").isVisible());
  // A company role the general manager can give from the phone.
  await p.goto(BASE + "/team/roles/new");
  await p.getByLabel("Role name").fill("Helper");
  await p.getByLabel("Made from").selectOption("apprentice");
  await p.getByRole("button", { name: "Make role" }).click();
  await p.getByText("Saved Helper.").waitFor();
  const pat = `pat-${run}@example.test`;
  await p.goto(BASE + "/team");
  await p.getByLabel("Email").fill(pat);
  await p.getByLabel("Role").selectOption("technician");
  await p.getByRole("button", { name: "Send invite" }).click();
  await p.getByText(`Invite sent to ${pat}.`).waitFor();
  const patLink = (await inviteLink(pat)).link;
  const q = await (await b.newContext({ viewport: { width: 1200, height: 900 } })).newPage();
  q.on("pageerror", (e) => errors.push(e.message));
  await q.goto(patLink);
  await q.getByRole("link", { name: "Create your account" }).click();
  await q.waitForURL(/\/sign-up/);
  await q.getByLabel("Your name").fill("Pat Lee");
  await q.getByLabel("Password").fill("company test password 1");
  await q.getByRole("button", { name: "Create account" }).click();
  await q.waitForURL(/check-email/);
  await q.getByLabel("6-digit code").fill(await mailCode(pat));
  await q.getByRole("button", { name: "Sign in" }).click();
  await q.getByRole("button", { name: `Join ${company}` }).click();
  await q.waitForURL(BASE + "/");

  await m.goto(`${MOBILE}/team`);
  const patRow = m.getByText("Pat Lee").filter({ visible: true }).first();
  await patRow.waitFor({ timeout: 15000 });
  await patRow.click();
  await m
    .getByRole("button", { name: "Save role" })
    .filter({ visible: true })
    .waitFor({ timeout: 15000 });
  ok("a general manager opens a person on the phone", true);
  await axeM("mobile member");
  await m.screenshot({ path: `${shots}/mobile-member.png` });
  await m.getByRole("radio", { name: "Helper" }).filter({ visible: true }).click();
  await m.getByRole("button", { name: "Save role" }).filter({ visible: true }).click();
  await m.getByText("Role saved.").filter({ visible: true }).waitFor();
  ok("and gives them a company role", true);
  await m.getByRole("button", { name: "Suspend" }).filter({ visible: true }).click();
  await m.getByText("Suspended.", { exact: true }).filter({ visible: true }).waitFor();
  ok("and suspends them", true);
  await m.getByRole("button", { name: "Reactivate" }).filter({ visible: true }).click();
  await m.getByText("Reactivated.").filter({ visible: true }).waitFor();
  ok("and reactivates them", true);
  await p.goto(BASE + "/team");
  ok("the web shows the new role", await p.getByText(`${pat} · Helper`).isVisible());

  // Setup on the phone: Ines, now a general manager, fills in contact details.
  await m.goto(MOBILE + "/");
  const card = m.getByTestId("onboarding-card").filter({ visible: true });
  await card.waitFor({ timeout: 15000 });
  ok("a general manager sees the setup card on the phone", true);
  ok(
    "a general manager's phone home is the business at a glance",
    (await m.getByText("Your business today").filter({ visible: true }).count()) === 1,
  );
  await m.screenshot({ path: `${shots}/mobile-home-overview.png` });
  await card.getByText("Contact details and units").click();
  await m.getByText("How customers reach you").filter({ visible: true }).first().waitFor();
  await field("Business phone").fill("call us");
  await m.getByRole("button", { name: "Save and continue" }).filter({ visible: true }).click();
  await m.getByText("Use digits, spaces and + ( ) - only").filter({ visible: true }).waitFor();
  ok("a bad phone number is refused on the phone", true);
  await field("Business phone").fill("512 555 0100");
  await m
    .getByRole("radio", { name: /Metric/ })
    .filter({ visible: true })
    .click();
  await axeM("mobile setup settings");
  await m.getByRole("button", { name: "Save and continue" }).filter({ visible: true }).click();
  // The next step still to do opens.
  await m
    .getByText("What you do and where you go.")
    .filter({ visible: true })
    .first()
    .waitFor({ timeout: 15000 });
  ok("saving opens the next step", true);
  await m.getByRole("button", { name: "Skip for now" }).filter({ visible: true }).click();
  await m
    .getByText("Choose how much TradeFast shows you")
    .filter({ visible: true })
    .first()
    .waitFor();
  ok("the workspace step comes next", true);
  await m.getByRole("radio", { name: "Advanced" }).filter({ visible: true }).click();
  await m.getByRole("button", { name: "Save and continue" }).filter({ visible: true }).click();
  await m.getByRole("button", { name: "Open the team screen" }).filter({ visible: true }).waitFor();
  await m.getByRole("button", { name: "Continue" }).filter({ visible: true }).click();
  await m.getByText("Start from a spreadsheet").filter({ visible: true }).first().waitFor();
  ok("the import step points to the web for files", true);
  await axeM("mobile setup import");
  await m.getByRole("button", { name: "Skip for now" }).filter({ visible: true }).click();
  await m.waitForTimeout(800);
  await m.goto(MOBILE + "/");
  await card.waitFor({ timeout: 15000 });
  ok(
    "the card follows along",
    (await card.getByText("Skipped", { exact: true }).count()) === 2 &&
      (await card.getByText("Done", { exact: true }).count()) === 4,
  );

  ok("no page errors", errors.length === 0, errors.join(" | "));
  console.log(results.join("\n"));
  await b.close();
})().catch(async (e) => {
  await globalThis.__p?.screenshot({ path: `${shots}/mobile-team-fail.png` }).catch(() => {});
  console.log(results.join("\n"));
  console.error("ERROR", e.message.split("\n")[0]);
  process.exit(1);
});
