---
name: Create-then-send stale conversation id
description: React hook closure pitfall when creating a resource and acting on it in one handler
---

When a click handler creates a resource (e.g. a chat conversation), calls
`setActiveId(newId)`, and then immediately invokes a callback from a hook that was
parameterized by that id (`const { sendMessage } = useCoachChat(activeId)`), the
callback still closes over the OLD id — React has not re-rendered yet within the same
event tick. The action fires against the stale (often `null`) id and silently no-ops.

**Why:** an e2e test caught the coach creating an empty conversation but never
persisting/rendering messages — `sendMessage` ran with the pre-creation `null` id, so
the SSE stream POST never fired.

**How to apply:** make such callbacks accept an explicit override
(`sendMessage(text, { conversationId })`) and pass the freshly created id directly,
rather than relying on the hook's prop. Also seed any optimistic query cache under the
new id, and use the resolved id (not the hook prop) for post-action invalidation.
