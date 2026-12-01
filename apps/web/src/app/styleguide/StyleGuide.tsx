"use client";

import { themes, type ThemeName } from "@tradefast/ui";
import {
  Avatar,
  Badge,
  Button,
  Card,
  Checkbox,
  DataTable,
  Dialog,
  EmptyState,
  ErrorState,
  IconButton,
  ListRow,
  Money,
  OfflineBanner,
  Quantity,
  Select,
  Skeleton,
  Switch,
  Tabs,
  TextField,
  ToastRegion,
  type SortState,
} from "@tradefast/ui/web";
import { useEffect, useMemo, useState, type ReactNode } from "react";

// Fictional sample data for the style guide only.
const estimates = [
  { id: "E-1042", customer: "Rivera Property Mgmt", status: "Sent", total: 482000 },
  { id: "E-1043", customer: "Oak Street Builders", status: "Approved", total: 1250000 },
  { id: "E-1044", customer: "Dana Whitfield", status: "Draft", total: 89500 },
];

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section style={{ display: "grid", gap: 16 }}>
      <h2 style={{ margin: 0, fontSize: "var(--tf-font-size-xl)" }}>{title}</h2>
      {children}
    </section>
  );
}

const row = { display: "flex", flexWrap: "wrap", gap: 12, alignItems: "center" } as const;

export function StyleGuide() {
  const [theme, setTheme] = useState<ThemeName | "system">("system");
  const [tab, setTab] = useState("details");
  const [dialog, setDialog] = useState(false);
  const [sheet, setSheet] = useState(false);
  const [notify, setNotify] = useState(true);
  const [sort, setSort] = useState<SortState>({ key: "total", direction: "desc" });

  useEffect(() => {
    const el = document.documentElement;
    if (theme === "system") delete el.dataset.theme;
    else el.dataset.theme = theme;
  }, [theme]);

  const sorted = useMemo(() => {
    const dir = sort.direction === "asc" ? 1 : -1;
    return [...estimates].sort((a, b) =>
      sort.key === "total" ? (a.total - b.total) * dir : a.customer.localeCompare(b.customer) * dir,
    );
  }, [sort]);

  return (
    <main
      style={{
        maxWidth: 960,
        margin: "0 auto",
        padding: "32px 16px 96px",
        display: "grid",
        gap: 40,
      }}
    >
      <header style={{ display: "grid", gap: 12 }}>
        <h1 style={{ margin: 0, fontSize: "var(--tf-font-size-3xl)" }}>Style guide</h1>
        <p style={{ margin: 0, color: "var(--tf-color-text-muted)" }}>
          Every token and component in the current theme. Sample data is fictional.
        </p>
        <div style={{ maxWidth: 240 }}>
          <Select
            label="Theme"
            value={theme}
            onChange={(e) => setTheme(e.target.value as ThemeName | "system")}
            options={[
              { value: "system", label: "Follow device" },
              { value: "light", label: "Light" },
              { value: "dark", label: "Dark" },
              { value: "outdoor", label: "Outdoor (high contrast)" },
            ]}
          />
        </div>
      </header>

      <Section title="Colors">
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fill, minmax(150px, 1fr))",
            gap: 12,
          }}
        >
          {Object.keys(themes.light.colors).map((role) => {
            const varName = `--tf-color-${role.replace(/[A-Z]/g, (m) => `-${m.toLowerCase()}`)}`;
            return (
              <Card key={role} padded={false} style={{ overflow: "hidden" }}>
                <div style={{ height: 48, background: `var(${varName})` }} />
                <div style={{ padding: 8, fontSize: "var(--tf-font-size-sm)" }}>{role}</div>
              </Card>
            );
          })}
        </div>
      </Section>

      <Section title="Type">
        <div style={{ display: "grid", gap: 8 }}>
          {(["4xl", "3xl", "2xl", "xl", "lg", "md", "sm", "xs"] as const).map((size) => (
            <div key={size} style={{ fontSize: `var(--tf-font-size-${size})` }}>
              {size} · Rooftop unit replacement
            </div>
          ))}
          <div className="tf-numeric" style={{ fontSize: "var(--tf-font-size-lg)" }}>
            Tabular: <Money cents={1111100} /> · <Money cents={987654} /> ·{" "}
            <Quantity value={12.5} unit="lb" />
          </div>
        </div>
      </Section>

      <Section title="Buttons">
        <div style={row}>
          <Button>Primary</Button>
          <Button variant="secondary">Secondary</Button>
          <Button variant="ghost">Ghost</Button>
          <Button variant="danger">Delete</Button>
          <Button loading>Saving</Button>
          <Button disabled>Disabled</Button>
          <IconButton label="More actions" icon={<span aria-hidden>⋯</span>} variant="secondary" />
        </div>
        <div style={row}>
          <Button size="sm">Small</Button>
          <Button size="md">Medium</Button>
          <Button size="lg">Large field action</Button>
        </div>
      </Section>

      <Section title="Form fields">
        <div
          style={{
            display: "grid",
            gap: 16,
            gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))",
          }}
        >
          <TextField
            label="Customer name"
            placeholder="e.g. Rivera Property Mgmt"
            hint="As it appears on invoices"
          />
          <TextField label="Phone" defaultValue="555-01" error="Enter a full phone number" />
          <TextField label="Account number" disabled defaultValue="ACC-2231" />
          <Select
            label="Job type"
            defaultValue=""
            placeholder="Choose one"
            options={[
              { value: "service", label: "Residential service" },
              { value: "install", label: "Installation" },
              { value: "construction", label: "New construction / remodel" },
              { value: "commercial", label: "Commercial" },
            ]}
          />
        </div>
        <div style={row}>
          <Checkbox label="Include photos in report" defaultChecked />
          <Switch
            label="Notify customer"
            description="Sends arrival updates by text"
            checked={notify}
            onChange={setNotify}
          />
        </div>
      </Section>

      <Section title="Status and identity">
        <div style={row}>
          <Badge>Draft</Badge>
          <Badge tone="info">Scheduled</Badge>
          <Badge tone="success">Paid</Badge>
          <Badge tone="warning">Waiting on parts</Badge>
          <Badge tone="danger">Overdue</Badge>
          <Avatar name="Jordan Ellis" size="sm" />
          <Avatar name="Sam Patel" />
          <Avatar name="Maria de la Cruz" size="lg" />
        </div>
      </Section>

      <Section title="Lists and cards">
        <Card padded={false}>
          <ListRow
            leading={<Avatar name="Avery Brooks" />}
            title="No cooling, upstairs unit"
            subtitle="12 Maple Ave · 8:00 to 10:00"
            trailing={<Badge tone="info">En route</Badge>}
            href="#job-1"
          />
          <ListRow
            leading={<Avatar name="Sam Patel" />}
            title="Unit 4B rough-in inspection"
            subtitle="Harbor Lofts · Friday"
            trailing={<Money cents={364000} />}
            href="#job-2"
          />
        </Card>
      </Section>

      <Section title="Table">
        <DataTable
          caption="Open estimates"
          rows={sorted}
          rowKey={(r) => r.id}
          sort={sort}
          onSortChange={setSort}
          columns={[
            { key: "id", header: "Estimate", cell: (r) => r.id },
            { key: "customer", header: "Customer", cell: (r) => r.customer, sortable: true },
            {
              key: "status",
              header: "Status",
              cell: (r) => (
                <Badge
                  tone={
                    r.status === "Approved" ? "success" : r.status === "Sent" ? "info" : "neutral"
                  }
                >
                  {r.status}
                </Badge>
              ),
            },
            {
              key: "total",
              header: "Total",
              cell: (r) => <Money cents={r.total} />,
              align: "end",
              sortable: true,
            },
          ]}
        />
      </Section>

      <Section title="Tabs">
        <Tabs
          label="Job sections"
          value={tab}
          onChange={setTab}
          tabs={[
            { id: "details", label: "Details", panel: "Customer, location and equipment." },
            { id: "photos", label: "Photos", panel: "Before and after photos." },
            { id: "time", label: "Time", panel: "Clocked time and travel." },
          ]}
        />
      </Section>

      <Section title="Dialogs">
        <div style={row}>
          <Button variant="secondary" onClick={() => setDialog(true)}>
            Open dialog
          </Button>
          <Button variant="secondary" onClick={() => setSheet(true)}>
            Open sheet
          </Button>
        </div>
        <Dialog
          open={dialog}
          onClose={() => setDialog(false)}
          title="Archive customer?"
          description="Their jobs and invoices stay in reports. You can restore them later."
          footer={
            <>
              <Button variant="secondary" onClick={() => setDialog(false)}>
                Cancel
              </Button>
              <Button variant="danger" onClick={() => setDialog(false)}>
                Archive
              </Button>
            </>
          }
        />
        <Dialog open={sheet} onClose={() => setSheet(false)} title="New customer" variant="sheet">
          <div style={{ display: "grid", gap: 16 }}>
            <TextField label="Name" />
            <TextField label="Email" type="email" />
            <Button onClick={() => setSheet(false)}>Save customer</Button>
          </div>
        </Dialog>
      </Section>

      <Section title="Loading, empty, error and offline">
        <div style={{ display: "grid", gap: 8, maxWidth: 360 }}>
          <Skeleton width="60%" />
          <Skeleton width="90%" />
          <Skeleton width="40%" />
        </div>
        <Card>
          <EmptyState
            title="No invoices yet"
            description="Invoices you send to customers appear here."
            action={<Button>Create invoice</Button>}
          />
        </Card>
        <Card>
          <ErrorState
            title="Couldn't load the schedule"
            description="Check your connection and try again."
            action={<Button variant="secondary">Try again</Button>}
          />
        </Card>
        <OfflineBanner
          pendingChanges={3}
          action={
            <Button size="sm" variant="secondary">
              View changes
            </Button>
          }
        />
      </Section>

      <ToastRegion
        toasts={[{ id: "t1", tone: "success", message: "Estimate E-1043 sent" }]}
        onDismiss={() => {}}
      />
    </main>
  );
}
