---
name: exam integrity
description: Rules for keeping certification (mock-exam) sessions tamper-proof and leak-free in the api-server exam-session/question routes.
---

Certification ("certification" mode) sessions must give NO correctness or answer-key
signal until the session is submitted, and results must be immutable after completion.

**Why:** Code review repeatedly found leaks/tampering vectors that let a user recover
answer keys mid-exam or inflate their score. Each new endpoint touching questions or
sessions reopened the hole from a different angle.

**How to apply** — for any route that reads/writes questions, options, or exam sessions:
- Answer submission in certification mode returns a constant non-revealing payload
  (no real isCorrect, no correctOptionIds, no explanation). Practice mode may reveal.
- Any summary/review endpoint must 409 (or redact) for an in-progress certification
  session; only allow full review once status === "completed".
- Validate questionId ∈ session.questionIds and that selectedOptionIds belong to that
  question; score only in-session questions (a Set over session.questionIds).
- Completed sessions are immutable: answers/submit must 409 unless status ===
  "in_progress"; make the submit transition atomic (UPDATE ... WHERE status='in_progress'
  and check a row came back) to close concurrent-submit TOCTOU.
- The AI explain endpoint must 409 if the question is in any of the requester's own
  in-progress certification sessions — otherwise it becomes an answer-key oracle.
- Manager-only data (e.g. /dashboard/team) needs a backend role gate; frontend nav
  hiding is not authorization. First JIT-provisioned user is bootstrapped to "manager"
  under a pg_advisory_xact_lock + transaction so concurrent first sign-ins can't both win.
