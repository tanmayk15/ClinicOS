import { PrismaClient } from "@prisma/client";
import { DEFAULT_CONSULTATION_TEMPLATES } from "../src/modules/consultations/templates";

if (process.env.NODE_ENV === "production" && process.env.ALLOW_PROD_SEED !== "true") {
  throw new Error("Refusing to run seed script in production without ALLOW_PROD_SEED=true.");
}

const prisma = new PrismaClient();
const IST_OFFSET = "+05:30";

function istDateString(offsetDays = 0) {
  const target = new Date(Date.now() + offsetDays * 24 * 60 * 60 * 1000);
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(target);
  const value = Object.fromEntries(parts.map(({ type, value: part }) => [type, part]));
  return `${value.year}-${value.month}-${value.day}`;
}

function istTimestamp(offsetDays: number, hhmm: string) {
  return new Date(`${istDateString(offsetDays)}T${hhmm}:00${IST_OFFSET}`);
}

function workDateUtc(offsetDays = 0) {
  return new Date(`${istDateString(offsetDays)}T00:00:00.000Z`);
}

async function seedOrganizationData(params: {
  organizationId: string;
  organizationSlug: string;
  primaryBranchName: string;
  secondaryBranchName: string;
  subscriptionInvoiceStatus: "PAID" | "ISSUED";
  subscriptionInvoiceAmount: number;
}) {
  const { organizationId, organizationSlug } = params;

  const primaryBranch = await prisma.branch.upsert({
    where: { organizationId_name: { organizationId, name: params.primaryBranchName } },
    update: {},
    create: { organizationId, name: params.primaryBranchName, timezone: "Asia/Kolkata" },
  });

  const secondaryBranch = await prisma.branch.upsert({
    where: { organizationId_name: { organizationId, name: params.secondaryBranchName } },
    update: {},
    create: { organizationId, name: params.secondaryBranchName, timezone: "Asia/Kolkata" },
  });

  // Consultation templates
  const templateByName = new Map<string, string>();
  for (const template of DEFAULT_CONSULTATION_TEMPLATES) {
    const saved = await prisma.consultationTemplate.upsert({
      where: { organizationId_name: { organizationId, name: template.name } },
      update: {},
      create: {
        organizationId,
        specialty: template.specialty,
        name: template.name,
        fields: template.fields,
      },
    });
    templateByName.set(saved.name, saved.id);
  }

  // Doctors + weekly availability
  const doctorSeeds = [
    {
      name: "Dr. Ananya Rao",
      email: "ananya.rao@clinicos.example",
      phone: "+919845001101",
      specialization: "General Medicine",
      registrationNo: "KMC-44102",
      branchId: primaryBranch.id,
      startsAt: "09:00",
      endsAt: "17:00",
    },
    {
      name: "Dr. Vikram Menon",
      email: "vikram.menon@clinicos.example",
      phone: "+919845001102",
      specialization: "Dentistry",
      registrationNo: "KSDC-19843",
      branchId: primaryBranch.id,
      startsAt: "10:00",
      endsAt: "18:00",
    },
    {
      name: "Dr. Meera Nair",
      email: "meera.nair@clinicos.example",
      phone: "+919845001103",
      specialization: "Dermatology",
      registrationNo: "KMC-55210",
      branchId: secondaryBranch.id,
      startsAt: "09:30",
      endsAt: "16:30",
    },
  ];

  const doctorByName = new Map<string, { id: string; branchId: string }>();
  for (const seed of doctorSeeds) {
    let doctor = await prisma.doctorProfile.findFirst({
      where: { organizationId, name: seed.name },
    });
    if (!doctor) {
      doctor = await prisma.doctorProfile.create({
        data: {
          organizationId,
          branchId: seed.branchId,
          name: seed.name,
          email: seed.email,
          phone: seed.phone,
          specialization: seed.specialization,
          registrationNo: seed.registrationNo,
        },
      });
      await prisma.availability.createMany({
        data: [1, 2, 3, 4, 5].map((weekday) => ({
          doctorId: doctor!.id,
          branchId: seed.branchId,
          weekday,
          startsAt: seed.startsAt,
          endsAt: seed.endsAt,
        })),
      });
      await prisma.doctorBranchAssignment.create({
        data: { doctorId: doctor.id, branchId: seed.branchId },
      });
    }
    doctorByName.set(seed.name, { id: doctor.id, branchId: doctor.branchId });
  }

  // Staff profiles
  const staffSeeds = [
    {
      name: "Priya Kulkarni",
      email: "priya.k@clinicos.example",
      phone: "+919845002201",
      department: "Front Desk",
      roleName: "RECEPTIONIST",
      branchId: primaryBranch.id,
    },
    {
      name: "Siddharth Joshi",
      email: "siddharth.j@clinicos.example",
      phone: "+919845002202",
      department: "Accounts",
      roleName: "ACCOUNTANT",
      branchId: primaryBranch.id,
    },
    {
      name: "Kavita Deshmukh",
      email: "kavita.d@clinicos.example",
      phone: "+919845002203",
      department: "Operations",
      roleName: "BRANCH_MANAGER",
      branchId: primaryBranch.id,
    },
    {
      name: "Arjun Verma",
      email: "arjun.v@clinicos.example",
      phone: "+919845002204",
      department: "Front Desk",
      roleName: "RECEPTIONIST",
      branchId: secondaryBranch.id,
    },
  ];

  const staffByName = new Map<string, { id: string; branchId: string }>();
  for (const seed of staffSeeds) {
    let staff = await prisma.staffProfile.findFirst({
      where: { organizationId, name: seed.name },
    });
    if (!staff) {
      staff = await prisma.staffProfile.create({
        data: {
          organizationId,
          branchId: seed.branchId,
          name: seed.name,
          email: seed.email,
          phone: seed.phone,
          department: seed.department,
          roleName: seed.roleName,
          employmentStatus: "ACTIVE",
        },
      });
    }
    staffByName.set(seed.name, { id: staff.id, branchId: staff.branchId });
  }

  // Patients
  const patientSeeds = [
    {
      patientNumber: "PT-00001",
      fullName: "Rohan Sharma",
      mobile: "+919876543210",
      email: "rohan.sample@example.com",
      gender: "MALE",
      dateOfBirth: new Date("1991-04-12"),
      address: "100 Feet Road, Indiranagar, Bengaluru",
      emergencyContact: "Aarti Sharma (+919876540001)",
      allowSmsNotifications: true,
      allowEmailNotifications: true,
      branchIds: [primaryBranch.id],
    },
    {
      patientNumber: "PT-00002",
      fullName: "Neha Patel",
      mobile: "+919811223344",
      email: "neha.patel@example.com",
      gender: "FEMALE",
      dateOfBirth: new Date("1988-09-23"),
      address: "12th Main, HAL 2nd Stage, Bengaluru",
      emergencyContact: "Rajesh Patel (+919811220002)",
      allowSmsNotifications: true,
      allowEmailNotifications: true,
      branchIds: [primaryBranch.id],
    },
    {
      patientNumber: "PT-00003",
      fullName: "Arvind Iyer",
      mobile: "+919845011223",
      email: "arvind.iyer@example.com",
      gender: "MALE",
      dateOfBirth: new Date("1979-01-30"),
      address: "CMH Road, Ulsoor, Bengaluru",
      emergencyContact: "Lakshmi Iyer (+919845010003)",
      allowSmsNotifications: true,
      allowEmailNotifications: false,
      branchIds: [primaryBranch.id],
    },
    {
      patientNumber: "PT-00004",
      fullName: "Sneha Reddy",
      mobile: "+919900112233",
      email: "sneha.reddy@example.com",
      gender: "FEMALE",
      dateOfBirth: new Date("1995-07-08"),
      address: "Domlur Layout, Bengaluru",
      emergencyContact: "Kiran Reddy (+919900110004)",
      allowSmsNotifications: true,
      allowEmailNotifications: true,
      branchIds: [primaryBranch.id, secondaryBranch.id],
    },
    {
      patientNumber: "PT-00005",
      fullName: "Karthik Subramanian",
      mobile: "+919740556677",
      email: "karthik.s@example.com",
      gender: "MALE",
      dateOfBirth: new Date("1984-11-19"),
      address: "Old Airport Road, Bengaluru",
      emergencyContact: "Preethi Subramanian (+919740550005)",
      allowSmsNotifications: false,
      allowEmailNotifications: true,
      branchIds: [primaryBranch.id],
    },
    {
      patientNumber: "PT-00006",
      fullName: "Divya Krishnan",
      mobile: "+919632889900",
      email: "divya.k@example.com",
      gender: "FEMALE",
      dateOfBirth: new Date("1992-03-04"),
      address: "4th Block, Koramangala, Bengaluru",
      emergencyContact: "Suresh Krishnan (+919632880006)",
      allowSmsNotifications: true,
      allowEmailNotifications: true,
      branchIds: [secondaryBranch.id],
    },
  ];

  const patientByNumber = new Map<string, string>();
  for (const seed of patientSeeds) {
    const patient = await prisma.patient.upsert({
      where: { organizationId_patientNumber: { organizationId, patientNumber: seed.patientNumber } },
      update: {},
      create: {
        organizationId,
        patientNumber: seed.patientNumber,
        fullName: seed.fullName,
        mobile: seed.mobile,
        email: seed.email,
        gender: seed.gender,
        dateOfBirth: seed.dateOfBirth,
        address: seed.address,
        emergencyContact: seed.emergencyContact,
        mobileVerified: true,
        allowSmsNotifications: seed.allowSmsNotifications,
        allowEmailNotifications: seed.allowEmailNotifications,
        notificationConsentAt: new Date(),
        branchAccess: {
          create: seed.branchIds.map((branchId) => ({ branchId })),
        },
      },
    });
    for (const branchId of seed.branchIds) {
      await prisma.patientBranchAccess.upsert({
        where: { patientId_branchId: { patientId: patient.id, branchId } },
        update: {},
        create: { patientId: patient.id, branchId },
      });
    }
    patientByNumber.set(seed.patientNumber, patient.id);
  }

  const org = await prisma.organization.findUnique({
    where: { id: organizationId },
    select: { patientSequence: true },
  });
  if (org && org.patientSequence < patientSeeds.length) {
    await prisma.organization.update({
      where: { id: organizationId },
      data: { patientSequence: patientSeeds.length },
    });
  }

  // Appointments
  const appointmentSeeds = [
    {
      key: "Seed: Fever and throat irritation",
      patientNumber: "PT-00001",
      doctorName: "Dr. Ananya Rao",
      branchId: primaryBranch.id,
      startsAt: istTimestamp(-1, "11:00"),
      endsAt: istTimestamp(-1, "11:30"),
      status: "COMPLETED",
      source: "INTERNAL",
    },
    {
      key: "Seed: Routine blood pressure review",
      patientNumber: "PT-00002",
      doctorName: "Dr. Ananya Rao",
      branchId: primaryBranch.id,
      startsAt: istTimestamp(0, "09:30"),
      endsAt: istTimestamp(0, "10:00"),
      status: "COMPLETED",
      source: "INTERNAL",
    },
    {
      key: "Seed: Tooth sensitivity evaluation",
      patientNumber: "PT-00003",
      doctorName: "Dr. Vikram Menon",
      branchId: primaryBranch.id,
      startsAt: istTimestamp(0, "10:30"),
      endsAt: istTimestamp(0, "11:00"),
      status: "IN_CONSULTATION",
      source: "INTERNAL",
    },
    {
      key: "Seed: Annual health checkup",
      patientNumber: "PT-00004",
      doctorName: "Dr. Ananya Rao",
      branchId: primaryBranch.id,
      startsAt: istTimestamp(0, "11:30"),
      endsAt: istTimestamp(0, "12:00"),
      status: "CHECKED_IN",
      source: "PUBLIC_PORTAL",
    },
    {
      key: "Seed: Dental scaling follow-up",
      patientNumber: "PT-00005",
      doctorName: "Dr. Vikram Menon",
      branchId: primaryBranch.id,
      startsAt: istTimestamp(0, "14:00"),
      endsAt: istTimestamp(0, "14:30"),
      status: "CONFIRMED",
      source: "INTERNAL",
    },
    {
      key: "Seed: Post-viral fatigue review",
      patientNumber: "PT-00001",
      doctorName: "Dr. Ananya Rao",
      branchId: primaryBranch.id,
      startsAt: istTimestamp(0, "17:30"),
      endsAt: istTimestamp(0, "18:00"),
      status: "BOOKED",
      source: "PUBLIC_PORTAL",
    },
    {
      key: "Seed: Crown fitting consultation",
      patientNumber: "PT-00002",
      doctorName: "Dr. Vikram Menon",
      branchId: primaryBranch.id,
      startsAt: istTimestamp(1, "10:00"),
      endsAt: istTimestamp(1, "10:30"),
      status: "BOOKED",
      source: "INTERNAL",
    },
    {
      key: "Seed: Eczema flare-up assessment",
      patientNumber: "PT-00006",
      doctorName: "Dr. Meera Nair",
      branchId: secondaryBranch.id,
      startsAt: istTimestamp(0, "12:00"),
      endsAt: istTimestamp(0, "12:30"),
      status: "CONFIRMED",
      source: "PUBLIC_PORTAL",
    },
  ];

  const appointmentByKey = new Map<string, string>();
  for (const seed of appointmentSeeds) {
    let appointment = await prisma.appointment.findFirst({
      where: { organizationId, reason: seed.key },
    });
    if (!appointment) {
      const doctor = doctorByName.get(seed.doctorName)!;
      appointment = await prisma.appointment.create({
        data: {
          organizationId,
          branchId: seed.branchId,
          patientId: patientByNumber.get(seed.patientNumber)!,
          doctorId: doctor.id,
          startsAt: seed.startsAt,
          endsAt: seed.endsAt,
          status: seed.status,
          reason: seed.key,
          source: seed.source,
          history: {
            create: { fromStatus: null, toStatus: seed.status },
          },
        },
      });
    }
    appointmentByKey.set(seed.key, appointment.id);
  }

  // Consultations & Prescriptions
  const consultationSeeds = [
    {
      appointmentKey: "Seed: Fever and throat irritation",
      patientNumber: "PT-00001",
      doctorName: "Dr. Ananya Rao",
      branchId: primaryBranch.id,
      templateName: "General Consultation",
      status: "FINALIZED",
      symptoms: "Low-grade fever, sore throat, and mild cough for 2 days.",
      diagnosis: "Acute viral upper respiratory infection",
      vitals: { bloodPressure: "118/76", pulse: "82", temperature: "99.8", spo2: "98" },
      notes: "Throat mildly erythematous; chest clear bilaterally.",
      treatmentPlan: "Rest, warm saline gargles, adequate hydration, symptomatic relief.",
      followUpAt: istTimestamp(6, "11:00"),
      finalizedAt: istTimestamp(-1, "11:25"),
      prescription: {
        instructions: "Take after food. Return earlier if fever persists beyond 3 days.",
        items: [
          {
            medicineName: "Paracetamol 500mg",
            dosage: "1 tablet",
            frequency: "TID",
            duration: "3 days",
            route: "Oral",
            instructions: "For fever or body ache",
          },
          {
            medicineName: "Cetirizine 10mg",
            dosage: "1 tablet",
            frequency: "OD (night)",
            duration: "5 days",
            route: "Oral",
            instructions: "Before bedtime",
          },
        ],
      },
    },
    {
      appointmentKey: "Seed: Routine blood pressure review",
      patientNumber: "PT-00002",
      doctorName: "Dr. Ananya Rao",
      branchId: primaryBranch.id,
      templateName: "General Consultation",
      status: "FINALIZED",
      symptoms: "No acute complaints; occasional evening headache.",
      diagnosis: "Stage 1 hypertension, well controlled on therapy",
      vitals: { bloodPressure: "128/82", pulse: "74", temperature: "98.4", spo2: "99" },
      notes: "Good medication adherence reported over the past 30 days.",
      treatmentPlan: "Continue current regimen, low-sodium diet, 30 min daily walk.",
      followUpAt: istTimestamp(14, "09:30"),
      finalizedAt: istTimestamp(0, "09:55"),
      prescription: {
        instructions: "Monitor BP twice weekly and bring log to next visit.",
        items: [
          {
            medicineName: "Amlodipine 5mg",
            dosage: "1 tablet",
            frequency: "OD (morning)",
            duration: "30 days",
            route: "Oral",
            instructions: "Same time each morning",
          },
        ],
      },
    },
    {
      appointmentKey: "Seed: Tooth sensitivity evaluation",
      patientNumber: "PT-00003",
      doctorName: "Dr. Vikram Menon",
      branchId: primaryBranch.id,
      templateName: "Dental Exam",
      status: "DRAFT",
      symptoms: "Sharp sensitivity to cold drinks on lower right molar.",
      diagnosis: "Suspected early occlusal caries (tooth #46)",
      vitals: {
        toothNumbers: "#46",
        chiefComplaint: "Cold sensitivity for 2 weeks",
        xrayFindings: "Pending bitewing radiograph review",
      },
      notes: "Mild thermal tenderness on examination; no swelling.",
      treatmentPlan: "Bitewing X-ray and desensitizing paste pending confirmation.",
      followUpAt: null,
      finalizedAt: null,
      prescription: null,
    },
  ];

  for (const seed of consultationSeeds) {
    const appointmentId = appointmentByKey.get(seed.appointmentKey)!;
    const existing = await prisma.consultation.findUnique({ where: { appointmentId } });
    if (!existing) {
      const doctor = doctorByName.get(seed.doctorName)!;
      const consultation = await prisma.consultation.create({
        data: {
          organizationId,
          branchId: seed.branchId,
          patientId: patientByNumber.get(seed.patientNumber)!,
          doctorId: doctor.id,
          appointmentId,
          templateId: templateByName.get(seed.templateName) ?? null,
          status: seed.status,
          symptoms: seed.symptoms,
          diagnosis: seed.diagnosis,
          vitals: seed.vitals,
          notes: seed.notes,
          treatmentPlan: seed.treatmentPlan,
          followUpAt: seed.followUpAt,
          finalizedAt: seed.finalizedAt,
        },
      });
      if (seed.prescription) {
        await prisma.prescription.create({
          data: {
            consultationId: consultation.id,
            instructions: seed.prescription.instructions,
            items: { create: seed.prescription.items },
          },
        });
      }
    }
  }

  // Invoices, Payments, and Refunds
  const invoiceSeeds = [
    {
      invoiceNumber: "INV-00001",
      patientNumber: "PT-00001",
      branchId: primaryBranch.id,
      status: "PAID",
      subtotal: 800,
      discount: 0,
      tax: 0,
      total: 800,
      createdAt: istTimestamp(-1, "11:40"),
      items: [
        { description: "General consultation fee", quantity: 1, unitPrice: 600, amount: 600 },
        { description: "Throat swab rapid screen", quantity: 1, unitPrice: 200, amount: 200 },
      ],
      payments: [{ amount: 800, method: "UPI", reference: "UPI-43521001" }],
      refund: null,
    },
    {
      invoiceNumber: "INV-00002",
      patientNumber: "PT-00002",
      branchId: primaryBranch.id,
      status: "PARTIALLY_PAID",
      subtotal: 2500,
      discount: 200,
      tax: 0,
      total: 2300,
      createdAt: istTimestamp(0, "10:05"),
      items: [
        { description: "Follow-up consultation", quantity: 1, unitPrice: 500, amount: 500 },
        { description: "Cardiac lipid & ECG panel", quantity: 1, unitPrice: 2000, amount: 2000 },
      ],
      payments: [{ amount: 1500, method: "CARD", reference: "CARD-88412" }],
      refund: null,
    },
    {
      invoiceNumber: "INV-00003",
      patientNumber: "PT-00003",
      branchId: primaryBranch.id,
      status: "ISSUED",
      subtotal: 1200,
      discount: 0,
      tax: 0,
      total: 1200,
      createdAt: istTimestamp(0, "10:45"),
      items: [
        { description: "Dental examination", quantity: 1, unitPrice: 700, amount: 700 },
        { description: "Digital bitewing X-ray", quantity: 1, unitPrice: 500, amount: 500 },
      ],
      payments: [],
      refund: null,
    },
    {
      invoiceNumber: "INV-00004",
      patientNumber: "PT-00004",
      branchId: primaryBranch.id,
      status: "PARTIALLY_PAID",
      subtotal: 600,
      discount: 0,
      tax: 0,
      total: 600,
      createdAt: istTimestamp(-2, "15:10"),
      items: [
        { description: "Consultation & lab deposit", quantity: 1, unitPrice: 600, amount: 600 },
      ],
      payments: [{ amount: 600, method: "CASH", reference: "CASH-104" }],
      refund: { amount: 200, reason: "Optional lab test cancelled by patient", status: "REFUNDED" },
    },
    {
      invoiceNumber: "INV-00005",
      patientNumber: "PT-00006",
      branchId: secondaryBranch.id,
      status: "PAID",
      subtotal: 950,
      discount: 0,
      tax: 0,
      total: 950,
      createdAt: istTimestamp(-1, "13:00"),
      items: [
        { description: "Dermatology consultation", quantity: 1, unitPrice: 950, amount: 950 },
      ],
      payments: [{ amount: 950, method: "UPI", reference: "UPI-43521099" }],
      refund: null,
    },
  ];

  for (const seed of invoiceSeeds) {
    const existing = await prisma.invoice.findUnique({
      where: { organizationId_invoiceNumber: { organizationId, invoiceNumber: seed.invoiceNumber } },
    });
    if (!existing) {
      const invoice = await prisma.invoice.create({
        data: {
          organizationId,
          branchId: seed.branchId,
          patientId: patientByNumber.get(seed.patientNumber)!,
          invoiceNumber: seed.invoiceNumber,
          status: seed.status,
          subtotal: seed.subtotal,
          discount: seed.discount,
          tax: seed.tax,
          total: seed.total,
          createdAt: seed.createdAt,
          items: { create: seed.items },
        },
      });
      let firstPaymentId: string | null = null;
      for (const [idx, pay] of seed.payments.entries()) {
        const payment = await prisma.payment.create({
          data: {
            invoiceId: invoice.id,
            amount: pay.amount,
            method: pay.method,
            reference: pay.reference,
            idempotencyKey: `${organizationSlug}:${seed.invoiceNumber}:pay-${idx}`,
            status: "COMPLETED",
            createdAt: seed.createdAt,
          },
        });
        if (!firstPaymentId) firstPaymentId = payment.id;
      }
      if (seed.refund) {
        await prisma.refund.create({
          data: {
            invoiceId: invoice.id,
            paymentId: firstPaymentId,
            amount: seed.refund.amount,
            reason: seed.refund.reason,
            status: seed.refund.status,
            providerRefundId: `${organizationSlug}:${seed.invoiceNumber}:ref-0`,
            createdAt: seed.createdAt,
          },
        });
      }
    }
  }

  // Attendance records
  const attendanceSeeds = [
    {
      staffName: "Priya Kulkarni",
      offsetDays: 0,
      checkIn: "08:55",
      checkOut: null,
    },
    {
      staffName: "Siddharth Joshi",
      offsetDays: 0,
      checkIn: "09:05",
      checkOut: null,
    },
    {
      staffName: "Kavita Deshmukh",
      offsetDays: 0,
      checkIn: "08:45",
      checkOut: null,
    },
    {
      staffName: "Kavita Deshmukh",
      offsetDays: -1,
      checkIn: "08:50",
      checkOut: "17:45",
    },
    {
      staffName: "Priya Kulkarni",
      offsetDays: -1,
      checkIn: "09:00",
      checkOut: "18:05",
    },
    {
      staffName: "Arjun Verma",
      offsetDays: 0,
      checkIn: "09:10",
      checkOut: null,
    },
  ];

  for (const seed of attendanceSeeds) {
    const staff = staffByName.get(seed.staffName)!;
    const workDate = workDateUtc(seed.offsetDays);
    const checkInAt = istTimestamp(seed.offsetDays, seed.checkIn);
    const checkOutAt = seed.checkOut ? istTimestamp(seed.offsetDays, seed.checkOut) : null;
    await prisma.attendanceRecord.upsert({
      where: { staffId_workDate: { staffId: staff.id, workDate } },
      update: {},
      create: {
        organizationId,
        branchId: staff.branchId,
        staffId: staff.id,
        workDate,
        checkInAt,
        checkOutAt,
        status: "PRESENT",
      },
    });
  }

  // Leave requests
  const leaveSeeds = [
    {
      staffName: "Kavita Deshmukh",
      startsAt: istTimestamp(3, "09:00"),
      endsAt: istTimestamp(4, "18:00"),
      reason: "Family function out of town",
      status: "PENDING",
    },
    {
      staffName: "Siddharth Joshi",
      startsAt: istTimestamp(10, "09:00"),
      endsAt: istTimestamp(12, "18:00"),
      reason: "Planned annual vacation",
      status: "APPROVED",
    },
  ];

  for (const seed of leaveSeeds) {
    const staff = staffByName.get(seed.staffName)!;
    const existing = await prisma.leaveRequest.findFirst({
      where: { organizationId, staffId: staff.id, reason: seed.reason },
    });
    if (!existing) {
      await prisma.leaveRequest.create({
        data: {
          organizationId,
          branchId: staff.branchId,
          staffId: staff.id,
          startsAt: seed.startsAt,
          endsAt: seed.endsAt,
          reason: seed.reason,
          status: seed.status,
          reviewedAt: seed.status === "APPROVED" ? new Date() : null,
        },
      });
    }
  }

  // Sample SaaS subscription invoice
  const subscription = await prisma.organizationSubscription.findUnique({
    where: { organizationId },
  });
  if (subscription) {
    await prisma.subscriptionInvoice.upsert({
      where: { organizationId_invoiceNumber: { organizationId, invoiceNumber: "SUB-INV-0001" } },
      update: {},
      create: {
        subscriptionId: subscription.id,
        organizationId,
        invoiceNumber: "SUB-INV-0001",
        amount: params.subscriptionInvoiceAmount,
        status: params.subscriptionInvoiceStatus,
        dueAt: istTimestamp(14, "23:59"),
      },
    });
  }
}

async function main() {
  const plans = [
    {
      name: "Starter",
      monthlyPrice: 999,
      annualPrice: 9990,
      maxBranches: 1,
      maxDoctors: 3,
      maxStaff: 10,
      features: ["CLINIC_CORE"],
    },
    {
      name: "Professional",
      monthlyPrice: 2499,
      annualPrice: 24990,
      maxBranches: 5,
      maxDoctors: 15,
      maxStaff: 50,
      features: ["CLINIC_CORE", "PUBLIC_BOOKING", "REPORTS"],
    },
    {
      name: "Enterprise",
      monthlyPrice: 5999,
      annualPrice: 59990,
      maxBranches: 25,
      maxDoctors: 100,
      maxStaff: 300,
      features: ["CLINIC_CORE", "PUBLIC_BOOKING", "REPORTS", "ATTENDANCE_DEVICES"],
    },
  ];

  for (const plan of plans) {
    await prisma.subscriptionPlan.upsert({
      where: { name: plan.name },
      update: {},
      create: plan,
    });
  }

  const proPlan = await prisma.subscriptionPlan.findUniqueOrThrow({ where: { name: "Professional" } });

  // 1. Always seed the public sample clinic (/book/clinicos-sample-clinic)
  const sampleOrg = await prisma.organization.upsert({
    where: { slug: "clinicos-sample-clinic" },
    update: {},
    create: {
      name: "ClinicOS Sample Clinic",
      slug: "clinicos-sample-clinic",
      patientSequence: 6,
    },
  });

  await prisma.organizationSubscription.upsert({
    where: { organizationId: sampleOrg.id },
    update: {},
    create: {
      organizationId: sampleOrg.id,
      planId: proPlan.id,
      status: "TRIAL",
      billingCycle: "MONTHLY",
      endsAt: new Date(Date.now() + 14 * 24 * 60 * 60 * 1000),
      graceEndsAt: new Date(Date.now() + 21 * 24 * 60 * 60 * 1000),
    },
  });

  await seedOrganizationData({
    organizationId: sampleOrg.id,
    organizationSlug: sampleOrg.slug,
    primaryBranchName: "Indiranagar",
    secondaryBranchName: "Koramangala",
    subscriptionInvoiceStatus: "PAID",
    subscriptionInvoiceAmount: 2499,
  });

  console.info("Seed completed for ClinicOS Sample Clinic (/book/clinicos-sample-clinic).");

  // 2. If the local demo admin account already exists, populate its clinic too
  const demoAdmin = await prisma.user.findUnique({
    where: { email: "admin@clinicos.local" },
    include: {
      memberships: {
        include: {
          organization: {
            include: { branches: { orderBy: { createdAt: "asc" } } },
          },
        },
        orderBy: { createdAt: "asc" },
        take: 1,
      },
    },
  });

  const demoMembership = demoAdmin?.memberships[0];
  if (demoMembership) {
    const demoOrg = demoMembership.organization;
    const primaryBranchName = demoOrg.branches[0]?.name ?? "Main Branch";
    await seedOrganizationData({
      organizationId: demoOrg.id,
      organizationSlug: demoOrg.slug,
      primaryBranchName,
      secondaryBranchName: primaryBranchName === "Koramangala" ? "Indiranagar" : "Koramangala",
      subscriptionInvoiceStatus: "ISSUED",
      subscriptionInvoiceAmount: 0,
    });
    console.info(`Seed completed for ${demoOrg.name} (${demoOrg.slug}).`);
  }
}

main()
  .catch((error) => {
    console.error("Seed failed:", error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
