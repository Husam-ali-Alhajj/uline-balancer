// Excel import for the Balance page. The file is read here in the browser and never sent anywhere.
// Format (as the task sheets of UALBP_benchmark_instances_with_parameters.xlsx):
// - a task sheet whose first row names the columns Task, Time, Immediate predecessors (any case, extra columns
//   ignored); predecessors are "none", empty, or task names separated by commas;
//   The times are minutes, unless the Time column is named with "(s)" or "sec", such as "Time (s)": then seconds;
// - an optional "Line" sheet with two columns (name, value): Working time, Break time, Production per day.
// Values are taken as text, as if typed into the form: the backend's /validate checks them, not this file.
import { MAX_TASKS } from "./taskForm.js";

export const MAX_FILE_BYTES = 1024 * 1024; // 1 MB
const NOT_TASK_SHEETS = ["line", "parameters"];
const LINE_FIELDS = {
  "working time": "working_time_per_day",
  "working time per day": "working_time_per_day",
  "break time": "break_time_per_day",
  "break time per day": "break_time_per_day",
  "production per day": "production_per_day",
};

// A problem with the file, in plain words for the drop zone: a title, and what to do about it.
export class ImportProblem extends Error {
  constructor(message, title = "This file does not match the template") {
    super(message);
    this.title = title;
  }
}

const text = (cell) => (cell === null || cell === undefined ? "" : String(cell).trim());
const key = (cell) => text(cell).toLowerCase();

// Opens the file: { taskSheets: [{ sheet, data }], line: { working_time_per_day, ... } | null }.
export async function readWorkbook(file) {
  if (!/\.xlsx$/i.test(file?.name ?? "")) {
    throw new ImportProblem("Save it from Excel as an .xlsx workbook and try again.", "This is not an .xlsx file");
  }
  if (file.size > MAX_FILE_BYTES) {
    throw new ImportProblem(
      `It is ${(file.size / 1024 / 1024).toFixed(1)} MB and the limit is 1 MB. Remove what is not needed and try again.`,
      "This file is too large",
    );
  }
  // The Excel reader is loaded on first use, so it is not part of the app's first download.
  let readExcelFile;
  try {
    ({ default: readExcelFile } = await import("read-excel-file/browser"));
  } catch {
    throw new ImportProblem("Check your connection and try again.", "The Excel reader could not be loaded");
  }
  let sheets;
  try {
    sheets = await readExcelFile(file, { worker: false });
  } catch {
    throw new ImportProblem("Open it in Excel, save it again as an .xlsx workbook and try again.", "This file could not be read");
  }
  const taskSheets = sheets.filter((s) => !NOT_TASK_SHEETS.includes(key(s.sheet)));
  if (!taskSheets.length) throw new ImportProblem("It has no sheet with tasks. Add one, or download the template.");
  const lineSheet = sheets.find((s) => key(s.sheet) === "line");
  return { taskSheets, line: lineSheet ? readLine(lineSheet.data) : null };
}

// The "Line" sheet: only the three known names are used; a header row or other rows are ignored.
function readLine(rows) {
  const line = {};
  for (const row of rows ?? []) {
    const field = LINE_FIELDS[key(row?.[0])];
    if (field && text(row?.[1]) !== "") line[field] = text(row[1]);
  }
  return Object.keys(line).length ? line : null;
}

const isTime = (h) => /^time\b/.test(h) && (h === "time" || /\(s\)|sec|\bmin/.test(h));
const isSeconds = (h) => /\(s\)|sec/.test(h);

// One task sheet as form rows: { tasks: [{ name, time, predecessors }] (text), unit: "min" | "s" }.
export function readTasks({ sheet, data }) {
  const rows = (data ?? []).filter((row) => row?.some((cell) => text(cell) !== ""));
  if (!rows.length) throw new ImportProblem(`The sheet "${sheet}" is empty. Add your tasks, or download the template.`);

  const header = rows[0].map(key);
  const taskCol = header.indexOf("task");
  const timeCol = header.findIndex(isTime);
  const predCol = header.findIndex((h) => h === "immediate predecessors" || h === "predecessors");
  const missing = [taskCol < 0 && "Task", timeCol < 0 && "Time"].filter(Boolean);
  if (missing.length) {
    throw new ImportProblem(
      `The sheet "${sheet}" has no ${missing.join(" or ")} column. Its first row must name the columns ` +
        "Task, Time and Immediate predecessors.",
    );
  }

  const body = rows.slice(1);
  if (!body.length) throw new ImportProblem(`The sheet "${sheet}" has column names but no tasks. Add a row for each task.`);
  if (body.length > MAX_TASKS) {
    throw new ImportProblem(
      `The sheet "${sheet}" has ${body.length} tasks and the limit is ${MAX_TASKS}. Choose a smaller sheet.`,
      "This sheet has too many tasks",
    );
  }
  const tasks = body.map((row) => {
    const predecessors = predCol < 0 ? "" : text(row[predCol]);
    return {
      name: text(row[taskCol]),
      time: text(row[timeCol]),
      predecessors: predecessors.toLowerCase() === "none" ? "" : predecessors,
    };
  });
  return { tasks, unit: isSeconds(header[timeCol]) ? "s" : "min" };
}
