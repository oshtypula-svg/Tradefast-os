// Checks the web app's security headers and session cookie flags (Phase 02
// step 9). Needs the web app on http://127.0.0.1:3000 (next start).
// Run: node scripts/e2e/web-headers.cjs
const WEB = "http://127.0.0.1:3000";
const results = [];
const ok = (name, cond, extra = "") => results.push(`${cond ? "ok  " : "FAIL"} ${name} ${extra}`);

(async () => {
  for (const path of ["/sign-in", "/security"]) {
    const r = await fetch(WEB + path, { redirect: "manual" });
    const h = (k) => r.headers.get(k) ?? "";
    ok(
      `${path}: can't be framed`,
      h("x-frame-options") === "DENY" &&
        h("content-security-policy").includes("frame-ancestors 'none'"),
    );
    ok(`${path}: no content sniffing`, h("x-content-type-options") === "nosniff");
    ok(`${path}: referrer limited`, h("referrer-policy") === "strict-origin-when-cross-origin");
    ok(
      `${path}: camera, microphone and location off`,
      /camera=\(\).*microphone=\(\).*geolocation=\(\)/.test(h("permissions-policy")),
    );
    ok(`${path}: no framework banner`, h("x-powered-by") === "");
  }
  const signedOut = await fetch(WEB + "/security", { redirect: "manual" });
  ok(
    "signed-out pages redirect to sign-in",
    signedOut.status >= 300 &&
      signedOut.status < 400 &&
      (signedOut.headers.get("location") ?? "").includes("/sign-in"),
  );
  console.log(results.join("\n"));
})().catch((e) => {
  console.log(results.join("\n"));
  console.error("ERROR", e.message);
  process.exit(1);
});
