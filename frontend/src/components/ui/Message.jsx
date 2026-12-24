import { AlertIcon, InfoIcon } from "./Icons.jsx";

// One pattern for every message (docs/design-v2/screens/06-states): icon, what happened, what to do next, buttons.
// tone: "info", "warning" or "error" (an error is announced at once). details: hidden under "Details" (error codes).
// title is optional: a short one-line message has only its text.
export default function Message({ tone = "info", title, children, details, actions, className = "", ...rest }) {
  const Icon = tone === "info" ? InfoIcon : AlertIcon;
  return (
    <div
      role={tone === "error" ? "alert" : "status"}
      className={`flex rounded-box border-[1.5px] border-ink bg-card ${title ? "gap-[18px] px-[26px] py-6" : "gap-3 px-[18px] py-3"} ${className}`}
      {...rest}
    >
      <Icon size={title ? 26 : 22} />
      <div className="min-w-0">
        {title && <p className="text-[23px] font-semibold leading-7">{title}</p>}
        <div className={title ? "mt-[5px] text-[18.5px] leading-[27px] text-ink-muted" : "text-[17px] leading-[23px]"}>{children}</div>
        {details && (
          <details className="mt-2 font-mono text-[13.5px] font-medium leading-5 text-ink-muted">
            <summary className="w-fit cursor-pointer select-none hover:text-ink">Details</summary>
            <div className="mt-1">{details}</div>
          </details>
        )}
        {actions && <div className="mt-4 flex flex-wrap gap-3">{actions}</div>}
      </div>
    </div>
  );
}
