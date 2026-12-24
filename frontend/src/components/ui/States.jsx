import Message from "./Message.jsx";

// Nothing to show yet: what will be here, and the button that fills it ("No runs yet" in 06-states).
export const EmptyState = (props) => <Message tone="info" {...props} />;

// While something loads: a line of text, or grey bars where the content will be.
export function Loading({ children = "Loading..." }) {
  return (
    <p role="status" className="text-[18.5px] italic leading-[27px] text-ink-muted">
      {children}
    </p>
  );
}

export const Skeleton = ({ className = "h-4 w-full" }) => (
  <span aria-hidden="true" className={`ui-skeleton block rounded ${className}`} />
);
