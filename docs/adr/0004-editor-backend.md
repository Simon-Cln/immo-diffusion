# 0004 — Open-weight editor behind a backend protocol; spike before commitment

## Context
Target hardware is an Apple-silicon laptop and one 12 GB GPU. Candidate
editors with permissive licences exist, but memory use and speed on this
hardware are known only from third-party figures, and per-step hooks are not
confirmed.

## Decision
Generation sits behind one protocol with two adapters (MLX, CUDA). Before any
other generation work, a time-boxed spike measures on the real hardware:
whether the candidate loads, time per image, peak memory, determinism for a
fixed seed, and whether a per-step callback is available. The model choice is
recorded in a follow-up ADR with those measurements.

## Consequences
- Verification and the benchmark harness can be built and tested without any
  model.
- If no candidate fits, the project still delivers the verifier and the
  benchmark on images produced elsewhere.
- Non-commercial model licences are excluded from the default path.
