export type TemplateField = {
  key: string;
  label: string;
  type: "text" | "number" | "textarea";
  unit?: string;
};

export const DEFAULT_CONSULTATION_TEMPLATES: Array<{
  specialty: string;
  name: string;
  fields: TemplateField[];
}> = [
  {
    specialty: "General Medicine",
    name: "General Consultation",
    fields: [
      { key: "bloodPressure", label: "Blood pressure", type: "text", unit: "mmHg" },
      { key: "pulse", label: "Pulse", type: "number", unit: "bpm" },
      { key: "temperature", label: "Temperature", type: "number", unit: "°F" },
      { key: "spo2", label: "SpO2", type: "number", unit: "%" },
    ],
  },
  {
    specialty: "Dentistry",
    name: "Dental Exam",
    fields: [
      { key: "toothNumbers", label: "Affected tooth numbers", type: "text" },
      { key: "chiefComplaint", label: "Dental complaint", type: "text" },
      { key: "xrayFindings", label: "X-ray findings", type: "textarea" },
    ],
  },
  {
    specialty: "Dermatology",
    name: "Dermatology Consult",
    fields: [
      { key: "lesionLocation", label: "Lesion location", type: "text" },
      { key: "duration", label: "Duration", type: "text" },
      { key: "skinType", label: "Skin type", type: "text" },
    ],
  },
  {
    specialty: "Physiotherapy",
    name: "Physio Assessment",
    fields: [
      { key: "painScore", label: "Pain score (0-10)", type: "number" },
      { key: "rangeOfMotion", label: "Range of motion", type: "text" },
      { key: "exercisePlan", label: "Home exercise plan", type: "textarea" },
    ],
  },
];
