// The Examples page's inputs, smallest first. Each file: { id, name, description, source, instance, input }.
// input is a POST /runs body (contracts/problem_input.schema.json); instance is what POST /validate answered for it.
import sixTask from "./six_task.json";
import eightTask from "./eight_task.json";
import s1n20Medium from "./s1_n20_medium.json";
import m1n50Medium from "./m1_n50_medium.json";

export const examples = [sixTask, eightTask, s1n20Medium, m1n50Medium];
