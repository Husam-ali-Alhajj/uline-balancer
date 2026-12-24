import { Link } from "react-router-dom";

// The one button (docs/design-v2/DESIGN.md, "Parts"): one primary per area, the rest secondary; at least 44 px high.
// quiet: an underlined text button. danger: deleting only. With "to" (a page) or "href" (a file) it is a link that looks the same.
const BOX = "min-h-[44px] rounded-control border-[1.5px] px-5 py-2.5";
const VARIANTS = {
  primary: `${BOX} border-ink bg-ink text-paper`,
  secondary: `${BOX} border-ink bg-card text-ink`,
  danger: `${BOX} border-pencil bg-card text-pencil`,
  quiet: "rounded underline decoration-1 underline-offset-4",
};

export default function Button({ variant = "secondary", to, href, className = "", ...rest }) {
  const classes = `btn inline-flex items-center justify-center gap-2 font-mono text-[15px] font-semibold leading-5 disabled:opacity-50 ${VARIANTS[variant]} ${className}`;
  if (href) return <a href={href} className={classes} {...rest} />;
  return to ? <Link to={to} className={classes} {...rest} /> : <button type="button" className={classes} {...rest} />;
}
