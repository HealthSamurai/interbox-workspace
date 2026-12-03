// Clinical content the C-CDA generator draws from. Small on purpose: enough
// variety that documents differ, every code a real one in its code system.

export const OID = {
  loinc: "2.16.840.1.113883.6.1",
  snomed: "2.16.840.1.113883.6.96",
  rxnorm: "2.16.840.1.113883.6.88",
  icd10: "2.16.840.1.113883.6.90",
  cvx: "2.16.840.1.113883.12.292",
  actCode: "2.16.840.1.113883.5.4",
  actClass: "2.16.840.1.113883.5.6",
  gender: "2.16.840.1.113883.5.1",
  confidentiality: "2.16.840.1.113883.5.25",
  interpretation: "2.16.840.1.113883.5.83",
  route: "2.16.840.1.113883.3.26.1.1",
  npi: "2.16.840.1.113883.4.6",
} as const;

export interface DocType {
  readonly code: string;
  readonly display: string;
  readonly title: string;
  readonly template: string;
}

/** The documents a C-CDA source can send, keyed by the name a source's mix uses. */
export const CCDA_DOC_TYPES: Readonly<Record<string, DocType>> = {
  "CCD": {
    code: "34133-9",
    display: "Summarization of Episode Note",
    title: "Continuity of Care Document",
    template: "2.16.840.1.113883.10.20.22.1.2",
  },
  "Discharge Summary": {
    code: "18842-5",
    display: "Discharge summary",
    title: "Discharge Summary",
    template: "2.16.840.1.113883.10.20.22.1.8",
  },
  "Referral Note": {
    code: "57133-1",
    display: "Referral note",
    title: "Referral Note",
    template: "2.16.840.1.113883.10.20.22.1.14",
  },
};

export const CCDA_TYPE_NAMES: readonly string[] = Object.keys(CCDA_DOC_TYPES);

export const isCcdaType = (type: string): boolean => Object.hasOwn(CCDA_DOC_TYPES, type);

export interface Problem { readonly snomed: string; readonly display: string; readonly icd10: string }
export const PROBLEMS: readonly Problem[] = [
  { snomed: "38341003", display: "Hypertensive disorder", icd10: "I10" },
  { snomed: "44054006", display: "Type 2 diabetes mellitus", icd10: "E11.9" },
  { snomed: "195967001", display: "Asthma", icd10: "J45.909" },
  { snomed: "55822004", display: "Hyperlipidemia", icd10: "E78.5" },
  { snomed: "35489007", display: "Depressive disorder", icd10: "F32.A" },
  { snomed: "235595009", display: "Gastroesophageal reflux disease", icd10: "K21.9" },
  { snomed: "396275006", display: "Osteoarthritis", icd10: "M19.90" },
  { snomed: "40930008", display: "Hypothyroidism", icd10: "E03.9" },
  { snomed: "49436004", display: "Atrial fibrillation", icd10: "I48.91" },
  { snomed: "13645005", display: "Chronic obstructive lung disease", icd10: "J44.9" },
];

export interface Allergen { readonly rxnorm: string; readonly display: string }
export const ALLERGENS: readonly Allergen[] = [
  { rxnorm: "7980", display: "Penicillin G" },
  { rxnorm: "1191", display: "Aspirin" },
  { rxnorm: "2670", display: "Codeine" },
  { rxnorm: "10180", display: "Sulfamethoxazole" },
  { rxnorm: "5640", display: "Ibuprofen" },
  { rxnorm: "723", display: "Amoxicillin" },
];

export interface Reaction { readonly snomed: string; readonly display: string }
export const REACTIONS: readonly Reaction[] = [
  { snomed: "247472004", display: "Hives" },
  { snomed: "422587007", display: "Nausea" },
  { snomed: "271807003", display: "Skin rash" },
  { snomed: "267036007", display: "Shortness of breath" },
  { snomed: "418290006", display: "Itching" },
];

export interface Medication { readonly rxnorm: string; readonly display: string; readonly dose: number; readonly periodHours: number }
export const MEDICATIONS: readonly Medication[] = [
  { rxnorm: "314076", display: "Lisinopril 10 MG Oral Tablet", dose: 1, periodHours: 24 },
  { rxnorm: "860975", display: "Metformin hydrochloride 500 MG Extended Release Oral Tablet", dose: 1, periodHours: 12 },
  { rxnorm: "617312", display: "Atorvastatin 20 MG Oral Tablet", dose: 1, periodHours: 24 },
  { rxnorm: "197361", display: "Amlodipine 5 MG Oral Tablet", dose: 1, periodHours: 24 },
  { rxnorm: "966247", display: "Levothyroxine sodium 0.075 MG Oral Tablet", dose: 1, periodHours: 24 },
  { rxnorm: "312938", display: "Sertraline 50 MG Oral Tablet", dose: 1, periodHours: 24 },
  { rxnorm: "198211", display: "Omeprazole 20 MG Delayed Release Oral Capsule", dose: 1, periodHours: 24 },
  { rxnorm: "866924", display: "Metoprolol tartrate 25 MG Oral Tablet", dose: 1, periodHours: 12 },
];

export interface Analyte { readonly loinc: string; readonly display: string; readonly unit: string; readonly low: number; readonly high: number; readonly digits: number }
export interface Panel { readonly loinc: string; readonly display: string; readonly analytes: readonly Analyte[] }
export const PANELS: readonly Panel[] = [
  {
    loinc: "24323-8",
    display: "Comprehensive metabolic 2000 panel - Serum or Plasma",
    analytes: [
      { loinc: "2345-7", display: "Glucose [Mass/volume] in Serum or Plasma", unit: "mg/dL", low: 70, high: 99, digits: 0 },
      { loinc: "2160-0", display: "Creatinine [Mass/volume] in Serum or Plasma", unit: "mg/dL", low: 0.6, high: 1.3, digits: 2 },
      { loinc: "2951-2", display: "Sodium [Moles/volume] in Serum or Plasma", unit: "mmol/L", low: 136, high: 145, digits: 0 },
      { loinc: "2823-3", display: "Potassium [Moles/volume] in Serum or Plasma", unit: "mmol/L", low: 3.5, high: 5.1, digits: 1 },
    ],
  },
  {
    loinc: "58410-2",
    display: "CBC panel - Blood by Automated count",
    analytes: [
      { loinc: "718-7", display: "Hemoglobin [Mass/volume] in Blood", unit: "g/dL", low: 12, high: 17.5, digits: 1 },
      { loinc: "6690-2", display: "Leukocytes [#/volume] in Blood by Automated count", unit: "10*3/uL", low: 4.5, high: 11, digits: 1 },
      { loinc: "777-3", display: "Platelets [#/volume] in Blood by Automated count", unit: "10*3/uL", low: 150, high: 400, digits: 0 },
    ],
  },
  {
    loinc: "57698-3",
    display: "Lipid panel with direct LDL - Serum or Plasma",
    analytes: [
      { loinc: "2093-3", display: "Cholesterol [Mass/volume] in Serum or Plasma", unit: "mg/dL", low: 125, high: 200, digits: 0 },
      { loinc: "2085-9", display: "Cholesterol in HDL [Mass/volume] in Serum or Plasma", unit: "mg/dL", low: 40, high: 60, digits: 0 },
      { loinc: "2571-8", display: "Triglyceride [Mass/volume] in Serum or Plasma", unit: "mg/dL", low: 50, high: 150, digits: 0 },
    ],
  },
];

export const VITALS: readonly Analyte[] = [
  { loinc: "8480-6", display: "Systolic blood pressure", unit: "mm[Hg]", low: 100, high: 135, digits: 0 },
  { loinc: "8462-4", display: "Diastolic blood pressure", unit: "mm[Hg]", low: 60, high: 88, digits: 0 },
  { loinc: "8867-4", display: "Heart rate", unit: "/min", low: 55, high: 98, digits: 0 },
  { loinc: "8310-5", display: "Body temperature", unit: "Cel", low: 36.2, high: 37.4, digits: 1 },
  { loinc: "29463-7", display: "Body weight", unit: "kg", low: 52, high: 104, digits: 1 },
  { loinc: "8302-2", display: "Body height", unit: "cm", low: 152, high: 193, digits: 0 },
];
