"""Input contract. Mirrors contracts/problem_input.schema.json (keep them in sync)."""

from __future__ import annotations

from dataclasses import dataclass

from pydantic import (
    BaseModel,
    ConfigDict,
    Field,
    ModelWrapValidatorHandler,
    ValidationError,
    field_validator,
    model_validator,
)
from pydantic_core import ErrorDetails, InitErrorDetails, PydanticCustomError

MAX_TASKS = 50  # decision D2 (suggested value); change here and in the JSON schema
EPS = 1e-9


class Task(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    name: str = Field(min_length=1, max_length=40)
    time: float = Field(gt=0)
    predecessors: list[str] = Field(default_factory=list)

    @field_validator("predecessors")
    @classmethod
    def _unique_predecessors(cls, value: list[str]) -> list[str]:
        if len(set(value)) != len(value):
            raise ValueError("predecessors must not contain duplicates")
        return value


class GASettings(BaseModel):
    model_config = ConfigDict(extra="forbid")

    population_size: int = Field(default=50, ge=10, le=500)
    max_generations: int = Field(default=100, ge=10, le=1000)
    crossover_rate: float = Field(default=0.8, ge=0, le=1)
    mutation_rate: float = Field(default=0.1, ge=0, le=1)
    elitism_count: int = Field(default=2, ge=0, le=20)
    tournament_size: int = Field(default=3, ge=2, le=20)
    stagnation_limit: int = Field(default=30, ge=1)
    seed: int | None = Field(default=None, ge=0)

    @model_validator(mode="after")
    def _fit_population(self) -> GASettings:
        """tournament_size <= population_size and elitism_count < population_size.

        Errors are raised per field, so the API reports ga_settings.tournament_size or
        ga_settings.elitism_count in the standard error format.
        """
        errors = []
        if self.tournament_size > self.population_size:
            errors.append(("tournament_size", self.tournament_size,
                           f"must not be larger than population_size ({self.population_size})"))
        if self.elitism_count >= self.population_size:
            errors.append(("elitism_count", self.elitism_count,
                           f"must be smaller than population_size ({self.population_size})"))
        if errors:
            raise ValidationError.from_exception_data(
                "GASettings",
                [
                    InitErrorDetails(
                        type=PydanticCustomError("value_error", message), loc=(field,), input=value
                    )
                    for field, value, message in errors
                ],
            )
        return self


class ProblemInput(BaseModel):
    model_config = ConfigDict(extra="forbid")

    title: str | None = Field(default=None, max_length=100)
    tasks: list[Task] = Field(min_length=1, max_length=MAX_TASKS)
    working_time_per_day: float = Field(gt=0)
    break_time_per_day: float = Field(default=0, ge=0)
    production_per_day: int = Field(ge=1)
    workers: int | None = Field(default=None, ge=1)
    ga_settings: GASettings = Field(default_factory=GASettings)

    @property
    def cycle_time(self) -> float:
        return (self.working_time_per_day - self.break_time_per_day) / self.production_per_day

    @model_validator(mode="wrap")
    @classmethod
    def _check_instance(cls, data: object, handler: ModelWrapValidatorHandler[ProblemInput]) -> ProblemInput:
        """The cross-field rules (MASTER.md section 4), run even when a field is invalid, so one response lists
        every problem. Each error names its field: POST /runs and POST /validate both validate with this model."""
        try:
            model = handler(data)
        except ValidationError as exc:
            if not isinstance(data, dict):
                raise
            model, view, errors = None, _View.from_raw(data), [_rebuild(err) for err in exc.errors()]
        else:
            view, errors = _View.from_model(model), []
        errors += [
            InitErrorDetails(type=PydanticCustomError("value_error", message), loc=loc, input=None)
            for loc, message in _cross_field_errors(view)
        ]
        if errors:
            raise ValidationError.from_exception_data(cls.__name__, errors)
        return model


def _rebuild(err: ErrorDetails) -> InitErrorDetails:
    """A field error from the handler, kept with its location and message."""
    return InitErrorDetails(type=PydanticCustomError(err["type"], err["msg"]), loc=err["loc"],
                            input=err.get("input"))


def _number(value: object) -> float | None:
    if isinstance(value, bool) or not isinstance(value, int | float):
        return None
    return float(value)


@dataclass
class _View:
    """The values the cross-field rules read. None where a value is missing or itself invalid, so a rule that
    needs it is skipped (its field already has an error)."""

    names: list[str | None]
    times: list[float | None]
    predecessors: list[list[str]]
    working: float | None
    breaks: float | None
    production: float | None

    @classmethod
    def from_model(cls, m: ProblemInput) -> _View:
        return cls([t.name for t in m.tasks], [t.time for t in m.tasks], [t.predecessors for t in m.tasks],
                   m.working_time_per_day, m.break_time_per_day, m.production_per_day)

    @classmethod
    def from_raw(cls, data: dict) -> _View:
        tasks = data.get("tasks")
        tasks = [t if isinstance(t, dict) else {} for t in tasks] if isinstance(tasks, list) else []
        names, times, predecessors = [], [], []
        for task in tasks:
            name = task.get("name")
            names.append(name.strip() or None if isinstance(name, str) else None)
            time = _number(task.get("time"))
            times.append(time if time is not None and time > 0 else None)
            preds = task.get("predecessors", [])
            predecessors.append([p.strip() for p in preds if isinstance(p, str)] if isinstance(preds, list) else [])
        working, breaks = _number(data.get("working_time_per_day")), _number(data.get("break_time_per_day", 0))
        production = _number(data.get("production_per_day"))
        return cls(names, times, predecessors,
                   working if working is not None and working > 0 else None,
                   breaks if breaks is not None and breaks >= 0 else None,
                   production if production is not None and production >= 1 and production == int(production)
                   else None)


def _cross_field_errors(v: _View) -> list[tuple[tuple[str | int, ...], str]]:
    errors: list[tuple[tuple[str | int, ...], str]] = []
    cycle_time = None
    if v.working is not None and v.breaks is not None:
        if v.breaks >= v.working:
            errors.append((("break_time_per_day",),
                           "break and down time must be smaller than the working time per day"))
        elif v.production is not None:
            cycle_time = (v.working - v.breaks) / v.production

    seen: set[str] = set()
    for i, name in enumerate(v.names):
        if name is not None and name in seen:
            errors.append((("tasks", i, "name"), f"duplicate task names: {name}"))
        seen.add(name)

    known = {n for n in v.names if n is not None}
    successors: dict[str, set[str]] = {n: set() for n in known}
    for i, (name, preds) in enumerate(zip(v.names, v.predecessors, strict=True)):
        for j, pred in enumerate(preds):
            if pred == name:
                errors.append((("tasks", i, "predecessors", j), f"task '{name}' cannot be its own predecessor"))
            elif pred not in known:
                errors.append((("tasks", i, "predecessors", j), f"task '{name}' has unknown predecessor '{pred}'"))
            elif name is not None:
                successors[pred].add(name)

    # cycle detection (Kahn's algorithm), on the known edges only
    indegree = dict.fromkeys(known, 0)
    for targets in successors.values():
        for nxt in targets:
            indegree[nxt] += 1
    ready = [n for n, d in indegree.items() if d == 0]
    while ready:
        for nxt in successors[ready.pop()]:
            indegree[nxt] -= 1
            if indegree[nxt] == 0:
                ready.append(nxt)
    stuck = sorted(n for n, d in indegree.items() if d > 0)
    if stuck:
        errors.append((("tasks",), f"precedence graph contains a cycle involving: {', '.join(stuck)}"))

    if cycle_time is not None:
        for i, (name, time) in enumerate(zip(v.names, v.times, strict=True)):
            if time is not None and time > cycle_time + EPS:
                errors.append((("tasks", i, "time"), f"task '{name}' ({time:g} min) is longer than the cycle time "
                                                     f"({cycle_time:g} min)"))
        # IE formulas doc section 2: max(t_i) <= C <= total work content
        if v.times and None not in v.times and cycle_time > sum(v.times) + EPS:
            errors.append((("production_per_day",),
                           f"the cycle time ({cycle_time:g} min) is longer than the total work content "
                           f"({sum(v.times):g} min); increase the production per day"))
    return errors
