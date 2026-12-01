/**
 * Fictional sample data for the Phase 01 static screen designs.
 * Names, addresses, equipment and amounts are invented. Nothing here is a
 * real customer, price or manufacturer specification.
 */

export type JobCategory = "Service" | "Install" | "Construction" | "Commercial";

export const kpis = [
  {
    label: "Revenue this month",
    cents: 18_642_000,
    change: "+12% vs last month",
    tone: "success" as const,
  },
  { label: "Gross margin", percent: 0.468, change: "Target 45%", tone: "success" as const },
  {
    label: "Unpaid invoices",
    cents: 4_215_500,
    change: "$9,860 over 30 days",
    tone: "warning" as const,
  },
  { label: "Jobs today", count: 14, change: "3 unassigned", tone: "warning" as const },
];

export const todaysJobs: {
  time: string;
  title: string;
  customer: string;
  tech: string;
  category: JobCategory;
  status: { label: string; tone: "neutral" | "info" | "success" | "warning" | "danger" };
}[] = [
  {
    time: "8:00",
    title: "No cooling, upstairs unit",
    customer: "Dana Whitfield",
    tech: "Avery Brooks",
    category: "Service",
    status: { label: "In progress", tone: "info" },
  },
  {
    time: "8:30",
    title: "Heat pump changeout",
    customer: "Lopez residence",
    tech: "Sam Patel",
    category: "Install",
    status: { label: "En route", tone: "info" },
  },
  {
    time: "9:00",
    title: "Units 4B to 4F rough-in",
    customer: "Harbor Lofts",
    tech: "Crew 2",
    category: "Construction",
    status: { label: "Scheduled", tone: "neutral" },
  },
  {
    time: "10:30",
    title: "Rooftop unit PM, 6 units",
    customer: "Northgate Plaza",
    tech: "Jordan Ellis",
    category: "Commercial",
    status: { label: "Waiting on parts", tone: "warning" },
  },
  {
    time: "1:00",
    title: "Furnace tune-up",
    customer: "M. Okafor",
    tech: "Unassigned",
    category: "Service",
    status: { label: "Needs tech", tone: "danger" },
  },
];

export const openEstimates = [
  {
    id: "E-1043",
    customer: "Oak Street Builders",
    category: "Construction" as JobCategory,
    sent: "Nov 24",
    status: "Viewed",
    cents: 12_500_000,
  },
  {
    id: "E-1042",
    customer: "Rivera Property Mgmt",
    category: "Commercial" as JobCategory,
    sent: "Nov 22",
    status: "Sent",
    cents: 4_820_000,
  },
  {
    id: "E-1047",
    customer: "Lopez residence",
    category: "Install" as JobCategory,
    sent: "Nov 28",
    status: "Approved",
    cents: 1_389_500,
  },
  {
    id: "E-1048",
    customer: "Dana Whitfield",
    category: "Service" as JobCategory,
    sent: "Today",
    status: "Draft",
    cents: 89_500,
  },
];

export const arAging = [
  { label: "Current", cents: 2_784_000 },
  { label: "1 to 30 days", cents: 445_500 },
  { label: "31 to 60 days", cents: 712_000 },
  { label: "Over 60 days", cents: 274_000 },
];

export const recommendations = [
  {
    title: "Assign the 1:00 furnace tune-up",
    detail:
      "Avery Brooks finishes nearby at 11:30 and has the skill. Draft only: nothing changes until you approve.",
  },
  {
    title: "Follow up on E-1043 ($125,000)",
    detail:
      "Viewed 3 times since Nov 24 with no reply. A follow-up email is drafted for your review.",
  },
  {
    title: "Northgate Plaza job is over its labor budget",
    detail: "41 of 36 estimated hours used. Review before the next visit.",
  },
];

export const estimate = {
  number: "E-1049",
  customer: "Lopez residence",
  contact: "Ana Lopez",
  location: "418 Cedar Ridge Dr",
  equipment: "Existing: 14-year-old split AC and gas furnace (sample)",
  options: [
    {
      tier: "Good",
      name: "Standard efficiency heat pump",
      items: [
        {
          name: "Heat pump outdoor unit, 3 ton (sample model)",
          qty: 1,
          priceCents: 485_000,
          costCents: 298_000,
        },
        { name: "Matching air handler", qty: 1, priceCents: 312_000, costCents: 189_000 },
        {
          name: "Line set, pad, disconnect and whip",
          qty: 1,
          priceCents: 64_000,
          costCents: 31_500,
        },
        { name: "Installation labor", qty: 16, unit: "hr", priceCents: 14_500, costCents: 6_800 },
      ],
      warranty: "10-year parts (registration required), 1-year labor",
    },
    {
      tier: "Better",
      name: "Two-stage heat pump with smart thermostat",
      recommended: true,
      items: [
        {
          name: "Two-stage heat pump, 3 ton (sample model)",
          qty: 1,
          priceCents: 642_000,
          costCents: 401_000,
        },
        { name: "Variable-speed air handler", qty: 1, priceCents: 398_000, costCents: 243_000 },
        { name: "Smart thermostat", qty: 1, priceCents: 38_500, costCents: 19_200 },
        {
          name: "Line set, pad, disconnect and whip",
          qty: 1,
          priceCents: 64_000,
          costCents: 31_500,
        },
        { name: "Installation labor", qty: 18, unit: "hr", priceCents: 14_500, costCents: 6_800 },
      ],
      warranty: "10-year parts, 3-year labor",
    },
    {
      tier: "Best",
      name: "Variable-speed heat pump, zoning and air cleaner",
      items: [
        {
          name: "Variable-speed heat pump, 3 ton (sample model)",
          qty: 1,
          priceCents: 865_000,
          costCents: 548_000,
        },
        { name: "Communicating air handler", qty: 1, priceCents: 446_000, costCents: 276_000 },
        { name: "2-zone damper kit and controls", qty: 1, priceCents: 182_000, costCents: 94_000 },
        { name: "Media air cleaner", qty: 1, priceCents: 69_500, costCents: 32_000 },
        {
          name: "Line set, pad, disconnect and whip",
          qty: 1,
          priceCents: 64_000,
          costCents: 31_500,
        },
        { name: "Installation labor", qty: 24, unit: "hr", priceCents: 14_500, costCents: 6_800 },
      ],
      warranty: "12-year parts, 5-year labor",
    },
  ],
  depositRate: 0.3,
  taxRate: 0.0625,
};
