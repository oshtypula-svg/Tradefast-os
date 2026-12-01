import { EmptyState } from "@tradefast/ui/web";
import type { Metadata } from "next";
import { canOpenSection } from "@tradefast/permissions";
import { notFound } from "next/navigation";
import { getAccess, getWorkspace } from "../../../lib/workspace";
import { allSections, phaseNames } from "../../../nav";

export const dynamicParams = false;

export function generateStaticParams() {
  return allSections
    .filter((s) => s.href !== "/" && !s.ready)
    .map((s) => ({ section: s.href.slice(1) }));
}

type Props = { params: Promise<{ section: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { section } = await params;
  const s = allSections.find((x) => x.href === `/${section}`);
  return { title: s ? `${s.label} · TradeFast OS` : "TradeFast OS" };
}

/** Placeholder for areas built in later phases. */
export default async function SectionPage({ params }: Props) {
  const { section } = await params;
  const s = allSections.find((x) => x.href === `/${section}`);
  if (!s) notFound();
  // Areas the person's permissions don't open say so, even before they exist.
  const workspace = await getWorkspace();
  const access = workspace?.current ? await getAccess(workspace.current.companyId) : null;
  if (!canOpenSection(access?.permissions, s.key)) {
    return (
      <>
        <h1 style={{ margin: "0 0 var(--tf-space-6)", fontSize: "var(--tf-font-size-2xl)" }}>
          {s.label}
        </h1>
        <EmptyState
          icon={s.icon}
          title={`${s.label} isn't part of your role`}
          description="Ask an owner or manager if you need it."
        />
      </>
    );
  }
  const phase = String(s.phase).padStart(2, "0");
  return (
    <>
      <h1 style={{ margin: "0 0 var(--tf-space-6)", fontSize: "var(--tf-font-size-2xl)" }}>
        {s.label}
      </h1>
      <EmptyState
        icon={s.icon}
        title={`${s.label} is planned for Phase ${phase}`}
        description={`${phaseNames[s.phase] ?? ""}. Nothing is built here yet.`}
      />
    </>
  );
}
