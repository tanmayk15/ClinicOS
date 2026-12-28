export type Patient = {
  id: string;
  patientNumber: string;
  fullName: string;
  mobile: string | null;
  email: string | null;
  allowEmailNotifications: boolean;
  allowSmsNotifications: boolean;
  allowWhatsAppNotifications: boolean;
};
export type PatientMatch = Pick<Patient, "id" | "patientNumber" | "fullName" | "mobile">;
export type Doctor = { id: string; name: string; specialization: string | null };
export type Appointment = {
  id: string;
  startsAt: string;
  endsAt: string;
  status: string;
  patient: Patient;
  doctor: Doctor;
};
export type Payment = { id: string; amount: string; method: string; status: string };
export type Refund = { id: string; paymentId: string | null; amount: string; reason: string; status: string };
export type Invoice = {
  id: string;
  invoiceNumber: string;
  total: string;
  paid: string;
  outstanding: string;
  status: string;
  patient: Patient;
  payments: Payment[];
  refunds: Refund[];
};
export type Consultation = {
  id: string;
  createdAt: string;
  status: string;
  symptoms: string | null;
  diagnosis: string | null;
  notes: string | null;
  treatmentPlan: string | null;
  followUpAt?: string | null;
  templateId?: string | null;
  vitals?: Record<string, string> | null;
  patient: Patient;
  doctor: Doctor;
  prescriptions: {
    id: string;
    instructions: string | null;
    items: {
      medicineName: string;
      dosage: string | null;
      frequency: string | null;
      duration: string | null;
    }[];
  }[];
};
export type Person = { id: string; name: string; roleName?: string; specialization?: string | null };
export type Member = { id: string; role: string; user: { name: string; email: string } };
export type MedicalDocument = {
  id: string;
  category: string;
  originalName: string;
  sizeBytes: number;
  createdAt: string;
};
export type AttendanceRecord = {
  id: string;
  checkInAt: string | null;
  checkOutAt: string | null;
  staff: Person;
};
export type LeaveRequest = {
  id: string;
  status: string;
  startsAt: string;
  endsAt: string;
  reason: string;
  staff: Person;
};
export type Subscription = {
  status: string;
  billingCycle?: string;
  startsAt: string;
  endsAt: string | null;
  graceEndsAt?: string | null;
  plan: {
    id?: string;
    name: string;
    monthlyPrice: string;
    annualPrice: string;
    maxBranches: number;
    maxDoctors: number;
    maxStaff: number;
    features: string[];
  };
  invoices: { id: string; invoiceNumber: string; amount: string; status: string; dueAt: string }[];
};
export type SubscriptionUsage = { branches: number; doctors: number; staff: number };
export type OverviewReport = {
  scope: string;
  appointments: Record<string, number> | null;
  patientsCount: number | null;
  doctorsCount: number | null;
  billing: {
    invoiceCount: number;
    billed: string;
    collected: string;
    refunded: string;
    outstanding: string;
  } | null;
  staffOps: {
    pendingLeaveRequests: number | null;
    attendanceRecords: number | null;
  } | null;
};
export type ConsultationTemplate = {
  id: string;
  specialty: string;
  name: string;
  fields: { key: string; label: string; type: "text" | "number" | "textarea"; unit?: string }[];
};
export type FollowUpItem = {
  id: string;
  followUpAt: string;
  diagnosis: string | null;
  patient: { id: string; patientNumber: string; fullName: string; mobile: string | null };
  doctor: { id: string; name: string };
};
export type ApiResult = Record<string, unknown>;
