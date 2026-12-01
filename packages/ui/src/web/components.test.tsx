import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { axeViolations } from "./axe";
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
  Select,
  Switch,
  Tabs,
  TextField,
  ToastRegion,
  type SortState,
} from "./index";

describe("Button", () => {
  it("defaults to type=button and calls onClick", async () => {
    const onClick = vi.fn();
    render(<Button onClick={onClick}>Save</Button>);
    const btn = screen.getByRole("button", { name: "Save" });
    expect(btn).toHaveAttribute("type", "button");
    await userEvent.click(btn);
    expect(onClick).toHaveBeenCalledOnce();
  });

  it("blocks clicks and reports busy while loading", async () => {
    const onClick = vi.fn();
    render(
      <Button loading onClick={onClick}>
        Save
      </Button>,
    );
    const btn = screen.getByRole("button", { name: "Save" });
    expect(btn).toBeDisabled();
    expect(btn).toHaveAttribute("aria-busy", "true");
    await userEvent.click(btn);
    expect(onClick).not.toHaveBeenCalled();
  });

  it("gives icon buttons an accessible name", () => {
    render(<IconButton label="Delete job" icon={<svg aria-hidden />} />);
    expect(screen.getByRole("button", { name: "Delete job" })).toBeInTheDocument();
  });
});

describe("TextField and Select", () => {
  it("links label, hint and error to the input", () => {
    const { rerender } = render(<TextField label="Email" hint="We'll send the invite here" />);
    const input = screen.getByLabelText("Email");
    expect(input).toHaveAccessibleDescription("We'll send the invite here");
    rerender(
      <TextField label="Email" hint="We'll send the invite here" error="Enter a valid email" />,
    );
    expect(screen.getByLabelText("Email")).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByLabelText("Email")).toHaveAccessibleDescription("Enter a valid email");
  });

  it("renders select options with a placeholder", async () => {
    const onChange = vi.fn();
    render(
      <Select
        label="Job type"
        placeholder="Choose one"
        defaultValue=""
        onChange={(e) => onChange(e.target.value)}
        options={[
          { value: "service", label: "Residential service" },
          { value: "install", label: "Installation" },
        ]}
      />,
    );
    await userEvent.selectOptions(screen.getByLabelText("Job type"), "install");
    expect(onChange).toHaveBeenCalledWith("install");
  });
});

describe("Checkbox and Switch", () => {
  it("toggles a checkbox by its label", async () => {
    render(<Checkbox label="Send arrival updates" />);
    await userEvent.click(screen.getByText("Send arrival updates"));
    expect(screen.getByRole("checkbox", { name: "Send arrival updates" })).toBeChecked();
  });

  it("exposes switch state", async () => {
    function Wrapper() {
      const [on, setOn] = useState(false);
      return <Switch label="Outdoor mode" checked={on} onChange={setOn} />;
    }
    render(<Wrapper />);
    const sw = screen.getByRole("switch", { name: "Outdoor mode" });
    expect(sw).toHaveAttribute("aria-checked", "false");
    await userEvent.click(sw);
    expect(sw).toHaveAttribute("aria-checked", "true");
  });
});

describe("Display", () => {
  it("formats money from cents with tabular figures", () => {
    render(<Money cents={-123456} emphasizeNegative />);
    const el = screen.getByText("-$1,234.56");
    expect(el).toHaveClass("tf-numeric", "tf-text-danger");
  });

  it("shows avatar initials with the full name as its label", () => {
    render(<Avatar name="Jordan Ellis" />);
    expect(screen.getByRole("img", { name: "Jordan Ellis" })).toHaveTextContent("JE");
  });

  it("renders a list row as a button when clickable", async () => {
    const onClick = vi.fn();
    render(<ListRow title="Maple Ave install" subtitle="Tomorrow 8:00" onClick={onClick} />);
    await userEvent.click(screen.getByRole("button", { name: /Maple Ave install/ }));
    expect(onClick).toHaveBeenCalled();
  });
});

describe("States", () => {
  it("announces errors", () => {
    render(<ErrorState title="Couldn't load jobs" description="Check your connection." />);
    expect(screen.getByRole("alert")).toHaveTextContent("Couldn't load jobs");
  });

  it("tells the user offline work is kept", () => {
    render(<OfflineBanner pendingChanges={3} />);
    expect(screen.getByRole("status")).toHaveTextContent(
      "3 changes are saved on this device and will sync when you're back online.",
    );
  });
});

describe("Dialog", () => {
  it("is labelled by its title and closes from the close button", async () => {
    const onClose = vi.fn();
    render(
      <Dialog
        open
        onClose={onClose}
        title="Archive customer?"
        description="You can restore it later."
      >
        body
      </Dialog>,
    );
    const dialog = screen.getByRole("dialog", { name: "Archive customer?" });
    expect(dialog).toHaveAccessibleDescription("You can restore it later.");
    await userEvent.click(within(dialog).getByRole("button", { name: "Close" }));
    expect(onClose).toHaveBeenCalled();
  });
});

describe("Tabs", () => {
  it("moves between tabs with arrow keys", async () => {
    function Wrapper() {
      const [tab, setTab] = useState("details");
      return (
        <Tabs
          label="Job"
          value={tab}
          onChange={setTab}
          tabs={[
            { id: "details", label: "Details", panel: "Details panel" },
            { id: "photos", label: "Photos", panel: "Photos panel" },
            { id: "time", label: "Time", panel: "Time panel" },
          ]}
        />
      );
    }
    render(<Wrapper />);
    screen.getByRole("tab", { name: "Details" }).focus();
    await userEvent.keyboard("{ArrowRight}");
    expect(screen.getByRole("tab", { name: "Photos" })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("tab", { name: "Photos" })).toHaveFocus();
    expect(screen.getByRole("tabpanel")).toHaveTextContent("Photos panel");
    await userEvent.keyboard("{ArrowLeft}{ArrowLeft}");
    expect(screen.getByRole("tab", { name: "Time" })).toHaveAttribute("aria-selected", "true");
  });
});

describe("DataTable", () => {
  type Row = { id: string; customer: string; total: number };
  const rows: Row[] = [
    { id: "1", customer: "Rivera Property Mgmt", total: 482000 },
    { id: "2", customer: "Oak Street Builders", total: 1250000 },
  ];

  it("renders rows and reports sort changes", async () => {
    const onSort = vi.fn<(s: SortState) => void>();
    render(
      <DataTable
        caption="Open estimates"
        rows={rows}
        rowKey={(r) => r.id}
        sort={{ key: "total", direction: "asc" }}
        onSortChange={onSort}
        columns={[
          { key: "customer", header: "Customer", cell: (r) => r.customer, sortable: true },
          {
            key: "total",
            header: "Total",
            cell: (r) => <Money cents={r.total} />,
            align: "end",
            sortable: true,
          },
        ]}
      />,
    );
    const table = screen.getByRole("table", { name: "Open estimates" });
    expect(within(table).getAllByRole("row")).toHaveLength(3);
    expect(within(table).getByRole("columnheader", { name: /Total/ })).toHaveAttribute(
      "aria-sort",
      "ascending",
    );
    await userEvent.click(within(table).getByRole("button", { name: /Total/ }));
    expect(onSort).toHaveBeenCalledWith({ key: "total", direction: "desc" });
  });

  it("shows an empty message", () => {
    render(
      <DataTable caption="Jobs" rows={[]} rowKey={() => ""} columns={[]} empty="No jobs today" />,
    );
    expect(screen.getByText("No jobs today")).toBeInTheDocument();
  });
});

describe("accessibility (axe)", () => {
  it("has no violations across the component set", async () => {
    const { container } = render(
      <main>
        <h1>Components</h1>
        <Button>Primary</Button>
        <Button variant="secondary">Secondary</Button>
        <IconButton label="More actions" icon={<span aria-hidden>…</span>} />
        <TextField label="Customer name" hint="As it appears on invoices" />
        <TextField label="Phone" error="Enter a phone number" />
        <Select label="Technician" options={[{ value: "a", label: "Avery" }]} />
        <Checkbox label="Include photos" />
        <Switch label="Notify customer" checked onChange={() => {}} />
        <Card>
          <Badge tone="success">Paid</Badge> <Badge tone="danger">Overdue</Badge>
        </Card>
        <Avatar name="Sam Patel" />
        <ListRow title="Unit 4B rough-in" subtitle="Inspection Friday" href="#job" />
        <EmptyState title="No invoices yet" description="Invoices you send appear here." />
        <OfflineBanner />
        <ToastRegion
          toasts={[{ id: "1", tone: "success", message: "Estimate sent" }]}
          onDismiss={() => {}}
        />
        <DataTable
          caption="Invoices"
          rows={[{ id: "1" }]}
          rowKey={(r) => r.id}
          columns={[{ key: "id", header: "Number", cell: (r) => r.id }]}
        />
      </main>,
    );
    expect(await axeViolations(container)).toEqual([]);
  });
});
