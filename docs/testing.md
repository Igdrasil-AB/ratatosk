# Testing a supplier live

For a discovery or replay failure that requires iterative implementation, follow
[`plans/016-build-iterative-end-to-end-acquisition-lab.md`](../plans/016-build-iterative-end-to-end-acquisition-lab.md).
That plan defines the red-case, supplier-shape, exact-build, delivery, duplicate,
cadence, iteration-ledger, and promotion gates. The procedure below is the live
operator branch of that loop.

## Built-extension discovery gate

`npm run test:chrome-discovery` builds Collector, loads that unpacked output in
Playwright Chromium, and drives the real service worker, MAIN-world injection,
frames, DNR guards, tab cleanup, serialization, and no-sink candidate preview.
Its synthetic HTTPS portal covers immediate and delayed server links, iframe
network evidence, four-menu navigation, semantic-only controls, an opaque
user-opened billing surface, and a blocked telemetry effect.
Every case must find a candidate inside the ten-second fast envelope. This gate
is required by CI and `validate:collector-release`; it complements rather than
replaces the authorized ClickUp first/second/cadence acceptance below.

`npm run test:chrome-acquisition` uses the same built-extension harness and
drives the public discovery, connection, run, ledger, schedule, storage, and
Chrome download contracts through structured-network, direct-DOM, and semantic
DOM delivery. It requires one first-run file and ledger entry, then zero files
and zero accepted actions on both an immediate rerun and an actual Chrome alarm
rerun. It also fails closed for invalid PDFs and incomplete traversal, proves
candidate fallback, and retries a document after destination rejection.

`npm run test:portals` packages the ZIP, unpacks it into a temporary folder and
runs it against the portals in `test/portals/shapes`. Each portal is one small
JSON file that names only what differs from an ordinary invoice table. The lab
reads the files that were delivered and the requests the portal received, so a
result never depends on what the extension reports about itself. The run fails
if the lab breaks, if a wrong document is collected, or if a portal gets worse
than in `test/portals/accepted.json`. [Portal shapes](portal-shapes.md) lists
the results. On a pull request the score and one row per portal are in the
`portals` check.

More sets have their own scores. `--set held-out` runs ten portals that were written before the engine was tried on them, to show whether a fix is general. `--set portal-types` runs copies of whole kinds of supplier, such as a phone company or a web host. `--set held-out-2` runs ten whole sites written as code by someone who had not seen the engine or the other portals. A held-out set only counts as proof the first time, before anyone fixes what it shows.

Stopping the run with Ctrl+C still writes the score of the portals that are done, and marks the result as failed because it is not the whole lab. On a machine that is short of memory, set `PORTALS_GATE` to a command that returns when there is room. The lab runs it before each portal.

Fixture tests prove mapping and engine behavior. They cannot prove that a current
vendor endpoint, browser auth flow, or bot-protection rule still works. Complete
this test before naming a vendor as supported in a release.

## Iteration discipline for a live failure

Run one deterministic built-browser shape repeatedly with:

```bash
npm run test:discovery-iteration -- --case semantic-replay-timeout --repeat 3
```

Prepare the committed package for the supplier tabs already open in Chrome,
then follow the hostname-only wizard:

```bash
npm run prepare:live-supplier-test -- --browser chrome
scripts/live-supplier-test.sh
```

The preparation command records the commit, ZIP checksum, unpacked-tree digest,
service-worker chunk, and runtime revisions under ignored `artifacts/live/`.
Chrome cannot let an extension reload itself, so the wizard pauses for that one
explicit reload and rejects a copied ready line from any other build.

Do not advance the package version, publish a ZIP, or describe a supplier as
fixed until the exact built extension has passed the live acceptance loop below.
One iteration must change only the narrowest failed boundary:

1. Reproduce with the current unpacked build and copy the privacy-safe
   diagnostic.
2. Name the first failed boundary: route discovery, control enumeration,
   traversal proof, document resolution, redirect permission, PDF validation,
   destination delivery, or duplicate commit.
3. Add a regression test for that boundary before changing implementation.
4. Build Collector, reload that exact `dist/collector` in Chrome, and rerun the
   same supplier account. Do not substitute fixture success for this step.
5. Accept the iteration only when the observed failure moves to a later typed
   boundary or the complete live acceptance passes. Revert speculative changes
   that do neither.

The release acceptance covers the first run, an immediate second run, and one
real configured cadence. The first delivers every expected unique document;
both later runs activate zero already-accepted controls and deliver zero new
documents. All three must add zero page-owned Chrome downloads.

Use a dedicated vendor test account with synthetic, non-sensitive invoices. Do
not use a personal account, customer account, production token, or real financial
document in screenshots, logs, fixtures, or issue reports.

## 1. Build and load Collector

```bash
npm run ci
npm run build:collector
```

Open `chrome://extensions`, enable Developer mode, choose **Load unpacked**, and
select `dist/collector`.

Confirm the loaded manifest has `activeTab`, observation-only `webRequest`,
response-header-only `declarativeNetRequest`, and optional (not install-time)
`tabs` metadata access, but no `webRequestBlocking`, `debugger`, cookies, or
`<all_urls>` permission. Its optional HTTPS host envelope must grant no site
access until an exact origin is approved. Confirm Chrome 128 or later is used;
the temporary response-header blocker depends on that minimum version.

## 2. Choose a destination

Collector intentionally has no default destination and will reject a vendor
connection until one is confirmed.

- For a local test, choose the Downloads destination and a dedicated Ratatosk test
  folder. The documents will be written to disk.
- For an Igdrasil test, use the connect flow on
  `https://accounting.igdrasil.se` and a dedicated test company.

There is no dry-run fallback: a successful run delivers documents to the selected
destination.

## 3. Connect and exercise the vendor

Open the popup and connect the vendor.

1. Review and grant only the vendor host prompt.
2. Sign in to the dedicated test account in the same Chrome profile.
3. Run collection and confirm exactly the expected synthetic documents arrive.
   For a paginated supplier, verify cursor, numbered-page, Next/Load More, or
   infinite-scroll continuation reaches every expected document within its cap.
   Confirm the run uses a disposable tab and does not navigate or scroll an
   already-open supplier tab.
4. Run again and confirm those documents are not duplicated.
5. Sign out of the vendor and run again; confirm `Reconnect` and the notification.
6. Disconnect the vendor and confirm Chrome revoked its optional host permission.

For the month-bounded manual path, use a fixture or dedicated account with at
least one invoice before the chosen starting month and one inside the range.
Select **Collect**, choose only the starting month and year, and confirm:

- the range runs from that month through the current month, inclusively;
- only invoices whose resolved issue month is in range reach document fetch and
  the destination when every listed invoice is reliably dated;
- an invoice with no trustworthy issue month, or conflicting equally strong
  date evidence, switches the whole supplier to all-history collection;
- both the completion message and persisted supplier status disclose that
  all history was used because invoice dates were unavailable;
- a first-time selection newer than every reliably dated invoice returns to the
  discovery preview and asks for an earlier month instead of weakening the
  verification rule or silently collecting older invoices;
- repeating the same bounded run delivers no duplicates;
- leaving the starting month empty retains the all-history behavior.

Exercise this once with structured API/embedded-page dates and once with a DOM
row date. Repeat the matrix during first-time discovery: **Find Invoices** must
finish before the month choice appears, and **Connect & Collect** must retain the
choice across the permission prompt. If the supplier API accepts a date query,
also confirm its recipe uses the closed run variables; the post-list
supplier-wide decision remains the acceptance check.

For a semantic DOM supplier, copy the redacted diagnostic after each run and
record `counts.documentActions`. Also record the count of page-owned downloads
before and after each run without retaining paths, filenames, URLs, or History
rows. A Chrome-native supplier download is never a Ratatosk success even if its
URL was observed. The immediate second run and configured-cadence diagnostic
must both report zero document actions.

## Transactional live acquisition release matrix

Before a Collector release, use the exact unpacked build and complete:

- One opaque-route semantic SPA, one server-rendered document portal, and one
  structured API or GraphQL portal. ClickUp may supply the first family when an
  authorized dedicated account is available.
- At least one family must deliver to a dedicated Igdrasil test company and be
  read back there; the others may use the isolated filesystem destination.
- Every family must accept and ledger at least one valid PDF on its first run,
  then add zero documents, ledger rows, semantic actions, and page-owned browser
  downloads on both the immediate and real-alarm cadence runs.
- The built-Chromium gate separately covers native-download containment,
  candidate fallback, invalid PDF, partial traversal, destination rejection and
  retry, and unrelated user-download safety.

After the hostname-only wrapper captures one preview plus first, immediate, and
cadence snapshots for three families, run `npm run build:live-acceptance-receipt`.
Each snapshot is generated by the extension and contains only runtime identity,
hostname, closed plan/destination identities, timestamps, and counts. The
builder validates their order and deltas, strips hostnames, and writes the
ignored exact-artifact receipt; do not hand-edit or substitute synthetic results.
`npm run
validate:collector-release` checks the exact artifact SHA, Collector version,
discovery and acquisition revisions, seven-day freshness, three supplier
families, explicit ClickUp completion, distinct opaque supplier tokens,
candidate plan kinds/count, Igdrasil readback, first-run acceptance/ledger agreement, zero
immediate/cadence actions or additions, and zero page-owned download delta.
The command deliberately fails when the receipt is absent.

For an unsupported supplier, open its signed-in home or billing page and select
**Search This App**. Confirm Chrome names only that exact site, the active tab is
not clicked/navigated/reloaded/scrolled/closed, and an inactive tab replays the exact
entry once after the `document_start` observer is registered. The remaining
inactive probes must stay within the selected global page/time budget and close
afterward. For a fixture that withholds its invoice table while
`document.visibilityState` is hidden, confirm only the highest-ranked billing
route receives one bounded foreground lease, the prior tab is restored, and a
manual user tab switch during the lease is never overridden. Connect the
resulting semantic candidate and confirm verification keeps its disposable tab
visible until controls are enumerated and document captures finish, then
restores the prior tab before cleanup. Saturate the entry
page with at least nine billing-shaped links and one observed, opaque SPA
destination. Confirm the active page and exact replay run first, followed by the
reviewed universal billing routes before the noisy link graph, and that no
supplier-specific production route exists.
The first search must return within sixty seconds rather than starting deep
search automatically. Confirm the card offers **Search Deeper**, states the
remaining bound, and resumes the saved frontier without re-probing completed
pages. Include a root tenant route whose tenant value is also returned
under a typed first-party scope key; confirm the preview stores a `{scope}`
template rather than the tenant value, and **Connect & Collect** renders it only
at run time. The same route without typed scope provenance must not preview.
Add four top-level native menu buttons where only the last reveals Settings;
confirm every reveal is non-mutating, the Settings item is selected only inside
that revealed menu, and the branch reaches Billing. Repeat with Swedish, German,
French, and Spanish Settings/Billing labels. Add a same-origin iframe whose JSON
request exposes invoices and whose DOM contains a fake download control; the
request may compile a network candidate, but the frame DOM control and route must
not become a DOM candidate.
Add a look-alike menu whose click attempts a mutating fetch/XHR, beacon, form,
popup, and unsafe navigation. Every attempt must fail the probe and produce no
candidate; an explicit read-only GraphQL query must remain permitted.
Verify an observed `Workspace settings` route survives as a lower-confidence
bridge, and that a generic task/export PDF outside invoice context does not
compile a candidate or consume the search deadline. The preview must show the supplier domain and possible-document count
without downloading. For an SPA fixture, issue an invoice-list fetch/XHR during
page startup and verify a GET API and an explicit read-only GraphQL POST can both
produce a network candidate through cold replay. Seed generic hydration JSON
before a delayed invoice response and confirm hydration does not end the probe
early. Verify approved static controls such as
`limit=100&status=paid`
survive replay while account identifiers, tokens, signatures, and unknown query
values remain redacted.
A GraphQL mutation or arbitrary POST must not produce a network candidate.
**Connect & Collect** asks for the bounded union of any
additional exact document hosts. Verify the first structurally valid but
non-PDF candidate falls through to the next ranked candidate. Test both direct
links and an explicit download button without an `href`; search must not click
the button, while Connect & Collect may activate it. Add an invoice table whose
Actions column uses unlabeled `receipt`, `scroll-text`, or `file-text` SVG icons:
the document actions must be retained, while a `Paid` status button and the same
icons outside an invoice-shaped row must be rejected. Paginate that table with
identical action icons on every page and confirm row changes prove advancement.
Also test a billing page
whose invoice rows appear only after selecting an `Invoices` tab: verification
must reveal that exact tab in its disposable page, then collect every row's
download control. A single resolved invoice must be accepted when traversal
reaches an explicit/stable end. Conversely, a non-empty API or DOM result that
hits its page/action/document/time cap, repeats its continuation state, or leaves
an observed download unresolved must be reported as `retrieval_incomplete`; it
must fetch and deliver zero documents before the next retained candidate runs.
Serve a `%PDF` body as `application/octet-stream` and with stale MIME metadata and
confirm it is accepted and normalized to `application/pdf`; serve an HTML login
page as a PDF and confirm it is rejected. No assertion may require invoice text
or invoice keywords inside the PDF. A provisional supplier may
appear only after at least one valid PDF reaches the selected destination. Denial,
an HTML login response, or a site with no candidates must save no supplier. On
failure, **Copy Diagnostic** must contain only structural counts (including
`observedRequests` versus `replayedRequests`), candidate
number, packaged adapter/outcome codes, closed verification stage/cause codes,
optional HTTP status/content-type families, completed retrieval proof, and
hostnames—never page URLs, selectors, free-form errors, queries,
headers, bodies, tokens, identifiers, or financial values. Disconnect the
provisional supplier and confirm its local profile and host access are gone. The
diagnostic must identify `page_cap`, `time_cap`, `queue_exhausted`,
`coverage_incomplete`, `candidate_primary_found`, or `candidate_set_complete`;
include the Collector/discovery-engine version; distinguish attempted/exhausted
families from unavailable families; and
contain only bounded timings.

## 4. Inspect extension logs safely

Open the Collector service-worker console from `chrome://extensions`. Confirm the
typed outcome and HTTP status without copying response bodies or tokens. Redact
account ids, invoice ids, URLs, and financial fields before attaching logs to an
issue.

## 5. Verify persistence and failure behavior

- Turn the schedule off, restart Chrome, and confirm it remains off.
- Deny a host prompt and confirm the vendor remains disconnected.
- Disconnect Igdrasil and confirm the destination clears; another vendor must not
  run until a destination is selected again.
- Simulate a destination failure and confirm the invoice is retried rather than
  marked collected.
- Simulate one failed account scope beside one successful scope and confirm the
  popup says `partial`, including only bounded failed/empty scope counts.
- Simulate HTTP 429 and confirm automatic and manual runs remain skipped until
  the persisted per-vendor eligibility time; another vendor must still run.
- Simulate a transient network or destination failure and confirm scheduled work
  uses the bounded 5 minute, 30 minute, then 2 hour retry policy while a manual
  check can retry immediately.
- Close and restart Chrome after a schedule becomes overdue and confirm exactly
  one catch-up sweep starts. Interrupt a scheduled sweep and confirm it becomes
  eligible again after its bounded lease rather than remaining stuck.
- Trigger a manual check while an alarm sweep is active and confirm the vendor
  request and destination write occur once.
- Use **Report issue** on a non-OK vendor and expand **Diagnostic fields to send**
  before sending. It may contain
  only vendor ID, Collector/lifecycle revisions, stable outcome code, timestamps,
  counts, closed verification stage/cause codes, HTTP status/content-type
  families, hostnames, and privacy-safe route templates with opaque segments shown
  as `:id` or `:segment`—never origins, raw paths, queries, fragments, headers,
  bodies, selectors, free-form error messages, invoice/company IDs, or tokens.
- Enter a note with a synthetic URL or token and confirm Send rejects it before
  any request. Send a safe synthetic report against the local fake Svala server,
  interrupt its first response, reopen the side panel, and retry. The report ID
  and JSON body must match byte-for-byte, and the receipt must say `received`
  only after Svala accepts it. The built Chromium case is
  `npm run build:collector && scripts/run-chrome-discovery.sh --case feedback`.

## 6. Record the verification

Record the Chrome version, Ratatosk commit and package checksum, vendor name,
test date, destination mode, and pass/fail for fetch, download, de-duplication,
expired-session handling, and disconnect. Do not record secrets or actual invoice
content.

After storing the private test record, update `src/vendors/lifecycle.ts` using
only a sanitized `pr:`, `release:`, or opaque `receipt:` reference. Set the next
review date according to the release policy and run `npm run validate:release`.
The public manifest is release metadata, not a place for captured evidence.

Pull-request CI invokes that same validator without a special bypass flag.
Bundled pilot recipes may run with empty or stale attestation metadata, while
explicit health holds, experimental recipes, malformed metadata, and unsupported
public capabilities still fail validation.

CI packages Collector, runs the portal lab against that exact ZIP, and archives
the ZIP, its checksum and the lab result on the build. That ZIP is test evidence.
A distributable artifact must come from the reviewed `release:collector` path.

The full pre-release flow is in `store/release-checklist.md`.
