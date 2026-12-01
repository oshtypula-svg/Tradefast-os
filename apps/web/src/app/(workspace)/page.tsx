import { EmptyState } from "@tradefast/ui/web";

/** Owner dashboard. The static design arrives in Phase 01 step 8. */
export default function Dashboard() {
  return (
    <>
      <h1 style={{ margin: "0 0 var(--tf-space-6)", fontSize: "var(--tf-font-size-2xl)" }}>
        Dashboard
      </h1>
      <EmptyState
        title="Your dashboard"
        description="The owner dashboard design is the next step in Phase 01."
      />
    </>
  );
}
