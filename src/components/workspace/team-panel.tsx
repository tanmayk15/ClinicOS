"use client";

import type { FormEvent } from "react";
import { payload } from "./api-client";
import { formField } from "./form-field";
import { StatusPill } from "./status-pill";
import type { Doctor, Member, Person } from "./types";

export function TeamPanel({
  base,
  branchId,
  doctors,
  people,
  members,
  onSubmit,
  onError,
}: {
  base: string;
  branchId: string;
  doctors: Doctor[];
  people: Person[];
  members: Member[];
  onSubmit: (
    event: FormEvent<HTMLFormElement>,
    path: string,
    success: string,
    options?: { method?: string; body?: unknown },
  ) => Promise<void>;
  onError: (message: string) => void;
}) {
  return (
    <>
      <section className="panel">
        <h2 className="section-title">Add an existing verified account</h2>
        <p className="muted-copy">
          The person must register and verify their email before you assign clinic access.
        </p>
        <form
          className="module-form module-form-wide"
          onSubmit={(event) => {
            const data = payload(event.currentTarget);
            void onSubmit(event, `${base}/members`, "Clinic access assigned.", {
              body: { email: data.email, role: data.role, branchIds: [branchId] },
            });
          }}
        >
          {formField("Account email", "email", "email", true)}
          <label className="field">
            Access role
            <select name="role">
              <option value="DOCTOR">Doctor</option>
              <option value="RECEPTIONIST">Receptionist</option>
              <option value="ACCOUNTANT">Accountant</option>
              <option value="BRANCH_MANAGER">Branch manager</option>
            </select>
          </label>
          <button className="primary-button" type="submit">Assign access</button>
        </form>
      </section>
      <div className="workspace-grid">
        <section className="panel">
          <h2 className="section-title">Create a doctor or staff profile</h2>
          <form
            className="module-form"
            onSubmit={(event) => {
              const data = payload(event.currentTarget);
              void onSubmit(event, `${base}/people`, "Team profile created.", {
                body: {
                  type: data.type,
                  branchId,
                  name: data.name,
                  email: data.email,
                  phone: data.phone,
                  ...(data.type === "doctor"
                    ? { specialization: data.specialization }
                    : { roleName: data.roleName }),
                },
              });
            }}
          >
            <label className="field">
              Profile type
              <select name="type">
                <option value="doctor">Doctor</option>
                <option value="staff">Staff</option>
              </select>
            </label>
            {formField("Full name", "name", "text", true)}
            {formField("Linked account email (optional)", "email", "email")}
            {formField("Phone", "phone", "tel")}
            {formField("Specialization (doctor)", "specialization")}
            <label className="field">
              Staff role
              <select name="roleName">
                <option value="RECEPTIONIST">Receptionist</option>
                <option value="ACCOUNTANT">Accountant</option>
                <option value="BRANCH_MANAGER">Branch manager</option>
              </select>
            </label>
            <button className="primary-button" type="submit">Create profile</button>
          </form>
        </section>
        <section className="panel">
          <h2 className="section-title">Active team</h2>
          {people.map((person) => (
            <article className="list-row" key={person.id}>
              <div>
                <strong>{person.name}</strong>
                <span>{person.specialization || person.roleName || "Doctor"}</span>
              </div>
            </article>
          ))}
          {!people.length && <p className="muted-copy">No team profiles found for this branch.</p>}
        </section>
      </div>
      {doctors.length > 0 && (
        <section className="panel">
          <h2 className="section-title">Set weekly doctor availability</h2>
          <form
            className="module-form module-form-wide"
            onSubmit={(event) => {
              event.preventDefault();
              const data = new FormData(event.currentTarget);
              const days = data.getAll("weekday").map(Number);
              if (!days.length) {
                onError("Select at least one day to configure doctor availability.");
                return;
              }
              const windows = days.map((weekday) => ({
                weekday,
                startsAt: String(data.get("availabilityStart")),
                endsAt: String(data.get("availabilityEnd")),
              }));
              void onSubmit(
                event,
                `${base}/doctors/${encodeURIComponent(String(data.get("doctorId")))}/availability`,
                "Availability updated.",
                { method: "PUT", body: { branchId, windows } },
              );
            }}
          >
            <label className="field">
              Doctor
              <select name="doctorId">
                {doctors.map((doctor) => (
                  <option key={doctor.id} value={doctor.id}>{doctor.name}</option>
                ))}
              </select>
            </label>
            <label className="field">
              From
              <input name="availabilityStart" type="time" defaultValue="09:00" required />
            </label>
            <label className="field">
              Until
              <input name="availabilityEnd" type="time" defaultValue="17:00" required />
            </label>
            <div className="weekday-list">
              {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((day, index) => (
                <label className="check-field" key={day}>
                  <input
                    type="checkbox"
                    name="weekday"
                    value={index}
                    defaultChecked={index > 0 && index < 6}
                  />
                  {day}
                </label>
              ))}
            </div>
            <button className="primary-button" type="submit">Save weekly hours</button>
          </form>
        </section>
      )}
      <section className="panel">
        <h2 className="section-title">Invite a new team member</h2>
        <p className="muted-copy">
          Creates a 7-day hashed invitation link queued for email delivery.
        </p>
        <form
          className="module-form module-form-wide"
          onSubmit={(event) => {
            const data = payload(event.currentTarget);
            void onSubmit(event, `${base}/invitations`, "Staff invitation created.", {
              body: { branchId, email: data.inviteEmail, role: data.role },
            });
          }}
        >
          {formField("Invite email", "inviteEmail", "email", true)}
          <label className="field">
            Role
            <select name="role">
              <option value="DOCTOR">Doctor</option>
              <option value="RECEPTIONIST">Receptionist</option>
              <option value="ACCOUNTANT">Accountant</option>
              <option value="BRANCH_MANAGER">Branch manager</option>
            </select>
          </label>
          <button className="primary-button" type="submit">Send invitation</button>
        </form>
      </section>
      <section className="panel">
        <h2 className="section-title">Clinic members</h2>
        {members.map((member) => (
          <article className="list-row" key={member.id}>
            <div>
              <strong>{member.user.name}</strong>
              <span>{member.user.email}</span>
            </div>
            <StatusPill status={member.role} />
          </article>
        ))}
      </section>
    </>
  );
}
