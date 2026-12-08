# Track B handoff: input form validation

For the frontend engineer building the input form. Decided in `docs/DECISIONS.md`, "Form validation".

1. **Use the real `POST /validate`, not the mocks.** The MSW mocks (`frontend/src/mocks/handlers.js`) do not validate:
   they only reject an empty task list and accept everything else. The form should call the real backend's
   `POST /validate`, debounced (for example 400 ms after the last change), through `src/api/` as usual.
   `/validate` is not rate-limited; only `POST /runs` is.
2. **One response lists every problem.** A 422 `validation_error` has one entry in `details` per problem
   (field rules and cross-field rules together), so the form can show them all at once. A 200 response gives
   `instance.cycle_time` and `instance.min_stations` to show next to the form.
3. **The error paths use dots**, with positions from 0: `tasks.2.time`, `tasks.3.predecessors.0`,
   `ga_settings.tournament_size`, `break_time_per_day`. Put each message next to the input with that path.
   A path of `tasks` (for example a cycle in the precedence graph) belongs to the task list as a whole.
4. **Every path and an example message** are in `contracts/README.md`, "Validation error paths". Match on the
   path, not on the message text.
