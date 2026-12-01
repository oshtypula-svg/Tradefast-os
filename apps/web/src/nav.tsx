import {
  Bot,
  Boxes,
  Briefcase,
  CalendarDays,
  Calculator,
  ClipboardList,
  FileText,
  HardHat,
  LayoutDashboard,
  Megaphone,
  Receipt,
  Repeat,
  Settings,
  ShoppingCart,
  Sparkles,
  Truck,
  Users,
  UsersRound,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import type { SectionKey } from "@tradefast/permissions";
import type { ReactNode } from "react";

export interface Section {
  /** Which area this is, for the shared permission and mode rules. */
  key: SectionKey;
  href: string;
  label: string;
  icon: ReactNode;
  /** Roadmap phase that builds this area (docs/ROADMAP.md). */
  phase: number;
  /** True once the area has its own page (no placeholder). */
  ready?: boolean;
  keywords?: string[];
}

export interface SectionGroup {
  label?: string;
  sections: Section[];
}

const i = (Icon: LucideIcon) => <Icon size={18} strokeWidth={2} />;

/** Every department in the master spec has a place in the navigation. */
export const navGroups: SectionGroup[] = [
  {
    sections: [
      { key: "dashboard", href: "/", label: "Dashboard", icon: i(LayoutDashboard), phase: 1 },
      {
        key: "ai_manager",
        href: "/ai-manager",
        label: "AI manager",
        icon: i(Sparkles),
        phase: 17,
        keywords: ["briefing", "reports"],
      },
    ],
  },
  {
    label: "Work",
    sections: [
      {
        key: "schedule",
        href: "/schedule",
        label: "Schedule",
        icon: i(CalendarDays),
        phase: 6,
        keywords: ["calendar"],
      },
      {
        key: "dispatch",
        href: "/dispatch",
        label: "Dispatch",
        icon: i(Truck),
        phase: 6,
        keywords: ["map", "board"],
      },
      {
        key: "jobs",
        href: "/jobs",
        label: "Jobs",
        icon: i(ClipboardList),
        phase: 7,
        keywords: ["work orders", "service"],
      },
      {
        key: "projects",
        href: "/projects",
        label: "Projects",
        icon: i(HardHat),
        phase: 10,
        keywords: ["construction", "remodel"],
      },
    ],
  },
  {
    label: "Sales",
    sections: [
      {
        key: "customers",
        href: "/customers",
        label: "Customers",
        icon: i(Users),
        phase: 4,
        keywords: ["crm", "accounts", "leads"],
      },
      {
        key: "estimates",
        href: "/estimates",
        label: "Estimates",
        icon: i(FileText),
        phase: 5,
        keywords: ["quotes", "proposals", "pricebook"],
      },
      {
        key: "invoices",
        href: "/invoices",
        label: "Invoices",
        icon: i(Receipt),
        phase: 8,
        keywords: ["payments", "billing"],
      },
      {
        key: "memberships",
        href: "/memberships",
        label: "Memberships",
        icon: i(Repeat),
        phase: 12,
        keywords: ["service plans"],
      },
    ],
  },
  {
    label: "Operations",
    sections: [
      {
        key: "inventory",
        href: "/inventory",
        label: "Inventory",
        icon: i(Boxes),
        phase: 11,
        keywords: ["stock", "truck stock"],
      },
      {
        key: "purchasing",
        href: "/purchasing",
        label: "Purchasing",
        icon: i(ShoppingCart),
        phase: 11,
        keywords: ["purchase orders", "suppliers"],
      },
      {
        key: "team",
        href: "/team",
        label: "Team",
        icon: i(UsersRound),
        // People and invites arrive in Phase 03; time and payroll in Phase 09.
        phase: 9,
        ready: true,
        keywords: ["employees", "time", "payroll"],
      },
    ],
  },
  {
    label: "Business",
    sections: [
      {
        key: "financials",
        href: "/financials",
        label: "Financials",
        icon: i(Wallet),
        phase: 13,
        keywords: ["profit", "cash", "reports"],
      },
      {
        key: "job_costing",
        href: "/job-costing",
        label: "Job costing",
        icon: i(Briefcase),
        phase: 10,
        keywords: ["margin", "costs"],
      },
      {
        key: "marketing",
        href: "/marketing",
        label: "Marketing",
        icon: i(Megaphone),
        phase: 16,
        keywords: ["seo", "reviews", "social"],
      },
      {
        key: "engineering",
        href: "/engineering",
        label: "Engineering",
        icon: i(Calculator),
        phase: 15,
        keywords: ["load calc", "duct", "calculators"],
      },
      {
        key: "assistant",
        href: "/assistant",
        label: "HVAC assistant",
        icon: i(Bot),
        phase: 14,
        keywords: ["ai", "diagnostics", "manuals"],
      },
    ],
  },
  {
    sections: [
      {
        key: "settings",
        href: "/settings",
        label: "Settings",
        icon: i(Settings),
        phase: 3,
        ready: true,
        keywords: ["company", "roles", "theme", "interface mode", "simple", "advanced"],
      },
    ],
  },
];

export const allSections = navGroups.flatMap((g) => g.sections);

export const phaseNames: Record<number, string> = {
  1: "Brand and design system",
  3: "Permissions, onboarding and workspaces",
  4: "CRM and equipment",
  5: "Estimates, proposals and pricebook",
  6: "Scheduling and dispatch",
  7: "Jobs and field operations",
  8: "Invoices and payments",
  9: "Employees and time tracking",
  10: "Job costing and construction",
  11: "Inventory and purchasing",
  12: "Customer portal and memberships",
  13: "Financial management",
  14: "HVAC technical AI",
  15: "HVAC engineering",
  16: "Marketing and SEO",
  17: "AI manager and automation",
};
