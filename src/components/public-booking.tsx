"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";

type BranchInfo = {
  id: string;
  name: string;
  timezone: string;
  doctors: { id: string; name: string; specialization: string | null }[];
};
type ClinicInfo = { name: string; slug: string; branches: BranchInfo[] };
type Slot = { startsAt: string; endsAt: string; label: string };

export function PublicBooking({ slug }: { slug: string }) {
  const [clinic, setClinic] = useState<ClinicInfo | null>(null);
  const [branchId, setBranchId] = useState("");
  const [doctorId, setDoctorId] = useState("");
  const [date, setDate] = useState(() => new Date(Date.now() + 86_400_000).toISOString().slice(0, 10));
  const [slots, setSlots] = useState<Slot[]>([]);
  const [selectedSlot, setSelectedSlot] = useState<Slot | null>(null);
  const [mobile, setMobile] = useState("");
  const [otpSent, setOtpSent] = useState(false);
  const [otpCode, setOtpCode] = useState("");
  const [verified, setVerified] = useState(false);
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    void fetch(`/api/public/clinics/${encodeURIComponent(slug)}`)
      .then(async (res) => {
        if (!res.ok) throw new Error("Clinic not found.");
        const data = (await res.json()) as { clinic: ClinicInfo };
        setClinic(data.clinic);
        const firstBranch = data.clinic.branches[0];
        if (firstBranch) {
          setBranchId(firstBranch.id);
          setDoctorId(firstBranch.doctors[0]?.id ?? "");
        }
      })
      .catch((cause) => setError(cause instanceof Error ? cause.message : "Unable to load clinic."));
  }, [slug]);

  useEffect(() => {
    if (!branchId || !doctorId || !date) return;
    let active = true;
    void fetch(
      `/api/public/clinics/${encodeURIComponent(slug)}/slots?branchId=${encodeURIComponent(branchId)}&doctorId=${encodeURIComponent(doctorId)}&date=${encodeURIComponent(date)}`,
    )
      .then(async (res) => {
        if (!active) return;
        setSelectedSlot(null);
        if (!res.ok) return setSlots([]);
        const data = (await res.json()) as { slots: Slot[] };
        setSlots(data.slots);
      })
      .catch(() => {
        if (active) {
          setSelectedSlot(null);
          setSlots([]);
        }
      });
    return () => {
      active = false;
    };
  }, [branchId, date, doctorId, slug]);

  const branch = clinic?.branches.find((b) => b.id === branchId);

  async function sendOtp() {
    setError("");
    setNotice("");
    const res = await fetch("/api/public/otp/send", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ mobile }),
    });
    const data = (await res.json()) as { error?: string };
    if (!res.ok) return setError(data.error ?? "Unable to send code.");
    setOtpSent(true);
    setNotice("Verification code sent to your mobile.");
  }

  async function verifyOtp() {
    setError("");
    setNotice("");
    const res = await fetch("/api/public/otp/verify", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ mobile, code: otpCode }),
    });
    const data = (await res.json()) as { error?: string };
    if (!res.ok) return setError(data.error ?? "Invalid code.");
    setVerified(true);
    setNotice("Mobile number verified.");
  }

  async function confirmBooking(event: FormEvent) {
    event.preventDefault();
    if (!selectedSlot) return setError("Select an available time slot.");
    setError("");
    setNotice("");
    const res = await fetch(`/api/public/clinics/${encodeURIComponent(slug)}/appointments`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        branchId,
        doctorId,
        startsAt: selectedSlot.startsAt,
        endsAt: selectedSlot.endsAt,
        fullName,
        email,
        allowSmsNotifications: true,
        allowEmailNotifications: Boolean(email),
      }),
    });
    const data = (await res.json()) as { error?: string; appointment?: { startsAt: string } };
    if (!res.ok) return setError(data.error ?? "Booking failed.");
    setSelectedSlot(null);
    setNotice("Appointment booked! Manage your booking using the link below.");
  }

  return (
    <main style={{ maxWidth: 640, margin: "40px auto", padding: "0 20px" }}>
      <p className="eyebrow">Online appointment booking</p>
      <h1 style={{ margin: "0 0 8px" }}>{clinic?.name ?? "Book an appointment"}</h1>
      <p className="muted-copy" style={{ marginBottom: 24 }}>
        <Link href={`/book/${encodeURIComponent(slug)}/manage`} style={{ color: "var(--teal)", fontWeight: 600 }}>
          Manage existing bookings →
        </Link>
      </p>
      {error && <p className="notice" role="alert">{error}</p>}
      {notice && <p className="success-notice" role="status">{notice}</p>}
      {clinic && (
        <section className="panel">
          <div className="module-form">
            <label className="field">
              Branch
              <select
                value={branchId}
                onChange={(e) => {
                  const next = clinic.branches.find((b) => b.id === e.target.value);
                  setBranchId(e.target.value);
                  setDoctorId(next?.doctors[0]?.id ?? "");
                }}
              >
                {clinic.branches.map((b) => (
                  <option key={b.id} value={b.id}>{b.name}</option>
                ))}
              </select>
            </label>
            <label className="field">
              Doctor
              <select value={doctorId} onChange={(e) => setDoctorId(e.target.value)}>
                {(branch?.doctors ?? []).map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}{d.specialization ? ` · ${d.specialization}` : ""}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              Date
              <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
            </label>
          </div>
          <div style={{ marginTop: 16 }}>
            <strong style={{ fontSize: 12, color: "var(--muted)" }}>Available slots</strong>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginTop: 8 }}>
              {slots.map((slot) => (
                <button
                  key={slot.startsAt}
                  type="button"
                  onClick={() => setSelectedSlot(slot)}
                  className={
                    selectedSlot?.startsAt === slot.startsAt
                      ? "small-button"
                      : "small-button secondary-button"
                  }
                >
                  {slot.label}
                </button>
              ))}
              {!slots.length && <p className="muted-copy">No available slots for this date.</p>}
            </div>
          </div>
          {!verified ? (
            <div className="module-form" style={{ marginTop: 20 }}>
              <label className="field">
                Mobile number
                <input
                  type="tel"
                  placeholder="+919876543210"
                  value={mobile}
                  onChange={(e) => setMobile(e.target.value)}
                />
              </label>
              {!otpSent ? (
                <button className="primary-button" type="button" onClick={() => void sendOtp()}>
                  Send verification code
                </button>
              ) : (
                <>
                  <label className="field">
                    6-digit code
                    <input
                      maxLength={6}
                      value={otpCode}
                      onChange={(e) => setOtpCode(e.target.value)}
                    />
                  </label>
                  <button className="primary-button" type="button" onClick={() => void verifyOtp()}>
                    Verify mobile
                  </button>
                </>
              )}
            </div>
          ) : (
            <form className="module-form" style={{ marginTop: 20 }} onSubmit={(e) => void confirmBooking(e)}>
              <label className="field">
                Full name
                <input required value={fullName} onChange={(e) => setFullName(e.target.value)} />
              </label>
              <label className="field">
                Email (optional)
                <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
              </label>
              <button className="primary-button" type="submit" disabled={!selectedSlot}>
                Confirm appointment
              </button>
            </form>
          )}
        </section>
      )}
    </main>
  );
}
