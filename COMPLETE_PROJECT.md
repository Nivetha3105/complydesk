# ComplyDesk project rules (read before every stage)

- Use ONLY fake demo data. Never claim to detect forged documents; say
  "completeness and consistency checks".
- Backend (Flask, backend/) enforces ALL permissions and ownership. The
  frontend only hides UI.
- All server calls go through lib/api only. Pages never call fetch or import
  mock data. Mock mode (NEXT_PUBLIC_USE_MOCK=true) must keep working.
- Exact spelling. Roles: college, reviewer, admin.
  Application status: Draft, Submitted, AI Validation, Under Review,
  Query Raised, Approved, Rejected.
  Deficiency status: Open, Fix Submitted, Closed, Overdue.
  Check result: Found, Missing, Mismatch.
- Rules decide pass/fail for documents. An optional LLM (LLM_API_KEY) only
  writes the explanation; without a key use a template.
- Design system "Civic Control Room": warm paper background, navy text,
  saffron accent, Fraunces / Inter / JetBrains Mono. Do not change it.
- Mobile first (360px), 44px touch targets, loading / empty / error states,
  toasts, accessible labels.
- Update API_CONTRACT.md for every change. Work stage by stage: stop and
  report after each stage. No secrets in code; .env stays out of git.