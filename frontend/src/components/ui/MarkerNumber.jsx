// The yellow marker. Only the efficiency number has it, once on a page.
export default function MarkerNumber({ children }) {
  return (
    <span className="relative inline-block whitespace-nowrap text-[62px] font-medium leading-[60px] tracking-[-0.02em]">
      <svg
        aria-hidden="true"
        data-build="marker"
        height="46"
        viewBox="0 0 190 46"
        preserveAspectRatio="none"
        className="absolute -left-[9px] bottom-1.5 w-[calc(100%+18px)] origin-left fill-marker"
      >
        <path d="M3 7C60 2 120 5 186 3L189 38C130 42 60 38 5 42Z" />
      </svg>
      <span className="relative">{children}</span>
    </span>
  );
}
