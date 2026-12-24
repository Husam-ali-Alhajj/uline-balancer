// Backend messages in plain words, for display only: nothing in the app decides anything on these texts (it uses
// the error code or the field path). A text that no rule here knows is shown as the backend sent it.
export const GENERIC_ERROR = "Something went wrong. Please try again.";
export const UNREACHABLE = "The balancing engine can't be reached. Check your connection and try again.";

// Codes whose own message is written for developers. The other messages are already plain sentences.
const BY_CODE = {
  internal_error: GENERIC_ERROR,
  unknown_error: GENERIC_ERROR,
  invalid_solution: "The balancer could not produce a valid result. Please try again.",
  server_restarted: "The run was interrupted. Please start it again.",
  payload_too_large: "The input is too large.",
};

// An API error, or a failed run's error ({ code, message }).
export const errorText = (error) => BY_CODE[error?.code] ?? (error?.message || GENERIC_ERROR);

const NAMES = {
  population_size: "the population size",
  max_generations: "the number of generations",
  working_time_per_day: "the working time per day",
  break_time_per_day: "the break and down time per day",
  production_per_day: "the production per day",
};

const RULES = [
  [/^Input should be a valid integer/, () => "Enter a whole number."],
  [/^Input should be a valid number/, () => "Enter a number."],
  [/^Input should be greater than or equal to (\S+)$/, (n) => `Must be ${n} or more.`],
  [/^Input should be less than or equal to (\S+)$/, (n) => `Must be ${n} or less.`],
  [/^Input should be greater than (\S+)$/, (n) => `Must be greater than ${n}.`],
  [/^String should have at least 1 character$/, () => "Must not be empty."],
  [/^String should have at most (\d+) characters$/, (n) => `Must be ${n} characters or fewer.`],
  [/^List should have at least 1 item/, () => "Add at least one task."],
  [/^List should have at most (\d+) items/, (n) => `At most ${n} tasks are allowed.`],
  [/^Field required$/, () => "This value is missing."],
  [/^duplicate task names: (.+)$/, (name) => `Another task is already called '${name}'.`],
  [/^precedence graph contains a cycle involving: (.+)$/, (names) => `These tasks wait for each other in a loop: ${names}.`],
  [/^predecessors must not contain duplicates$/, () => "A predecessor is listed twice."],
];

// One message of a validation error's details.
export function detailText(message) {
  const text = String(message ?? "").trim();
  if (!text) return "This value is not valid.";
  for (const [pattern, words] of RULES) {
    const match = pattern.exec(text);
    if (match) return words(match[1]);
  }
  const named = text.replace(/\b[a-z]+(?:_[a-z]+)+\b/g, (word) => NAMES[word] ?? word);
  return named[0].toUpperCase() + named.slice(1) + (/[.!?]$/.test(named) ? "" : ".");
}

// GET /runs/{id} for a run that is not there: 404, or 422 when the address holds no valid run id.
export const isMissingRun = (error) => error?.status === 404 || error?.code === "validation_error";
