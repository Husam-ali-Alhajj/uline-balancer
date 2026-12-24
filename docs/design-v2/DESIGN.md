# Design rules

The idea: every page is a sheet of an engineer's drawing in one folder. Dark ink on paper, one yellow marker, one red pencil.

## Colour

Values are in `reference/tokens.css`. Four rules keep it calm:

- Yellow marks the efficiency number and nothing else on a page. Parts on the moving conveyor are the only exception.
- Red is for handwriting, the cycle limit, the seal when the minimum is reached, warnings and dependency lines. Never for a normal button or a link.
- No other hues. Difference is shown by ink patterns, dark against light, and hatching.
- No shadows under boxes, buttons or on the factory floor. Only the paper has a very light shadow on the folder.

## Type

| Use | Font | Size / line |
| --- | --- | --- |
| Page title | Newsreader 500 | 50 / 54, letter-spacing -0.015em |
| Section title | Newsreader 600 | 24 / 28 |
| Body text | Newsreader 400 | 18.5 / 26 |
| Operator count | Newsreader 500 | 104 / 80 |
| Efficiency | Newsreader 500 | 62 / 60 |
| Labels, tabs, buttons, table values | JetBrains Mono 500 to 700 | 13 to 15 |
| Handwriting | Caveat 700 | 27 to 30 |

Smallest text on screen is 12 px (station names on a 50-task line). Install the fonts with `@fontsource`, not from Google.

## Folder and page

- Desk behind everything, folder with 20 px top corners, paper with 14 px top corners. No dark outline around the paper.
- The header is part of the folder: logo, tabs, then "Guest, runs are not saved" and Sign in, or the email and Sign out.
- The active tab is paper and flows into the page with curved corners and no line. Other tabs are darker cardboard.
- The page is open at the bottom: the paper runs to the end of the window and scrolls.
- A very light grain on the paper, on screen only.

## Parts

- **Receipt:** box with a dark title bar. On the result it holds the operator count, efficiency, five metrics and the seal.
- **Seal:** "Minimum reached" in red, or "4 above minimum" in ink. Never red when the minimum is not reached: a smaller number may be impossible.
- **Buttons:** one filled button per area, the rest outlined. At least 44 px high.
- **Handwriting:** only fixed words: "Parts in", "Parts out", "cycle limit". Text that changes is never handwritten.
- **Load chart:** one bar per operator. Dark is work, hatched is idle. Dashed red line at the cycle limit. Three columns above 12 operators.
- **Messages:** icon, what happened, what to do next, one button. See `06-states`.
- **GA convergence:** thick dark line for best, thin grey line for average, names at the end of the lines.
- **AI recommendations:** title, one sentence, "Based on". Group equal warnings into one with a list of operators.

## The line drawing

`reference/lineScene.js` turns an API result into shapes. Names: the API's "station" is an **operator (W)**. The boxes are **stations (S)**, numbered along the U: all front boxes in operator order, then all back boxes in reverse. This matches the current app.

| | Small line | Large line |
| --- | --- | --- |
| When | up to 8 tasks and up to 4 operators | everything else |
| Stack | one per task, one block per minute | one per station, height = share of the cycle |
| Name on it | task name on top | task names on the side |
| Station box | always visible, one in each corner, when there are 4 stations or fewer | station name on the floor, the box opens on hover, focus or click |
| Operators | dark | white when more than 20% idle |

Still to add around the module, as in `01-result-small`: ink patterns per operator on small lines (plain, lines, dots, the same marks in the task table), dark arrows on the conveyor, "Parts in" and "Parts out", and the station boxes.

The 50-task drawing takes the full page width. The receipt sits in the empty corner at the top right, the metrics and buttons at the bottom left.

## Time units

Keep minutes and seconds as in the current app. A run shown in seconds uses seconds everywhere: stacks, boxes, chart, table, PDF. Small-line stacks show one block per minute only when times are whole minutes and the cycle is 12 min or less. Otherwise they are plain stacks.

## Print

White paper, no folder, no grain, A4 landscape. Page 1 drawing and result, then operators, tasks, and recommendations with convergence. Draw the hatching as SVG lines: CSS gradients made the test PDF 8 MB instead of 0.1 MB.

## Accessibility

- Text contrast at least 4.5 to 1. All text colours in the tokens pass on paper and card.
- Every stack and operator can be reached with Tab and opened with Enter. Red focus ring.
- State is never shown by colour alone: white operators are also listed in the recommendations.
