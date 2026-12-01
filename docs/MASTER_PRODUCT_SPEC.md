# Master product specification
Build a premium HVAC business operating system from scratch for iOS, Android and browsers, initially independent contractors and growing teams, scalable to larger organizations. Working name TradeFast OS; future plumbing/electrical extensibility, HVAC first. One account, multiple company memberships, one connected backend. All four categories supported from first usable release: residential service (request/diagnose/repair/payment), installation (survey/load/proposal/deposit/install/commission/warranty), new construction/remodel (plans/design/bid/rough-in/inspection/trim/final), commercial (account/multiple sites/assets/PO/service/commission/invoice). Owner, office, field and customer workspaces. Roles: owner, GM, office manager, dispatcher, salesperson, PM, tech, installer, apprentice, accountant, subcontractor, customer and platform admin. Custom action/record/location/financial permissions. Simple/Professional/Advanced interface modes independent of subscription. Global search, quick create, scanner, signatures, photos, voice, internal messaging, notifications, custom fields, history and exports.

## Department requirements
### CRM
Accounts for residential customers, builders, GCs, landlords, property managers and commercial customers; multiple contacts, billing addresses, service locations, equipment, communication history, lead source and pipeline, custom fields, documents, notes, imports and exports. Lead to appointment to estimate to job to invoice to retention; flexible transitions.

### ESTIMATES
Quick, detailed, project and good/better/best proposals; pricebook with SKU, supplier, cost, sell price, labor, warranty, tax, photos, CSV import; templates, revisions, discounts, internal costs, deposits, financing links, signatures, secure customer links, change orders. Calculate markup and gross margin separately; labor burden, overhead and warranty reserves. AI voice drafts only from verified prices; approval before sending.

### INVOICES
Standard, deposit, progress, final, recurring, time-and-material, retainage and credit memo documents. Partial payments, cash/check/external payments, cards/ACH through connected merchant, future Tap to Pay and financing. Signed webhooks, idempotency, reconciliation, refunds and voids with authorization. PDF, statements, reminders, AR aging and disputes.

### SCHEDULING
Day/week/month, dispatch board, map, project timeline, unassigned jobs and maintenance calendars. Drag/drop, crews, multi-day visits, conflicts, skills, travel and availability. AI dispatcher recommends assignments; authorized automation only. Consent-based customer notifications and arrival updates.

### JOBS
Universal job record with customer, location, equipment, team, appointments, parent project, financials, materials, documents, photos, checklists, time, messages and history. Separate work and payment statuses. Field workflow en route/arrived/in progress/waiting/completed. Commissioning readings, manufacturer-specific checklists, signatures, approvals, photo tags and OCR, offline capture. Vehicle assignments, mileage, maintenance and truck stock; optional GPS only during authorized work with transparency.

### EMPLOYEES
Invitations, custom roles, individual permissions, skills, certifications, time by day/job/travel/break, correction approval and audit, overtime and payroll export, labor burden, employee/subcontractor distinction. Revoke access on termination; preserve history. No full payroll engine initially.

### CONSTRUCTION
Building/floor/apartment/system/phase hierarchy; rollup costs, equipment, photos and inspections. Gantt dependencies, deliveries, delays, RFIs, submittals, permits, daily reports, safety, contracts, COI, lien waivers, punch lists, warranties, closeout. Plan revisions, rough-in/inspection/equipment/trim/final workflow. Change orders with price/cost/schedule/approval, progress billing by milestone/percentage/quantity, schedule of values and retainage.

### JOB_COSTING
Baseline estimated versus actual material/labor/subcontractor/other direct costs; receipts OCR, POs, inventory consumption, time and supplier invoices with duplicate prevention. Distinguish contract, invoiced, collected, committed, actual, paid, projected profit, gross/net and distributable cash. Partnership allocations fixed or percentage, contributions/reimbursements, distributions per payment and reconciliation; limited authorized cross-company sharing. AI alerts for overruns and cash shortages; deterministic math.

### INVENTORY
Optional inventory; warehouse/truck/jobsite locations, barcode/QR labels, SKU, specs, compatibility, costs and permissions, stock counts, reservations, consumption, transfers, returns, damage and adjustments. Truck templates and replenishment. Transfers are not expenses; avoid double counting. Tool assignment, serial, calibration and maintenance. Refrigerant cylinder type/weight/use/recovery/leak records; validate regulatory requirements.

### PURCHASING
Supplier profiles, catalogs, terms, credit, warranty, returns and delivery. Request/stock check/approval/PO/partial receiving/invoice match/allocation/payment/reconcile. Backorders, returns, spend limits, price history and margin warnings. Estimate BOM to draft PO with human verification. Manual CSV/OCR first; authorized supplier integrations later; verified equivalent equipment comparisons.

### FINANCIALS
Operational finance, not formal accounting replacement initially. Revenue, direct costs, gross profit, overhead, operating profit, AR/AP, cash and debt; date/department/project/customer filters. P&L exports, cash/accrual only with sufficient data. Break-even, true labor cost, billable utilization, pricing, budgets, growth and debt simulators, 8-week cash forecast with scenarios, reserves, payroll, taxes, collections and retainage. Bank CSV then authorized provider; categorization, receipt matching, reconciliation, duplicate prevention. QuickBooks controlled sync, mapping and IDs. KPIs: margins, revenue per employee/truck, ticket, conversion, CAC, DSO, runway, inventory turnover, debt coverage, recurring revenue and callbacks. Period locks, approvals, accountant access; AI never moves funds.

### HVAC_AI
Provider-independent AI gateway, chat/camera/voice/documents, equipment label OCR with confirmation, model-specific manuals, error codes, wiring diagrams, measurements and guided diagnostics. Ask follow-up questions; cite authorized manufacturer documents and revisions; uncertainty explicit; never bypass safety devices. Equipment history and commissioning comparisons. Training lessons/exams/internal certificates, not accredited. Global authorized knowledge, private company knowledge and restricted job context. No unauthorized training or scraping.

### ENGINEERING
Deterministic offline calculators: load, duct, airflow, static, psychrometrics, ventilation, gas pipe, refrigerant, electrical, takeoff and energy. Residential room/zone/building loads using climate, envelope, infiltration, occupants, gains, ventilation and ducts; report inputs and assumptions. Equipment selection by actual design capacity, sensible/latent, compatibility and altitude. Duct geometry, fittings, equivalent length, friction, supply/return/registers and balancing. Commercial load/ventilation later. Blueprint PDF scale calibration, AI-assisted takeoff/BOM/estimate with human verification. Validate methods and obtain licenses before Manual J/S/D or compliance claims. Connected instruments later.

### MARKETING
CRM attribution from lead to booked revenue/profit; content calendar, AI captions/scripts from approved photos, branding, approvals, publishing and analytics. Google Business Profile, Facebook, Instagram, TikTok, YouTube, LinkedIn subject to API approval. WordPress, Search Console, analytics, SEO audits, service/location pages, blog drafts, forms to CRM, conversion tracking; hosted websites later. Honest review requests, draft replies, no gating/fake reviews. Ads/LSA/Meta/TikTok with explicit budgets. Follow-ups for leads, missed calls, estimates, invoices, maintenance and aging equipment; consent, opt-out, quiet hours. AI receptionist later: calls/SMS/chat, verification, booking, emergency escalation, human transfer, recording consent, multilingual.

### MEMBERSHIPS
Configurable service plans, benefits, recurring billing, renewals, scheduling, cancellation, profitability and reminders. Illustrative annual tiers $149/$249/$399; contractor controls pricing.

### CUSTOMER_PORTAL
Contractor-branded responsive portal, secure links without app download, estimates/approval/signatures, invoices/payment, appointments, equipment history, memberships, booking and contact. Restrict access to authorized customer records.

### AI_MANAGER
Central business manager with sales, finance, dispatch, marketing, project, purchasing, technical and office assistants. Daily briefing, weekly/monthly/quarterly/annual reports. Read/recommend/draft for approval/explicitly authorized execution. Per-action off/approval/automatic settings, limits, logs, retries and idempotency. No unauthorized spending, financial transfers or permissions changes.

### PLATFORM_ADMIN
Company/subscription management, usage, feature flags, support, security and health monitoring, backups, churn, conversion, MRR/ARR, CAC and costs. Limited authorized audited support access, no unrestricted customer browsing. Entitlements independent of UI mode.

## Release strategy
First usable MVP: three platforms, company accounts, permissions, all four categories, CRM/equipment, estimates/invoices/PDF/signatures, scheduling/jobs/photos, time, basic job costing/construction/financials, calculators/basic AI, offline sync and light/dark. Advanced inventory, marketing, validated engineering, receptionist and forecasting follow. Phase order may require basic AI/calculator slices earlier; record dependencies rather than silently omitting MVP requirements. Internal test with synthetic Green VRM workflows, then real records after security approval. Full scope remains in backlog. See architecture, design, security, offline, AI, subscriptions, testing and roadmap documents.
