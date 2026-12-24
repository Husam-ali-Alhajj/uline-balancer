# Track B, Sprints 7 and 8: the new design

Sprint 7 makes the whole app look like the design. Sprint 8 makes it move. After Sprint 7 the app is ready to demo, even without Sprint 8.

This plan was written without reading the repo. Where a file or field is different there, follow the code and keep the goal of the task.

Rules for every task: change only `frontend/` unless the task says otherwise, run `npm run build`, do not open `.env` files, no git commands, no formatter over whole files, delete only what the task names. All paths below are inside `docs/design-v2/`.

## Sprint 7: the design

### A.7.1 Return the input with a run (small backend task)
**Do:** add `input` to `GET /runs/{id}`: tasks with name, time and predecessors, plus working time, break and production. Add nothing else. First check that the saved run already holds the request. If it does not, save it for new runs and return `null` for old ones. Update the contract example and one test.
**Why first:** the "After" column, dependency lines and "Edit" need it for every run, not only runs from this tab.
**Done when:** a new run opened from History, after a full page reload, shows its predecessors in the response, and the backend tests pass.

### B.7.1 Tokens, fonts and logo
**Do:** add `reference/tokens.css`, map it in the Tailwind theme, install Newsreader, JetBrains Mono and Caveat with `@fontsource`, copy `logo/` and set the new favicon. Remove IBM Plex when nothing uses it.
**Done when:** the browser tab shows the new icon and the page text is in the new fonts with the network panel showing no Google Fonts.

### B.7.2 The folder
**Do:** replace the sidebar with the folder header: logo, five tabs, guest text and Sign in, or email and Sign out. Paper page, open at the bottom. Keep all routes and the sign-in logic.
**Done when:** every page opens from its tab, the active tab joins the paper without a line, and a short page still reaches the bottom of the window. Compare with `07-dashboard-guest`.

### B.7.3 Shared parts
**Do:** build Receipt, Button, Input, Section, DataTable, Seal, MarkerNumber, LoadBar, Message and Handwriting. Use them in the next tasks and nowhere copy their styles.
**Done when:** the current result page uses them and still works.

### B.7.4 The line, small
**Do:** bring in `reference/lineScene.js` and render it as SVG in a new `LineDrawing` component. Add patterns, conveyor arrows, "Parts in", "Parts out" and the four station boxes. Keep `toRunModel` as the only reader of the raw result: pass the module what it needs from there.
**Done when:** the six-task example looks like `01-result-small`, and S and W names are the same as in the old diagram.

### B.7.5 The line, large
**Do:** turn on the large mode above 8 tasks or 4 operators: one stack per station, names on the floor, white operators above 20% idle, a box on hover, focus and click. Replace the old U diagram everywhere, then delete its files.
**Done when:** the 20 and 50-task examples look like `02` and `03`, no operator is hidden, and the eight-task example also looks right.

### B.7.6 The result page
**Do:** lay out the page as in `01` to `03`: receipt with seal, AI recommendations, GA convergence, operator load, tasks. Group equal warnings into one. "Show all tasks" opens the full table. Keep Edit, Export PDF, Delete and seconds.
**Done when:** all four examples show correct numbers against the old page, and the seal says "4 above minimum" in ink for 50 tasks.

### B.7.7 Balance a line
**Do:** the form as in `04-balance`: file drop, task rows, line settings, and "Worked out as you type" with cycle time, total work and minimum operators. Add "Order of work", drawn from the predecessors. Above 20 tasks, hide the drawing behind a "Show order of work" button.
**Done when:** typing changes the numbers and the drawing at once, Excel import fills the rows, and wrong input still shows its message next to the field.

### B.7.8 Running, waiting and errors
**Do:** the running page as in `05-running` with the real generation, and every message in `06-states`: waking server, failed run, too many runs with countdown, wrong input, empty history, wrong file.
**Done when:** you have seen each one in the browser, using the mocks for the rare ones.

### B.7.9 Dashboard
**Do:** guest version as in `07`, signed-in version as in `08`. The table and the efficiency line use only what `GET /runs` returns, so leave out "at the minimum". The latest run box opens that one run for its minimum.
**Done when:** a guest sees the example, and a signed-in user sees real runs, the efficiency line and the latest run.

### B.7.10 The other pages
**Do:** Examples `09`, History `10` (without Compare for now), Method `12` with all its current text, Sign in `13`, and Account in the same style.
**Done when:** no page shows the old colours, sidebar or fonts.

### B.7.11 PDF
**Do:** the report as in `print/`: A4 landscape, white, drawing first, then operators, tasks, recommendations with convergence. Small lines should use fewer pages. Hatching as SVG lines.
**Done when:** the 6 and 50-task PDFs print cleanly, nothing is cut, and the 50-task file is below 1 MB.

### B.7.12 Final check
**Do:** open every page at 1280, 1440 and 1920 px. Go through one full run with the keyboard only. Remove unused components and packages.
**Done when:** no sideways page scroll, no console errors, and guest, sign-in, run, history, delete and PDF all work against the real backend.

## Sprint 8: interaction and motion

### B.8.1 Selection
**Do:** one `selected` state for operator, station and task, in the URL. Click, Enter and Esc in the drawing. Everything else fades. See `MOTION.md`.
**Done when:** clicking W2 leaves only its work visible, Esc clears it, and reloading the page keeps the selection.

### B.8.2 Linked views
**Do:** load bars, task rows, station boxes and the operator names in the recommendations read and set the same selection.
**Done when:** clicking W18 in the recommendations finds it in the drawing, the chart and the table.

### B.8.3 Dependencies
**Do:** selecting a task draws red lines to the tasks before and after it, and lists them. Needs A.7.1. Runs without input show no lines and say why.
**Done when:** task D in the six-task example connects to B, C and F.

### B.8.4 Build the line
**Do:** the 2 second build with numbers, bars, marker and seal, once per result, with a Replay button.
**Done when:** it plays on a new result, not when you come back to it, and 50 tasks take the same 2 seconds.

### B.8.5 From running to result
**Do:** keep the same floor on screen when the run finishes and start the build on it.
**Done when:** there is no blank page or jump between "Balancing the line" and the result.

### B.8.6 Run the line
**Do:** the switch that moves parts through the U. Stops when hidden or off screen.
**Done when:** parts pass behind the stacks from Parts in to Parts out, and selection still works while it runs.

### B.8.7 Compare two runs
**Do:** tick two runs in History, open `/compare?a=...&b=...` as in `11-compare`, with both drawings under the numbers. Say when the two runs have different tasks or cycle times.
**Done when:** two runs of the same line with different production show different operators, efficiency and load side by side.

### B.8.8 Small movements
**Do:** tab change, opening boxes, convergence lines, button press, with the times in `MOTION.md`.
**Done when:** nothing on a page fades or slides that is not in that table.

### B.8.9 Reduced motion and speed
**Do:** final states at once with reduced motion. Measure Build and Run with 50 tasks.
**Done when:** with reduced motion on nothing moves, and 50 tasks stay smooth on the demo laptop.

## Later, not in these sprints

Several solutions for one run, live metrics during the run, and a written AI explanation of the result. All three need new backend work.
