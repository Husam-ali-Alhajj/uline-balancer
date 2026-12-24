# Interaction and motion

Motion explains the line. If an animation does not show where work goes, who does it, or what changed, leave it out.
Try it all in `reference/prototype.html`.

## What the API supports today

| Feature | Status |
| --- | --- |
| Select an operator, station or task | Works with today's result |
| Free, normal and full operators | Works: `load`, `idle`, `utilization`, `metrics.high_idle_stations`, `metrics.bottleneck_stations` |
| Parts moving along the U, line building itself | Works, frontend only |
| Compare two saved runs | Works: two calls to `GET /runs/{id}` |
| Predecessors and successors | Only for runs started in this tab. The result has no predecessors. Needs task A.7.1 |
| Switch between solutions of one run | Not possible: the GA returns one best solution. Compare two runs instead |
| Live metrics while the GA runs | Not possible: progress has only `generation` and `max_generations` |
| Overloaded operators | Cannot happen: the balancer never goes above the cycle time |

## Selection: one state for the whole page

`selected = null | { operator } | { operator, station } | { operator, task }`. The drawing, load chart, task table and station boxes all read it.

1. Click an operator: its stacks, reach lines, load bar and table rows stay. Everything else fades to 16%.
2. Click a station: the same, and its box opens with tasks, times, load and operator.
3. Click a task, on a stack or in the table: that task stays, with red pencil lines to the tasks before and after it.
4. Click the floor or press Esc: everything returns.
5. Hover shows the same highlight lightly, without changing the selection.

The selection is in the URL (`?operator=W2`, `?task=D`), so a result can be shared or reloaded as it is.

## Animations

| Moment | What the user sees | Time |
| --- | --- | --- |
| **Build the line** (a result opens) | Stacks drop onto the conveyor in the order a part meets them, S1 to the last. Each operator steps in when its first station lands. Reach lines appear. Then the seal stamps down | 2 s in total for any size |
| Numbers | Operator count and efficiency count up with the build. At the end the marker is drawn across the efficiency | same 2 s, marker 500 ms |
| Load bars | Bars fill from the left, first operator first | 520 ms each, all within 1.4 s |
| **Run the line** (a switch) | Small parts ride the conveyor from Parts in to Parts out, passing behind the stacks | 62 px per second, until switched off |
| Selection | Other parts fade, nothing moves | 220 ms |
| Dependency lines | The pencil line draws itself from task to task | 420 ms |
| Balancing | Empty floor. The bar fills with the real generation. White operators step in one by one as it fills, up to the minimum number, which is known before the run | while running |
| Done | The bar fills, the same floor stays on screen, and Build the line starts on it | no page jump |
| Change page | Only the tab moves: the new tab rises 4 px and joins the paper. The page content appears at once | 180 ms |
| Open a box or panel | It grows from the thing that was clicked | 320 ms |
| Convergence chart | The two lines draw from left to right when they scroll into view, once | 900 ms |
| Button press | Moves down 1 px | 120 ms |

Build the line plays once per result. "Replay" plays it again. Skip it when the user comes back to the same result.

## Reduced motion and speed

- With `prefers-reduced-motion`, everything shows its final state at once. Run the line shows still parts along the conveyor.
- Animate only `transform` and `opacity`. The convergence and dependency lines use `stroke-dashoffset`.
- Use the browser's own `element.animate()`. No animation library is needed.
- Stop Run the line when the tab is hidden or the drawing is off screen.
- Target: 60 frames per second for 50 tasks on the demo laptop.
