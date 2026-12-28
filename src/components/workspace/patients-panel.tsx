"use client";

import type { FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { payload } from "./api-client";
import { formField } from "./form-field";
import type { Patient } from "./types";

export function PatientsPanel({
  base,
  branchId,
  patients,
  patientSearch,
  onSearchChange,
  onCreatePatient,
  onSubmit,
}: {
  base: string;
  branchId: string;
  patients: Patient[];
  patientSearch: string;
  onSearchChange: (value: string) => void;
  onCreatePatient: (data: Record<string, FormDataEntryValue>) => Promise<void>;
  onSubmit: (
    event: FormEvent<HTMLFormElement>,
    path: string,
    success: string,
    options?: { method?: string; body?: unknown },
  ) => Promise<void>;
}) {
  return (
    <div className="workspace-grid">
      <Card>
        <CardHeader>
          <CardTitle>Register a patient</CardTitle>
        </CardHeader>
        <CardContent>
          <form
            className="module-form"
            onSubmit={(event) => {
              event.preventDefault();
              void onCreatePatient({ ...payload(event.currentTarget), branchId });
            }}
          >
            {formField("Full name", "fullName", "text", true)}
            {formField("Mobile", "mobile", "tel")}
            {formField("Email", "email", "email")}
            {formField("Date of birth", "dateOfBirth", "date")}
            <label className="check-field">
              <input name="allowSmsNotifications" type="checkbox" value="true" /> SMS reminders consent
            </label>
            <label className="check-field">
              <input name="allowEmailNotifications" type="checkbox" value="true" /> Email notifications consent
            </label>
            <Button type="submit" className="mt-2 w-full">Create patient record</Button>
          </form>
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>Patient records</CardTitle>
          <span className="muted-copy tabular-nums">{patients.length} shown</span>
        </CardHeader>
        <CardContent>
          <form className="search-form" onSubmit={(event) => event.preventDefault()}>
            <label className="grid gap-1 text-xs font-semibold text-[#324946]">
              Search name, patient number, or mobile
              <Input
                type="search"
                placeholder="e.g. PT-00001 or Rohan"
                aria-label="Search patient records"
                value={patientSearch}
                onChange={(event) => onSearchChange(event.target.value)}
              />
            </label>
          </form>
          {patients.length ? (
            <Table label="Patient directory">
              <TableHeader>
                <TableRow>
                  <TableHead>Patient</TableHead>
                  <TableHead>Contact</TableHead>
                  <TableHead>Preferences</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {patients.map((patient) => (
                  <TableRow key={patient.id}>
                    <TableCell>
                      <strong>{patient.fullName}</strong>
                      <small>
                        <span className="code-chip">{patient.patientNumber}</span>
                      </small>
                    </TableCell>
                    <TableCell>
                      <span>{patient.mobile || "—"}</span>
                      {patient.email && <small>{patient.email}</small>}
                    </TableCell>
                    <TableCell>
                      <details className="consent-details">
                        <summary>Notification preferences</summary>
                        <form
                          className="consent-form"
                          onSubmit={(event) => {
                            const values = new FormData(event.currentTarget);
                            void onSubmit(
                              event,
                              `${base}/patients/${encodeURIComponent(patient.id)}`,
                              "Patient preferences updated.",
                              {
                                method: "PATCH",
                                body: {
                                  branchId,
                                  allowEmailNotifications: values.get("allowEmailNotifications") === "true",
                                  allowSmsNotifications: values.get("allowSmsNotifications") === "true",
                                  allowWhatsAppNotifications: values.get("allowWhatsAppNotifications") === "true",
                                },
                              },
                            );
                          }}
                        >
                          <label className="check-field">
                            <input
                              name="allowEmailNotifications"
                              type="checkbox"
                              value="true"
                              defaultChecked={patient.allowEmailNotifications}
                            />{" "}
                            Email
                          </label>
                          <label className="check-field">
                            <input
                              name="allowSmsNotifications"
                              type="checkbox"
                              value="true"
                              defaultChecked={patient.allowSmsNotifications}
                            />{" "}
                            SMS
                          </label>
                          <label className="check-field">
                            <input
                              name="allowWhatsAppNotifications"
                              type="checkbox"
                              value="true"
                              defaultChecked={patient.allowWhatsAppNotifications}
                            />{" "}
                            WhatsApp
                          </label>
                          <Button variant="outline" size="xs" type="submit" className="mt-1">
                            Save preferences
                          </Button>
                        </form>
                      </details>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          ) : (
            <div className="empty-state">
              <strong>No matching patients</strong>
              <span>Try a different search or register a new patient record.</span>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
