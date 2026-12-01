"use client";

import { formatPercent } from "@tradefast/ui";
import {
  Badge,
  Button,
  Card,
  DataTable,
  Money,
  PageHeader,
  Panel,
  Quantity,
  TextField,
} from "@tradefast/ui/web";
import { useState } from "react";
import { estimate } from "../../../../sample/data";

type Option = (typeof estimate.options)[number];
type Item = Option["items"][number];

/*
 * Display-only arithmetic for the static design. Real estimate math (tax
 * rules, rounding, discounts, labor burden) is built and tested in
 * packages/calculations in Phase 05.
 */
const lineTotal = (i: Item) => i.qty * i.priceCents;
const lineCost = (i: Item) => i.qty * i.costCents;
const sum = (items: Item[], f: (i: Item) => number) => items.reduce((s, i) => s + f(i), 0);

export function EstimateBuilder() {
  const recommended = estimate.options.findIndex((o) => "recommended" in o && o.recommended);
  const [selected, setSelected] = useState(recommended >= 0 ? recommended : 0);
  const option = estimate.options[selected]!;
  const subtotal = sum(option.items, lineTotal);
  const cost = sum(option.items, lineCost);
  const tax = Math.round(subtotal * estimate.taxRate);
  const total = subtotal + tax;
  const deposit = Math.round(total * estimate.depositRate);
  const profit = subtotal - cost;

  return (
    <>
      <PageHeader
        eyebrow={
          <span className="design-note">
            Estimates / {estimate.number} <Badge>Draft</Badge>{" "}
            <Badge tone="info">Design preview, sample data</Badge>
          </span>
        }
        title={`${estimate.customer}: heat pump replacement`}
        description="Good, better and best options. The customer picks one when they approve."
        actions={
          <>
            <Button variant="secondary">Preview as customer</Button>
            <Button variant="secondary">Save draft</Button>
          </>
        }
      />

      <div className="est-grid">
        <div style={{ display: "grid", gap: 16, minWidth: 0 }}>
          <Card>
            <dl className="est-meta" style={{ margin: 0 }}>
              <div>
                <dt>Customer</dt>
                <dd>
                  {estimate.customer} ({estimate.contact})
                </dd>
              </div>
              <div>
                <dt>Service location</dt>
                <dd>{estimate.location}</dd>
              </div>
              <div>
                <dt>Job type</dt>
                <dd>
                  <Badge tone="success">Install</Badge>
                </dd>
              </div>
              <div>
                <dt>Equipment</dt>
                <dd>{estimate.equipment}</dd>
              </div>
            </dl>
          </Card>

          <div className="est-options" role="group" aria-label="Options">
            {estimate.options.map((o, i) => (
              <button
                key={o.tier}
                type="button"
                className="est-option"
                aria-pressed={i === selected}
                onClick={() => setSelected(i)}
              >
                <span className="est-option__tier">
                  {o.tier}
                  {"recommended" in o && o.recommended ? (
                    <Badge tone="success">Recommended</Badge>
                  ) : null}
                </span>
                <span className="est-option__name">{o.name}</span>
                <span className="est-option__price tf-numeric">
                  <Money cents={sum(o.items, lineTotal)} />
                </span>
                <span className="est-option__name">{o.warranty}</span>
              </button>
            ))}
          </div>

          <Panel
            title={`${option.tier}: line items`}
            flush
            actions={
              <Button size="sm" variant="secondary">
                Add item
              </Button>
            }
          >
            <DataTable
              caption={`${option.tier} option line items`}
              rows={option.items}
              rowKey={(r) => r.name}
              columns={[
                { key: "name", header: "Item", cell: (r) => r.name },
                {
                  key: "qty",
                  header: "Qty",
                  align: "end",
                  cell: (r) => (
                    <Quantity value={r.qty} {...("unit" in r && r.unit ? { unit: r.unit } : {})} />
                  ),
                },
                {
                  key: "price",
                  header: "Unit price",
                  align: "end",
                  cell: (r) => <Money cents={r.priceCents} />,
                },
                {
                  key: "total",
                  header: "Line total",
                  align: "end",
                  cell: (r) => <Money cents={lineTotal(r)} />,
                },
              ]}
            />
          </Panel>

          <Card>
            <TextField
              label="Note to customer"
              defaultValue="Includes removal and disposal of the old equipment, permit, and startup with a written commissioning report."
            />
          </Card>
        </div>

        <aside className="est-summary" aria-label="Estimate summary">
          <Card>
            <h2 style={{ margin: "0 0 12px", fontSize: "var(--tf-font-size-lg)" }}>
              {option.tier} option
            </h2>
            <dl>
              <div>
                <dt>Subtotal</dt>
                <dd>
                  <Money cents={subtotal} />
                </dd>
              </div>
              <div>
                <dt>Tax ({formatPercent(estimate.taxRate, "en-US", 2)}, sample rate)</dt>
                <dd>
                  <Money cents={tax} />
                </dd>
              </div>
              <div className="est-summary__total">
                <dt>Total</dt>
                <dd>
                  <Money cents={total} />
                </dd>
              </div>
              <div>
                <dt>Deposit due ({formatPercent(estimate.depositRate, "en-US", 0)})</dt>
                <dd>
                  <Money cents={deposit} />
                </dd>
              </div>
            </dl>

            <div className="est-internal">
              <p className="est-internal__title">Internal only, never shown to the customer</p>
              <dl>
                <div>
                  <dt>Direct cost</dt>
                  <dd>
                    <Money cents={cost} />
                  </dd>
                </div>
                <div>
                  <dt>Gross profit</dt>
                  <dd>
                    <Money cents={profit} />
                  </dd>
                </div>
                <div>
                  <dt>Gross margin</dt>
                  <dd>{formatPercent(profit / subtotal)}</dd>
                </div>
                <div>
                  <dt>Markup on cost</dt>
                  <dd>{formatPercent(profit / cost)}</dd>
                </div>
              </dl>
            </div>

            <div className="est-actions">
              <Button size="lg" fullWidth>
                Send to customer
              </Button>
              <Button variant="secondary" fullWidth>
                Add financing option
              </Button>
            </div>
          </Card>
        </aside>
      </div>
    </>
  );
}
