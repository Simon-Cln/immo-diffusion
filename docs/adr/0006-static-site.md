# 0006 — Public site is static, with recorded runs; no hosted GPU

## Context
A hosted generator costs money, invites abuse and adds nothing to the
research claim.

## Decision
The public site is a static export served from GitHub Pages. It presents the
method, the benchmark report and a set of recorded runs that can be explored
(comparator, layers, checks, residual trace). Generation happens only on the
visitor's own machine through the CLI or the local studio.

## Consequences
- Zero running cost; the demo cannot go down with a provider.
- Everything shown publicly is a real recorded run, never a simulation.
- "Try it on your photo" requires a local install; this is stated plainly.
