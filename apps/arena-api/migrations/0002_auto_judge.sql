-- Automatic equivalence judge (docs/plan/phase-6.md §6.2.2, 2026-12-01). The team cannot review
-- attempts by hand, so a model judges them; the presenter can still override from /admin.

-- Who set `review`: 'ai', 'presenter', or NULL while pending / for blocked attempts.
ALTER TABLE submissions ADD COLUMN reviewed_by TEXT;
-- Why the judge left an attempt pending: no-binding | sensitive | invalid | error.
ALTER TABLE submissions ADD COLUMN judge_skip TEXT;
