# 0005: Thin early slices for cross-phase MVP dependencies

- Status: Proposed, for owner approval at each affected phase
- Date: 2026-12-01

The baseline keeps every department (owner decision 2026-12-01: full scope).
Some MVP requirements sit in later phases than the features that depend on
them. Rather than drop or silently reorder scope, build a thin slice early and
complete it in its own phase:

| Needed by                       | Slice                                                                | Completed in                       |
| ------------------------------- | -------------------------------------------------------------------- | ---------------------------------- |
| Phase 02 company accounts       | Minimal entitlement model (plan, seats, feature flags)               | Phase 18                           |
| Phases 05 and 08 customer links | Basic secure customer page for estimate approval and invoice payment | Phase 12                           |
| Phase 07 field work             | Offline sync foundation (no phase of its own)                        | Phase 07, then every field feature |
| MVP calculators and basic AI    | Basic calculators and AI chat behind the gateway                     | Phases 14 and 15                   |
