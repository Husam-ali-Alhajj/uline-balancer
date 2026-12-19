import WarningIcon from "./WarningIcon.jsx";

// The messages for one input, under it (icon + text, so the state is not shown by colour alone).
// tone "warn": a warning that does not block anything (amber instead of red).
export default function FieldErrors({ messages, tone = "bad" }) {
  if (!messages?.length) return null;
  return (
    <ul className="mt-[5px] space-y-0.5">
      {messages.map((message, k) => (
        <li key={k} className={`flex items-start gap-1.5 text-[12.5px] leading-[1.4] ${tone === "warn" ? "text-warn-text" : "text-bad-text"}`}>
          <WarningIcon />
          <span>{message}</span>
        </li>
      ))}
    </ul>
  );
}
