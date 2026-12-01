import { Badge, Button, ListRow, PageHeader, Panel } from "@tradefast/ui/web";
import Link from "next/link";
import { todaysJobs } from "../../sample/data";

/**
 * Field workspace home: the person's own day. Static design with fictional
 * sample data until jobs arrive (Phase 07).
 */
export function FieldHome({ firstName }: { firstName: string }) {
  const [current, ...later] = todaysJobs.filter(
    (j) => j.tech === "Avery Brooks" || j.tech === "Crew 2",
  );
  return (
    <>
      <PageHeader
        eyebrow={
          <span className="design-note">
            Tuesday, December 1 <Badge tone="info">Design preview, sample data</Badge>
          </span>
        }
        title={`Hi, ${firstName}`}
        description="Your work for today."
      />
      <div className="dash-field">
        {current && (
          <Panel
            title="Current job"
            actions={<Badge tone={current.status.tone}>{current.status.label}</Badge>}
          >
            <p className="dash-field__job">{current.title}</p>
            <p className="dash-rec__detail">
              {current.customer} · {current.time}
            </p>
            <div className="dash-rec__actions">
              <Link className="tf-btn tf-btn--primary" href="/jobs">
                Open job
              </Link>
              <Button variant="secondary">Start timer</Button>
            </div>
          </Panel>
        )}
        <Panel title="Later today" flush>
          {later.map((j) => (
            <ListRow
              key={j.time + j.title}
              href="/jobs"
              leading={<span className="dash-time tf-numeric">{j.time}</span>}
              title={j.title}
              subtitle={j.customer}
              trailing={<Badge tone="neutral">{j.category}</Badge>}
            />
          ))}
        </Panel>
      </div>
    </>
  );
}
