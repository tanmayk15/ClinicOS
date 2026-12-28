"use client";

import { useEffect, useState, type FormEvent } from "react";
import { zonedDateParts } from "@/lib/branch-time";
import { api, openRazorpayCheckout, payload, sectionTitles } from "./workspace/api-client";
import { AppointmentsPanel } from "./workspace/appointments-panel";
import { AttendancePanel } from "./workspace/attendance-panel";
import { BillingPanel } from "./workspace/billing-panel";
import { ConsultationsPanel } from "./workspace/consultations-panel";
import { DocumentsPanel } from "./workspace/documents-panel";
import { Skeleton } from "@heroui/react";
import { Alert } from "./ui/alert";
import { Button } from "./ui/button";
import { OverviewPanel } from "./workspace/overview-panel";
import { PatientsPanel } from "./workspace/patients-panel";
import { SubscriptionPanel } from "./workspace/subscription-panel";
import { TeamPanel } from "./workspace/team-panel";
import type {
  ApiResult,
  Appointment,
  AttendanceRecord,
  Consultation,
  ConsultationTemplate,
  Doctor,
  FollowUpItem,
  Invoice,
  LeaveRequest,
  MedicalDocument,
  Member,
  OverviewReport,
  Patient,
  PatientMatch,
  Payment,
  Person,
  Subscription,
  SubscriptionUsage,
} from "./workspace/types";

export function ClinicWorkspace({
  organizationId,
  branchId,
  branchName,
  timezone,
  userName,
  role,
  section,
}: {
  organizationId: string;
  branchId: string;
  branchName: string;
  timezone: string;
  userName: string;
  role: string;
  section: string;
}) {
  const [patients, setPatients] = useState<Patient[]>([]);
  const [doctors, setDoctors] = useState<Doctor[]>([]);
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [consultations, setConsultations] = useState<Consultation[]>([]);
  const [templates, setTemplates] = useState<ConsultationTemplate[]>([]);
  const [followUps, setFollowUps] = useState<FollowUpItem[]>([]);
  const [people, setPeople] = useState<Person[]>([]);
  const [members, setMembers] = useState<Member[]>([]);
  const [documents, setDocuments] = useState<MedicalDocument[]>([]);
  const [selectedDocumentPatient, setSelectedDocumentPatient] = useState("");
  const [attendance, setAttendance] = useState<AttendanceRecord[]>([]);
  const [leaveRequests, setLeaveRequests] = useState<LeaveRequest[]>([]);
  const [subscription, setSubscription] = useState<Subscription | null>(null);
  const [subscriptionUsage, setSubscriptionUsage] = useState<SubscriptionUsage | null>(null);
  const [overviewReport, setOverviewReport] = useState<OverviewReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshKey, setRefreshKey] = useState(0);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [duplicatePatient, setDuplicatePatient] = useState<Record<string, FormDataEntryValue> | null>(null);
  const [duplicateMatches, setDuplicateMatches] = useState<PatientMatch[]>([]);
  const [patientSearch, setPatientSearch] = useState("");
  const title = sectionTitles[section] ?? sectionTitles.overview;
  const base = `/api/organizations/${encodeURIComponent(organizationId)}`;
  const canSeeAppointments = ["OWNER", "ORG_ADMIN", "BRANCH_MANAGER", "DOCTOR", "RECEPTIONIST"].includes(role);
  const canSeeInvoices = ["OWNER", "ORG_ADMIN", "BRANCH_MANAGER", "ACCOUNTANT"].includes(role);

  useEffect(() => {
    let active = true;
    const query = `?branchId=${encodeURIComponent(branchId)}`;
    const load = async () => {
      setLoading(true);
      setError("");
      try {
        if (section === "patients") {
          const result = await api<{ patients: Patient[] }>(
            `${base}/patients${query}&q=${encodeURIComponent(patientSearch)}`,
          );
          if (active) setPatients(result.patients);
        } else if (section === "appointments") {
          const [visitResult, patientResult, doctorResult] = await Promise.all([
            api<{ appointments: Appointment[] }>(`${base}/appointments${query}`),
            api<{ patients: Patient[] }>(`${base}/patients${query}`),
            api<{ doctors: Doctor[] }>(`${base}/doctors${query}`),
          ]);
          if (active) {
            setAppointments(visitResult.appointments);
            setPatients(patientResult.patients);
            setDoctors(doctorResult.doctors);
          }
        } else if (section === "overview") {
          const [visitResult, patientResult, doctorResult, invoiceResult, reportResult] = await Promise.all([
            canSeeAppointments
              ? api<{ appointments: Appointment[] }>(`${base}/appointments${query}`)
              : Promise.resolve({ appointments: [] }),
            canSeeAppointments
              ? api<{ patients: Patient[] }>(`${base}/patients${query}`)
              : Promise.resolve({ patients: [] }),
            canSeeAppointments
              ? api<{ doctors: Doctor[] }>(`${base}/doctors${query}`)
              : Promise.resolve({ doctors: [] }),
            canSeeInvoices
              ? api<{ invoices: Invoice[] }>(`${base}/invoices${query}`)
              : Promise.resolve({ invoices: [] }),
            api<OverviewReport>(`${base}/reports/overview${query}`).catch(() => null),
          ]);
          if (active) {
            setAppointments(visitResult.appointments);
            setPatients(patientResult.patients);
            setDoctors(doctorResult.doctors);
            setInvoices(invoiceResult.invoices);
            setOverviewReport(reportResult);
          }
        } else if (section === "consultations") {
          const [clinicalResult, patientResult, doctorResult, templateResult, followUpResult] =
            await Promise.all([
              api<{ consultations: Consultation[] }>(`${base}/consultations${query}`),
              api<{ patients: Patient[] }>(`${base}/patients${query}`),
              api<{ doctors: Doctor[] }>(`${base}/doctors${query}`),
              api<{ templates: ConsultationTemplate[] }>(`${base}/consultation-templates`).catch(() => ({
                templates: [],
              })),
              api<{ followUps: FollowUpItem[] }>(`${base}/follow-ups${query}`).catch(() => ({
                followUps: [],
              })),
            ]);
          if (active) {
            setConsultations(clinicalResult.consultations);
            setPatients(patientResult.patients);
            setDoctors(doctorResult.doctors);
            setTemplates(templateResult.templates);
            setFollowUps(followUpResult.followUps);
          }
        } else if (section === "billing") {
          const [invoiceResult, patientResult] = await Promise.all([
            api<{ invoices: Invoice[] }>(`${base}/invoices${query}`),
            api<{ patients: Patient[] }>(`${base}/patients${query}`),
          ]);
          if (active) {
            setInvoices(invoiceResult.invoices);
            setPatients(patientResult.patients);
          }
        } else if (section === "team") {
          const [result, memberResult] = await Promise.all([
            api<{ doctors: Person[]; staff: Person[] }>(`${base}/people${query}`),
            api<{ members: Member[] }>(`${base}/members`),
          ]);
          if (active) {
            setDoctors(
              result.doctors.map((doctor) => ({
                id: doctor.id,
                name: doctor.name,
                specialization: doctor.specialization ?? null,
              })),
            );
            setPeople([...result.doctors, ...result.staff]);
            setMembers(memberResult.members);
          }
        } else if (section === "documents") {
          const result = await api<{ patients: Patient[] }>(`${base}/patients${query}`);
          if (active) {
            setPatients(result.patients);
            if (!selectedDocumentPatient && result.patients[0]) {
              setSelectedDocumentPatient(result.patients[0].id);
            }
          }
          if (selectedDocumentPatient) {
            const documentResult = await api<{ documents: MedicalDocument[] }>(
              `${base}/documents${query}&patientId=${encodeURIComponent(selectedDocumentPatient)}`,
            );
            if (active) setDocuments(documentResult.documents);
          } else if (active) {
            setDocuments([]);
          }
        } else if (section === "attendance") {
          const localDate = zonedDateParts(new Date(), timezone);
          const [attendanceResult, leaveResult] = await Promise.all([
            api<{ records: AttendanceRecord[] }>(
              `${base}/attendance${query}&date=${localDate.year}-${localDate.month}-${localDate.day}`,
            ),
            api<{ requests: LeaveRequest[] }>(`${base}/leave-requests${query}`),
          ]);
          if (active) {
            setAttendance(attendanceResult.records);
            setLeaveRequests(leaveResult.requests);
          }
        } else if (section === "subscription") {
          const result = await api<{ subscription: Subscription; usage: SubscriptionUsage }>(
            `${base}/subscription`,
          );
          if (active) {
            setSubscription(result.subscription);
            setSubscriptionUsage(result.usage);
          }
        }
      } catch (cause) {
        if (active) setError(cause instanceof Error ? cause.message : "Unable to load this workspace.");
      } finally {
        if (active) setLoading(false);
      }
    };
    void load();
    return () => {
      active = false;
    };
  }, [base, branchId, canSeeAppointments, canSeeInvoices, patientSearch, refreshKey, role, section, selectedDocumentPatient, timezone]);

  async function submit(
    event: FormEvent<HTMLFormElement>,
    path: string,
    success: string,
    options: { method?: string; body?: unknown } = {},
  ) {
    event.preventDefault();
    setError("");
    setNotice("");
    const form = event.currentTarget;
    try {
      await api(path, {
        method: options.method ?? "POST",
        ...(options.body !== undefined
          ? { body: JSON.stringify(options.body) }
          : { body: JSON.stringify(payload(form)) }),
      });
      form.reset();
      setNotice(success);
      setRefreshKey((value) => value + 1);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The request could not be completed.");
    }
  }

  async function createPatient(data: Record<string, FormDataEntryValue>) {
    setError("");
    setNotice("");
    try {
      const response = await fetch(`${base}/patients`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...data,
          branchId,
          allowEmailNotifications: data.allowEmailNotifications === "true",
          allowSmsNotifications: data.allowSmsNotifications === "true",
          allowWhatsAppNotifications: data.allowWhatsAppNotifications === "true",
          confirmDuplicates: data.confirmDuplicates === "true",
        }),
      });
      const result = (await response.json()) as ApiResult;
      if (response.status === 409 && Array.isArray(result.possibleDuplicates)) {
        setDuplicatePatient(data);
        setDuplicateMatches(
          result.possibleDuplicates.filter((candidate): candidate is PatientMatch => {
            if (!candidate || typeof candidate !== "object") return false;
            const match = candidate as Partial<PatientMatch>;
            return (
              typeof match.id === "string" &&
              typeof match.patientNumber === "string" &&
              typeof match.fullName === "string" &&
              (typeof match.mobile === "string" || match.mobile === null)
            );
          }),
        );
        setError(`${String(result.error)} Review the possible matches, then confirm if this is a separate patient.`);
        return;
      }
      if (!response.ok) {
        throw new Error(typeof result.error === "string" ? result.error : "Patient could not be created.");
      }
      setDuplicatePatient(null);
      setDuplicateMatches([]);
      setNotice("Patient record created.");
      setRefreshKey((value) => value + 1);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Patient could not be created.");
    }
  }

  async function updateAppointment(appointmentId: string, status: string) {
    setError("");
    setNotice("");
    try {
      await api(`${base}/appointments/${encodeURIComponent(appointmentId)}`, {
        method: "PATCH",
        body: JSON.stringify({ status }),
      });
      setNotice("Appointment updated.");
      setRefreshKey((value) => value + 1);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Appointment could not be updated.");
    }
  }

  async function recordPayment(invoice: Invoice) {
    setError("");
    setNotice("");
    try {
      await api(`${base}/invoices/${encodeURIComponent(invoice.id)}/payments`, {
        method: "POST",
        body: JSON.stringify({
          amount: Number(invoice.outstanding),
          method: "CASH",
          idempotencyKey: crypto.randomUUID(),
        }),
      });
      setNotice(`Cash payment recorded for ${invoice.invoiceNumber}.`);
      setRefreshKey((value) => value + 1);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Payment could not be recorded.");
    }
  }

  async function requestRefund(invoice: Invoice, payment: Payment, remainingPaise: number) {
    const amount = Number(window.prompt("Refund amount in INR:", (remainingPaise / 100).toFixed(2)));
    if (!Number.isFinite(amount) || amount <= 0 || amount * 100 > remainingPaise) {
      setError("Enter a valid amount no greater than the remaining refundable balance.");
      return;
    }
    const reason = window.prompt("Enter a reason for this refund (at least 5 characters):");
    if (!reason) return;
    setError("");
    setNotice("");
    try {
      await api(`${base}/invoices/${encodeURIComponent(invoice.id)}/refunds`, {
        method: "POST",
        body: JSON.stringify({ paymentId: payment.id, amount, reason }),
      });
      setNotice("Refund request submitted for approval.");
      setRefreshKey((value) => value + 1);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Refund request failed.");
    }
  }

  async function reviewRefund(refundId: string, decision: "APPROVE" | "REJECT") {
    setError("");
    setNotice("");
    try {
      await api(`${base}/refunds/${encodeURIComponent(refundId)}`, {
        method: "PATCH",
        body: JSON.stringify({ decision }),
      });
      setNotice(`Refund ${decision.toLowerCase()}d.`);
      setRefreshKey((value) => value + 1);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Refund review failed.");
    }
  }

  async function updateConsultation(consultationId: string, body: Record<string, unknown>, success: string) {
    setError("");
    setNotice("");
    try {
      await api(`${base}/consultations/${encodeURIComponent(consultationId)}`, {
        method: "PATCH",
        body: JSON.stringify(body),
      });
      setNotice(success);
      setRefreshKey((value) => value + 1);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Consultation could not be updated.");
    }
  }

  async function savePrescription(event: FormEvent<HTMLFormElement>, consultationId: string) {
    const data = payload(event.currentTarget);
    void submit(
      event,
      `${base}/consultations/${encodeURIComponent(consultationId)}/prescription`,
      "Prescription saved.",
      {
        body: {
          instructions: data.instructions,
          items: [
            {
              medicineName: data.medicineName,
              dosage: data.dosage,
              frequency: data.frequency,
              duration: data.duration,
            },
          ],
        },
      },
    );
  }

  async function startCheckout(invoice: Invoice) {
    setError("");
    setNotice("");
    try {
      const order = await api<{
        orderId: string;
        amountPaise: number;
        currency: string;
        keyId?: string;
      }>(`${base}/invoices/${encodeURIComponent(invoice.id)}/checkout`, {
        method: "POST",
        body: JSON.stringify({ idempotencyKey: crypto.randomUUID() }),
      });
      await openRazorpayCheckout(order);
      setNotice("Complete payment in the secure checkout. The invoice updates after provider verification.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to start online checkout.");
    }
  }

  async function recordAttendance(action: "CHECK_IN" | "CHECK_OUT") {
    setError("");
    setNotice("");
    try {
      await api(`${base}/attendance`, {
        method: "POST",
        body: JSON.stringify({ branchId, action }),
      });
      setNotice(action === "CHECK_IN" ? "Check-in recorded." : "Check-out recorded.");
      setRefreshKey((value) => value + 1);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Attendance could not be recorded.");
    }
  }

  async function reviewLeave(requestId: string, status: "APPROVED" | "REJECTED") {
    setError("");
    setNotice("");
    try {
      await api(`${base}/leave-requests/${encodeURIComponent(requestId)}`, {
        method: "PATCH",
        body: JSON.stringify({ status }),
      });
      setNotice(`Leave request ${status.toLowerCase()}.`);
      setRefreshKey((value) => value + 1);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Leave request could not be reviewed.");
    }
  }

  async function uploadDocument(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setNotice("");
    const form = event.currentTarget;
    const formData = new FormData(form);
    formData.set("branchId", branchId);
    formData.set("patientId", selectedDocumentPatient);
    try {
      const response = await fetch(`${base}/documents`, { method: "POST", body: formData });
      const result = (await response.json()) as ApiResult;
      if (!response.ok) {
        throw new Error(typeof result.error === "string" ? result.error : "Document upload failed.");
      }
      form.reset();
      setNotice("Document stored securely.");
      setRefreshKey((value) => value + 1);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Document upload failed.");
    }
  }

  return (
    <div className="main-content">
      <div className="page-heading">
        <div>
          <p className="eyebrow">{branchName}</p>
          <h1>{title.title}</h1>
          <p>{title.subtitle}</p>
        </div>
      </div>
      {error && (
        <Alert
          variant="danger"
          role="alert"
          className="mb-3"
          onDismiss={() => setError("")}
          dismissLabel="Dismiss error"
        >
          {error}
        </Alert>
      )}
      {notice && (
        <Alert
          variant="success"
          role="status"
          className="mb-3"
          onDismiss={() => setNotice("")}
          dismissLabel="Dismiss message"
        >
          {notice}
        </Alert>
      )}
      {loading ? (
        <div className="skeleton-grid" aria-live="polite" aria-busy="true">
          <span className="visually-hidden">Loading clinic data…</span>
          <Skeleton animationType="pulse" className="h-28 w-full rounded-lg bg-[#ebf1ef]" />
          <div className="skeleton-row">
            <Skeleton animationType="pulse" className="h-20 w-full rounded-md bg-[#ebf1ef]" />
            <Skeleton animationType="pulse" className="h-20 w-full rounded-md bg-[#ebf1ef]" />
            <Skeleton animationType="pulse" className="h-20 w-full rounded-md bg-[#ebf1ef]" />
            <Skeleton animationType="pulse" className="h-20 w-full rounded-md bg-[#ebf1ef]" />
          </div>
          <Skeleton animationType="pulse" className="h-44 w-full rounded-lg bg-[#ebf1ef]" />
        </div>
      ) : section === "patients" ? (
        <PatientsPanel
          base={base}
          branchId={branchId}
          patients={patients}
          patientSearch={patientSearch}
          onSearchChange={setPatientSearch}
          onCreatePatient={createPatient}
          onSubmit={submit}
        />
      ) : section === "appointments" ? (
        <AppointmentsPanel
          base={base}
          branchId={branchId}
          timezone={timezone}
          patients={patients}
          doctors={doctors}
          appointments={appointments}
          onSubmit={submit}
          onUpdateStatus={updateAppointment}
        />
      ) : section === "consultations" ? (
        <ConsultationsPanel
          base={base}
          branchId={branchId}
          patients={patients}
          doctors={doctors}
          consultations={consultations}
          templates={templates}
          followUps={followUps}
          onSubmit={submit}
          onUpdateConsultation={updateConsultation}
          onSavePrescription={savePrescription}
        />
      ) : section === "billing" ? (
        <BillingPanel
          base={base}
          branchId={branchId}
          role={role}
          patients={patients}
          invoices={invoices}
          onSubmit={submit}
          onRecordPayment={recordPayment}
          onStartCheckout={startCheckout}
          onRequestRefund={requestRefund}
          onReviewRefund={reviewRefund}
        />
      ) : section === "team" ? (
        <TeamPanel
          base={base}
          branchId={branchId}
          doctors={doctors}
          people={people}
          members={members}
          onSubmit={submit}
          onError={setError}
        />
      ) : section === "documents" ? (
        <DocumentsPanel
          base={base}
          patients={patients}
          documents={documents}
          selectedDocumentPatient={selectedDocumentPatient}
          onSelectPatient={setSelectedDocumentPatient}
          onUpload={uploadDocument}
        />
      ) : section === "attendance" ? (
        <AttendancePanel
          base={base}
          branchId={branchId}
          timezone={timezone}
          role={role}
          attendance={attendance}
          leaveRequests={leaveRequests}
          onRecordAttendance={recordAttendance}
          onReviewLeave={reviewLeave}
          onSubmit={submit}
        />
      ) : section === "subscription" && subscription && subscriptionUsage ? (
        <SubscriptionPanel subscription={subscription} usage={subscriptionUsage} />
      ) : (
        <OverviewPanel
          userName={userName}
          branchId={branchId}
          branchName={branchName}
          role={role}
          canSeeAppointments={canSeeAppointments}
          canSeeInvoices={canSeeInvoices}
          appointments={appointments}
          patients={patients}
          doctors={doctors}
          invoices={invoices}
          report={overviewReport}
        />
      )}
      {duplicatePatient && (
        <section className="confirm-banner" role="alertdialog" aria-label="Possible duplicate patient records">
          <p>
            Possible matching patient records were found. Confirm only if this is a separate patient.
          </p>
          {duplicateMatches.map((candidate) => (
            <p className="duplicate-match" key={candidate.id}>
              <span className="code-chip">{candidate.patientNumber}</span>{" "}
              {candidate.fullName}
              {candidate.mobile ? ` · ${candidate.mobile}` : ""}
            </p>
          ))}
          <div className="button-group" style={{ marginTop: 12 }}>
            <Button
              size="sm"
              type="button"
              onClick={() => void createPatient({ ...duplicatePatient, branchId, confirmDuplicates: "true" })}
            >
              Create separate record
            </Button>
            <Button
              size="sm"
              variant="outline"
              type="button"
              onClick={() => {
                setDuplicatePatient(null);
                setDuplicateMatches([]);
              }}
            >
              Cancel
            </Button>
          </div>
        </section>
      )}
    </div>
  );
}
