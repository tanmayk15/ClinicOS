"use client";

import { useState, type FormEvent } from "react";
import { localClinicTimeToIso } from "@/lib/branch-time";
import { api, payload } from "./api-client";
import { formField } from "./form-field";
import { StatusPill } from "./status-pill";
import type { AttendanceRecord, LeaveRequest } from "./types";

export function AttendancePanel({
  base,
  branchId,
  timezone,
  role,
  attendance,
  leaveRequests,
  onRecordAttendance,
  onReviewLeave,
  onSubmit,
}: {
  base: string;
  branchId: string;
  timezone: string;
  role: string;
  attendance: AttendanceRecord[];
  leaveRequests: LeaveRequest[];
  onRecordAttendance: (action: "CHECK_IN" | "CHECK_OUT") => Promise<void>;
  onReviewLeave: (requestId: string, status: "APPROVED" | "REJECTED") => Promise<void>;
  onSubmit: (
    event: FormEvent<HTMLFormElement>,
    path: string,
    success: string,
    options?: { method?: string; body?: unknown },
  ) => Promise<void>;
}) {
  const [newDeviceSecret, setNewDeviceSecret] = useState("");
  const [deviceError, setDeviceError] = useState("");
  const canManageDevices = ["OWNER", "ORG_ADMIN", "BRANCH_MANAGER"].includes(role);

  async function registerDevice(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setDeviceError("");
    const form = event.currentTarget;
    const data = payload(form);
    try {
      const result = await api<{ device: { id: string; name: string }; secret: string }>(
        `${base}/attendance/devices`,
        {
          method: "POST",
          body: JSON.stringify({ branchId, provider: data.provider, name: data.name }),
        },
      );
      form.reset();
      setNewDeviceSecret(`Device ID: ${result.device.id} · Secret (copy once): ${result.secret}`);
    } catch (cause) {
      setDeviceError(cause instanceof Error ? cause.message : "Unable to register device.");
    }
  }

  return (
    <>
      <section className="panel">
        <h2 className="section-title">My attendance</h2>
        <p className="muted-copy">
          Attendance is associated with your verified clinic membership and staff profile.
        </p>
        <div className="attendance-actions">
          <button className="small-button" type="button" onClick={() => void onRecordAttendance("CHECK_IN")}>
            Check in
          </button>
          <button
            className="small-button secondary-button"
            type="button"
            onClick={() => void onRecordAttendance("CHECK_OUT")}
          >
            Check out
          </button>
        </div>
        {attendance.map((record) => (
          <article className="list-row" key={record.id}>
            <div>
              <strong>{record.staff.name}</strong>
              <span>
                In: {record.checkInAt ? new Date(record.checkInAt).toLocaleTimeString() : "—"}
              </span>
            </div>
            <span>
              Out: {record.checkOutAt ? new Date(record.checkOutAt).toLocaleTimeString() : "—"}
            </span>
          </article>
        ))}
        {!attendance.length && <p className="muted-copy">No attendance recorded today.</p>}
      </section>
      <div className="workspace-grid">
        <section className="panel">
          <h2 className="section-title">Request leave</h2>
          <form
            className="module-form"
            onSubmit={(event) => {
              const data = payload(event.currentTarget);
              const startValue = String(data.startsAt);
              const endValue = String(data.endsAt);
              const startsAt = localClinicTimeToIso(startValue.slice(0, 10), startValue.slice(11, 16), timezone);
              const endsAt = localClinicTimeToIso(endValue.slice(0, 10), endValue.slice(11, 16), timezone);
              void onSubmit(event, `${base}/leave-requests`, "Leave request submitted.", {
                body: { branchId, startsAt, endsAt, reason: data.reason },
              });
            }}
          >
            {formField("Starts", "startsAt", "datetime-local", true)}
            {formField("Ends", "endsAt", "datetime-local", true)}
            <label className="field">
              Reason
              <textarea name="reason" rows={3} minLength={3} required />
            </label>
            <button className="primary-button" type="submit">Submit leave request</button>
          </form>
        </section>
        <section className="panel">
          <h2 className="section-title">Leave requests</h2>
          {leaveRequests.map((request) => (
            <article className="list-row" key={request.id}>
              <div>
                <strong>{request.staff.name}</strong>
                <span>
                  {new Date(request.startsAt).toLocaleDateString()} –{" "}
                  {new Date(request.endsAt).toLocaleDateString()} · {request.reason}
                </span>
              </div>
              <div className="button-group">
                <StatusPill status={request.status} />
                {request.status === "PENDING" &&
                  ["OWNER", "ORG_ADMIN", "BRANCH_MANAGER"].includes(role) && (
                    <>
                      <button
                        className="small-button"
                        type="button"
                        onClick={() => void onReviewLeave(request.id, "APPROVED")}
                      >
                        Approve
                      </button>
                      <button
                        className="small-button secondary-button"
                        type="button"
                        onClick={() => void onReviewLeave(request.id, "REJECTED")}
                      >
                        Reject
                      </button>
                    </>
                  )}
              </div>
            </article>
          ))}
          {!leaveRequests.length && <p className="muted-copy">No leave requests.</p>}
        </section>
      </div>
      {canManageDevices && (
        <section className="panel">
          <h2 className="section-title">Attendance devices</h2>
          <p className="muted-copy">
            Register biometric/RFID devices to push signed attendance events to{" "}
            <code>/api/webhooks/attendance/&lt;deviceId&gt;</code>.
          </p>
          <form className="module-form module-form-wide" onSubmit={(event) => void registerDevice(event)}>
            {formField("Provider (e.g. ZKTeco)", "provider", "text", true)}
            {formField("Device name", "name", "text", true)}
            <button className="primary-button" type="submit">Register device</button>
          </form>
          {deviceError && <p className="notice" role="alert">{deviceError}</p>}
          {newDeviceSecret && <p className="success-notice" role="status">{newDeviceSecret}</p>}
        </section>
      )}
    </>
  );
}
