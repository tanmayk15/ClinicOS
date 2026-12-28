# ClinicOS implementation checklist

This checklist tracks delivery against [PRD.md](./PRD.md). The current build is
a modular-monolith prototype using Next.js/TypeScript, PostgreSQL/Prisma, and
Better Auth. A checked item means the code path exists; it does not imply that
it has been exercised against a live database or production provider.

## Implemented prototype workflows

- [x] App Router/TypeScript foundation, password authentication, verification
  and reset email adapters, secure production cookies, DB-backed auth limits,
  security headers, and health endpoint.
- [x] Transactional organization/first-branch/owner onboarding and a separate
  ClinicOS trial subscription.
- [x] Organization/branch membership checks, default and custom roles,
  permission scopes, branch access, and audit-log helpers.
- [x] Patient registration, search, organization-level identity, branch access,
  duplicate-candidate confirmation (never automatic merging), and explicit
  notification-consent inputs.
- [x] Doctor/staff profiles, verified account/role linking, branch membership,
  and doctor weekly availability setup.
- [x] Internal appointments, availability/leave/overlap checks in a serializable
  transaction, status transitions/history, and notification enqueueing.
- [x] Consultation draft/save/finalize and audited amendment APIs/UI, plus
  prescription creation and display.
- [x] Clinic invoices/line items, offline partial payments, receipts, Razorpay
  order checkout, signed/idempotent payment webhooks, and two-user refund
  request/approval paths.
- [x] Private medical document upload/download, type/size validation, tenant
  authorization, and access/upload audit events.
- [x] Consent-aware asynchronous email/SMS/WhatsApp notification queue,
  delivery tracking, retries, and internal dispatch endpoint.
- [x] Attendance events, correction boundary, leave request/review, and
  attendance/leave screens.
- [x] Subscription trial, entitlement checks for branch/doctor/staff creation,
  and organization subscription/usage read screen, separate from clinic billing.
- [x] Responsive role-filtered workspace screens for overview, patients,
  appointments, consultations, billing/refunds, documents, team, attendance,
  and leave.
- [x] Follow-up Prisma migration regenerated from a baseline verified against
  the original initial migration; focused automated checks pass locally.

## Remaining MVP work

- [x] Backend hardening: branch timezone in notifications, `Serializable` refund webhook guards, worker retry cap (`attempts < 5`), built-in role collision guard.
- [x] Refactored workspace UI into feature panels (`src/components/workspace/`) and added shared API handler helper (`src/lib/api-handler.ts`).
- [x] Multi-branch selector (`?branchId=`) and role-scoped reporting overview API (`/api/organizations/[organizationId]/reports/overview`).
- [x] Consultation specialty templates, follow-up tracking API/UI, and audited cross-branch clinical access helper (`src/modules/patients/access.ts`).
- [x] Attendance device registration/rotation + idempotent webhook ingestion (`/api/webhooks/attendance/[deviceId]`) and staff invitations (`/api/invitations/accept`).
- [x] Public appointment booking portal (`/book/[slug]`), mobile OTP verification, and self-service cancellation (`/book/[slug]/manage`).
- [x] SaaS super-admin console (`/platform`), plan CRUD APIs, subscription checkout/webhook (`/api/webhooks/razorpay-subscription`), and trial/grace/read-only expiry enforcement.
- [x] Development seed script (`prisma/seed.ts`), PostgreSQL-backed integration tests (`src/tests/integration/postgres.integration.test.ts`), and operational runbook (`docs/operations.md`).
- [ ] Configure live production providers (SMTP, SMS/WhatsApp, S3, malware scanner, Razorpay) and complete legal/privacy review and load testing before launch.

## Provider and deployment setup

- [ ] Configure production PostgreSQL, Better Auth secret, SMTP, HTTPS origin,
  and trusted proxy settings.
- [ ] Configure Razorpay keys and the `/api/webhooks/razorpay` endpoint for
  `payment.captured`, `payment.failed`, `refund.processed`, and `refund.failed`.
- [ ] Configure an S3-compatible private object-storage bucket and malware
  scanner for production document uploads.
- [ ] Configure production SMS/WhatsApp adapters and validate provider payloads,
  consent, retries, delivery tracking, and worker authentication.
- [ ] Complete privacy/legal review before making compliance claims.

## Validation status

- Latest local validation: Prisma schema validation, TypeScript typecheck,
  ESLint, 18 unit tests, optimized Next.js production build, and a local login
  page smoke check pass.
- No PostgreSQL service or running Docker daemon was available, so migrations,
  database transactions, authentication persistence, and provider callbacks
  have not been exercised end to end.
- No live Razorpay, SMTP, SMS/WhatsApp, object-storage, or malware-scanner
  credentials were used.
- Dedicated queue management, pharmacy, payroll, and other PRD exclusions
  remain out of MVP scope.
