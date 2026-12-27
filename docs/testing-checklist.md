# End-to-end test checklist

Use fake demo data only. Run this checklist against both mock mode and real API mode where a matching backend endpoint exists. For mobile, test at **360px and 390px** widths and confirm the page has no sideways scroll; verify bottom navigation, active state, safe-area padding, and 44px controls.

## Shared setup and responsive behavior

- [ ] Sign in/out; confirm each role sees only its own navigation and that logout returns to login.
- [ ] At desktop and both mobile widths, verify loading, empty, and error states are usable and clearly labeled.
- [ ] Confirm mobile bottom navigation selects the correct route; secondary routes are reachable from More.
- [ ] Open the mobile menu, dialogs, and drawers; confirm they fit the viewport, can be dismissed, and keep actions reachable above the safe area.
- [ ] Confirm tables are readable as stacked cards on mobile, with no clipped content or horizontal page scroll.
- [ ] Confirm offline indication is visible; read-only cached data remains scoped to the signed-in user and logout clears cached data.
- [ ] While offline, verify upload, submit, approve, and reject actions are disabled with an explanation; confirm they become available again after reconnecting.

## College

### Desktop

- [ ] Dashboard: open applications, deficiencies, and notifications from summary cards.
- [ ] Applications: search, filter, paginate, view a record, and withdraw a Draft.
- [ ] New application wizard: complete all five steps, go Back/Continue, save a Draft, choose a file, and submit.
- [ ] Upload step: verify camera capture control and ordinary file-picker fallback; check supported file types and size feedback.
- [ ] Application detail: review status/history, documents/findings, queries, and deficiencies.
- [ ] Deficiencies: submit a fix and confirm the status/feedback.
- [ ] Queries: open a thread and send a response.
- [ ] Notifications: mark one and all notifications read; follow a related record.

### Mobile (360px and 390px)

- [ ] Repeat dashboard cards, applications filters/cards/pagination, and application detail review.
- [ ] Complete the wizard, including file selection, camera control visibility, Back/Continue, and offline-disabled controls.
- [ ] Use deficiency fix, query response, and notification actions without horizontal scrolling.
- [ ] Check bottom navigation active states on Dashboard, Applications, and Deficiencies; open More for Queries and Notifications.

## Reviewer

### Desktop

- [ ] Dashboard: open assigned review work and notifications.
- [ ] Review queue: filter/search and open an assigned application.
- [ ] Workspace: switch between Document, Findings, and Actions; inspect a document and finding.
- [ ] Add a reviewer note, raise a query/deficiency, and verify the required reason fields.
- [ ] Approve and reject separate eligible applications; verify rejection requires a reason and status/history updates.

### Mobile (360px and 390px)

- [ ] Check dashboard and queue layout, card/table conversion, and queue navigation state.
- [ ] Open the workspace and switch all three tabs; verify content and sticky/action controls remain reachable.
- [ ] Open every workspace dialog/drawer and verify full-screen sheet sizing, dismissal, and touch targets.
- [ ] Verify approve/reject are blocked offline and enabled after reconnecting.

## Admin

### Desktop

- [ ] Dashboard/monitor: inspect summary counts, filters, application links, and risk indicators.
- [ ] Alert rules: create/update/deactivate a rule; test alert behavior and duplicate prevention.
- [ ] Checklist editor: update a rule and confirm saved state.
- [ ] Users: search/filter users and inspect role/status behavior.
- [ ] Audit log: filter and inspect events; reports: review and export available data.

### Mobile (360px and 390px)

- [ ] Check Dashboard, Monitor, Alert Rules, Checklist, Users, Audit Log, and Reports for readable card layouts and no sideways scrolling.
- [ ] Verify Alert Rules and Checklist controls retain 44px hit areas; open their dialogs/sheets.
- [ ] Confirm Reports and risk heatmap remain understandable on a narrow viewport.
- [ ] Check bottom navigation active state on Dashboard, Monitor, and Alert Rules; open More for other admin pages.

## PWA and platform-specific checks

- [ ] On a supported desktop browser, install the PWA and verify the install prompt.
- [ ] On iPhone Safari, use Share → Add to Home Screen and verify the guidance is discoverable.
- [ ] Load the app, disconnect the network, and verify offline fallback/banner and cached application, deficiency, and notification reads.
- [ ] Confirm login tokens and API error responses are never cached; log out and verify all ComplyDesk caches are removed.
- [ ] Deploy a new service worker version and verify the update-available toast.
- [ ] Verify 192px, 512px, and maskable icons in the manifest/install preview.
