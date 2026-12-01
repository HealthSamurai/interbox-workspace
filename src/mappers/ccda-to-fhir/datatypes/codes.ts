/** The FHIR system of a code system, by its OID. */
export const CODE_SYSTEM_URL: Readonly<Record<string, string>> = {
  "1.2.840.10008.2.6.1": "http://dicom.nema.org/resources/ontology/DCM",
  "2.16.840.1.113883.12.292": "http://hl7.org/fhir/sid/cvx",
  "2.16.840.1.113883.3.26.1.1": "http://ncithesaurus-stage.nci.nih.gov",
  "2.16.840.1.113883.3.3719": "http://www.fda.gov/",
  "2.16.840.1.113883.4.1": "http://hl7.org/fhir/sid/us-ssn",
  "2.16.840.1.113883.4.330.840": "http://hl7.org/fhir/sid/passport-USA",
  "2.16.840.1.113883.4.6": "http://hl7.org/fhir/sid/us-npi",
  "2.16.840.1.113883.4.642.3.166": "http://terminology.hl7.org/CodeSystem/condition-ver-status",
  "2.16.840.1.113883.5.1008": "http://terminology.hl7.org/CodeSystem/v3-NullFlavor",
  "2.16.840.1.113883.5.111": "http://terminology.hl7.org/CodeSystem/v3-RoleCode",
  "2.16.840.1.113883.5.4": "http://terminology.hl7.org/CodeSystem/v3-ActCode",
  "2.16.840.1.113883.5.6": "HL7ActClass",
  "2.16.840.1.113883.5.8": "http://terminology.hl7.org/CodeSystem/v3-ActReason",
  "2.16.840.1.113883.5.83": "http://hl7.org/fhir/valueset-observation-interpretation.html",
  "2.16.840.1.113883.5.88": "http://terminology.hl7.org/CodeSystem/v3-ParticipationFunction",
  "2.16.840.1.113883.6.1": "http://loinc.org",
  "2.16.840.1.113883.6.101": "http://hl7.org/fhir/ValueSet/provider-taxonomy",
  "2.16.840.1.113883.6.104": "http://hl7.org/fhir/sid/icd-9-cm",
  "2.16.840.1.113883.6.12": "http://www.ama-assn.org/go/cpt",
  "2.16.840.1.113883.6.17": "http://terminology.hl7.org/CodeSystem/hhcc",
  "2.16.840.1.113883.6.254": "http://hl7.org/fhir/sid/icf",
  "2.16.840.1.113883.6.259": "http://terminology.hl7.org/CodeSystem/hsloc",
  "2.16.840.1.113883.6.3": "http://terminology.hl7.org/CodeSystem/ICD-10DualCoding",
  "2.16.840.1.113883.6.30": "http://terminology.hl7.org/CodeSystem/AS4",
  "2.16.840.1.113883.6.35": "http://terminology.hl7.org/CodeSystem/E5",
  "2.16.840.1.113883.6.37": "http://terminology.hl7.org/CodeSystem/E7",
  "2.16.840.1.113883.6.39": "http://terminology.hl7.org/CodeSystem/hi",
  "2.16.840.1.113883.6.45": "http://terminology.hl7.org/CodeSystem/ICSD",
  "2.16.840.1.113883.6.48": "http://terminology.hl7.org/CodeSystem/JC8",
  "2.16.840.1.113883.6.50": "http://terminology.hl7.org/CodeSystem/POS",
  "2.16.840.1.113883.6.51": "http://terminology.hl7.org/CodeSystem/SNM3",
  "2.16.840.1.113883.6.52": "http://terminology.hl7.org/CodeSystem/SNT",
  "2.16.840.1.113883.6.54": "http://terminology.hl7.org/CodeSystem/UC",
  "2.16.840.1.113883.6.60": "http://terminology.hl7.org/CodeSystem/MVX",
  "2.16.840.1.113883.6.62": "http://terminology.hl7.org/CodeSystem/CST",
  "2.16.840.1.113883.6.64": "http://terminology.hl7.org/CodeSystem/FDDC",
  "2.16.840.1.113883.6.66": "http://terminology.hl7.org/CodeSystem/MEDX",
  "2.16.840.1.113883.6.67": "http://terminology.hl7.org/CodeSystem/MEDC",
  "2.16.840.1.113883.6.76": "http://terminology.hl7.org/CodeSystem/ACR",
  "2.16.840.1.113883.6.78": "http://terminology.hl7.org/CodeSystem/AS4E",
  "2.16.840.1.113883.6.79": "http://terminology.hl7.org/CodeSystem/CDS",
  "2.16.840.1.113883.6.81": "http://terminology.hl7.org/CodeSystem/CLP",
  "2.16.840.1.113883.6.82": "http://terminology.hl7.org/CodeSystem/C5",
  "2.16.840.1.113883.6.88": "http://www.nlm.nih.gov/research/umls/rxnorm",
  "2.16.840.1.113883.6.90": "http://hl7.org/fhir/sid/icd-10",
  "2.16.840.1.113883.6.96": "http://snomed.info/sct",
};

/** The FHIR system of an identifier or code system the table above does not name, by its OID. */
export const OID_URL: Readonly<Record<string, string>> = {
  "2.16.840.1.113883.10.20.22.4.255": "http://localhost",
};

/** The FHIR use of a name, by the C-CDA use code. */
export const NAME_USE: Readonly<Record<string, string>> = {
  A: "usual",
  B: "official",
  BR: "old",
  C: "official",
  D: "usual",
  I: "official",
  L: "official",
  M: "maiden",
  N: "nickname",
  P: "official",
  S: "anonymous",
  T: "nickname",
  U: "anonymous",
};

/** The FHIR use of an address, by the C-CDA use code. */
export const ADDRESS_USE: Readonly<Record<string, string>> = {
  AS: "home",
  DIR: "work",
  EC: "home",
  H: "home",
  HP: "home",
  HV: "home",
  MC: "home",
  OLD: "old",
  PG: "home",
  PHYS: "home",
  PST: "home",
  PUB: "work",
  TMP: "temp",
  WP: "work",
};

/** The FHIR system of a contact point, by the scheme of its value. */
export const TELECOM_SYSTEM: Readonly<Record<string, string>> = {
  fax: "fax",
  mailto: "email",
  tel: "phone",
};

/** The FHIR use of a contact point, by the C-CDA use code. */
export const TELECOM_USE: Readonly<Record<string, string>> = {
  AS: "",
  EC: "",
  HP: "home",
  MC: "mobile",
  PG: "",
  WP: "work",
};

/** The URL of an extension, by the short name the mappers write it under. */
export const EXTENSION_URL: Readonly<Record<string, string>> = {
  "allergy-act-code": "http://onc.org/allergy-act-code",
  "allergy-observation-value": "http://onc.org/allergy-observation-value",
  "condition-assertedDate": "http://hl7.org/fhir/StructureDefinition/condition-assertedDate",
  "pertains-to-goal": "http://hl7.org/fhir/StructureDefinition/resource-pertainsToGoal",
  "us-core-birthsex": "http://hl7.org/fhir/us/core/StructureDefinition/us-core-birthsex",
  "us-core-ethnicity": "http://hl7.org/fhir/us/core/StructureDefinition/us-core-ethnicity",
  "us-core-gender-identity": "http://hl7.org/fhir/us/core/StructureDefinition/us-core-genderIdentity",
  "us-core-race": "http://hl7.org/fhir/us/core/StructureDefinition/us-core-race",
  "us-core-sex": "http://hl7.org/fhir/us/core/StructureDefinition/us-core-sex",
};

/** The qualifiers that make a name part a suffix. */
export const SUFFIX_QUALIFIERS: ReadonlySet<string> = new Set(["AC","NB","PR","TITLE","VV"]);
