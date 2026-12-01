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

### N5R-D1 — Calendar-owned collection evidence and deletion cache

N5R-C Calendar #7 merged at `aa295d62d1fcc4ce85370b885fdd6a417267d72e`
with 43 original and 24 controller tests plus copied-app browser acceptance
on head `8bf993c1fd0c3dee573256f78bdcae11f86544dc`. Commonplace #180
(candidate 28) merged at `f5d23fb08996b91da725ea3a08fc79ba0d25ccef` after
712 native, 176 browser and 112 real disposable Supabase groups passed.
Use the [explicit collection contract](https://github.com/Celeritas7/Commonplace/blob/f5d23fb08996b91da725ea3a08fc79ba0d25ccef/platform/acceptance/CALENDAR-COLLECTION-READ-READINESS.md).

The prepared Sukkiri adapter no longer reads the grouped view. It calls
ga_calendar_collection_read with consumer sukkiri separately for away, done,
overrides, block, show, wm and historical Calendar garbage. Validate exact
owner/source/target envelope, ordered unique retained keys, full row evidence,
structural status, opaque revisions and safe sequence. Validate actual dates,
boolean/map shapes, garbage identities, schedule values and safe display
icons/colors before exposing a value. Distinguish a live false/empty scalar
from absence; garbage null is a live no-rule value, not a tombstone.
Mixed/unreviewed/malformed data is held; only explicit reviewed deletion
removes that remote overlay. Own configured garbage still takes precedence;
if none is configured, the original component's gcats() uses only the
confirmed Calendar fallback. Away-day clashes use the original riskVals()
and awayDays(); never change completion history or local garbage rules.

New separate owner/path cache slots are
`sk-n5r-d1-calendar-v1:<owner>:<path>`. Retain complete validated snapshots
including tombstones. Compare per-row versions, retained keys and maximum
sequence to prevent older/inconsistent responses or a physical purge from
silently clearing data. A missing collection preserves confirmed data.
N5C's existing owner-scoped value/sequence slot
`sk-n5c-calendar-read-v1:<owner>` is read-only compatibility evidence until
superseded by a complete validated snapshot at a newer sequence (or an
equal consistent projection); its original bytes are never rewritten or
automatically attributed to another account. Legacy corruption is held per
path; a valid complete new snapshot may establish evidence without overwriting
those bytes. Once a new slot exists, it is preferred even after explicit
deletion. A corrupt new slot never falls back to old legacy data; last good
in-memory evidence is retained when possible. A cold restart after deletion
of the entire new cache slot cannot prove missing local evidence; storage
loss/device reconciliation remains a separate acceptance gate.

Per-path Web Locks and exact stored bytes protect concurrent updates. A
2.4 MB slot limit, unavailable locks, quota errors and corrupt bytes fail
closed without pruning. Scope epochs and captured original tokens reject
late A-B-A results. Independent same-path flights may be shared; other paths
update while a transport waits. The read-only section updates without
rebuilding private edit inputs or occupying the shared writer busy flag.
The preview retains manual refresh; account binding restores validated local
cache, and storage/focus refresh sees other tabs' confirmed cache. No refresh
publishes a draft, writes the unscoped mirror or changes the private journal.

Acceptance includes equivalent regression coverage for the replaced N5C
grouped-read helper, eight new controller cases, and the existing browser
suite plus the actual extracted away-risk/garbage callbacks, legacy cache,
explicit deletion, offline reload, delayed account response, input continuity
and zero shared writes. Screenshots are from the isolated harness, not the
full DC renderer or installed PWA. No hosted activation/SQL, private backup
or original app/runtime changes. Sukkiri #4 remains untouched; N5R-D2 held
garbage deletion, N5R-E/F1/F2 rejection recovery and N5R-G1/G2 capacity/runtime
remain separate.

### N5R-D2 — Recover a held last-category garbage deletion

N5R-D1 #8 merged at `206066244ac88cebaef7e98157bc9efe66214b22`.
Review 1 R1-05 identified that a deletion created when the last configured
weekday disappeared stayed held forever even after a different category was
configured. It could not be restaged because the original item was no longer
local. This correction retains the exact original draft and its hold provenance.

- No automatic release, send, local re-adoption, or deletion on inventory
  omission. Only a held **remove** of an exact live item is eligible; held
  puts retain their prior behavior. The deleted ID must still be absent
  locally. A different local category must have configured weekdays, a
  matching confirmed live remote projection, and no unresolved draft for
  that replacement. The caller cannot use a remote-only, unconfigured,
  malformed, mixed or locally unsent rule as replacement evidence.
- Publish and confirm the replacement independently first. The normal
  request path remains explicit and no pending garbage intent is discarded.
  Display the exact target snapshot, proposed removal, replacement snapshot
  and local rule. Re-read the target and replacement inventory at preparation
  and before the first possible dispatch, under the owner Web Lock. Other
  prepared garbage requests must be resolved first; while this recovered
  deletion is pending, competing garbage preparations wait.
- Preserve `hold:true` and the original before/change/ID in the owner slot.
  Optional `release` evidence stores the exact replacement snapshot,
  local projection and an `attempted` boolean. Old v1 journals remain readable.
  Persist the possibly-dispatched marker before calling the original candidate
  27 RPC. Failed storage means no send. If a pre-dispatch recheck fails,
  keep the exact unsent intent; explicit reopen archives that UUID and creates
  a fresh held draft requiring a new review. No cancellation/rebase without
  exact outcome is allowed once an attempt may have occurred.
- Lost/malformed/uncertain responses retain the original immutable UUID,
  CAS, target and payload. Retry that request, not a newly invented deletion,
  even if the replacement later changes. Conflict reapply retains the old
  request history and creates an unprepared held draft. No private completion,
  local rules, cache, unrelated rows or legacy unscoped bytes are rewritten.
- Fix multi-child DOM insertion in the existing recovery evidence cards so
  the exact reviewed target/replacement, request outcome and retained history
  are actually displayed, rather than only their headings. Test the evidence
  in the DOM, not just controller state.

**Boundary:** candidate 27 provides CAS on the target row, not an atomic
condition on another item's version. The first-dispatch inventory recheck
and local lock narrow the race but cannot prevent another device/legacy
writer from changing the replacement between the check and the server
mutation. An uncertain attempted request must still be reconciled using
its original UUID. Do not claim a cross-row guarantee; assess the need for
a server-side invariant in Review 1R before hosted activation. No SQL or
server contract changes in this phase. N5R-E/F1/F2 and N5R-G1/G2 stay separate.

Eight new controller regressions cover the held recovery, exact replacement,
stale review, unsent reopen, persisted dispatch marker, exact retries,
conflict reapply, account isolation and malformed/failed storage. Browser
acceptance uses the original extracted garbage callbacks in the isolated
harness, including real deletion of the last rule, adding/configuring and
publishing a replacement, explicit review and lost-response reload. All
prior N5C and N5R-D1 tests remain. Full DC runtime, physical device and
hosted acceptance remain gated; original deployed app and Sukkiri #4
unchanged. Hosted installation, activation and enrollment remain on hold.

### N5R-F2 — Exact definitive rejection recovery

Candidate 29 (Commonplace `29_calendar_rejection_evidence.sql`) introduces
a terminal rejection ledger separate from saved receipts. Follow
`CALENDAR-REJECTION-EVIDENCE-READINESS.md` and Calendar #8, adapted to
the Sukkiri owner-scoped scheduling journal. Only an exact candidate-29
response can authorize explicit archival: validate original request UUID,
owner, target, expected revision, change, code, replay flag, rejected
revision and complete current snapshot. Reject contradictory applied
fields and malformed or mixed outcomes. Generic SQLSTATE 22023,
authorization/transport errors and missing evidence remain uncertain.

Keep the original intent pending until the exact latest displayed proof is
resolved under the owner lock. Rejection history stores the full envelope,
original draft and immutable request, including any held deletion provenance,
replacement snapshot and attempted marker. Local-only archival or selection
of an existing different unprepared editor-created draft sends nothing.
Retain the corrected draft's own hold semantics. Subsequent preparation
requires a fresh inventory and review bound to the current journal, and a
new UUID. A rejected migration is not confirmed conversion: no applied
items or inventory adoption; review a newly fetched scalar inventory before
any later migration. No private state, completion history, read cache,
unrelated draft or legacy unscoped bytes are rewritten. A quota refusal or
stale display retains the original bytes.

The added synthetic tests exercise exact replay after lost replies, malformed
proofs, new current rows, quota failures, concurrent tabs/account switches,
held deletions and rejected scalar migration. The isolated browser harness
uses extracted original cycle controls and explicit recovery actions.
This is not full actual DC runtime or real combined caller/backend acceptance;
N5R-G1, N5R-G2 and Review 1R remain pending. The candidate 29 target-only
CAS limitation is unchanged. No hosted SQL, activation, private-state
capacity change, production component modification, or reference PR change.

### N5R-G1 — Independent private storage capacity

The staged writer previously counted the entire private component state
(including photos) against its 1.2 MB soft / 1.5 MB hard recovery journal.
Keep the same owner-scoped Web Lock and localStorage key, but store a v2
bounded journal with an exact SHA-256-bound private reference. Private
component state is stored independently in IndexedDB
`sk-n5r-g1-private-v1`, one owner record with a committed snapshot and,
only during a transition, an exact staged snapshot. No private photo bytes
or completion records are sent through the shared RPC. The logical
controller state retains the prior shape; loading is now asynchronous.

An existing v1 inline journal remains readable and untouched until an
explicit lossless move. No mutation, preparation, send or resolution is
allowed while its migration is pending. Stage the complete private snapshot
and exact previous/next journal under the original owner lock, validate
the completed IndexedDB transaction and read-back, then atomically replace
the localStorage journal. A failure before pointer publication retains the
original journal plus the staged update; after publication it retains
the new committed state even if cleanup fails. Resume the exact transition
on reload; never manufacture new draft IDs or infer shared receipts.
Cleanup removes only a superseded private snapshot after the pointer
commits. Missing/mismatched slots or digest, owner, journal and evidence
drift require reconciliation, not fallback to empty records. Private
storage and journal quota failures remain distinct; browser-wide quotas,
eviction, unavailable IndexedDB and complete storage loss are not
eliminated. Shared-only operations in the normal ready state do not rewrite
photos. The v2 journal retains the original request/history count and byte
bounds, exact rejection proofs, attempted markers and reviewed bases.

Preview hydration and evidence rendering are owner/generation guarded.
The browser test uses real IndexedDB and a large synthetic photo via the
extracted component save entry point, not the full DC renderer. Native
tests cover quota, staged recovery, legacy moves, missing/corrupt slots,
cleanup and account switching. Full component runtime qualification
(N5R-G2), combined real backend acceptance (Review 1R), physical devices,
and the candidate-29 target-only replacement CAS limitation remain pending.
No private data pruning, hosted database writes, production app changes
or reference PR changes are included.

For a lost local completion after the journal pointer commits, the private
snapshot integrity hash also binds the capture's exact before digest and
the committed shared journal digest. Only an exact retry while that journal
is still current can acknowledge the original capture without creating a
duplicate draft. A different before/after, modified journal or malformed
transition remains blocked. This is local recovery evidence, not an RPC
receipt. Both the original byte and record-count journal limits still apply.

### N5R-G2 — Actual component runtime acceptance (preparation only)

Keep the N5C/D1/D2/F2/G1 extracted-callback tests and add a second
loopback-only page running the original full Sukkiri template with the
unchanged pinned `support.js` design-component runtime and React/ReactDOM
18.3.1 UMD bytes checked against the runtime's own SHA-384 integrity pins.
The original production component, runtime, adapter and reference PR #4
remain unchanged. The generated qualification page uses the same reviewed
owner-scoped writer, private IndexedDB store, synthetic transport and
recovery controls. Only explicit persistence/transport/lifecycle entry
points are adapted; real template rendering, React events and commit
lifecycle, original scheduling controls and image compression are exercised.

The actual DC wrapper immediately updates logic state but commits React
renders asynchronously. Capture uses the last captured durable/queued
domain baseline rather than transient render-only changes. Save failures
remain visible and copyable. A distinct React root is unmounted on owner
switch before new asynchronous hydration; generation checks fence reads,
renders, old callbacks and the original owner queue. A photo result
finishing after unmount remains in the original owner's RAM recovery
list until explicitly attached/copied; it never writes into the next
account. RAM-only unsaved work is not claimed to survive reload, and
beforeunload warns while it remains. Once captured, G1 transition recovery
continues to protect private bytes and draft IDs.

This is full original template/DC runtime acceptance for the reviewed local
scheduling and recovery boundary, not production deployment qualification.
Hosted Auth/backup/restore, Cost dispatch, weather, seed import, automatic
penalties, remote timers, notifications/audio and external photo inspection
are deliberately excluded. No external credentials/scripts or network
requests are allowed by the isolated browser harness. The original runtime
requires dynamic evaluation; that CSP allowance applies only to the
synthetic local page. The real shared Supabase caller/backend, physical
devices, candidate-29 cross-row replacement issue, and hosted activation
remain separate Review 1R/later work.

The full runtime uncovered a real photo display defect: the original DC
CSS-string converter splits on semicolons, breaking the JPEG data-URL
background. G2 adapts only the generated candidate's two photo tiles to
supported object-valued style bindings and corrects the current-tile
visibility derived from the original area state. The underlying photo
bytes and original FileReader/canvas compression remain unchanged.
Assert the complete computed background URL, actual image decoding,
single current tile, offline reload, and zero console/resource errors.
The legacy production component is not edited here. Carry its equivalent
photo-style fix into the eventual reviewed caller cutover. A resume
transition now owns its UI queue while later real editor events are
retained and drained, not overwritten by an earlier completion.

### R1R-A2 — Candidate 30 guarded garbage removals

Server contract: Commonplace PR #193, candidate
`30_calendar_replacement_protection.sql` and
`platform/acceptance/CALENDAR-REPLACEMENT-PROTECTION-READINESS.md`,
merged at `9d6ab081ae4de01eaefba787f4fbda196d94afcb`.
Every fresh garbage item removal (ordinary or originally held) must carry
`{op:"remove",replacement:{key,revision}}` as its exact wire change.
Local desired removal and original hold stay unchanged. Review, prepare
and first dispatch recheck the original live target and a distinct local
configured rule that is confirmed remotely and has no pending local
draft. The entire replacement snapshot and projected local rule remain in
the owner journal; new release evidence carries an explicit protocol
marker `calendar.garbage.guard.v1`, and validation binds the key/revision
to that snapshot. The same guarded change and UUID are persisted before
dispatch, with the attempted marker written first. A server check under
the owner/legacy relation locks closes the caller-side race at dispatch.
No automatic choice of a remote-only rule or replacement substitution.

Old candidate-29 receipts and exact rejections remain readable and
replayable. Legacy D2 release evidence with an explicit false attempted
marker may be archived and reopened as unsent; it cannot dispatch as a
fresh bare request. A legacy attempted bare request, or an ordinary bare
request without any marker, remains uncertain until the exact original
request is retried and a valid server outcome is displayed. No UUID or
payload is rewritten during upgrade. The old bare request may receive
candidate 30's `replacement_required`; the new guarded request may
receive `replacement_changed`. Neither an ordinary error code nor a
malformed or wrong-operation proof is definitive.

After explicit definitive replacement rejection, retain local-only or
choose "Archive rejection and review removal again." The latter archives
the exact old proof and draft (including original hold, replacement and
attempted marker) with a linked fresh unprepared removal. It sends
nothing, requires the original item still absent locally and no competing
draft for that item, and preserves original provenance. A new exact
inventory and review, confirmed replacement and fresh request UUID are
required; the old terminal UUID cannot become saved. Independent edited
corrections and migration recovery retain F2 behavior. Stale reviews,
quota failure, account switches, malformed guard and late responses
retain original records. No private records/cache are rewritten to
resolve the outcome.

The synthetic fixture models candidate 30 guard outcomes and includes
a before-dispatch gate to reproduce the race; its candidate-29 mode
exists only to seed historical evidence in native tests. The additional
actual DC runtime browser case uses an ordinary original garbage removal,
a lost rejection reply and explicit re-review. Real candidate-30 SQL
acceptance was completed in R1R-A; the pinned actual-caller/real-backend
review must be updated and rerun in Review 1R-R. R1R-B validation alignment,
legacy privileges, physical-device and hosted acceptance remain separate.
No production app, SQL, hosted state or protected PR changes.


### R1R-B2 — Candidate 31 fresh publication validation

Candidate 31 (Commonplace PR #194, merged at
`59ba8975c5d3c504cf1e95c1f3b3dcbc613906e4`) aligns the private
server validator with Calendar N5R-C's consumer item renderability.
Sukkiri adds a **separate fresh-publication check**: safe ASCII item ID
(1–200), home interval 1–36500 days, empty or real ISO anchor date,
optional null/valid hex color, optional string garbage short label,
optional null/empty/allowlisted icon. Existing structural value checks,
projection, private capture, local journal schema, guards and JSONB
bounds remain. Labels and unknown opaque fields are preserved. Validate
the final proposed wire value after the original adapter merges reviewed
server fields, not just the local projection. A fresh captured revision
also passes the check. Validate every original scalar item before a new
conversion is prepared; the exact original scalar remains untouched
when a value cannot render.

Invalid drafts within the previously accepted local structural domain
remain durable, visible, editable/local-only and owner-scoped. The
recovery view explains why publication is blocked. There is no new
restriction on private records, normalization of values, silent
clamping, deletion or prepared UUID for a blocked draft. Already prepared
requests may have been dispatched; they are decoded and retried with
their original exact payload and UUID without reapplying fresh
publication validation. This includes pre-31 saved or rejected
outcomes and scalar-conversion receipt proofs that would not qualify
for a new preparation. Display an advisory, not a disabled retry.
A fresh correction needs the normal reviewed path and new UUID.
Prior structural limitations (unrepresentable/malformed local data,
storage capacity) still fail closed; no expansion of local shape or
collection capacity is claimed.

Native tests cover boundary values, local storage and account isolation,
captured revision path, inherited legacy presentation fields and opaque
extras, unsafe scalar conversion, historical prepared puts and exact
scalar-conversion receipts. The actual pinned DC/React runtime exercises
an invalid 36501-day cycle, durable local-only history through offline
reload, a valid 36500-day boundary publication and invalid legacy
scalar review. The synthetic fixture uses candidate-31 refusal behavior
and historical modes only to seed test evidence; it is not the actual
SQL validator or hosted service. Review 1R-R must repin the upgraded
Sukkiri caller and exercise both it and Calendar against the same
disposable candidate-31 backend. Physical devices, full rendered
two-app/real-backend acceptance, legacy direct DML closure and hosted
activation remain separately gated. No deployed application,
production database or protected reference PR changes.

### R1R-CAP-B — Candidate 35 capacity evidence and cache recovery

Commonplace #208 is merged at `c28958dfed68c2e346f14e79ad52b08f5af7bf32`.
Candidate 35 enforces 1,024 retained rows, 2 MiB raw row JSONB and
2,398,976 snapshot-array bytes (with a 1,024-byte wrapper reserve).
An exact fresh over-capacity request receives immutable
`collection_capacity` rejection evidence before row mutation.
The SQLSTATE alone is not definitive evidence. The existing Sukkiri
owner/UUID/target/payload/revision/current-snapshot checks now recognize
that exact reason; all other proof validation and original request
replay rules are unchanged. Local-only archive keeps the full original
draft and rejection; an independently edited or explicitly restaged
draft needs fresh reviewed evidence and a new UUID. No automatic
republication or eviction; a removed row's tombstone still occupies a
retained row slot. A capacity-rejected migration or guarded removal
does not adopt inventory or change replacement-guard provenance.

Keep the existing per-owner/path cache format and limits. Validate the
complete response's 1,024-row bound and measure the full canonical
2,400,000 UTF-8 byte slot before cloning/projecting a new response.
The server's exact collection-capacity error is a read hold, not a
deletion or terminal writer outcome. Browser quota failure explicitly
holds the previous confirmed slot, all retained rows, other accounts'
slots, legacy bytes and the writer journal. No cache or journal eviction,
pruning or fallback truncation. Keep actual Web Storage atomic
replacement and read-back confirmation. Continue to rely on IndexedDB
for private records. Do not equate the UTF-8 per-slot budget with origin
quota or guarantee availability of a larger cache on a physical device.

Tests exercise exact rejection identity and immutable retry after a lost
reply, offline reload, malformed proof, owner isolation, archive quota
failure, fresh review, guarded removal and scalar migration. Native
cache tests cover 1,024/1,025 retained rows, exact 2,400,000/2,400,001
UTF-8 slot bytes and server refusal, with complete last-good evidence.
The real-renderer Chromium fixture fills actual localStorage quota using
only a bounded disposable test key, confirms a failed cache growth keeps
all other stored bytes and pending draft/private state, reloads offline,
then removes only the test key and confirms the full newer snapshot.
The fixture RPC is synthetic; it does not prove server SQL or hosted
activation. Commonplace real-backend repinning and combined caller
qualification remain necessary after R1R-CAP-C. Physical iPad/Android
quota/auth acceptance, legacy direct DML closure and hosted activation
remain separate. No live database, deployment configuration or
production-runtime cutover is authorized by this PR.

### C4-R-C — Transient feedback on prepared-runtime restoration

Reference Sukkiri #4 remains separate at
`2da38f3cf75c4e73c986f409729797df44b9e8c8`. Its token styles,
Forest Morning/Classic choice and installable offline application are
feature proposals, not missing G0 shared-writer contracts. No reference
files, service worker or deployment settings are adopted here.

Both that reference and current production `load()` discard a previous
visit's notice and inspection error. The prepared DC/React runtime had
restored those fields from private storage, potentially displaying old
success feedback as current. Initialization now clears only those
rendered transient fields. The original saved bytes and `editorLocal`
comparison baseline remain exact, so the first subsequent local save
still checks the correct stored snapshot. Current-visit action feedback
and its existing expiry remain intact. Writer proofs, pending requests,
rejection history, cache capacity and owner checks are unchanged.

The actual-runtime browser regression retains a pending lost-response
request, rejected history, private work and a Calendar cache through
cold reload and A–B–A. It compares all localStorage bytes and both owners'
IndexedDB records, then exercises the first new save and notice expiry.
Its RPC transport is synthetic; offline means that transport is
unavailable while the loopback application shell remains served. This
does not qualify the reference PWA's offline installation or a hosted
runtime cutover.
