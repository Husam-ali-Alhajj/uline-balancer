import { useEffect, useRef, useState } from "react";
import { ImportProblem, readTasks, readWorkbook } from "../../lib/excelImport.js";
import FieldErrors from "./FieldErrors.jsx";

const TEMPLATE_URL = `${import.meta.env.BASE_URL}uline_template.xlsx`;
const linkButton = "font-medium text-teal underline";
const smallButton = "btn h-7 rounded border px-2.5 text-[13.5px] font-medium";

// The drop zone at the top of the Tasks panel (docs/design/Balance.dc.html).
// Flow: file -> (sheet picker when there are several task sheets) -> (ask before replacing) -> onImport.
// taskCount: tasks with something typed in them now. onImport({ tasks, unit, line, sheet }) changes the form.
// highlight: the visitor came here to import, so the zone is scrolled into view, focused and outlined.
export default function ExcelDropZone({ taskCount, onImport, highlight = false }) {
  const inputRef = useRef(null);
  const chooseRef = useRef(null);
  useEffect(() => {
    if (!highlight) return;
    chooseRef.current?.scrollIntoView({ block: "center" });
    chooseRef.current?.focus({ preventScroll: true });
  }, [highlight]);
  const [dragging, setDragging] = useState(false);
  const [problem, setProblem] = useState(null);
  const [notice, setNotice] = useState(null);
  const [workbook, setWorkbook] = useState(null); // several task sheets: the picker is open
  const [sheetName, setSheetName] = useState("");
  const [pending, setPending] = useState(null); // waits for "Replace the N current tasks?"

  const reset = () => {
    setProblem(null);
    setNotice(null);
    setPending(null);
  };

  const apply = (imported) => {
    onImport(imported);
    setPending(null);
    setWorkbook(null);
    const n = imported.tasks.length;
    setNotice(
      `Imported ${n} ${n === 1 ? "task" : "tasks"} from "${imported.sheet}"` +
        (imported.line ? " and the line settings." : ".") +
        (imported.unit === "s" ? " The task times are in seconds." : ""),
    );
  };

  const importSheet = (book, sheet) => {
    reset();
    try {
      const imported = { ...readTasks(sheet), line: book.line, sheet: sheet.sheet };
      if (taskCount > 0) setPending(imported);
      else apply(imported);
    } catch (err) {
      setProblem(err instanceof ImportProblem ? err.message : "This sheet could not be read.");
    }
  };

  const openFile = async (file) => {
    reset();
    setWorkbook(null);
    if (!file) return;
    try {
      const book = await readWorkbook(file);
      if (book.taskSheets.length === 1) {
        importSheet(book, book.taskSheets[0]);
      } else {
        setWorkbook(book);
        setSheetName(book.taskSheets[0].sheet);
      }
    } catch (err) {
      setProblem(err instanceof ImportProblem ? err.message : "This file could not be read.");
    }
  };

  const onDrop = (e) => {
    e.preventDefault();
    setDragging(false);
    openFile(e.dataTransfer.files?.[0]);
  };

  return (
    <div className="mx-5 mb-3" data-testid="excel-import">
      <div
        className={`flex min-h-10 flex-wrap items-center gap-x-2.5 gap-y-1.5 rounded border border-dashed px-3 py-1.5 text-[14px] text-text-2 ${
          dragging || highlight ? "border-teal bg-[#EEF7F6]" : "border-[#A9B8BF]"
        }`}
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
      >
        <svg
          width="16"
          height="16"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.7"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
          className="flex-none"
        >
          <path d="M12 16V4M7 9l5-5 5 5M4 20h16" />
        </svg>
        <span>Drop an .xlsx file here, or</span>
        <button ref={chooseRef} className={linkButton} onClick={() => inputRef.current?.click()}>
          choose a file
        </button>
        <input
          ref={inputRef}
          type="file"
          accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
          className="sr-only"
          aria-label="Excel file with tasks"
          tabIndex={-1}
          onChange={(e) => {
            openFile(e.target.files?.[0]);
            e.target.value = ""; // the same file can be chosen again
          }}
        />
        <span className="flex-1" />
        <a href={TEMPLATE_URL} download className="inline-flex items-center gap-1.5 font-medium text-teal">
          <svg
            width="14"
            height="14"
            viewBox="0 0 24 24"
            fill="none"
            stroke="#087E78"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
            className="flex-none"
          >
            <path d="M12 4v11M7 11l5 5 5-5M4 20h16" />
          </svg>
          Download template
        </a>
      </div>

      {workbook && (
        <div className="mt-2 flex flex-wrap items-center gap-2 text-[13.5px]" data-testid="sheet-picker">
          <label htmlFor="sheet-pick">This file has several task sheets. Sheet:</label>
          <select
            id="sheet-pick"
            className="h-7 rounded border border-[#BFCBD1] bg-white px-2 font-mono text-[13.5px]"
            value={sheetName}
            onChange={(e) => setSheetName(e.target.value)}
          >
            {workbook.taskSheets.map((s) => (
              <option key={s.sheet}>{s.sheet}</option>
            ))}
          </select>
          <button
            className={`${smallButton} border-teal bg-teal text-white`}
            onClick={() => importSheet(workbook, workbook.taskSheets.find((s) => s.sheet === sheetName))}
          >
            Import sheet
          </button>
          <button className={`${smallButton} border-[#BFCBD1] bg-white`} onClick={() => setWorkbook(null)}>
            Cancel
          </button>
        </div>
      )}

      {pending && (
        <div className="mt-2 flex flex-wrap items-center gap-2 text-[13.5px]" role="alert" data-testid="replace-confirm">
          <span className="font-medium">
            Replace the {taskCount} current {taskCount === 1 ? "task" : "tasks"}?
          </span>
          <button className={`${smallButton} border-teal bg-teal text-white`} onClick={() => apply(pending)}>
            Replace
          </button>
          <button className={`${smallButton} border-[#BFCBD1] bg-white`} onClick={() => setPending(null)}>
            Cancel
          </button>
        </div>
      )}

      <div data-testid="import-problem">
        <FieldErrors messages={problem ? [problem] : null} />
      </div>
      {notice && (
        <p role="status" className="mt-1.5 text-[13.5px] text-text-2" data-testid="import-notice">
          {notice}
        </p>
      )}
    </div>
  );
}
