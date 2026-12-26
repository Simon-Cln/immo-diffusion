# 0001 — Reposition as constrained local generation with verification

## Context
The repository presents a staging studio but contains no model: analysis,
segmentation, scene graph, generation and quality control are simulated.
Generation quality alone is a commodity; what is unsolved and unmeasured is
structural faithfulness of edits to interior photographs.

## Decision
Rebuild around one question: can a room be furnished locally while its
structure provably stays put, and how far do open editors move it otherwise?
The product is the constrained generator plus the verifier; the benchmark is
the evidence.

## Consequences
- The mock platform (projects, exports, repair stubs, providers) is removed.
- The project is judged on measured results, including negative ones.
- No claim of legal compliance is made; the tool produces evidence.
