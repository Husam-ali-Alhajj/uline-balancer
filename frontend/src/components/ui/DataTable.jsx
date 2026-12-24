import { onActivateKey } from "../../lib/selection.js";

// A table on the paper: a thick line under the names, thin lines between rows (.ui-table in src/index.css).
// columns: [{ label, className }]. The rows are the children; SelectableRow is a row that can be selected.
export function DataTable({ columns, children, ...rest }) {
  return (
    <table className="ui-table" {...rest}>
      <thead>
        <tr>
          {columns.map(({ label, className }) => (
            <th key={label} scope="col" className={className}>
              {label}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>{children}</tbody>
    </table>
  );
}

export function SelectableRow({ selected, onSelect, children, ...rest }) {
  return (
    <tr tabIndex={0} aria-current={selected ? "true" : undefined} onClick={onSelect} onKeyDown={onActivateKey(onSelect)} {...rest}>
      {children}
    </tr>
  );
}
