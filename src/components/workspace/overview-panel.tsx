"use client";

import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import {
  ArrowRightIcon,
  BillingIcon,
  CalendarIcon,
  CheckIcon,
  ClockIcon,
  PatientsIcon,
  PlusIcon,
  StethoscopeIcon,
  WalletIcon,
} from "./icons";
import { formatStatusLabel, StatusPill } from "./status-pill";
import type { Appointment, Doctor, Invoice, OverviewReport, Patient } from "./types";

export function OverviewPanel({
  userName,
  branchId,
  branchName,
  role,
  canSeeAppointments,
  canSeeInvoices,
  appointments,
  patients,
  doctors,
  invoices,
  report,
}: {
  userName: string;
  branchId: string;
  branchName: string;
  role: string;
  canSeeAppointments: boolean;
  canSeeInvoices: boolean;
  appointments: Appointment[];
  patients: Patient[];
  doctors: Doctor[];
  invoices: Invoice[];
  report: OverviewReport | null;
}) {
  const branchQuery = branchId ? `&branchId=${encodeURIComponent(branchId)}` : "";
  const pendingInvoices = report?.billing
    ? `₹${report.billing.outstanding}`
    : canSeeInvoices
      ? String(invoices.filter((invoice) => Number(invoice.outstanding) > 0).length)
      : "—";

  const statusEntries = report?.appointments ? Object.entries(report.appointments) : [];
  const totalStatusCount = statusEntries.reduce((sum, [, count]) => sum + count, 0);
  const canCreatePatient = ["OWNER", "ORG_ADMIN", "BRANCH_MANAGER", "RECEPTIONIST"].includes(role);
  const todayLabel = new Date().toLocaleDateString(undefined, {
    weekday: "short",
    month: "short",
    day: "numeric",
  });

  return (
    <>
      <Card className="welcome-card">
        <div>
          <p className="eyebrow">{branchName}</p>
          <h2>Good day, {userName.split(" ")[0]}.</h2>
          <p>
            Summary of visits, active patients, billing, and staffing at {branchName}.
          </p>
          <div className="welcome-actions">
            {canSeeAppointments && (
              <Link
                className={cn(buttonVariants({ variant: "default", size: "sm" }))}
                href={`/dashboard?section=appointments${branchQuery}`}
              >
                <PlusIcon />
                <span>Book appointment</span>
              </Link>
            )}
            {canCreatePatient && (
              <Link
                className={cn(buttonVariants({ variant: "outline", size: "sm" }))}
                href={`/dashboard?section=patients${branchQuery}`}
              >
                <PatientsIcon />
                <span>Register patient</span>
              </Link>
            )}
            {canSeeInvoices && (
              <Link
                className={cn(buttonVariants({ variant: "outline", size: "sm" }))}
                href={`/dashboard?section=billing${branchQuery}`}
              >
                <BillingIcon />
                <span>View billing</span>
              </Link>
            )}
          </div>
        </div>
        <div className="welcome-meta">
          <span className="welcome-date-chip">{todayLabel}</span>
        </div>
      </Card>

      <h2 className="section-title">Today at a glance</h2>
      <section className="stat-grid" aria-label="Clinic summary">
        <article className="stat-card">
          <div className="stat-card-top">
            <span className="stat-card-label">Upcoming visits</span>
            <span className="stat-card-icon"><CalendarIcon /></span>
          </div>
          <strong>{canSeeAppointments ? appointments.length : "—"}</strong>
          <small>Scheduled & active at branch</small>
        </article>
        <article className="stat-card">
          <div className="stat-card-top">
            <span className="stat-card-label">Patients</span>
            <span className="stat-card-icon"><PatientsIcon /></span>
          </div>
          <strong>{report?.patientsCount ?? (canSeeAppointments ? patients.length : "—")}</strong>
          <small>Active records in branch</small>
        </article>
        <article className="stat-card stat-card-accent-warn">
          <div className="stat-card-top">
            <span className="stat-card-label">
              {report?.billing ? "Outstanding balance" : "Pending invoices"}
            </span>
            <span className="stat-card-icon"><WalletIcon /></span>
          </div>
          <strong>{pendingInvoices}</strong>
          <small>{report?.billing ? `${report.billing.invoiceCount} total invoices` : "Unpaid items"}</small>
        </article>
        <article className="stat-card">
          <div className="stat-card-top">
            <span className="stat-card-label">Doctors</span>
            <span className="stat-card-icon"><StethoscopeIcon /></span>
          </div>
          <strong>{report?.doctorsCount ?? (canSeeAppointments ? doctors.length : "—")}</strong>
          <small>Active practitioners</small>
        </article>
      </section>

      {(report?.billing || report?.staffOps) && (
        <section className="stat-grid" aria-label="Operational metrics">
          {report.billing && (
            <>
              <article className="stat-card stat-card-accent-ok">
                <div className="stat-card-top">
                  <span className="stat-card-label">Collected revenue</span>
                  <span className="stat-card-icon"><CheckIcon /></span>
                </div>
                <strong>₹{report.billing.collected}</strong>
                <small>Billed ₹{report.billing.billed}</small>
              </article>
              <article className="stat-card stat-card-accent-danger">
                <div className="stat-card-top">
                  <span className="stat-card-label">Refunded</span>
                  <span className="stat-card-icon"><BillingIcon /></span>
                </div>
                <strong>₹{report.billing.refunded}</strong>
                <small>Processed refunds</small>
              </article>
            </>
          )}
          {report.staffOps?.pendingLeaveRequests !== null &&
            report.staffOps?.pendingLeaveRequests !== undefined && (
              <article className="stat-card stat-card-accent-warn">
                <div className="stat-card-top">
                  <span className="stat-card-label">Pending leave</span>
                  <span className="stat-card-icon"><CalendarIcon /></span>
                </div>
                <strong>{report.staffOps.pendingLeaveRequests}</strong>
                <small>Awaiting review</small>
              </article>
            )}
          {report.staffOps?.attendanceRecords !== null &&
            report.staffOps?.attendanceRecords !== undefined && (
              <article className="stat-card">
                <div className="stat-card-top">
                  <span className="stat-card-label">Attendance logged</span>
                  <span className="stat-card-icon"><ClockIcon /></span>
                </div>
                <strong>{report.staffOps.attendanceRecords}</strong>
                <small>Check-ins recorded</small>
              </article>
            )}
        </section>
      )}

      <div className="overview-split">
        <Card>
          <CardHeader>
            <CardTitle>Schedule queue</CardTitle>
            {canSeeAppointments && (
              <Link
                className="panel-link"
                href={`/dashboard?section=appointments${branchQuery}`}
              >
                <span>Open schedule</span>
                <ArrowRightIcon />
              </Link>
            )}
          </CardHeader>
          <CardContent>
            {appointments.length ? (
              appointments.slice(0, 8).map((appointment) => (
                <article className="schedule-row" key={appointment.id}>
                  <div className="schedule-left">
                    <span className="schedule-time">
                      {new Date(appointment.startsAt).toLocaleTimeString([], {
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </span>
                    <div className="schedule-info">
                      <strong>{appointment.patient.fullName}</strong>
                      <span>
                        {appointment.doctor.name}
                        {appointment.doctor.specialization ? ` · ${appointment.doctor.specialization}` : ""}
                      </span>
                    </div>
                  </div>
                  <StatusPill status={appointment.status} />
                </article>
              ))
            ) : (
              <div className="empty-state">
                <strong>No upcoming visits</strong>
                <span>Booked appointments at {branchName} will appear here.</span>
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Visit breakdown</CardTitle>
          </CardHeader>
          <CardContent>
            {statusEntries.length ? (
              <div className="status-bar-list">
                {statusEntries.map(([status, count]) => {
                  const pct = totalStatusCount ? Math.round((count / totalStatusCount) * 100) : 0;
                  return (
                    <div className="status-bar-row" key={status}>
                      <div className="status-bar-meta">
                        <span>{formatStatusLabel(status)}</span>
                        <strong>
                          {count} <span className="font-normal text-[#536664]">({pct}%)</span>
                        </strong>
                      </div>
                      <div className="status-bar-track" aria-hidden="true">
                        <div className="status-bar-fill" style={{ width: `${pct}%` }} />
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <p className="muted-copy">No appointment status metrics yet for this branch.</p>
            )}
          </CardContent>
        </Card>
      </div>
    </>
  );
}
