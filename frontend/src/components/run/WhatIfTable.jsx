import { durationNumber, formatDuration, num, pct } from "../../lib/format.js";
import Button from "../ui/Button.jsx";
import { DataTable } from "../ui/DataTable.jsx";
import Tag from "../ui/Tag.jsx";

// The figures of a WHATIF_TABLE recommendation (data.rows in run_result.schema.json): the current settings, then each
// tested change, one at a time. The backend marks the best row. Working time is in minutes, as in the form.
// onRun(row): starts a run with that row's change; without it (the PDF report) there are no buttons.
const units = (count) => `${num(count)} ${count === 1 ? "unit" : "units"}`;
const CHANGED = {
  now: (row) => `Now: ${formatDuration(row.working_time, "min")}, ${units(row.production)}`,
  working_time: (row) => `Working time ${formatDuration(row.working_time, "min")}`,
  production: (row) => `Production ${units(row.production)}`,
};

export default function WhatIfTable({ rows, unit, onRun, running, disabled }) {
  const short = unit === "s" ? "s" : "min";
  // \u00ad: a hyphen only where the column is too narrow for the word (the PDF report).
  const columns = [
    { label: "Per day", className: "w-[42%]" },
    ...[`Cycle, ${short}`, "Oper\u00adators", "Effi\u00adciency", "Balance delay", `Idle, ${short}`].map((label) => ({ label, className: "!text-right" })),
    ...(onRun ? [{ label: <span className="sr-only">Run</span> }] : []),
  ];
  return (
    <div className="mt-3 [&>table]:!table-auto [&_td]:!text-right [&_td]:!text-[13px] [&_th]:!pr-2.5 [&_td]:!pr-2.5 [&_th]:!text-[13px] [&_th]:!leading-[18px]">
      <DataTable columns={columns} data-testid="what-if-table">
        {rows.map((row) => {
          const now = row.changed === "now";
          const label = CHANGED[row.changed]?.(row) ?? row.changed;
          return (
            <tr
              key={`${row.changed}-${row.working_time}-${row.production}`}
              data-row={row.changed}
              data-best={row.best || undefined}
              className={`${now ? "bg-floor" : ""} ${row.best ? "[&>*]:!font-bold" : ""}`}
            >
              <th scope="row" className="font-medium">
                <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  {label}
                  {row.best && <Tag>Best</Tag>}
                </span>
                {onRun && row.best && !now && (
                  <Button className="my-1.5 !min-h-[36px] !px-3 !py-1.5 !text-[13px]" disabled={disabled} onClick={() => onRun(row)}>
                    {running === row ? "Starting..." : "Run with this change"}
                  </Button>
                )}
              </th>
              <td>{durationNumber(row.cycle_time, unit)}</td>
              <td>{row.operators}</td>
              <td>{pct(row.efficiency)}</td>
              <td>{pct(row.balance_delay)}</td>
              <td>{durationNumber(row.total_idle_time, unit)}</td>
              {onRun && (
                <td>
                  {!now && !row.best && (
                    <Button variant="quiet" className="!text-[13px]" aria-label={`Run with ${label}`} disabled={disabled} onClick={() => onRun(row)}>
                      {running === row ? "..." : "Run"}
                    </Button>
                  )}
                </td>
              )}
            </tr>
          );
        })}
      </DataTable>
    </div>
  );
}
