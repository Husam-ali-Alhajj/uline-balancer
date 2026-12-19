import WarningIcon from "./WarningIcon.jsx";

// The messages for one input, under it (icon + text, so the state is not shown by colour alone).
export default function FieldErrors({ messages }) {
  if (!messages?.length) return null;
  return (
    <ul className="mt-[5px] space-y-0.5">
      {messages.map((message, k) => (
        <li key={k} className="flex items-start gap-1.5 text-[12.5px] leading-[1.4] text-bad-text">
          <WarningIcon />
          <span>{message}</span>
        </li>
      ))}
    </ul>
  );
}
