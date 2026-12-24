import { useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import { buildRunRequest } from "../../lib/buildRunRequest.js";
import { formatDuration } from "../../lib/format.js";
import { R, buildWorkOrder, shortName } from "../../lib/workOrder.js";
import Button from "../ui/Button.jsx";
import Grow from "../ui/Grow.jsx";
import { Section } from "../ui/Section.jsx";

const SHOWN_UP_TO = 20; // more tasks than this: behind a button

// "Order of work": which task waits for which, drawn from the form as it is typed (docs/design-v2/screens/04-balance).
export default function OrderOfWork({ form }) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const many = form.tasks.length > SHOWN_UP_TO;
  const shown = !many || open;
  return (
    <Section
      title="Order of work"
      rule
      className="mt-6"
      data-testid="order-of-work"
      aside={
        many && (
          <Button aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)}>
            {open ? "Hide order of work" : "Show order of work"}
          </Button>
        )
      }
    >
      <div id={id}>{shown && (many ? <Grow origin="100% 0"><Drawing form={form} /></Grow> : <Drawing form={form} />)}</div>
    </Section>
  );
}

function Drawing({ form }) {
  const box = useRef(null);
  const [width, setWidth] = useState(0);
  useLayoutEffect(() => {
    const measure = () => setWidth(box.current.clientWidth);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(box.current);
    return () => observer.disconnect();
  }, []);

  const order = useMemo(() => (width ? buildWorkOrder(buildRunRequest(form).tasks, width) : null), [form, width]);
  const scrolls = order && order.width > width;

  return (
    <div
      ref={box}
      className="overflow-x-auto"
      {...(scrolls && { tabIndex: 0, role: "region", "aria-label": "Order of work, scrolls sideways" })}
    >
      {order?.nodes.length === 0 && (
        <p className="text-[18.5px] italic leading-[27px] text-ink-muted">Name a task to see it here.</p>
      )}
      {order?.nodes.length > 0 && (
        <svg role="img" aria-label={describe(order)} width={order.width} height={order.height} className="block">
          {order.edges.map((edge) => (
            <g key={edge.key + (edge.loop ? "-loop" : "")} data-edge={`${edge.from}-${edge.to}`} className={edge.loop ? "fill-pencil stroke-pencil" : "fill-ink stroke-ink"}>
              <path d={edge.line} fill="none" strokeWidth="1.8" strokeDasharray={edge.loop ? "6 5" : undefined} />
              <polygon points={edge.head} stroke="none" />
            </g>
          ))}
          {order.nodes.map((node) => (
            <g key={node.key} data-node={node.name}>
              <title>{node.name}</title>
              <rect x={node.x - node.half} y={node.y - R} width={node.half * 2} height={R * 2} rx={R} className="fill-card stroke-ink" strokeWidth="2" />
              <text x={node.x} y={node.y + (node.name.length <= 2 ? 8 : 6)} textAnchor="middle" className={`fill-ink font-serif font-semibold ${node.name.length <= 2 ? "text-[23px]" : "text-[18px]"}`}>
                {shortName(node.name)}
              </text>
              <text x={node.x} y={node.y + 46} textAnchor="middle" className="fill-ink-muted stroke-paper font-mono text-[13px] font-medium" strokeWidth="5" strokeLinejoin="round" paintOrder="stroke">
                {formatDuration(node.time, form.time_unit)}
              </text>
            </g>
          ))}
        </svg>
      )}
    </div>
  );
}

// "Order of work: A; B after A; D after B, C", for screen readers.
function describe({ nodes, edges }) {
  const parts = nodes.map(({ name }) => {
    const before = edges.filter((e) => e.to === name).map((e) => e.from);
    return before.length ? `${name} after ${before.join(", ")}` : name;
  });
  return `Order of work: ${parts.join("; ")}`;
}
