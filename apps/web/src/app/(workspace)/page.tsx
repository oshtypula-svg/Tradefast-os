import { formatPercent } from "@tradefast/ui";
import {
  Avatar,
  Badge,
  Button,
  DataTable,
  ListRow,
  Money,
  PageHeader,
  Panel,
  StatTile,
} from "@tradefast/ui/web";
import { can } from "@tradefast/permissions";
import Link from "next/link";
import { getAccess, getPreferences, getWorkspace, serverApi } from "../../lib/workspace";
import { FieldHome } from "../home/FieldHome";
import { OfficeHome } from "../home/OfficeHome";
import { OnboardingChecklist } from "../onboarding/Checklist";
import { arAging, kpis, openEstimates, recommendations, todaysJobs } from "../../sample/data";

const categoryTone = {
  Service: "info",
  Install: "success",
  Construction: "warning",
  Commercial: "neutral",
} as const;

/**
 * Home: the owner dashboard, office home or field "My work", by the person's
 * workspace (decision 0018). Static designs with fictional sample data; live
 * numbers arrive with the modules that produce them.
 */
export default async function Dashboard() {
  const agingTotal = arAging.reduce((sum, b) => sum + b.cents, 0);
  // People who set up the company see what's left to set up.
  const workspace = await getWorkspace();
  const companyId = workspace?.current?.companyId;
  const access = companyId ? await getAccess(companyId) : null;
  const onboarding =
    companyId && can(access, "company.edit")
      ? await (await serverApi()).onboarding(companyId)
      : null;
  const preferences = companyId ? await getPreferences(companyId) : null;
  const checklist = onboarding && (
    <div className="dash-onboarding">
      <OnboardingChecklist onboarding={onboarding} />
    </div>
  );
  if (preferences?.workspace === "field") {
    const name = workspace?.user.displayName?.split(" ")[0] || "there";
    return (
      <>
        {checklist}
        <FieldHome firstName={name} />
      </>
    );
  }
  if (preferences?.workspace === "office" && access) {
    return (
      <>
        {checklist}
        <OfficeHome access={access} />
      </>
    );
  }
  // Money figures only for people who may see the company's finances.
  const money = can(access, "money.finances");
  return (
    <>
      {checklist}
      <PageHeader
        eyebrow={
          <span className="design-note">
            Tuesday, December 1 <Badge tone="info">Design preview, sample data</Badge>
          </span>
        }
        title="Good morning, Alex"
        description="Here's how the business is doing today."
        actions={
          <>
            <Button variant="secondary">New estimate</Button>
            <Button>New job</Button>
          </>
        }
      />

      <div className="dash-kpis">
        {kpis
          .filter((k) => money || "count" in k)
          .map((k) => (
            <StatTile
              key={k.label}
              label={k.label}
              value={
                "cents" in k ? (
                  <Money cents={k.cents} />
                ) : "percent" in k ? (
                  formatPercent(k.percent)
                ) : (
                  k.count
                )
              }
              detail={k.change}
              detailTone={k.tone}
            />
          ))}
      </div>

      <div className="dash-grid">
        <div className="dash-col">
          <Panel
            title="Today's jobs"
            flush
            actions={
              <Link className="tf-btn tf-btn--ghost tf-btn--sm" href="/dispatch">
                Open dispatch
              </Link>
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
                trailing={
                  <span
                    style={{
                      display: "flex",
                      gap: 8,
                      flexWrap: "wrap",
                      justifyContent: "flex-end",
                    }}
                  >
                    <Badge tone={categoryTone[j.category]}>{j.category}</Badge>
                    <Badge tone={j.status.tone}>{j.status.label}</Badge>
                  </span>
                }
              />
            ))}
          </Panel>

          <Panel
            title="Open estimates"
            flush
            actions={
              <Link className="tf-btn tf-btn--ghost tf-btn--sm" href="/estimates/sample">
                View sample estimate
              </Link>
            }
          >
            <DataTable
              caption="Open estimates"
              rows={openEstimates}
              rowKey={(r) => r.id}
              columns={[
                { key: "id", header: "Estimate", cell: (r) => r.id },
                { key: "customer", header: "Customer", cell: (r) => r.customer },
                {
                  key: "category",
                  header: "Type",
                  cell: (r) => <Badge tone={categoryTone[r.category]}>{r.category}</Badge>,
                },
                { key: "sent", header: "Sent", cell: (r) => r.sent },
                {
                  key: "status",
                  header: "Status",
                  cell: (r) => (
                    <Badge
                      tone={
                        r.status === "Approved"
                          ? "success"
                          : r.status === "Draft"
                            ? "neutral"
                            : "info"
                      }
                    >
                      {r.status}
                    </Badge>
                  ),
                },
                {
                  key: "total",
                  header: "Total",
                  cell: (r) => <Money cents={r.cents} />,
                  align: "end",
                },
              ]}
            />
          </Panel>
        </div>

        <div className="dash-col">
          <Panel title="Suggestions" actions={<Badge tone="info">Needs your approval</Badge>}>
            {recommendations.map((r) => (
              <div key={r.title} className="dash-rec">
                <p style={{ fontWeight: 600 }}>{r.title}</p>
                <p className="dash-rec__detail">{r.detail}</p>
                <div className="dash-rec__actions">
                  <Button size="sm" variant="secondary">
                    Review
                  </Button>
                  <Button size="sm" variant="ghost">
                    Dismiss
                  </Button>
                </div>
              </div>
            ))}
          </Panel>

          {money && (
            <Panel title="Unpaid invoices by age">
              <div className="dash-aging">
                {arAging.map((b, i) => (
                  <div key={b.label} className="dash-aging__row">
                    <span>{b.label}</span>
                    <span className="dash-aging__bar" aria-hidden>
                      <span
                        className={
                          i === 3
                            ? "dash-aging__fill dash-aging__fill--very-late"
                            : i === 2
                              ? "dash-aging__fill dash-aging__fill--late"
                              : "dash-aging__fill"
                        }
                        style={{
                          display: "block",
                          width: `${Math.round((b.cents / agingTotal) * 100)}%`,
                        }}
                      />
                    </span>
                    <Money cents={b.cents} />
                  </div>
                ))}
              </div>
            </Panel>
          )}
        </div>
      </div>
    </>
  );
}
