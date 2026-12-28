"use client";

import { useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";

type PublicAppointment = {
  id: string;
  startsAt: string;
  status: string;
  branch: { name: string };
  doctor: { name: string; specialization: string | null };
};

export default function ManageBookingsPage() {
  const params = useParams<{ slug: string }>();
  const slug = String(params?.slug ?? "");
  const [mobile, setMobile] = useState("");
  const [otpSent, setOtpSent] = useState(false);
  const [code, setCode] = useState("");
  const [appointments, setAppointments] = useState<PublicAppointment[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  async function loadBookings() {
    const res = await fetch("/api/public/appointments");
    if (!res.ok) return setError("Please verify your mobile number.");
    const data = (await res.json()) as { appointments: PublicAppointment[] };
    setAppointments(data.appointments);
    setLoaded(true);
  }

  async function sendOtp() {
    setError("");
    const res = await fetch("/api/public/otp/send", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ mobile }),
    });
    if (!res.ok) return setError("Unable to send verification code.");
    setOtpSent(true);
    setNotice("Verification code sent.");
  }

  async function verifyOtp() {
    setError("");
    const res = await fetch("/api/public/otp/verify", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ mobile, code }),
    });
    if (!res.ok) return setError("Invalid verification code.");
    await loadBookings();
  }

  async function cancelBooking(appointmentId: string) {
    setError("");
    setNotice("");
    const res = await fetch("/api/public/appointments", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ appointmentId }),
    });
    if (!res.ok) return setError("Unable to cancel appointment.");
    setNotice("Appointment cancelled.");
    await loadBookings();
  }

  return (
    <main style={{ maxWidth: 640, margin: "40px auto", padding: "0 20px" }}>
      <p className="eyebrow">Patient self-service</p>
      <h1 style={{ margin: "0 0 8px" }}>Manage your bookings</h1>
      <p className="muted-copy" style={{ marginBottom: 24 }}>
        <Link href={`/book/${encodeURIComponent(slug)}`} style={{ color: "var(--teal)", fontWeight: 600 }}>
          ← Book a new appointment
        </Link>
      </p>
      {error && <p className="notice" role="alert">{error}</p>}
      {notice && <p className="success-notice" role="status">{notice}</p>}
      <section className="panel">
        {!loaded ? (
          <div className="module-form">
            <label className="field">
              Mobile number
              <input value={mobile} onChange={(e) => setMobile(e.target.value)} placeholder="+919876543210" />
            </label>
            {!otpSent ? (
              <button className="primary-button" type="button" onClick={() => void sendOtp()}>
                Send OTP
              </button>
            ) : (
              <>
                <label className="field">
                  6-digit OTP
                  <input maxLength={6} value={code} onChange={(e) => setCode(e.target.value)} />
                </label>
                <button className="primary-button" type="button" onClick={() => void verifyOtp()}>
                  View bookings
                </button>
              </>
            )}
          </div>
        ) : (
          <>
            {appointments.map((item) => (
              <article className="list-row" key={item.id}>
                <div>
                  <strong>{new Date(item.startsAt).toLocaleString()} · {item.doctor.name}</strong>
                  <span>{item.branch.name} · {item.status}</span>
                </div>
                {["BOOKED", "CONFIRMED"].includes(item.status) && (
                  <button
                    className="small-button secondary-button"
                    type="button"
                    onClick={() => void cancelBooking(item.id)}
                  >
                    Cancel
                  </button>
                )}
              </article>
            ))}
            {!appointments.length && <p className="muted-copy">No upcoming appointments found.</p>}
          </>
        )}
      </section>
    </main>
  );
}
