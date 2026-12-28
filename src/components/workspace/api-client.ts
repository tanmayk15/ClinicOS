import type { ApiResult } from "./types";

export const sectionTitles: Record<string, { title: string; subtitle: string }> = {
  overview: { title: "Clinic overview", subtitle: "A live view of your clinic operations." },
  patients: { title: "Patients", subtitle: "Search and manage patient records." },
  appointments: { title: "Appointments", subtitle: "Schedule visits and manage today's queue." },
  consultations: { title: "Consultations", subtitle: "Create clinical notes and follow-up records." },
  billing: { title: "Billing", subtitle: "Create invoices and record clinic payments." },
  team: { title: "Team", subtitle: "Manage doctor and staff profiles." },
  documents: { title: "Medical documents", subtitle: "Upload and retrieve private patient files." },
  attendance: { title: "Attendance & leave", subtitle: "Record attendance and review staff leave." },
  subscription: {
    title: "Plan & subscription",
    subtitle: "Review your ClinicOS plan, usage, and subscription invoices.",
  },
};

export const appointmentTransitions: Record<string, string[]> = {
  BOOKED: ["CONFIRMED", "CHECKED_IN", "CANCELLED", "NO_SHOW"],
  CONFIRMED: ["CHECKED_IN", "CANCELLED", "NO_SHOW"],
  CHECKED_IN: ["CANCELLED"],
};

export async function api<T = ApiResult>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(path, {
    ...init,
    headers: { ...(init?.body ? { "Content-Type": "application/json" } : {}), ...init?.headers },
  });
  let result: ApiResult;
  try {
    result = (await response.json()) as ApiResult;
  } catch {
    throw new Error("The server returned an invalid response.");
  }
  if (!response.ok) {
    const message = typeof result.error === "string" ? result.error : "The request could not be completed.";
    throw new Error(message);
  }
  return result as T;
}

export function payload(form: HTMLFormElement) {
  return Object.fromEntries(new FormData(form).entries());
}

declare global {
  interface Window {
    Razorpay?: new (options: {
      key: string;
      amount: number;
      currency: string;
      name: string;
      description: string;
      order_id: string;
      handler: () => void;
      modal: { ondismiss: () => void };
    }) => { open: () => void };
  }
}

export async function openRazorpayCheckout(order: {
  keyId?: string;
  orderId: string;
  amountPaise: number;
  currency: string;
}) {
  if (!order.keyId) throw new Error("Online payments are not configured.");
  if (!window.Razorpay) {
    const script = document.createElement("script");
    script.src = "https://checkout.razorpay.com/v1/checkout.js";
    script.async = true;
    document.body.append(script);
    await new Promise<void>((resolve, reject) => {
      script.addEventListener("load", () => resolve(), { once: true });
      script.addEventListener(
        "error",
        () => reject(new Error("Unable to load secure payment checkout.")),
        { once: true },
      );
    });
  }
  if (!window.Razorpay) throw new Error("Secure payment checkout is unavailable.");
  const checkout = new window.Razorpay({
    key: order.keyId,
    amount: order.amountPaise,
    currency: order.currency,
    name: "ClinicOS",
    description: "Clinic payment",
    order_id: order.orderId,
    handler: () => window.dispatchEvent(new Event("clinicos-payment-submitted")),
    modal: { ondismiss: () => undefined },
  });
  checkout.open();
}
