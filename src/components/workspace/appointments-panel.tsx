"use client";

import type { FormEvent } from "react";
import { localClinicTimeToIso } from "@/lib/branch-time";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Select } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { appointmentTransitions, payload } from "./api-client";
import { formField } from "./form-field";
import { formatStatusLabel, StatusPill } from "./status-pill";
import type { Appointment, Doctor, Patient } from "./types";

export function AppointmentsPanel({
  base,
  branchId,
  timezone,
  patients,
  doctors,
  appointments,
  onSubmit,
  onUpdateStatus,
}: {
  base: string;
  branchId: string;
  timezone: string;
  patients: Patient[];
  doctors: Doctor[];
  appointments: Appointment[];
  onSubmit: (
    event: FormEvent<HTMLFormElement>,
    path: string,
    success: string,
    options?: { method?: string; body?: unknown },
  ) => Promise<void>;
  onUpdateStatus: (appointmentId: string, status: string) => Promise<void>;
}) {
  return (
    <>
      <Card>
        <CardHeader>
          <CardTitle>Book an appointment</CardTitle>
        </CardHeader>
        <CardContent>
          <form
            className="module-form module-form-wide"
            onSubmit={(event) => {
              const data = payload(event.currentTarget);
              const startsAt = localClinicTimeToIso(String(data.date), String(data.startsAt), timezone);
              const endsAt = localClinicTimeToIso(String(data.date), String(data.endsAt), timezone);
              void onSubmit(event, `${base}/appointments`, "Appointment booked.", {
                body: {
                  branchId,
                  patientId: data.patientId,
                  doctorId: data.doctorId,
                  startsAt,
                  endsAt,
                  source: "INTERNAL",
                },
              });
            }}
          >
            <label className="field">
              Patient
              <Select name="patientId" required defaultValue="">
                <option value="" disabled>Select patient</option>
                {patients.map((patient) => (
                  <option key={patient.id} value={patient.id}>
                    {patient.patientNumber} · {patient.fullName}
                  </option>
                ))}
              </Select>
            </label>
            <label className="field">
              Doctor
              <Select name="doctorId" required defaultValue="">
                <option value="" disabled>Select doctor</option>
                {doctors.map((doctor) => (
                  <option key={doctor.id} value={doctor.id}>
                    {doctor.name}
                    {doctor.specialization ? ` · ${doctor.specialization}` : ""}
                  </option>
                ))}
              </Select>
            </label>
            {formField("Date", "date", "date", true)}
            {formField("Starts at", "startsAt", "time", true)}
            {formField("Ends at", "endsAt", "time", true)}
            <Button type="submit" className="self-end mb-1.5 w-full">Book appointment</Button>
          </form>
        </CardContent>
      </Card>
      <Card className="mt-3">
        <CardHeader>
          <CardTitle>Upcoming appointments</CardTitle>
          <span className="muted-copy tabular-nums">{appointments.length} visits</span>
        </CardHeader>
        <CardContent>
          {appointments.length ? (
            <Table label="Upcoming appointments">
              <TableHeader>
                <TableRow>
                  <TableHead>Time</TableHead>
                  <TableHead>Patient</TableHead>
                  <TableHead>Doctor</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Update</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {appointments.map((appointment) => {
                  const transitions = appointmentTransitions[appointment.status] ?? [];
                  return (
                    <TableRow key={appointment.id}>
                      <TableCell className="tabular-nums">
                        <strong>
                          {new Date(appointment.startsAt).toLocaleTimeString([], {
                            hour: "2-digit",
                            minute: "2-digit",
                          })}
                        </strong>
                        <small>{new Date(appointment.startsAt).toLocaleDateString()}</small>
                      </TableCell>
                      <TableCell>
                        <strong>{appointment.patient.fullName}</strong>
                        <small><span className="code-chip">{appointment.patient.patientNumber}</span></small>
                      </TableCell>
                      <TableCell>
                        <strong>{appointment.doctor.name}</strong>
                        {appointment.doctor.specialization && (
                          <small>{appointment.doctor.specialization}</small>
                        )}
                      </TableCell>
                      <TableCell>
                        <StatusPill status={appointment.status} />
                      </TableCell>
                      <TableCell>
                        {transitions.length ? (
                          <Select
                            aria-label={`Update ${appointment.patient.fullName} appointment`}
                            value=""
                            className="h-[30px] min-w-[132px] text-xs"
                            onChange={(event) => void onUpdateStatus(appointment.id, event.target.value)}
                          >
                            <option value="" disabled>Change status</option>
                            {transitions.map((status) => (
                              <option key={status} value={status}>
                                {formatStatusLabel(status)}
                              </option>
                            ))}
                          </Select>
                        ) : (
                          <span className="muted-copy">No actions</span>
                        )}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          ) : (
            <div className="empty-state">
              <strong>No upcoming appointments</strong>
              <span>Book a slot above to start populating this branch schedule.</span>
            </div>
          )}
        </CardContent>
      </Card>
    </>
  );
}
