import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { axeViolations } from "./axe";
import { AppShell, CommandPalette, filterCommands, type Command } from "./index";

const nav = [
  { items: [{ href: "/", label: "Dashboard" }] },
  {
    label: "Work",
    items: [
      { href: "/schedule", label: "Schedule" },
      { href: "/jobs", label: "Jobs" },
    ],
  },
];

function Shell({ active = "/jobs/123" }: { active?: string }) {
  const [collapsed, setCollapsed] = useState(false);
  return (
    <AppShell
      brand={<span>tradefast.</span>}
      brandCompact={<span>T</span>}
      nav={nav}
      activeHref={active}
      collapsed={collapsed}
      onCollapsedChange={setCollapsed}
    >
      <h1>Page</h1>
    </AppShell>
  );
}

describe("AppShell", () => {
  it("marks the current section, including nested pages", () => {
    render(<Shell />);
    expect(screen.getByRole("link", { name: "Jobs" })).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("link", { name: "Dashboard" })).not.toHaveAttribute("aria-current");
  });

  it("keeps labels for screen readers when collapsed", async () => {
    render(<Shell />);
    await userEvent.click(screen.getByRole("button", { name: "Collapse sidebar" }));
    expect(screen.getByRole("button", { name: "Collapse sidebar" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(screen.getByRole("link", { name: "Schedule" })).toBeInTheDocument();
    expect(screen.queryByText("Work")).not.toBeInTheDocument();
  });

  it("has a skip link, main landmark and named navigation", async () => {
    const { container } = render(<Shell />);
    expect(screen.getByRole("link", { name: "Skip to content" })).toHaveAttribute(
      "href",
      "#tf-main",
    );
    expect(screen.getByRole("navigation", { name: "Main" })).toBeInTheDocument();
    expect(screen.getByRole("main")).toBeInTheDocument();
    expect(await axeViolations(container)).toEqual([]);
  });
});

const commands: Command[] = [
  { id: "/", label: "Dashboard" },
  { id: "/customers", label: "Customers", keywords: ["crm", "accounts"] },
  { id: "/estimates", label: "Estimates", keywords: ["quotes", "proposals"] },
];

describe("filterCommands", () => {
  it("matches labels and keywords, case-insensitive", () => {
    expect(filterCommands(commands, "QUOT").map((c) => c.id)).toEqual(["/estimates"]);
    expect(filterCommands(commands, "  ")).toHaveLength(3);
  });
});

describe("CommandPalette", () => {
  it("filters, moves with arrows and selects with Enter", async () => {
    const onSelect = vi.fn();
    const onClose = vi.fn();
    render(<CommandPalette open onClose={onClose} commands={commands} onSelect={onSelect} />);
    const input = screen.getByRole("combobox", { name: "Search commands" });
    await userEvent.type(input, "e");
    // "e" matches Customers (keyword) ... and Estimates; Dashboard has no "e".
    expect(screen.getAllByRole("option").map((o) => o.textContent)).toEqual([
      "Customers",
      "Estimates",
    ]);
    await userEvent.keyboard("{ArrowDown}");
    expect(screen.getByRole("option", { name: "Estimates" })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    expect(input.getAttribute("aria-activedescendant")).toBe(
      screen.getByRole("option", { name: "Estimates" }).id,
    );
    await userEvent.keyboard("{Enter}");
    expect(onSelect).toHaveBeenCalledWith(commands[2]);
    expect(onClose).toHaveBeenCalled();
  });

  it("says when nothing matches", async () => {
    render(<CommandPalette open onClose={() => {}} commands={commands} onSelect={() => {}} />);
    await userEvent.type(screen.getByRole("combobox"), "zzz");
    expect(screen.getByText("No matches")).toBeInTheDocument();
  });
});
