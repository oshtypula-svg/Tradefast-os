import { colors } from "@tradefast/ui";
import { APP_NAME } from "../app-info";

export default function Home() {
  return (
    <main
      style={{
        minHeight: "100vh",
        display: "grid",
        placeItems: "center",
        background: colors.obsidian,
        color: colors.cloud,
        fontFamily: "system-ui, sans-serif",
      }}
    >
      <div>
        <h1 style={{ color: colors.mint }}>{APP_NAME}</h1>
        <p>Contractor-branded customer portal. Placeholder from Phase 00.</p>
      </div>
    </main>
  );
}
