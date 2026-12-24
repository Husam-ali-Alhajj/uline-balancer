import { useEffect, useRef, useState } from "react";
import { ImportProblem, readTasks, readWorkbook } from "../../lib/excelImport.js";
import Button from "../ui/Button.jsx";
import { Select } from "../ui/Field.jsx";
import Message from "../ui/Message.jsx";

const TEMPLATE_URL = `${import.meta.env.BASE_URL}uline_template.xlsx`;
const UNREADABLE = new ImportProblem("Open it in Excel, save it again and try again.", "This file could not be read");

// The drop zone at the top of the tasks (docs/design-v2/screens/04-balance).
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
      setProblem(err instanceof ImportProblem ? err : UNREADABLE);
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
      setProblem(err instanceof ImportProblem ? err : UNREADABLE);
    }
  };

  const onDrop = (e) => {
    e.preventDefault();
    setDragging(false);
    openFile(e.dataTransfer.files?.[0]);
  };

  return (
    <div className="mb-2" data-testid="excel-import">
      <div
        className={`flex min-h-[59px] flex-wrap items-center justify-between gap-x-[18px] gap-y-2 rounded-box border-2 px-[22px] py-3.5 text-[18.5px] leading-[27px] ${
          dragging || highlight ? "border-solid border-ink bg-card" : "border-dashed border-[#8F98AB]"
        }`}
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
      >
        <span>
          Drop an .xlsx file here, or{" "}
          <button ref={chooseRef} type="button" className="rounded underline underline-offset-2" onClick={() => inputRef.current?.click()}>
            choose a file
          </button>
        </span>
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
        <a href={TEMPLATE_URL} download className="rounded font-mono text-[14.5px] font-semibold underline underline-offset-2">
          Download template
        </a>
      </div>

      {workbook && (
        <div className="mt-3 flex flex-wrap items-center gap-3 text-[17px]" data-testid="sheet-picker">
          <label htmlFor="sheet-pick">This file has several task sheets. Sheet:</label>
          <Select id="sheet-pick" className="!h-11 !w-auto" value={sheetName} onChange={(e) => setSheetName(e.target.value)}>
            {workbook.taskSheets.map((s) => (
              <option key={s.sheet}>{s.sheet}</option>
            ))}
          </Select>
          <Button onClick={() => importSheet(workbook, workbook.taskSheets.find((s) => s.sheet === sheetName))}>
            Import sheet
          </Button>
          <Button variant="quiet" onClick={() => setWorkbook(null)}>
            Cancel
          </Button>
        </div>
      )}

      {pending && (
        <div className="mt-3 flex flex-wrap items-center gap-3 text-[17px]" role="alert" data-testid="replace-confirm">
          <span className="font-semibold">
            Replace the {taskCount} current {taskCount === 1 ? "task" : "tasks"}?
          </span>
          <Button onClick={() => apply(pending)}>Replace</Button>
          <Button variant="quiet" onClick={() => setPending(null)}>
            Cancel
          </Button>
        </div>
      )}

      {problem && (
        <Message
          tone="error"
          title={problem.title}
          className="mt-3"
          data-testid="import-problem"
          actions={<Button href={TEMPLATE_URL} download>Download template</Button>}
        >
          {problem.message}
        </Message>
      )}
      {notice && (
        <Message className="mt-3" data-testid="import-notice">
          {notice}
        </Message>
      )}
    </div>
  );
}
