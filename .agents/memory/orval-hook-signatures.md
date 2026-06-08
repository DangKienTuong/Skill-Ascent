---
name: orval generated react-query hook signatures
description: How generated useX hooks accept query params vs react-query options in this monorepo.
---

# Orval generated hook call signatures

Generated hooks in `@workspace/api-client-react` differ based on whether the
endpoint has query/path params:

- Endpoint **with** params (e.g. `useListCertifications`): first arg is the
  params object (or `undefined`), react-query options go in the **second** arg.
  `useListCertifications(undefined, { query: { queryKey: getListCertificationsQueryKey() } })`
- Endpoint **without** params (e.g. `useGetLearningOverview`): the only arg is
  the options object.
  `useGetLearningOverview({ query: { queryKey: getGetLearningOverviewQueryKey() } })`

**Why:** Passing `{ query: ... }` as the first arg to a params-taking hook
fails typecheck with "'query' does not exist in type '...Params'".

**How to apply:** When wiring a generated hook, check whether its model has a
`...Params` type. If so, pass params (or `undefined`) first, options second.
