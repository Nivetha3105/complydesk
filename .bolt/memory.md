# Project memory

## Product intent & audience

- ComplyDesk: compliance management app for college regulatory workflows (applications, document validation, deficiencies, queries, reviews, admin oversight).
- Three roles: college, reviewer, admin (constants in `lib/constants.js`).
- Frontend-only for now; user's own Flask backend will be connected later. No Supabase, DB, auth provider, or data-storing server actions.
- Built in phases. Phase 1 (design system, constants, layouts, auth/routing, public pages, api/mock structure), Phase 2 (reviewer pages 12–14), and Phase 3 (admin pages 15–21) complete. Remaining: college application wizard/table refinements.
- User repeatedly asks for Vite (`VITE_*` env vars, `src/lib/api`) — already corrected: project is Next.js App Router with `NEXT_PUBLIC_*` and `lib/` imports.

## Brand personality & voice

- "Civic Control Room": authoritative yet warm, institutional but not a generic admin template.
- Reviewer workspace carries "AI assists. Final decision is yours." — human-in-control framing.
- Demo/disclaimer tone on public pages (fictional data, demo login).

## Visual design & UX direction

- Light theme: paper `#FAF7F2`, navy text `#14213D`, saffron `#F4A300` primary, teal `#0F766E` success, brick `#B3261E` danger, amber warning. Dark theme: deep navy bg, header toggle.
- Fonts: Fraunces (headings), Inter (body), JetBrains Mono (IDs/numbers).
- Soft-border cards, 12px radius, generous spacing, no heavy shadows.
- Signature components: Journey Tracker (glowing stepper), CountdownRing/SLATimer (amber→red, red pulses), RiskStrip on rows, StatusBadges with icons, KPICard with animated counters (shared/admin).
- Review Workspace (page 14, "best screen"): desktop split view — DocumentViewer left (~60%), FindingChecklist right (~40%); sticky bottom action bar; mobile tabs (Document | Findings | Actions); shortcuts A/O/N.
- Reviewer dashboard: animated counters, SLA-at-risk list, Recharts 7-day workload chart, "Start next review" button. Queue: dense table/cards, bulk select, priority sort, "Queue is clear" empty state.
- Admin dashboard (page 15): 5 KPI cards, monthly line chart, status-distribution donut (exact status names), deficiencies-by-category bar chart (documents/infrastructure/faculty/finance/safety), Risk Heatmap (states × Low/Medium/High, color intensity, click→Compliance Monitor pre-filtered), Top overdue colleges table with per-row "Send reminder", browser-generated CSV export, date range filter (7/30/90/All).
- Other admin pages: Compliance Monitor (search + state/risk filters, mobile cards, reminder, CSV), Alert Rules (toggles, add/edit modal, test alert), Checklist & Rules Editor (required docs, mandatory toggles, unsaved-change tracking, confirm dialog), User Management (role/status badges, change role, deactivate/reactivate with confirmation), Audit Log (filter by user/action/date, CSV), Reports (type + range, preview 50 rows, CSV).
- Destructive/irreversible actions use ReasonModal (min 10 chars) or ConfirmDialog; every action updates store, appends Activity Timeline/Audit Log entry, shows toast.
- Subtle motion honoring `prefers-reduced-motion`. Mobile-first at 360/768/1280px: bottom nav, tables→cards, ≥44px targets. Desktop: role-based collapsible sidebar, top bar (search, bell, dark toggle, profile "Switch demo role"), breadcrumbs, Ctrl+K palette.
- Every page: loading skeletons, empty, error states; accessible labels, focus states, keyboard use.
- PWA: manifest, service worker, offline banner, dvh units, safe-area support.

## Decisions, constraints & rationale

- Next.js App Router (not Vite); env vars `NEXT_PUBLIC_USE_MOCK` / `NEXT_PUBLIC_API_URL`. API layer at `lib/api`; no `src/`.
- All data access isolated in `lib/api/*.js`; pages never fetch mock directly. Mock mode reads `lib/mock/*` with fake delay; real mode fetches API with JWT Authorization header (no secrets committed).
- `lib/api/reviewer.js`: stats, queue, assignToMe, getApplicationForReview, accept/overrideFinding, addDeficiency, raiseQuery, saveNotes, approve/reject.
- `lib/mock/reviewStore.js`: mutable in-memory session store for reviewer assignments, SLA due times, notes, activity log.
- Phase 3 added `lib/api/admin.js` + `lib/mock/adminStore.js`; new shared components: KPICard, RiskHeatmap, ExportButton, ConfirmDialog, FilterBar. Admin routes: `/admin` (rewritten), `/admin/monitor`, `/admin/alert-rules`, `/admin/checklist`, `/admin/users`, `/admin/audit-log`, `/admin/reports`.
- Phase 3 honored constraint: no changes to college/reviewer pages, layouts, constants, or design system.
- `API_CONTRACT.md` documents Phase 1–3 endpoints (method, URL, bodies, errors, roles, statuses); college + reviewer + admin endpoints included.
- Fixed vocabulary in `lib/constants.js` (roles; statuses: Draft, Submitted, AI Validation, Under Review, Query Raised, Approved, Rejected; deficiency statuses; check results; six required documents; five deficiency categories).
- AuthContext stores user + role; UI hides by role only — backend must enforce permissions.
- Stack: Next.js App Router, React, Tailwind, shadcn/ui, lucide-react, Recharts. No extra UI/icon packages unless necessary.
- Build quirks: this Next 13 version lacks `Viewport` metadata export (use meta tags); relative `lib/` imports.

## Open questions & assumptions

- Exact Flask API endpoint shapes not yet defined; `API_CONTRACT.md` is the proposed contract — needs backend confirmation and `lib/api` mapping when real fetch goes live.
- JWT storage/refresh strategy pending until backend auth contract is known.
- Camera capture, notification swipe actions, PWA on iOS Safari need real-device verification.
- Mock scale fixed (25 colleges / 40 applications / 60 deficiencies); mock stores reset on reload — may need persistence or tuning.
- Keyboard shortcuts desktop-only and minimally discoverable; may need treatment later.