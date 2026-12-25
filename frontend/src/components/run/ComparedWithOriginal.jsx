import { useMemo } from "react";
import { useRunDetail } from "../../hooks/useRunDetail.js";
import { isMissingRun } from "../../lib/messages.js";
import { originChange, originRows } from "../../lib/recommendationRun.js";
import { toRunModel } from "../../lib/runModel.js";
import Button from "../ui/Button.jsx";
import { DataTable } from "../ui/DataTable.jsx";
import Message from "../ui/Message.jsx";
import { Section } from "../ui/Section.jsx";
import Tag from "../ui/Tag.jsx";

// A run started from a recommendation, next to the run it came from. origin: { runId, code } (lib/recommendationRun.js).
const COLUMNS = [
  { label: "", className: "w-[34%]" },
  { label: "Original" },
  { label: "This run" },
  { label: "Change", className: "w-[17%]" },
];

export default function ComparedWithOriginal({ origin, run, model, unit }) {
  const { data: original, isPending, error } = useRunDetail(origin.runId);
  const before = useMemo(() => (original?.status === "succeeded" ? toRunModel(original) : null), [original]);
  if (isPending) return null;
  if (!before) {
    return (
      <Message className="w-fit" data-testid="origin-missing">
        {isMissingRun(error)
          ? "The original run can't be compared: it may have been deleted, or it belongs to another account."
          : "The original run can't be loaded, so there is no comparison."}
      </Message>
    );
  }
  const rows = originRows([{ model: before, input: original.input }, { model, input: run.input }], unit);
  const advice = before.recommendations.find((r) => r.code === origin.code);
  const change = originChange(original.input, run.input, origin.code === "SPLIT_TASK" ? advice?.data : null);
  return (
    <div className="max-w-[760px] rounded-box border-[1.5px] border-ink bg-card px-[22px] py-[18px]">
      <Section
        title="Compared with the original run"
        aside={<Button variant="quiet" to={`/runs/${origin.runId}`} className="!text-[14px]">Open the original</Button>}
        data-testid="compared-with-original"
      >
        {change && <p className="-mt-2 mb-3 text-[18px] leading-[26px]">{change}</p>}
        <DataTable columns={COLUMNS}>
          {rows.map((r) => (
            <tr key={r.label} data-metric={r.label} data-better={r.better ?? undefined}>
              <th scope="row" className="font-semibold">{r.label}</th>
              {["a", "b"].map((side) => (
                <td key={side} className={r.better === side ? "!font-bold" : ""}>
                  <span className="flex flex-wrap items-center gap-x-2.5">
                    {r[side]}
                    {r.better === side && <Tag>Better</Tag>}
                  </span>
                </td>
              ))}
              <td className="whitespace-nowrap">{r.change || "same"}</td>
            </tr>
          ))}
        </DataTable>
      </Section>
    </div>
  );
}
