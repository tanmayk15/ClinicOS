"use client";

import { useState, type FormEvent } from "react";
import { payload } from "./api-client";
import { formField } from "./form-field";
import { StatusPill } from "./status-pill";
import type { Consultation, ConsultationTemplate, Doctor, FollowUpItem, Patient } from "./types";

export function ConsultationsPanel({
  base,
  branchId,
  patients,
  doctors,
  consultations,
  templates,
  followUps,
  onSubmit,
  onUpdateConsultation,
  onSavePrescription,
}: {
  base: string;
  branchId: string;
  patients: Patient[];
  doctors: Doctor[];
  consultations: Consultation[];
  templates: ConsultationTemplate[];
  followUps: FollowUpItem[];
  onSubmit: (
    event: FormEvent<HTMLFormElement>,
    path: string,
    success: string,
    options?: { method?: string; body?: unknown },
  ) => Promise<void>;
  onUpdateConsultation: (
    consultationId: string,
    body: Record<string, unknown>,
    success: string,
  ) => Promise<void>;
  onSavePrescription: (event: FormEvent<HTMLFormElement>, consultationId: string) => Promise<void>;
}) {
  const [selectedTemplateId, setSelectedTemplateId] = useState("");
  const activeTemplate = templates.find((template) => template.id === selectedTemplateId) ?? null;

  return (
    <div className="workspace-grid">
      <section className="panel">
        <h2 className="section-title">Start a consultation</h2>
        <form
          className="module-form"
          onSubmit={(event) => {
            const data = payload(event.currentTarget);
            const vitals: Record<string, string> = {};
            if (activeTemplate) {
              for (const fieldDef of activeTemplate.fields) {
                const raw = data[`vital_${fieldDef.key}`];
                if (typeof raw === "string" && raw.trim()) {
                  vitals[fieldDef.key] = raw.trim();
                }
              }
            }
            const followUpRaw = typeof data.followUpDate === "string" ? data.followUpDate : "";
            void onSubmit(event, `${base}/consultations`, "Consultation saved.", {
              body: {
                branchId,
                patientId: data.patientId,
                doctorId: data.doctorId,
                templateId: selectedTemplateId || undefined,
                diagnosis: data.diagnosis,
                symptoms: data.symptoms,
                notes: data.notes,
                ...(Object.keys(vitals).length ? { vitals } : {}),
                ...(followUpRaw ? { followUpAt: new Date(`${followUpRaw}T09:00:00.000Z`).toISOString() } : {}),
              },
            });
          }}
        >
          <label className="field">
            Patient
            <select name="patientId" required defaultValue="">
              <option value="" disabled>Select patient</option>
              {patients.map((patient) => (
                <option key={patient.id} value={patient.id}>
                  {patient.patientNumber} · {patient.fullName}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            Doctor
            <select name="doctorId" required defaultValue="">
              <option value="" disabled>Select doctor</option>
              {doctors.map((doctor) => (
                <option key={doctor.id} value={doctor.id}>
                  {doctor.name}
                </option>
              ))}
            </select>
          </label>
          {templates.length > 0 && (
            <label className="field">
              Specialty template
              <select
                value={selectedTemplateId}
                onChange={(event) => setSelectedTemplateId(event.target.value)}
              >
                <option value="">Default (general notes)</option>
                {templates.map((template) => (
                  <option key={template.id} value={template.id}>
                    {template.specialty} · {template.name}
                  </option>
                ))}
              </select>
            </label>
          )}
          {activeTemplate?.fields.map((fieldDef) => (
            <label className="field" key={fieldDef.key}>
              {fieldDef.label}{fieldDef.unit ? ` (${fieldDef.unit})` : ""}
              {fieldDef.type === "textarea" ? (
                <textarea name={`vital_${fieldDef.key}`} rows={2} />
              ) : (
                <input
                  name={`vital_${fieldDef.key}`}
                  type={fieldDef.type === "number" ? "number" : "text"}
                  step={fieldDef.type === "number" ? "0.1" : undefined}
                />
              )}
            </label>
          ))}
          {formField("Symptoms", "symptoms")}
          {formField("Diagnosis", "diagnosis")}
          {formField("Follow-up date (optional)", "followUpDate", "date")}
          <label className="field">
            Clinical notes
            <textarea name="notes" rows={4} />
          </label>
          <button className="primary-button" type="submit">Save consultation</button>
        </form>
        {followUps.length > 0 && (
          <div className="refund-queue">
            <h3>Upcoming follow-ups</h3>
            {followUps.map((followUp) => (
              <article className="list-row" key={followUp.id}>
                <div>
                  <strong>{followUp.patient.fullName}</strong>
                  <span>{followUp.doctor.name} · {followUp.diagnosis || "Follow-up visit"}</span>
                </div>
                <StatusPill
                  status="INFO"
                  tone="info"
                  label={new Date(followUp.followUpAt).toLocaleDateString()}
                />
              </article>
            ))}
          </div>
        )}
      </section>
      <section className="panel">
        <h2 className="section-title">Recent consultations</h2>
        {consultations.map((item) => (
          <article className="list-row" key={item.id}>
            <div className="consultation-item">
              <div className="consultation-heading">
                <div>
                  <strong>{item.patient.fullName}</strong>
                  <span>
                    {item.doctor.name} · {new Date(item.createdAt).toLocaleDateString()}
                    {item.followUpAt ? ` · Follow-up ${new Date(item.followUpAt).toLocaleDateString()}` : ""}
                  </span>
                </div>
                <StatusPill status={item.status} />
              </div>
              {item.status === "DRAFT" ? (
                <>
                  <form
                    className="module-form module-form-wide clinical-edit-form"
                    onSubmit={(event) => {
                      const data = payload(event.currentTarget);
                      void onUpdateConsultation(
                        item.id,
                        {
                          action: "save",
                          symptoms: data.symptoms,
                          diagnosis: data.diagnosis,
                          notes: data.notes,
                          treatmentPlan: data.treatmentPlan,
                        },
                        "Clinical draft saved.",
                      );
                    }}
                  >
                    <label className="field">
                      Symptoms
                      <input name="symptoms" defaultValue={item.symptoms ?? ""} />
                    </label>
                    <label className="field">
                      Diagnosis
                      <input name="diagnosis" defaultValue={item.diagnosis ?? ""} />
                    </label>
                    <label className="field">
                      Treatment plan
                      <input name="treatmentPlan" defaultValue={item.treatmentPlan ?? ""} />
                    </label>
                    <label className="field">
                      Notes
                      <textarea name="notes" rows={2} defaultValue={item.notes ?? ""} />
                    </label>
                    <button className="small-button secondary-button" type="submit">
                      Save draft
                    </button>
                  </form>
                  {!item.prescriptions.length && (
                    <form
                      className="module-form module-form-wide clinical-edit-form"
                      onSubmit={(event) => void onSavePrescription(event, item.id)}
                    >
                      <strong>Add prescription item</strong>
                      <label className="field">Medicine<input name="medicineName" required /></label>
                      <label className="field">Dosage<input name="dosage" /></label>
                      <label className="field">Frequency<input name="frequency" /></label>
                      <label className="field">Duration<input name="duration" /></label>
                      <label className="field">Instructions<input name="instructions" /></label>
                      <button className="small-button secondary-button" type="submit">
                        Save prescription
                      </button>
                    </form>
                  )}
                  <button
                    className="small-button"
                    type="button"
                    onClick={() =>
                      void onUpdateConsultation(item.id, { action: "finalize" }, "Consultation finalized.")
                    }
                  >
                    Finalize consultation
                  </button>
                </>
              ) : (
                <div className="clinical-amendment">
                  <p>{item.diagnosis || "No diagnosis entered"}</p>
                  <form
                    className="module-form module-form-wide"
                    onSubmit={(event) => {
                      const data = payload(event.currentTarget);
                      void onUpdateConsultation(
                        item.id,
                        {
                          action: "amend",
                          reason: data.reason,
                          diagnosis: data.diagnosis,
                          notes: data.notes,
                        },
                        "Clinical amendment recorded.",
                      );
                    }}
                  >
                    <label className="field">Amendment reason<input name="reason" minLength={5} required /></label>
                    <label className="field">Corrected diagnosis<input name="diagnosis" defaultValue={item.diagnosis ?? ""} /></label>
                    <label className="field">Corrected notes<textarea name="notes" rows={2} defaultValue={item.notes ?? ""} /></label>
                    <button className="small-button secondary-button" type="submit">
                      Record audited amendment
                    </button>
                  </form>
                </div>
              )}
              {item.prescriptions.map((prescription) => (
                <p className="muted-copy" key={prescription.id}>
                  Prescription:{" "}
                  {prescription.items
                    .map((medicine) => `${medicine.medicineName}${medicine.dosage ? ` (${medicine.dosage})` : ""}`)
                    .join(", ")}
                </p>
              ))}
            </div>
          </article>
        ))}
        {!consultations.length && <p className="muted-copy">No consultations recorded.</p>}
      </section>
    </div>
  );
}
