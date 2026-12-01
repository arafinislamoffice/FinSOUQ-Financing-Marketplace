---
name: Resuming draft forms
description: Why resumed forms must await a fresh account-scoped server read before initializing local edits.
---

Wait for the fresh server read before mounting a resumed form that copies fetched values into local state. React Query's `staleTime: 0` does not suppress cached data during refetch.

**Why:** In-app navigation reproduced an older saved draft even though reloads and second-device access showed the correct server data. The form had initialized once from the stale cache and ignored the later response.

**How to apply:** Exercise in-app leave-and-resume as well as full reloads when changing draft loading. Gate initial mounting on the fresh request, and avoid unsolicited refetches or revision-key remounts that could replace edits already being made.
