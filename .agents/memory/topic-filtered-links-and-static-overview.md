---
name: Topic-filtered practice links & static topic overview
description: Design decisions behind linking weak-topic/insight items into a pre-filtered practice session, and why the topic overview card shows template text instead of AI or curated copy.
---

## Weak-topic links need a certification id, not just a topic name
Any list of weak/focus topics (dashboard aggregate, per-session weakness report, roadmap-level
weak topics) must carry a certification id alongside the topic string, or it cannot be turned into
a "practice this topic" link — a bare topic name is ambiguous across certifications.

**Why:** the dashboard's aggregated weak-topics list originally had no certification id, which
blocked topic-linking until the aggregation was changed to track it per topic.

**How to apply:** when introducing a new weak-topic/insight surface, always pair the topic with its
certification id at the point of aggregation, not as an afterthought at render time.

## Per-topic "why weak / what to do" text should reuse existing recommendation generation
Rather than adding new AI-output fields per topic, treat one short recommendation per weak topic
as the per-topic analysis, and reuse it everywhere weak topics are shown (post-test results,
dashboard, roadmap). Match by topic name (and certification id when available) at render time.

**Why:** avoids duplicating "explain this weak topic" AI generation/storage across three surfaces;
a session finishing already triggers this recommendation generation once.

**How to apply:** any new focus-area UI should first check whether an existing recommendation
already targets that topic before generating something new.

## Topic Overview is intentionally template text, not curated content
The topic-overview card was previously backed by an AI call; it is now a deterministic string
built from data already on hand (cert title, topic, question count) with no network request and no
loading state, because no source of real per-topic authored copy exists yet.

**Why:** the requirement was "static, no AI call, no loading state" — a template satisfies that
today, but it's a known content gap (a follow-up task exists to replace it with real authored
descriptions per certification/topic).
