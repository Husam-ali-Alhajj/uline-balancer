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

// A problem with the file, in plain words for the drop zone.
export class ImportProblem extends Error {}

const text = (cell) => (cell === null || cell === undefined ? "" : String(cell).trim());
const key = (cell) => text(cell).toLowerCase();

// Opens the file: { taskSheets: [{ sheet, data }], line: { working_time_per_day, ... } | null }.
export async function readWorkbook(file) {
  if (!/\.xlsx$/i.test(file?.name ?? "")) {
    throw new ImportProblem("This is not an .xlsx file. Save it from Excel as an .xlsx workbook and try again.");
  }
  if (file.size > MAX_FILE_BYTES) {
    throw new ImportProblem(`This file is ${(file.size / 1024 / 1024).toFixed(1)} MB; the limit is 1 MB.`);
  }
  // The Excel reader is loaded on first use, so it is not part of the app's first download.
  let readExcelFile;
  try {
    ({ default: readExcelFile } = await import("read-excel-file/browser"));
  } catch {
    throw new ImportProblem("The Excel reader could not be loaded. Check your connection and try again.");
  }
  let sheets;
  try {
    sheets = await readExcelFile(file, { worker: false });
  } catch {
    throw new ImportProblem("This file could not be read as an .xlsx workbook.");
  }
  const taskSheets = sheets.filter((s) => !NOT_TASK_SHEETS.includes(key(s.sheet)));
  if (!taskSheets.length) throw new ImportProblem("This workbook has no task sheet.");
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
  if (!rows.length) throw new ImportProblem(`The sheet "${sheet}" is empty.`);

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
  if (!body.length) throw new ImportProblem(`The sheet "${sheet}" has column names but no tasks.`);
  if (body.length > MAX_TASKS) {
    throw new ImportProblem(`This sheet has ${body.length} tasks; the app allows at most ${MAX_TASKS}.`);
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
