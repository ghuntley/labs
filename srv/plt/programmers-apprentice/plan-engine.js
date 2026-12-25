// Pure plan-calculus & knowledge-based editing engine grounded in
// Richard C. Waters, "A Knowledge-Based Program Editor" (IJCAI-81, pp. 920-925).

export const DEFAULT_BUCKETS = [
  [
    "NIL",
    "A",
    "E",
    "I",
    "M"
  ],
  [
    "NIL",
    "B",
    "F",
    "J",
    "N"
  ],
  [
    "NIL",
    "C",
    "G"
  ],
  [
    "NIL",
    "D",
    "H",
    "L"
  ]
];
export const DEFAULT_VECTOR = [3,-2,5,1,4,-1];
export const ARCHITECTURE_MODULES = [
  {
    "id": "analyzer",
    "name": "Analyzer",
    "role": "Program text → Segmented Plan",
    "stages": [
      "1. Source translation: parses Fortran, Cobol, or Lisp into a Lisp-like intermediate form.",
      "2. Surface analysis: evaluates control & data flow into a flat graph of primitive terminal segments.",
      "3. Segmentation: groups tightly interacting segments bottom-up using six Plan Building Methods (PBMs) — decomposing loops into temporal-sequence fragments."
    ],
    "why": "Because the Analyzer recovers plans from existing text, the PA can edit programs that were never originally written inside the system."
  },
  {
    "id": "plan",
    "name": "Plan",
    "role": "Canonical data-flow + control-flow graph",
    "stages": [
      "Explicit arcs: every data communication and control transfer is a local arc between input/output ports.",
      "Additivity: two plan regions without connecting arcs cannot interfere — no hidden variable-name collisions.",
      "Substitutability: any intermediate segment can be replaced by an externally equivalent segment without rippling outside."
    ],
    "why": "Programs that differ only in variable names, expression nesting, or loop syntax map to the same canonical plan."
  },
  {
    "id": "coder",
    "name": "Coder",
    "role": "Segmented Plan → Surface Code (Lisp)",
    "stages": [
      "Maps terminal segments to function calls and intermediate PBM segments to structured forms (e.g. COND, PROG).",
      "Allocates minimal variables: prefers nested expressions first, then reuses mnemonic names without conflicts.",
      "Fuses loop fragments back into one loop by ordering consumers after producers and scoping filter outputs under COND."
    ],
    "why": "Designed to emit legible code even for fragmentary plans (using placeholders like ..initial-list.. and PSETQ)."
  },
  {
    "id": "library",
    "name": "Plan Library",
    "role": "Reusable algorithmic clichés",
    "stages": [
      "Stores both the 6 PBMs (expression, predicate, conditional, loop, …) and domain clichés (trailing-pointer-list-enumeration, splice-out, summation, filter).",
      "Fragments need not be syntactically complete code — a generator or filter is a valid reusable plan on its own.",
      "Additivity lets clichés snap together by port wiring without renaming variables."
    ],
    "why": "Unlike syntax editors that only know language grammar rules, the Plan Library captures algorithmic idioms."
  },
  {
    "id": "editor",
    "name": "Plan Editor",
    "role": "Role-based & non-local modification",
    "stages": [
      "Reference by algorithmic role ('the test of the terminator', 'it'), not line numbers or parse-tree paths.",
      "Top-down construction via 'define' and 'implement' commands pulling clichés from the library.",
      "Non-local edits ('share', 'add', 'remove', 'replace') and inspection ('what needs to be done?', 'describe')."
    ],
    "why": "Non-local edits like hoisting and sharing two CDR calls across loop boundaries become safe, mechanical graph rewrites."
  }
];
export const SCENARIO_FRAMES = [
  {
    "id": 1,
    "short": "Frame 1 · Define",
    "title": "Pull a cliché from the Plan Library",
    "command": [
      "Define a program DELETE with parameter SYMBOL.",
      "Implement it as a trailing-pointer-list-enumeration."
    ],
    "focusLabel": "the initial-list of the trailing-pointer-list-enumeration",
    "summary": "The programmer names an algorithmic cliché rather than typing a loop skeleton. The Coder emits legible fragmentary Lisp with PSETQ and an explicit placeholder (..initial-list..) for the open input port.",
    "delta": "1 cliché instantiated · 1 open port (initial-list) · 2 CDR calls",
    "sideEffectTrace": false,
    "nodes": [
      {
        "id": "sym",
        "label": "SYMBOL",
        "sub": "input port",
        "x": 52,
        "y": 52,
        "kind": "port"
      },
      {
        "id": "init",
        "label": "..initial-list..",
        "sub": "open slot (it)",
        "x": 52,
        "y": 158,
        "kind": "open",
        "focus": true
      },
      {
        "id": "cdr1",
        "label": "CDR #1",
        "sub": "init CURRENT",
        "x": 255,
        "y": 105,
        "kind": "seg"
      },
      {
        "id": "loop",
        "label": "LOOP",
        "sub": "PREV / CURRENT",
        "x": 435,
        "y": 105,
        "kind": "pbm"
      },
      {
        "id": "nullt",
        "label": "NULL CURRENT",
        "sub": "terminator",
        "x": 435,
        "y": 205,
        "kind": "test"
      },
      {
        "id": "cdr2",
        "label": "CDR #2",
        "sub": "step pointers",
        "x": 615,
        "y": 105,
        "kind": "seg"
      }
    ],
    "edges": [
      {
        "from": "init",
        "to": "cdr1",
        "type": "data",
        "label": "list"
      },
      {
        "from": "init",
        "to": "loop",
        "type": "data",
        "label": "PREV"
      },
      {
        "from": "cdr1",
        "to": "loop",
        "type": "data",
        "label": "CURRENT"
      },
      {
        "from": "loop",
        "to": "nullt",
        "type": "ctrl",
        "label": "test"
      },
      {
        "from": "loop",
        "to": "cdr2",
        "type": "data",
        "label": "step"
      },
      {
        "from": "cdr2",
        "to": "loop",
        "type": "ctrl",
        "label": "next"
      }
    ],
    "lisp": "(DEFINE DELETE (SYMBOL)\n  (PROG (PREV CURRENT)\n    (PSETQ PREV <mark>..initial-list..</mark>\n           CURRENT (CDR <mark>..initial-list..</mark>))\n  LP\n    (COND ((NULL CURRENT) (RETURN)))\n    (PSETQ PREV CURRENT\n           CURRENT (CDR CURRENT))\n    (GO LP)))",
    "js": "function deleteSymbol(symbol) {\n  let prev = <mark>/* ..initial-list.. */</mark>;\n  let current = prev.next; // CDR #1\n  while (current !== null) {\n    prev = current;\n    current = current.next; // CDR #2\n  }\n}",
    "note": "Waters notes that PSETQ (parallel assignment) lets the Coder avoid prematurely committing to an evaluation order while the plan is still incomplete."
  },
  {
    "id": 2,
    "short": "Frame 2 · Fill slot",
    "title": "Top-down refinement with (HASH SYMBOL)",
    "command": [
      "Implement it as (HASH SYMBOL)."
    ],
    "focusLabel": "the initial-list (HASH SYMBOL) of DELETE",
    "summary": "Filling the open initial-list slot with (HASH SYMBOL) runs the Analyzer on that expression. Because HASH is already in the workspace, the Plan automatically discovers its free variable inputs TBL and TBLSIZE.",
    "delta": "0 open list slots · +2 free inputs inferred (TBL, TBLSIZE)",
    "sideEffectTrace": false,
    "nodes": [
      {
        "id": "sym",
        "label": "SYMBOL",
        "sub": "param",
        "x": 52,
        "y": 52,
        "kind": "port"
      },
      {
        "id": "tbl",
        "label": "TBL, TBLSIZE",
        "sub": "free inputs",
        "x": 52,
        "y": 158,
        "kind": "free"
      },
      {
        "id": "hash",
        "label": "HASH",
        "sub": "bucket lookup (it)",
        "x": 230,
        "y": 105,
        "kind": "seg",
        "focus": true
      },
      {
        "id": "cdr1",
        "label": "CDR #1",
        "sub": "init CURRENT",
        "x": 390,
        "y": 52,
        "kind": "seg"
      },
      {
        "id": "loop",
        "label": "LOOP",
        "sub": "PREV / CURRENT",
        "x": 540,
        "y": 105,
        "kind": "pbm"
      },
      {
        "id": "cdr2",
        "label": "CDR #2",
        "sub": "step pointers",
        "x": 540,
        "y": 205,
        "kind": "seg"
      }
    ],
    "edges": [
      {
        "from": "sym",
        "to": "hash",
        "type": "data",
        "label": "SYMBOL"
      },
      {
        "from": "tbl",
        "to": "hash",
        "type": "data",
        "label": "free"
      },
      {
        "from": "hash",
        "to": "cdr1",
        "type": "data",
        "label": "bucket"
      },
      {
        "from": "hash",
        "to": "loop",
        "type": "data",
        "label": "PREV"
      },
      {
        "from": "cdr1",
        "to": "loop",
        "type": "data",
        "label": "CURRENT"
      },
      {
        "from": "loop",
        "to": "cdr2",
        "type": "data",
        "label": "step"
      },
      {
        "from": "cdr2",
        "to": "loop",
        "type": "ctrl",
        "label": "next"
      }
    ],
    "lisp": "(DEFINE DELETE (SYMBOL)\n  (PROG (PREV CURRENT)\n    (SETQ PREV <mark>(HASH SYMBOL)</mark>)\n    (SETQ CURRENT (CDR PREV))\n  LP\n    (COND ((NULL CURRENT) (RETURN)))\n    (PSETQ PREV CURRENT\n           CURRENT (CDR CURRENT))\n    (GO LP)))",
    "js": "function deleteSymbol(symbol) {\n  let prev = <mark>hash(symbol)</mark>; // reads TBL, TBLSIZE\n  let current = prev.next; // CDR #1\n  while (current !== null) {\n    prev = current;\n    current = current.next; // CDR #2\n  }\n}",
    "note": "Literal code and library clichés mix freely: the Analyzer converts (HASH SYMBOL) into a plan segment and wires its ports."
  },
  {
    "id": 3,
    "short": "Frame 3 · Share",
    "title": "Non-local plan edit: share the two CDRs",
    "command": [
      "Share the two instances of CDR."
    ],
    "focusLabel": "the shared CDR segment at top of loop",
    "summary": "The programmer dislikes having two separate CDR calls (one before the loop, one at the bottom). Because data-flow arcs are explicit, the Plan Editor proves sharing is safe, hoists CDR to the top of the loop, and the Coder rewrites the loop structure automatically.",
    "delta": "2 CDR segments → 1 shared CDR · loop hoisted · 0 var conflicts",
    "sideEffectTrace": false,
    "nodes": [
      {
        "id": "sym",
        "label": "SYMBOL",
        "sub": "param",
        "x": 52,
        "y": 52,
        "kind": "port"
      },
      {
        "id": "tbl",
        "label": "TBL, TBLSIZE",
        "sub": "free inputs",
        "x": 52,
        "y": 158,
        "kind": "free"
      },
      {
        "id": "hash",
        "label": "HASH",
        "sub": "bucket head",
        "x": 225,
        "y": 105,
        "kind": "seg"
      },
      {
        "id": "cdr",
        "label": "CDR (shared)",
        "sub": "hoisted (it)",
        "x": 405,
        "y": 105,
        "kind": "shared",
        "focus": true
      },
      {
        "id": "nullt",
        "label": "NULL CURRENT",
        "sub": "terminator",
        "x": 585,
        "y": 60,
        "kind": "test"
      },
      {
        "id": "step",
        "label": "PREV ← CURRENT",
        "sub": "loop step",
        "x": 585,
        "y": 185,
        "kind": "seg"
      }
    ],
    "edges": [
      {
        "from": "sym",
        "to": "hash",
        "type": "data",
        "label": "SYMBOL"
      },
      {
        "from": "tbl",
        "to": "hash",
        "type": "data",
        "label": "free"
      },
      {
        "from": "hash",
        "to": "cdr",
        "type": "data",
        "label": "init PREV"
      },
      {
        "from": "cdr",
        "to": "nullt",
        "type": "data",
        "label": "CURRENT"
      },
      {
        "from": "nullt",
        "to": "step",
        "type": "ctrl",
        "label": "not null"
      },
      {
        "from": "step",
        "to": "cdr",
        "type": "data",
        "label": "next PREV"
      }
    ],
    "lisp": "(DEFINE DELETE (SYMBOL)\n  (PROG (PREV CURRENT)\n    (SETQ PREV (HASH SYMBOL))\n  LP\n    <mark>(SETQ CURRENT (CDR PREV))</mark>\n    (COND ((NULL CURRENT) (RETURN)))\n    (SETQ PREV CURRENT)\n    (GO LP)))",
    "js": "function deleteSymbol(symbol) {\n  let prev = hash(symbol);\n  while (true) {\n    <mark>const current = prev.next;</mark> // single shared CDR\n    if (current === null) return;\n    prev = current;\n  }\n}",
    "note": "A text or AST editor cannot verify whether sharing two calls across a loop boundary is safe; explicit plan arcs make the safety check local."
  },
  {
    "id": 4,
    "short": "Frame 4 · Branch",
    "title": "Add a second terminator — loop becomes a COND test",
    "command": [
      "Add a terminator to the loop.",
      "Implement the test of it as (EQ (CAR CURRENT) SYMBOL)."
    ],
    "focusLabel": "the test (EQ (CAR CURRENT) SYMBOL) of the second terminator",
    "summary": "Adding a second exit means the loop now terminates for two distinct reasons (end-of-bucket vs symbol-found). The Plan Editor automatically embeds the loop inside a conditional with two open exit action slots and notifies the user of the extra nesting.",
    "delta": "2 loop exits → wrapped in COND · 2 open exit actions",
    "sideEffectTrace": false,
    "nodes": [
      {
        "id": "hash",
        "label": "HASH",
        "sub": "bucket head",
        "x": 52,
        "y": 110,
        "kind": "seg"
      },
      {
        "id": "cdr",
        "label": "CDR (shared)",
        "sub": "CURRENT",
        "x": 210,
        "y": 110,
        "kind": "shared"
      },
      {
        "id": "nullt",
        "label": "NULL CURRENT",
        "sub": "exit 1",
        "x": 390,
        "y": 48,
        "kind": "test"
      },
      {
        "id": "eqt",
        "label": "EQ CAR SYMBOL",
        "sub": "exit 2 (it)",
        "x": 390,
        "y": 175,
        "kind": "test",
        "focus": true
      },
      {
        "id": "act1",
        "label": "..not-found..",
        "sub": "open action 1",
        "x": 590,
        "y": 48,
        "kind": "open"
      },
      {
        "id": "act2",
        "label": "..found..",
        "sub": "open action 2",
        "x": 590,
        "y": 175,
        "kind": "open"
      }
    ],
    "edges": [
      {
        "from": "hash",
        "to": "cdr",
        "type": "data",
        "label": "PREV"
      },
      {
        "from": "cdr",
        "to": "nullt",
        "type": "data",
        "label": "CURRENT"
      },
      {
        "from": "cdr",
        "to": "eqt",
        "type": "data",
        "label": "CURRENT"
      },
      {
        "from": "nullt",
        "to": "act1",
        "type": "ctrl",
        "label": "true"
      },
      {
        "from": "eqt",
        "to": "act2",
        "type": "ctrl",
        "label": "true"
      }
    ],
    "lisp": "(DEFINE DELETE (SYMBOL)\n  (PROG (PREV CURRENT)\n    (SETQ PREV (HASH SYMBOL))\n  LP\n    (SETQ CURRENT (CDR PREV))\n    (COND ((NULL CURRENT) (RETURN ..not-found-action..))\n          (<mark>(EQ (CAR CURRENT) SYMBOL)</mark>\n           (RETURN ..found-action..)))\n    (SETQ PREV CURRENT)\n    (GO LP)))",
    "js": "function deleteSymbol(symbol) {\n  let prev = hash(symbol);\n  while (true) {\n    const current = prev.next;\n    if (current === null) return /* ..not-found.. */;\n    if (<mark>current.car === symbol</mark>) return /* ..found.. */;\n    prev = current;\n  }\n}",
    "note": "System notice: 'Embedding the loop as the test of a conditional so the two terminations can perform separate actions.'"
  },
  {
    "id": 5,
    "short": "Frame 5 · Splice-out",
    "title": "Ask what's missing, then apply the splice-out cliché",
    "command": [
      "What needs to be done?",
      "Implement the found-action as a splice-out of CURRENT from PREV.",
      "Implement the not-found-action as NIL."
    ],
    "focusLabel": "the splice-out cliché (RPLACD PREV (CDR CURRENT))",
    "summary": "The PA tracks every unfinished port in the plan and reports the two missing exit actions. Referring to the library cliché 'splice-out' wires RPLACD PREV (CDR CURRENT) straight into the found branch.",
    "delta": "0 open slots · program complete · RPLACD side-effect added",
    "sideEffectTrace": false,
    "nodes": [
      {
        "id": "hash",
        "label": "HASH",
        "sub": "bucket head",
        "x": 52,
        "y": 110,
        "kind": "seg"
      },
      {
        "id": "cdr",
        "label": "CDR (shared)",
        "sub": "CURRENT",
        "x": 210,
        "y": 110,
        "kind": "shared"
      },
      {
        "id": "nullt",
        "label": "NULL CURRENT",
        "sub": "exit 1",
        "x": 390,
        "y": 48,
        "kind": "test"
      },
      {
        "id": "eqt",
        "label": "EQ CAR SYMBOL",
        "sub": "exit 2",
        "x": 390,
        "y": 175,
        "kind": "test"
      },
      {
        "id": "nil",
        "label": "NIL",
        "sub": "not-found",
        "x": 590,
        "y": 48,
        "kind": "seg"
      },
      {
        "id": "splice",
        "label": "RPLACD",
        "sub": "splice-out (it)",
        "x": 590,
        "y": 175,
        "kind": "mut",
        "focus": true
      }
    ],
    "edges": [
      {
        "from": "hash",
        "to": "cdr",
        "type": "data",
        "label": "PREV"
      },
      {
        "from": "cdr",
        "to": "nullt",
        "type": "data",
        "label": "CURRENT"
      },
      {
        "from": "cdr",
        "to": "eqt",
        "type": "data",
        "label": "CURRENT"
      },
      {
        "from": "nullt",
        "to": "nil",
        "type": "ctrl",
        "label": "true"
      },
      {
        "from": "eqt",
        "to": "splice",
        "type": "ctrl",
        "label": "true"
      },
      {
        "from": "cdr",
        "to": "splice",
        "type": "data",
        "label": "PREV, CURRENT"
      }
    ],
    "lisp": "(DEFINE DELETE (SYMBOL)\n  (PROG (PREV CURRENT)\n    (SETQ PREV (HASH SYMBOL))\n  LP\n    (SETQ CURRENT (CDR PREV))\n    (COND ((NULL CURRENT) (RETURN NIL))\n          ((EQ (CAR CURRENT) SYMBOL)\n           <mark>(RPLACD PREV (CDR CURRENT))</mark>\n           (RETURN)))\n    (SETQ PREV CURRENT)\n    (GO LP)))",
    "js": "function deleteSymbol(symbol) {\n  let prev = hash(symbol);\n  while (true) {\n    const current = prev.next;\n    if (current === null) return null;\n    if (current.car === symbol) {\n      <mark>prev.next = current.next;</mark> // splice-out cliché\n      return;\n    }\n    prev = current;\n  }\n}",
    "note": "Every bucket starts with a header cell of NIL (Figure 4), so splice-out works uniformly even when deleting the first real symbol in a bucket."
  },
  {
    "id": 6,
    "short": "Frame 6 · Describe",
    "title": "Automatic side-effect deduction back to TBL",
    "command": [
      "Describe the inputs and outputs of DELETE.",
      "Show the source of the side-effect output TBL."
    ],
    "focusLabel": "source of side-effect output TBL → (RPLACD PREV (CDR CURRENT))",
    "summary": "Even though TBL never appears in DELETE's text, the PA deduces that TBL is both a free-variable input AND a side-effect output: RPLACD mutates PREV, which is a CDR-chain inside the bucket returned by (HASH SYMBOL), which is an element of vector TBL.",
    "delta": "Inputs: SYMBOL, TBL, TBLSIZE · Side-effect output: TBL*",
    "sideEffectTrace": true,
    "nodes": [
      {
        "id": "tbl",
        "label": "TBL",
        "sub": "free input",
        "x": 52,
        "y": 110,
        "kind": "trace"
      },
      {
        "id": "hash",
        "label": "HASH",
        "sub": "ARRAYFETCH TBL",
        "x": 205,
        "y": 110,
        "kind": "trace"
      },
      {
        "id": "prev",
        "label": "PREV",
        "sub": "CDR* of bucket",
        "x": 365,
        "y": 110,
        "kind": "trace"
      },
      {
        "id": "splice",
        "label": "RPLACD",
        "sub": "source (it)",
        "x": 525,
        "y": 110,
        "kind": "mut",
        "focus": true
      },
      {
        "id": "tblout",
        "label": "TBL*",
        "sub": "side-effect out",
        "x": 660,
        "y": 110,
        "kind": "trace"
      }
    ],
    "edges": [
      {
        "from": "tbl",
        "to": "hash",
        "type": "trace",
        "label": "bucket"
      },
      {
        "from": "hash",
        "to": "prev",
        "type": "trace",
        "label": "CDR chain"
      },
      {
        "from": "prev",
        "to": "splice",
        "type": "trace",
        "label": "mutates"
      },
      {
        "from": "splice",
        "to": "tblout",
        "type": "trace",
        "label": "modifies TBL"
      }
    ],
    "lisp": "(DEFINE DELETE (SYMBOL)\n  (PROG (PREV CURRENT)\n    (SETQ PREV (HASH SYMBOL))\n  LP\n    (SETQ CURRENT (CDR PREV))\n    (COND ((NULL CURRENT) (RETURN NIL))\n          ((EQ (CAR CURRENT) SYMBOL)\n           <mark>(RPLACD PREV (CDR CURRENT))</mark>  ;; ← side-effects TBL\n           (RETURN)))\n    (SETQ PREV CURRENT)\n    (GO LP)))",
    "js": "// Deduced signature:\n// Inputs:  SYMBOL (param), TBL (free), TBLSIZE (free)\n// Outputs: NIL (return), TBL* (side-effect via splice-out)\nfunction deleteSymbol(symbol) {\n  let prev = hash(symbol);\n  while (true) {\n    const current = prev.next;\n    if (current === null) return null;\n    if (current.car === symbol) {\n      <mark>prev.next = current.next;</mark> // ← mutates bucket inside TBL\n      return;\n    }\n    prev = current;\n  }\n}",
    "note": "Rule used by the PA: if a program side-effects part of a structure (PREV), the enclosing structure (TBL) is also side-effected."
  }
];

export const LOOP_GENERATORS = {
  index: { id: "index", label: "Count 1, 2, 3…", desc: "Generates unbounded integer indices {1, 2, …}" },
  evens: { id: "evens", label: "Even indices 2, 4, 6…", desc: "Generates even indices {2, 4, 6, …}" },
};

export const LOOP_TERMINATORS = {
  length: { id: "length", label: "Stop at i > N", desc: "Truncates stream when index exceeds vector length N" },
  zero: { id: "zero", label: "Stop at A[i] == 0 or i > N", desc: "Stops early on sentinel 0 or end of vector" },
  first4: { id: "first4", label: "Stop at i > 4", desc: "Truncates stream to at most the first 4 elements" },
};

export const LOOP_FILTERS = {
  positive: { id: "positive", label: "A[i] > 0 (positive)", desc: "Passes only indices whose vector element is positive" },
  none: { id: "none", label: "None (pass all)", desc: "Filter removed — every index passes straight to accumulator" },
  evenVal: { id: "evenVal", label: "A[i] % 2 == 0 (even)", desc: "Passes only indices whose vector element is even" },
};

export const LOOP_ACCUMULATORS = {
  sum: { id: "sum", label: "Sum (+)", init: 0, op: "+", desc: "Accumulates the sum of A[i]" },
  product: { id: "product", label: "Product (×)", init: 1, op: "*", desc: "Accumulates the product of A[i]" },
  max: { id: "max", label: "Maximum", init: null, op: "max", desc: "Tracks the maximum value of A[i]" },
  count: { id: "count", label: "Count", init: 0, op: "count", desc: "Counts how many items pass through the stream" },
};

export function evaluateLoopPlan(config, vec = DEFAULT_VECTOR) {
  const genId = config.generator || "index";
  const termId = config.terminator || "length";
  const filtId = config.filter || "positive";
  const accId = config.accumulator || "sum";
  const n = vec.length;

  const generated = [];
  const step = genId === "evens" ? 2 : 1;
  const start = genId === "evens" ? 2 : 1;
  for (let i = start; i <= n + 2; i += step) generated.push(i);

  const truncated = [];
  for (let k = 0; k < generated.length; k++) {
    const idx = generated[k];
    if (idx > n) break;
    if (termId === "first4" && idx > 4) break;
    if (termId === "zero" && vec[idx - 1] === 0) break;
    truncated.push(idx);
  }

  const filtered = [];
  for (let k = 0; k < truncated.length; k++) {
    const idx = truncated[k];
    const val = vec[idx - 1];
    if (filtId === "none") filtered.push({ idx, val });
    else if (filtId === "positive" && val > 0) filtered.push({ idx, val });
    else if (filtId === "evenVal" && val % 2 === 0) filtered.push({ idx, val });
  }

  let result;
  if (accId === "sum") {
    result = 0;
    for (let k = 0; k < filtered.length; k++) result += filtered[k].val;
  } else if (accId === "product") {
    result = 1;
    for (let k = 0; k < filtered.length; k++) result *= filtered[k].val;
  } else if (accId === "max") {
    result = filtered.length === 0 ? null : filtered[0].val;
    for (let k = 1; k < filtered.length; k++) {
      if (filtered[k].val > result) result = filtered[k].val;
    }
  } else {
    result = filtered.length;
  }

  const norm = { generator: genId, terminator: termId, filter: filtId, accumulator: accId };
  return {
    config: norm,
    vector: vec.slice(),
    generated,
    truncated,
    filtered,
    result,
    lisp: synthesizeLoopLisp(norm),
    js: synthesizeLoopJs(norm),
  };
}

export function synthesizeLoopLisp(cfg) {
  const start = cfg.generator === "evens" ? 2 : 1;
  const inc = cfg.generator === "evens" ? "(PLUS I 2)" : "(ADD1 I)";
  const stopTest = cfg.terminator === "first4"
    ? "(OR (GREATERP I 4) (GREATERP I N))"
    : cfg.terminator === "zero"
    ? "(OR (GREATERP I N) (ZEROP (AREF A I)))"
    : "(GREATERP I N)";
  const accVar = cfg.accumulator === "sum" ? "SUM" : cfg.accumulator === "product" ? "PROD" : cfg.accumulator === "max" ? "BEST" : "CNT";
  const accInit = cfg.accumulator === "product" ? "1" : cfg.accumulator === "max" ? "NIL" : "0";
  const accStep = cfg.accumulator === "sum"
    ? "(SETQ SUM (PLUS SUM (AREF A I)))"
    : cfg.accumulator === "product"
    ? "(SETQ PROD (TIMES PROD (AREF A I)))"
    : cfg.accumulator === "max"
    ? "(COND ((OR (NULL BEST) (GREATERP (AREF A I) BEST)) (SETQ BEST (AREF A I))))"
    : "(SETQ CNT (ADD1 CNT))";
  let bodyLine = "    " + accStep;
  if (cfg.filter === "positive") bodyLine = "    (COND ((GREATERP (AREF A I) 0)\n           " + accStep + "))";
  else if (cfg.filter === "evenVal") bodyLine = "    (COND ((ZEROP (REMAINDER (AREF A I) 2))\n           " + accStep + "))";
  return [
    "(PROG (I " + accVar + ")",
    "    (SETQ I " + start + ")",
    "    (SETQ " + accVar + " " + accInit + ")",
    "  LP",
    "    (COND (" + stopTest + " (RETURN " + accVar + ")))",
    bodyLine,
    "    (SETQ I " + inc + ")",
    "    (GO LP))",
  ].join("\n");
}

export function synthesizeLoopJs(cfg) {
  const start = cfg.generator === "evens" ? 2 : 1;
  const inc = cfg.generator === "evens" ? "i += 2" : "i += 1";
  const stopExpr = cfg.terminator === "first4"
    ? "i <= Math.min(4, A.length)"
    : cfg.terminator === "zero"
    ? "i <= A.length && A[i - 1] !== 0"
    : "i <= A.length";
  const accVar = cfg.accumulator === "sum" ? "sum" : cfg.accumulator === "product" ? "prod" : cfg.accumulator === "max" ? "best" : "count";
  const accInit = cfg.accumulator === "product" ? "1" : cfg.accumulator === "max" ? "null" : "0";
  const accStmt = cfg.accumulator === "sum"
    ? "sum += A[i - 1];"
    : cfg.accumulator === "product"
    ? "prod *= A[i - 1];"
    : cfg.accumulator === "max"
    ? "if (best === null || A[i - 1] > best) best = A[i - 1];"
    : "count += 1;";
  let inner = "  " + accStmt;
  if (cfg.filter === "positive") inner = "  if (A[i - 1] > 0) {\n    " + accStmt + "\n  }";
  else if (cfg.filter === "evenVal") inner = "  if (A[i - 1] % 2 === 0) {\n    " + accStmt + "\n  }";
  return [
    "let " + accVar + " = " + accInit + ";",
    "for (let i = " + start + "; " + stopExpr + "; " + inc + ") {",
    inner,
    "}",
    "return " + accVar + ";",
  ].join("\n");
}

export function simulateHashDelete(buckets, symbol) {
  const sym = String(symbol || "").trim().toUpperCase();
  const next = buckets.map((b) => b.slice());
  if (!sym) {
    return { buckets: next, found: false, bucketIndex: -1, steps: [], summary: "Pick a symbol to run DELETE." };
  }
  const bucketIndex = (sym.charCodeAt(0) - 65 + 400) % next.length;
  const bucket = next[bucketIndex];
  const steps = [];
  let prevIdx = 0;
  let found = false;
  while (true) {
    const curIdx = prevIdx + 1;
    if (curIdx >= bucket.length) {
      steps.push({ prev: bucket[prevIdx], current: "NIL", match: false, action: "NULL CURRENT → return NIL" });
      break;
    }
    const curVal = bucket[curIdx];
    if (curVal === sym) {
      steps.push({
        prev: bucket[prevIdx],
        current: curVal,
        match: true,
        action: "EQ (CAR CURRENT) " + sym + " → RPLACD PREV (CDR CURRENT)",
      });
      bucket.splice(curIdx, 1);
      found = true;
      break;
    }
    steps.push({
      prev: bucket[prevIdx],
      current: curVal,
      match: false,
      action: "advance PREV ← " + curVal,
    });
    prevIdx = curIdx;
  }
  const summary = found
    ? "Deleted " + sym + " from bucket " + bucketIndex + " in " + steps.length + " step(s); TBL side-effected via RPLACD."
    : sym + " not present in bucket " + bucketIndex + "; returned NIL without mutating TBL.";
  return { buckets: next, found, bucketIndex, steps, summary };
}