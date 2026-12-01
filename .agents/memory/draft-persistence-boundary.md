---
name: Draft persistence boundary
description: Privacy tradeoff for offline applicant edits and automatic draft saving.
---

Keep durable applicant drafts on the authenticated server, not in browser storage. Offline edits stay in memory, with an explicit unsaved warning before leaving.

**Why:** Drafts include business contact details and financing information. Persisting them in localStorage or IndexedDB would retain sensitive information on shared devices after sign-out. The autosave implementation deliberately favors account-scoped persistence over offline reload recovery.

**How to apply:** Treat offline persistence across reloads as a separate privacy/product decision, not an automatic improvement to autosave. Never flush old form data during account-change cleanup.

Confirm intentional logout before clearing account state, not during form cleanup. Authentication changes can unmount a form without any browser navigation, so route and unload warnings alone do not protect unsaved edits.
