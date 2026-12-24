# U-Line Balancer design, version 2

This folder is the design to build, and it replaces every earlier design. Put it in the repo as `docs/design-v2/`.

| Read or open | For |
| --- | --- |
| `DESIGN.md` | Colours, type, every component, and the rules for small and large lines |
| `MOTION.md` | What each click does, every animation, and what the API supports |
| `SPRINT.md` | The build plan, task by task |
| `screens/*.png` | How each page looks at 1440 px wide |
| `screens/html/*.html` | The same pages as plain HTML with inline styles, to read exact sizes |
| `reference/tokens.css` | The tokens as CSS variables |
| `reference/lineScene.js` | The 3D line as pure functions. Takes the API result as it is |
| `reference/prototype.html` | A working demo of selecting an operator or task, "Build the line" and "Run the line". Open it in a browser. It shows behaviour, not the final layout |
| `sample-data/*.json` | Three real results. `input` is added by hand, the API does not return it today |
| `logo/*.svg` | `logo-full`, `logo-mark`, `logo-small` for the header, `favicon`, and versions for dark backgrounds |
| `print/*.pdf` | The 50-task result on A4 landscape |

When two sources disagree: `screens` wins for looks, `MOTION.md` for behaviour, the API contract for data.
The folder was made from the live app and API answers, not from the source code. Where a name or field here differs from the code, the code is right.
Dashboard, History and Compare use invented sample runs. Every other number comes from a real run.
