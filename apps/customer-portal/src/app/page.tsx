import { APP_NAME } from "../app-info";

export default function Home() {
  return (
    <main
      style={{
        minHeight: "100vh",
        display: "grid",
        placeItems: "center",
        background: "var(--tf-color-background)",
        color: "var(--tf-color-text)",
      }}
    >
      <div>
        <h1 style={{ color: "var(--tf-color-primary)" }}>{APP_NAME}</h1>
        <p>Contractor-branded customer portal. Placeholder from Phase 00.</p>
      </div>
    </main>
  );
}
