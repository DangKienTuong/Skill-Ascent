---
name: Coach personalization via learner context
description: How the AI coach chat is grounded in the asking user's own progress, and where the static per-question explanation actually comes from
---

The coach chat (SSE stream route) is personalized by injecting a learner-specific
system message (readiness score, weak/strong topics, recent scores, in-progress
sessions) built from `getReadiness`/exam session history, in addition to the
existing RAG study-library context. This must stay scoped to the requesting
`userId` only — never blend in another learner's stats.

**Why:** a generic coach answer that ignores the asker's own weak areas/level
was treated as a product bug, not just a nice-to-have; the fix must not leak
cross-user data while doing so.

**How to apply:** when extending coach or other tutoring AI system prompts,
add a dedicated learner-profile system message alongside (not instead of) the
existing RAG context, wrap the lookup in try/catch so a failure degrades to a
non-personalized reply rather than breaking the chat.

Separately: the per-question "explanation" shown right after answering a
practice question was already static/persisted (the `explanation` field
returned by the answer-submission endpoint, sourced from the question row) —
a second live AI-generation call layered on top of it was redundant and has
been removed in favor of a static explanation + "Ask the Coach" follow-up
entry point. Don't reintroduce a second live-generation call for the same
per-question explanation; use the existing persisted field.
