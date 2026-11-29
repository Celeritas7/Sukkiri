# G0 N5C — Sukkiri shared caller preparation

29 November 2026 JST. **Preparation only.** Hosted installation, G0 activation
and enrollment remain on hold; restoration deferred.

Verified predecessors: Commonplace #173/#175 (candidate 27; 108 disposable
Supabase integration groups on R1 head `9148a44f1675a81ac0e904523bedbeb050937350`);
Calendar #5 merged at `9091c673956afafa4126b0ae012722efdada6c0a`, with
43 existing and 10 N5B controller tests plus copied-app browser acceptance on
head `7b225301336df10a516cb68997079ed8ec27c6cd`. Commonplace now includes
separate Excel work at `d90295e7d706f78908b48ee13bdcf814046bacdd`.
Sukkiri source is pinned at `1f4ec8c8cf215dbc3210ed0374eb31d319a2de85`;
separate offline/design PR #4 remains untouched.

## Scope and actual source integration

The original `Sukkiri.dc.html` owns completion history, local scheduling,
garbage categories and private records. Its `save` → local mirror/backup →
`syncCal` and manual force push used blind SDK writes. The actual home-cycle
projection uses `dueAt(c)` (including weekend preference), a stable
`sk_ + c.id`, kind home, and the original palette. Garbage projection uses
stable category ID, combined Japanese/English label, weekday/week schedule,
short label, icon and color.

`node access/prepare-sukkiri.mjs` verifies original Git blob fingerprints of
the component, original adapter, SDK and DC runtime, then writes only ignored
`access/.n5c-stage/`. The copied component uses its real seed, due-date,
`renderVals`, `garbageVals`, and `logVals` action callbacks. The preparation
substitutes the local save and shared-caller entry points, disables unscoped
mirror/legacy direct writes and automatic background/private cloud tasks.
Because the original design-component renderer loads external React, the
isolated preview uses a synchronous state shim and a small plain-DOM review
harness, **not the complete original DC template or offline/PWA build**.
This is caller/contract evidence, not production UI or real-device acceptance.
It uses a loopback-only synthetic SDK; no external services or real credentials.

Original deployed files, private backups, timers, purchase/Cost streams,
photos, reports, notes, history, legacy unscoped stores and design PR #4 are
not modified. No schema, Commonplace, Excel, Calendar, Roadmap or production
database changes. No new hub kind or route is invented.

## Review and recovery contract

- Only actual local changes become home-cycle/per-item garbage drafts.
  A seed, background restore, no-op, palette reordering, unrelated private
  change or force push never automatically publishes. Manual Push opens
  exact server inventory; explicitly stage a selected existing local rule
  if needed. Whole batches are not atomic and are not sent automatically.
- Source `last`, gaps, points, logs, photos, purchases and timers stay
  private. Local completion history is not inferred or overwritten from a
  shared anchor date. Original legacy bytes are flagged and never silently
  attributed to a signed-in owner. Synthetic private edits and pending
  scheduling intents are stored together under `sk-n5c-v1:<owner>`; guest
  has a separate local-only key.
- Review exact owned row/list and full proposed payload, including retained
  unknown fields. An unreviewed edit cannot be prepared without explicit
  comparison; a captured confirmed cycle revision may be used without
  refreshing it. Preserve the exact historical home-cycle key if it matches
  the stable value ID. A raw legacy ID that does not match, duplicate aliases
  (including tombstones), or a different owner are held for reconciliation.
  Explicit item removal requires a reviewed live row; never delete because
  an item is absent from inventory. A stale server edit conflicts.
- Garbage changes with no configured weekdays are held locally, including
  the last configured rule's removal; they do not erase Calendar fallback.
  A live historical scalar blocks ordinary item writes. Mixed scalar/item
  representations (including item tombstones), malformed/duplicate IDs and
  unscheduled-only scalar arrays cannot be automatically converted.
  The explicit conversion requires a reviewed scalar-only inventory and
  uses candidate 27's migrate_garbage request, never a replacement list.
  The original scalar remains a tombstone. The immutable conversion receipt
  proves all original inserted item values, while a fresh current inventory
  is separately shown on retry; no newer per-item change is overwritten.
  Empty/null scalar retirement is explicit.
- Persist stable request UUID, complete target, exact reviewed revision and
  payload before sending. Bounds match JSONB 32,768 bytes/depth 20. Capture
  original session token with an explicit Authorization header and abort
  stale account scopes. No tokens persisted. Account-local Web Locks and
  exact saved bytes protect against stale tabs. A conflicting private view
  remains visible for copy/retry; never overwrite another tab's newer
  private state. Missing locks, capacity/corruption or quota failure block
  unsafe sends. Unsaved in-memory changes cannot be guaranteed after reload.
- Lost/malformed replies keep the original request. Validate exact receipt,
  target, owner, revision and applied/current snapshots. A conflict may keep
  current server data with retained history or create a new unprepared draft
  requiring fresh explicit review. No private history rewrite, auto-rebase,
  forced overwrite or legacy fallback. Only the original displayed result
  can close a pending intent. History is retained, not pruned.
- Calendar-owned practical paths are read-only via the hub grouped view,
  with an account-bound cache and per-path sequence ordering. Failed,
  ambiguous or older reads retain last good data. No calendar-owned state
  is republished. No same-origin legacy mirror is mutated in this preview.

## Verification

The pinned preparation and native Node controller suite cover exact
projection, historical identity, stale versions, request replay, scalar
conversion/mixed refusal, bounds, cache and account isolation. Browser
acceptance uses the actual extracted scheduling callbacks, synthetic A/B
sessions and two real tabs: force review, completion, garbage conversion,
lost-response reload, account changes and stale local view. 360/1280 px
screenshots are retained for this scoped review harness.

This synthetic preview does not prove the full DC runtime, live private
backup/account lifecycle, physical devices, installed PWA or hosted Auth.
Candidate 27's authorization is account-owner/path capability, not
independent app attestation. Production caller integration, legacy ownership
reconciliation, N8/N9 and the final G0 acceptance remain gated. N5C is the
last preparation in Batch 1; perform Review 1 before N6. Do not auto-merge.
