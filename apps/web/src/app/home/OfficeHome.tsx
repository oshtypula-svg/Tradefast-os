import { can, type EffectivePermissions } from "@tradefast/permissions";
import { Avatar, Badge, ListRow, PageHeader, Panel, StatTile } from "@tradefast/ui/web";
import Link from "next/link";
import { openEstimates, todaysJobs } from "../../sample/data";

/**
 * Office workspace home: today's schedule and what needs the office. Each
 * panel shows only when the person's permissions cover it. Static design
 * with fictional sample data until the records arrive.
 */
export function OfficeHome({ access }: { access: EffectivePermissions }) {
  const unassigned = todaysJobs.filter((j) => j.tech === "Unassigned");
  const waiting = openEstimates.filter((e) => e.status !== "Approved" && e.status !== "Draft");
  return (
    <>
      <PageHeader
        eyebrow={
          <span className="design-note">
            Tuesday, December 1 <Badge tone="info">Design preview, sample data</Badge>
          </span>
        }
        title="Today at the office"
        description="The schedule and what's waiting on the office."
      />
      <div className="dash-kpis">
        {can(access, "schedule.view") && (
          <StatTile
            label="Jobs today"
            value={todaysJobs.length}
            detail={`${unassigned.length} need a tech`}
            detailTone={unassigned.length ? "warning" : "success"}
          />
        )}
        {can(access, "estimates.view") && (
          <StatTile label="Estimates waiting" value={waiting.length} detail="Sent, no answer yet" />
        )}
      </div>
      <div className="dash-grid">
        <div className="dash-col">
          {can(access, "schedule.view") && (
            <Panel
              title="Today's schedule"
              flush
              actions={
                can(access, "schedule.edit") ? (
                  <Link className="tf-btn tf-btn--ghost tf-btn--sm" href="/dispatch">
                    Open dispatch
                  </Link>
                ) : undefined
              }
            >
              {todaysJobs.map((j) => (
                <ListRow
                  key={j.time + j.title}
                  href="/jobs"
                  leading={
                    <>
                      <span className="dash-time tf-numeric">{j.time}</span>
                      {j.tech === "Unassigned" ? null : <Avatar name={j.tech} size="sm" />}
                    </>
                  }
                  title={j.title}
                  subtitle={`${j.customer} · ${j.tech}`}
                  trailing={<Badge tone={j.status.tone}>{j.status.label}</Badge>}
                />
              ))}
            </Panel>
          )}
        </div>
        <div className="dash-col">
          {can(access, "estimates.view") && (
            <Panel title="Estimates waiting" flush>
              {waiting.map((e) => (
                <ListRow
                  key={e.id}
                  href="/estimates"
                  title={e.customer}
                  subtitle={`${e.id} · sent ${e.sent}`}
                />
              ))}
            </Panel>
          )}
          {can(access, "team.view") && (
            <Panel title="Team">
              <p className="dash-rec__detail">People, invites and roles.</p>
              <div className="dash-rec__actions">
                <Link className="tf-btn tf-btn--secondary tf-btn--sm" href="/team">
                  Open team
                </Link>
              </div>
            </Panel>
          )}
        </div>
      </div>
    </>
  );
}
