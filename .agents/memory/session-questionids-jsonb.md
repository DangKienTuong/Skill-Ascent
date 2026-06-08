---
name: session questionIds is jsonb
description: How exam_sessions.question_ids is stored and how to mutate it safely in the api-server exam-session routes.
---

`exam_sessions.question_ids` is a **jsonb** column typed `number[]` (default `[]`),
NOT a native Postgres integer array.

**Why:** A "fix" used Postgres array functions (`array_append`, `<> ALL`,
`array_length`) on it and the query failed at runtime with
`op ANY/ALL (array) requires array on right side`. The column is jsonb, so array
operators do not apply.

**How to apply** — when mutating question_ids in SQL:
- Append a scalar: `question_ids || to_jsonb(<id>::int)` (jsonb concat appends a
  scalar onto a jsonb array).
- Membership / duplicate guard: `NOT (question_ids @> to_jsonb(<id>::int))`.
- Length: `jsonb_array_length(question_ids)` (works because default is `[]`, not null).

For the adaptive-practice `next-question` append, make it a compare-and-swap so
only one logical advancement wins under concurrent calls: read the array length at
the start of the handler, then `UPDATE ... WHERE jsonb_array_length(question_ids) =
<pre-read length> AND status='in_progress'` and use `.returning()`; zero rows back
means a concurrent request advanced first → respond 409 and let the client retry.

Adaptive scoring fairness: the session seeds with 1 question and `totalQuestions` =
target; the score denominator is `totalQuestions`. If the question pool is exhausted
before reaching target, shrink `totalQuestions` to the delivered count
(`question_ids` length) before returning `done:true`, or the user is unfairly graded
against questions they were never shown.
