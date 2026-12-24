// The state icons of docs/design-v2/screens/06-states and 01-result-small. Decoration: the words next to them say the same.
function Icon({ size = 26, children }) {
  return (
    <svg aria-hidden="true" width={size} height={size} viewBox="0 0 26 26" fill="none" strokeLinecap="round" strokeLinejoin="round" className="flex-none">
      {children}
    </svg>
  );
}

export const InfoIcon = ({ size }) => (
  <Icon size={size}>
    <circle cx="13" cy="13" r="11.8" stroke="var(--ink)" strokeWidth="2.4" />
    <path d="M13 12v7M13 7.6v.2" stroke="var(--ink)" strokeWidth="2.8" />
  </Icon>
);

export const AlertIcon = ({ size }) => (
  <Icon size={size}>
    <circle cx="13" cy="13" r="11.8" stroke="var(--red)" strokeWidth="2.4" />
    <path d="M13 7v7.5M13 18.4v.2" stroke="var(--red)" strokeWidth="2.8" />
  </Icon>
);

export const CheckIcon = ({ size }) => (
  <Icon size={size}>
    <circle cx="13" cy="13" r="11.8" fill="var(--ink)" />
    <path d="M7.5 13.5l3.8 3.8 7.4-8" stroke="var(--paper)" strokeWidth="2.6" />
  </Icon>
);
