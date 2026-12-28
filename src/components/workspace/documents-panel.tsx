"use client";

import type { FormEvent } from "react";
import type { MedicalDocument, Patient } from "./types";

export function DocumentsPanel({
  base,
  patients,
  documents,
  selectedDocumentPatient,
  onSelectPatient,
  onUpload,
}: {
  base: string;
  patients: Patient[];
  documents: MedicalDocument[];
  selectedDocumentPatient: string;
  onSelectPatient: (patientId: string) => void;
  onUpload: (event: FormEvent<HTMLFormElement>) => Promise<void>;
}) {
  return (
    <>
      <section className="panel">
        <h2 className="section-title">Upload a medical document</h2>
        <form className="module-form module-form-wide" onSubmit={(event) => void onUpload(event)}>
          <label className="field">
            Patient
            <select
              required
              value={selectedDocumentPatient}
              onChange={(event) => onSelectPatient(event.target.value)}
            >
              <option value="" disabled>Select patient</option>
              {patients.map((patient) => (
                <option key={patient.id} value={patient.id}>
                  {patient.patientNumber} · {patient.fullName}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            Category
            <select name="category">
              <option value="BLOOD_REPORT">Blood report</option>
              <option value="PATHOLOGY">Pathology</option>
              <option value="IMAGING">Imaging</option>
              <option value="PRESCRIPTION">Prescription</option>
              <option value="CERTIFICATE">Certificate</option>
              <option value="REFERRAL">Referral</option>
              <option value="OTHER">Other</option>
            </select>
          </label>
          <label className="field">
            PDF, JPEG, or PNG
            <input name="file" type="file" accept="application/pdf,image/jpeg,image/png" required />
          </label>
          <button className="primary-button" type="submit">Upload privately</button>
        </form>
      </section>
      <section className="panel">
        <h2 className="section-title">Patient documents</h2>
        <div className="table-wrap" role="region" aria-label="Patient documents" tabIndex={0}>
          <table>
            <thead>
              <tr>
                <th>File</th>
                <th>Category</th>
                <th>Uploaded</th>
                <th>Size</th>
              </tr>
            </thead>
            <tbody>
              {documents.map((document) => (
                <tr key={document.id}>
                  <td>
                    <a
                      className="document-link"
                      href={`${base}/documents/${encodeURIComponent(document.id)}`}
                    >
                      {document.originalName}
                    </a>
                  </td>
                  <td>{document.category.replaceAll("_", " ")}</td>
                  <td>{new Date(document.createdAt).toLocaleDateString()}</td>
                  <td>{Math.ceil(document.sizeBytes / 1024)} KB</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {!documents.length && (
          <div className="empty-state">
            <strong>No documents found</strong>
            <span>Select a patient or upload a PDF, JPEG, or PNG above.</span>
          </div>
        )}
      </section>
    </>
  );
}
