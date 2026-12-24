# tla-ts model syntax, bounds, CLI

## Module setup

- The CLI transpiles the given `.ts` file as one ES module. The nearest `package.json` must have `"type": "module"`; otherwise Node fails to import the file with `SyntaxError: Unexpected token 'export'`.
- Name a model that is separate from production code `[name].tla.ts` (e.g. `counter.tla.ts`) — the `.tla.ts` suffix marks it as a spec, not app code.
- CLI entry points:
  - `npx tla <model>.ts` — transpile TypeScript to TLA+ and model-check it.
  - `npx tla <Spec>.tla` — check a TLA+ spec; reads `<Spec>.cfg` from the same folder.
  - `npx tla tlapm <Module>.tla` — prove a TLA+ module with TLAPM.

## What maps to what

| TypeScript construct | TLA+ role |
| --- | --- |
| top-level `let x = init` | state variable with a single initial state |
| top-level `let x: T` (no value) | state variable starting from every value of `T` |
| exported function that assigns to state | action (one step) |
| non-exported function | helper, inlined at call sites |
| exported no-arg function returning `boolean` | invariant, evaluated in every state; `false` fails the run |
| exported function returning non-boolean, async, or boolean-with-params | check, fails when it throws |
| `if (...) return;` at the top of an action | guard: calls that leave state unchanged are not steps |
| `let` inside a function | local variable, not state |

TLA-ts calls every action from every reachable state; each state change is a step leading to a new state, which is explored exhaustively.

## Parameter domains and type bounds

| Type | Values tried |
| --- | --- |
| union of literals (`"a" \| "b"`) | each literal, one value per literal |
| `boolean` | `true`, `false` |
| `number` | integers `-3` to `3` |
| `string` | `""`, `"a"`, `"b"` |
| `T[]` | every array of `T` values up to length 3 |
| object | product of its fields' value sets |
| tuple | product of its elements' value sets |
| union with `null` | adds `null` |

- There is no CLI flag to change `number`, `string` or array-length bounds. Encode wider values as literal unions (e.g. `0 | 5 | 100`).
- Wider types surface unplanned cases: `number` reaches negative values, so a guard that only checks `balances[from] < amount` still lets `amount = -3` through.
- A parameter of function type becomes a table from its first argument to its result. Functions with callback/method/type-param/class-instance parameters get at most 10,000 argument lists; past that tla-ts narrows arrays to length 2 with numbers in -1..1, then length 1 with 0..1.
- Object types with more than 1,000,000 values get numbers narrowed to -1..1.

## CLI flags and exit statuses

| Flag | Effect |
| --- | --- |
| `-frame` | print the generated TLA+ frame, including the `Next` action sets |
| `-checkDeadlock` | fail when a state has no enabled action (off by default for TS files) |
| `-strictThrows` | fail on every thrown value (by default only uncaught runtime errors in checks fail) |

- Exit `0`: all exported invariants held within the bounds.
- Exit `12`: an invariant was violated. Output shows the counterexample trace (state names + action name/arguments/line-col) and writes `./Program_TTrace_<n>.tla` next to the cwd.
- A passing run says nothing about invariants you did not write down. State the rule as an exported function first.

## Worked examples

### Counter (invariant violated)

```ts
let count = 0;
export const increment = () => { count += 1; };
export const small = () => count < 3;
```

After three `increment` steps, `small` returns false: 4 states generated, depth 4.

### Bank transfer with guard

```ts
let balances = { alice: 2, bob: 2 };
export const transfer = (from: "alice" | "bob", to: "alice" | "bob", amount: 1 | 2) => {
  if (balances[from] < amount) return;
  balances[from] -= amount;
  balances[to] += amount;
};
export const noOverdraft = () => balances.alice >= 0 && balances.bob >= 0;
```

Passes with 5 distinct states (both balances always sum to 4). Widening `amount` to `number` makes it fail in one step with `amount = -3`.

### Store state machine with a latent invariant violation

```ts
type Pos = { row: 0 | 1; col: 0 | 1 };
let rows: ('' | 'a')[][] = [['', ''], ['', '']];
let editingCell: Pos | null = null;

export const startEditing = (row: 0 | 1, col: 0 | 1) => { editingCell = { row, col }; };

export const deleteRow = (row: 0 | 1) => {
  if (rows.length <= 1) return;
  rows = rows.filter((_, i) => i !== row);
};

export const editingInBounds = () =>
  editingCell === null || (editingCell.row < rows.length && editingCell.col < rows[0].length);
```

`startEditing(1, 0)` then `deleteRow(0)` leaves `editingCell.row = 1` with one row left → invariant violated. Pattern to watch for: a mutator clears one derived field (e.g. selection) but not another (e.g. editing target). Before calling it a user-facing bug, check whether real UI paths reach it (for example an `onBlur` that commits editing before a toolbar click; a delete button limited to `selectedCell` cannot pass an arbitrary row). Modeling notes: arrow functions plus `.map`/`.filter` inside actions transpile fine, and a 2x2 `('' | 'a')[][]` state space still runs fast (95 states, depth 3).

## Limits to state when reporting

- All bounds are finite by construction; a pass is a bounded proof, not a universal one. Include value ranges, array lengths and step depth when summarising a verification.
- The model is a hand-written rewrite of a slice of logic; logic can drift. Do not claim the production file itself is verified.
- Async functions are classified as checks (they return a promise), not actions — model the synchronous state machine underneath instead of async I/O flows.
- Class instances are not among the modelled types (only literals, booleans, numbers, strings, unions/objects/tuples/arrays); model plain data.
- Keep models self-contained: the CLI transpiles the single given file, so do not rely on importing project modules into the model.
