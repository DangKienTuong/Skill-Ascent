---
name: Readiness score needs an activity fallback
description: Why "overall readiness" must not depend solely on having a formal learning plan row
---

Learner-facing readiness/progress numbers in this app are easy to accidentally
gate behind an optional "learning plan" record. The plan-based average
(learning.ts `/learning/overview`) returned a flat 0% whenever a user had no
plan row, even if they had active or completed exam sessions.

**Why:** learners can practice/take exams without ever creating a formal plan;
the UI markets the metric as reflecting "actual progress," so it must be
reachable from session activity alone.

**How to apply:** when computing an aggregate readiness/progress metric, also
pull in certifications the user has session activity for but no plan on. If a
cert has only unscored/in-progress sessions, use a small non-zero baseline
(not 0) so starting practice moves the number — don't wait for a first scored
attempt. The per-cert dashboard "Certification Progress" cards still have
this same 0%-until-scored gap (tracked as a follow-up task) — check before
assuming it's fixed everywhere.
