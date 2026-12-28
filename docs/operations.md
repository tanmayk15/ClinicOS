# ClinicOS Operations Runbook

## Environment Configuration

Required in production:
- `DATABASE_URL` — PostgreSQL 15+ connection string
- `BETTER_AUTH_SECRET` — cryptographically random secret (>= 32 chars)
- `BETTER_AUTH_URL`, `NEXT_PUBLIC_APP_URL` — canonical HTTPS origin
- `ALLOWED_ORIGINS` (optional) — comma-separated allowlist for preview origins
- `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASSWORD`, `SMTP_FROM`
- `OBJECT_STORAGE_BUCKET`, `OBJECT_STORAGE_REGION`, `OBJECT_STORAGE_ENDPOINT`, `OBJECT_STORAGE_ACCESS_KEY`, `OBJECT_STORAGE_SECRET_KEY`
- `MALWARE_SCAN_URL`, `MALWARE_SCAN_TOKEN`
- `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`
- `SMS_API_URL`, `SMS_API_TOKEN`, `SMS_FROM` (required for public booking OTP and SMS alerts)
- `WHATSAPP_API_URL`, `WHATSAPP_API_TOKEN`
- `NOTIFICATION_WORKER_SECRET` — bearer token for `POST /api/internal/notifications/dispatch`

## Database Migrations

Apply committed migrations in production using:
```bash
npm run db:deploy
```
Never run `prisma migrate dev` against production.

## Webhooks & Workers

- **Clinic invoice payments:** `POST /api/webhooks/razorpay` (`payment.captured`, `payment.failed`, `refund.processed`, `refund.failed`)
- **ClinicOS SaaS subscriptions:** `POST /api/webhooks/razorpay-subscription` (`payment.captured`)
- **Attendance devices:** `POST /api/webhooks/attendance/<deviceId>` with `Authorization: Bearer <device-secret>`
- **Notification dispatcher:** Schedule `POST /api/internal/notifications/dispatch` every 1–2 minutes with `Authorization: Bearer $NOTIFICATION_WORKER_SECRET`. Failed jobs back off exponentially and stop after 5 attempts.

## Health & Monitoring

- `GET /api/health` verifies database connectivity (`200 ok` / `503 unavailable`).
- Alert on sustained `503` responses, rising `NotificationJob` rows with `status = 'FAILED'`, or webhook `401`/`500` spikes.

## Backups & Restore

- Enable automated daily PostgreSQL backups (`pg_dump --format=custom` or managed PITR) with at least 30-day retention.
- Verify backup restoration quarterly into a staging database and run `GET /api/health` plus row-count spot checks.
- Back up private S3 object storage bucket with versioning enabled and server-side encryption (`AES256`).

## Data Retention

- Medical records, finalized consultations, amendments, and audit logs must be retained per local clinical regulations; never hard-delete finalized clinical notes.
- Periodically purge consumed/expired rows from `OtpChallenge` and `Session`.
