import type { Rule, SectionRules } from "./types.ts";

const communication: readonly Rule[] = [
  { id: "LANG", cda: ["languageCode"], fhir: ["language"] },
  { id: "PREF", cda: ["preferenceInd"], fhir: ["preferred"], dependsOn: ["language"] },
];

const organization: readonly Rule[] = [
  { cda: ["name", 0], fhir: ["name"] },
  { cda: ["playingEntity", "name", 0], fhir: ["name"], override: false },
  { fhir: ["active"], const: true },
  { id: "org2-telecom", cda: ["telecom"], fhir: ["telecom"] },
  { id: "org2-address", cda: ["addr"], fhir: ["address"] },
  { cda: ["_id"], fhir: ["id"] },
  { cda: ["id"], fhir: ["identifier"] },
  { fhir: ["resourceType"], const: "Organization" },
];

const patient: readonly Rule[] = [
  { cda: ["patientRole", "patient", "name"], fhir: ["name"] },
  { cda: ["patientRole", "telecom"], fhir: ["telecom"] },
  {
    cda: ["patientRole", "patient", "administrativeGenderCode"],
    fhir: ["gender"],
    translate: {
      map: {
        "2.16.840.1.113883.5.1/M": { "fhir/value": "male" },
        "2.16.840.1.113883.5.1/F": { "fhir/value": "female" },
        "2.16.840.1.113883.5.1/UN": { "fhir/value": "unknown" },
      },
      default: { "fhir/value": "unknown" },
      merge: { "fhir/type": "const" },
    },
  },
  {
    cda: ["patientRole", "patient", "administrativeGenderCode"],
    fhir: ["ext/us-core-gender-identity", 0, "value", "CodeableConcept"],
    translate: {
      map: {
        "2.16.840.1.113883.5.1/M": {
          coding: [{ code: "446151000124109", system: "http://snomed.info/sct", display: "Identifies as male gender" }],
        },
        "2.16.840.1.113883.5.1/F": {
          coding: [
            {
              code: "446141000124107",
              system: "http://snomed.info/sct",
              display: "Identifies as female gender",
            },
          ],
        },
        "2.16.840.1.113883.5.1/UN": {
          coding: [{ code: "UNK", system: "http://terminology.hl7.org/CodeSystem/v3-NullFlavor", display: "Unknown" }],
        },
      },
      default: { coding: [{ code: "UNK", system: "http://terminology.hl7.org/CodeSystem/v3-NullFlavor", display: "Unknown" }] },
      merge: { "fhir/type": "const" },
    },
  },
  { fhir: ["ext/us-core-birthsex", 0, "value", "code"], const: "UNK" },
  {
    cda: ["patientRole", "patient", "administrativeGenderCode"],
    fhir: ["ext/us-core-sex", 0, "value", "code"],
    translate: {
      map: {
        "2.16.840.1.113883.5.1/M": { "fhir/value": "248153007" },
        "2.16.840.1.113883.5.1/F": { "fhir/value": "248152002" },
        "2.16.840.1.113883.5.1/UN": { "fhir/value": "asked-declined" },
      },
      default: { "fhir/value": "asked-declined" },
      merge: { "fhir/type": "const" },
    },
  },
  {
    cda: ["patientRole", "patient", "maritalStatusCode"],
    fhir: ["maritalStatus"],
    translate: {
      map: {
        "2.16.840.1.113883.5.2/D": {
          coding: [
            {
              code: "D",
              display: "Divorced",
              system: "http://terminology.hl7.org/CodeSystem/v3-MaritalStatus",
            },
          ],
        },
        "2.16.840.1.113883.5.2/L": {
          coding: [
            {
              code: "L",
              display: "Legally Separated",
              system: "http://terminology.hl7.org/CodeSystem/v3-MaritalStatus",
            },
          ],
        },
        "2.16.840.1.113883.5.2/M": {
          coding: [{ code: "M", display: "Married", system: "http://terminology.hl7.org/CodeSystem/v3-MaritalStatus" }],
        },
        "2.16.840.1.113883.5.2/T": {
          coding: [
            {
              code: "T",
              display: "Domestic partner",
              system: "http://terminology.hl7.org/CodeSystem/v3-MaritalStatus",
            },
          ],
        },
        "2.16.840.1.113883.5.2/U": {
          coding: [
            {
              code: "U",
              display: "Unmarried",
              system: "http://terminology.hl7.org/CodeSystem/v3-MaritalStatus",
            },
          ],
        },
        "2.16.840.1.113883.5.2/A": {
          coding: [
            {
              code: "A",
              display: "Annulled",
              system: "http://terminology.hl7.org/CodeSystem/v3-MaritalStatus",
            },
          ],
        },
        "2.16.840.1.113883.5.2/P": {
          coding: [
            {
              code: "P",
              display: "Polygamous",
              system: "http://terminology.hl7.org/CodeSystem/v3-MaritalStatus",
            },
          ],
        },
        "2.16.840.1.113883.5.2/W": {
          coding: [{ code: "W", display: "Widowed", system: "http://terminology.hl7.org/CodeSystem/v3-MaritalStatus" }],
        },
        "2.16.840.1.113883.5.2/S": {
          coding: [
            {
              code: "S",
              display: "Never Married",
              system: "http://terminology.hl7.org/CodeSystem/v3-MaritalStatus",
            },
          ],
        },
        "2.16.840.1.113883.5.2/I": {
          coding: [
            {
              code: "I",
              display: "Interlocutory",
              system: "http://terminology.hl7.org/CodeSystem/v3-MaritalStatus",
            },
          ],
        },
      },
      default: { coding: [{ code: "UNK", display: "Unknown", system: "http://terminology.hl7.org/CodeSystem/v3-MaritalStatus" }] },
      merge: { "fhir/type": "const", "cda/type": "const" },
    },
  },
  { cda: ["patientRole", "addr"], fhir: ["address"] },
  { cda: ["patientRole", "patient", "birthTime"], fhir: ["birthDate"] },
  { cda: ["patientRole", "patient", "languageCommunication"], fhir: ["communication"], rules: communication },
  { cda: ["patientRole", "patient", "raceCode"], fhir: ["ext/us-core-race", 0, "ext/ombCategory", 0, "value", "Coding"] },
  { cda: ["patientRole", "patient", "sdtc:raceCode", 0], fhir: ["ext/us-core-race", 0, "ext/detailed", 0, "value", "Coding"] },
  { cda: ["patientRole", "patient", "raceCode", "-displayName"], fhir: ["ext/us-core-race", 0, "ext/text", 0, "value", "string"] },
  { cda: ["patientRole", "patient", "sdtc:raceCode", 0], fhir: ["ext/us-core-ethnicity", 0, "ext/ombCategory", 0, "value", "Coding"] },
  { cda: ["patientRole", "patient", "sdtc:DeceasedTime"], fhir: ["deceased"] },
  { cda: ["patientRole", "patient", "ethnicGroupCode"], fhir: ["ext/us-core-ethnicity", 0, "ext/ombCategory", 0, "value", "Coding"] },
  { cda: ["patientRole", "patient", "ethnicGroupCode", "-displayName"], fhir: ["ext/us-core-ethnicity", 0, "ext/text", 0, "value", "string"] },
  { cda: ["patientRole", "id"], fhir: ["identifier"] },
  { cda: ["patientRole", "_id"], fhir: ["id"] },
  { cda: ["patientRole", "providerOrganization"], fhir: ["managingOrganization"], rules: organization },
  { fhir: ["id"], const: "patient" },
  { fhir: ["resourceType"], const: "Patient" },
];

const device: readonly Rule[] = [
  { cda: ["_id"], fhir: ["id"] },
  { cda: ["typeId", 0, "-extension"], fhir: ["distinctIdentifier"] },
  { cda: ["typeId", 0, "-extension"], fhir: ["serialNumber"] },
  {
    fhir: ["type"],
    const: {
      coding: [{ system: "http://terminology.hl7.org/CodeSystem/v3-NullFlavor", code: "UNK", display: "Unknown" }],
      text: "Unknown",
      "fhir/type": "const",
    },
  },
  { id: "udi-identifier", cda: ["typeId", 0, "-extension"], fhir: ["udiCarrier", 0, "deviceIdentifier"] },
  { id: "udi-issuer", cda: ["typeId", 0, "-assigningAuthorityName"], fhir: ["udiCarrier", 0, "issuer"] },
  { cda: ["manufacturerModelName"], fhir: ["deviceName", 0, "name"] },
  { fhir: ["deviceName", 0, "type"], const: "manufacturer-name", dependsOn: ["deviceName"] },
  { cda: ["softwareName"], fhir: ["version", 0, "value"] },
  { fhir: ["patient"], const: { resourceType: "Patient", id: "patient" } },
  { fhir: ["resourceType"], const: "Device" },
];

const practitioner: readonly Rule[] = [
  { id: "pract-name", cda: ["assignedPerson", "name"], fhir: ["name"] },
  { cda: ["addr"], fhir: ["address"] },
  { cda: ["telecom"], fhir: ["telecom"] },
  { cda: ["code"], fhir: ["qualification", 0, "code"] },
  { cda: ["_id"], fhir: ["id"] },
  { cda: ["id"], fhir: ["identifier"] },
  { fhir: ["resourceType"], const: "Practitioner" },
];

const practitionerRole: readonly Rule[] = [
  { cda: [], fhir: ["practitioner"], rules: practitioner },
  { cda: ["code"], fhir: ["specialty", 0] },
  { cda: ["_id"], fhir: ["id"] },
  { cda: ["telecom"], fhir: ["practitioner", "telecom"] },
  { cda: ["representedOrganization"], fhir: ["organization"], rules: organization },
  { fhir: ["resourceType"], const: "PractitionerRole" },
];

const practitionerRoleInHeader: readonly Rule[] = [
  { cda: ["assignedAuthor", "assignedAuthoringDevice"], fhir: [], rules: device },
  { cda: ["assignedAuthor"], fhir: [], override: false, rules: practitionerRole },
  { cda: ["assignedAuthor", { assignedAuthoringDevice: {} }, 0, "representedOrganization"], fhir: ["owner"], rules: organization },
  { fhir: ["resourceType"], const: "PractitionerRole", override: false },
  { cda: ["assignedAuthor", 0, "_id"], fhir: ["id"] },
  { cda: ["time"], fhir: ["period"] },
  { cda: ["functionCode"], fhir: ["code"] },
];

const organizationInHeader: readonly Rule[] = [
  { cda: ["name", 0], fhir: ["name"] },
  { cda: ["playingEntity", "name", 0], fhir: ["name"], override: false },
  { fhir: ["active"], const: true },
  { cda: ["_id"], fhir: ["id"] },
  { cda: ["id"], fhir: ["identifier"] },
  { fhir: ["resourceType"], const: "Organization" },
  { cda: ["name", 0], fhir: ["name"] },
  { cda: ["playingEntity", "name", 0], fhir: ["name"], override: false },
  { fhir: ["active"], const: true },
  { id: "org2-telecom", cda: ["telecom", 0], fhir: ["telecom", 0] },
  { id: "org2-address", cda: ["addr", 0], fhir: ["address", 0] },
  { cda: ["_id"], fhir: ["id"] },
  { cda: ["id"], fhir: ["identifier"] },
  { fhir: ["resourceType"], const: "Organization" },
];

const documentReference: readonly Rule[] = [
  { cda: ["_id"], fhir: ["id"] },
  { fhir: ["status"], const: "current" },
  { cda: ["code"], fhir: ["type"] },
  {
    fhir: ["category"],
    const: [
      {
        coding: [
          {
            code: "clinical-note",
            system: "http://hl7.org/fhir/us/core/CodeSystem/us-core-documentreference-category",
            display: "Clinical Note",
          },
        ],
        "fhir/type": "const",
      },
    ],
  },
  { cda: ["value"], fhir: ["content", 0, "attachment"] },
  { cda: ["text", { "-representation": "B64" }, 0, "-content"], fhir: ["content", 0, "attachment", "data"], override: false, default: "bnVsbA==" },
  { cda: ["text", { "-representation": "TXT" }, 0, "-content"], fhir: ["content", 0, "attachment", "data"], override: false, default: "null" },
  {
    cda: ["text", { "-representation": "B64" }, 0, "-representation"],
    fhir: ["content", 0, "attachment", "contentType"],
    translate: { map: { B64: "application/octet-stream" } },
  },
  {
    cda: ["text", { "-representation": "TXT" }, 0, "-representation"],
    fhir: ["content", 0, "attachment", "contentType"],
    override: false,
    translate: { map: { TXT: "text/plain" }, default: "application/octet-stream" },
  },
  {
    fhir: ["content", 0, "format"],
    const: {
      system: "http://ihe.net/fhir/ihe.formatcode.fhir/CodeSystem/formatcode",
      code: "urn:hl7-org:sdwg:ccda-nonXMLBody:2.1",
      display: "For documents following C-CDA 2.1 constraints using a non structured body.\t",
      "fhir/type": "const",
    },
  },
  { fhir: ["subject"], const: { id: "patient", resourceType: "Patient" } },
  { fhir: ["resourceType"], const: "DocumentReference" },
];

const participant: readonly Rule[] = [
  { cda: ["functionCode"], fhir: ["type", 0] },
  { cda: ["time"], fhir: ["period"] },
  { cda: ["assignedEntity"], fhir: ["individual"], rules: practitionerRole },
];

const header: readonly Rule[] = [
  { cda: ["title"], fhir: ["title"] },
  { cda: ["code"], fhir: ["type"], typeAnnotation: "CD-without-text-textranslation" },
  { cda: ["id", 0], fhir: ["identifier"] },
  { cda: ["_id"], fhir: ["id"] },
  { cda: ["effectiveTime", 0], fhir: ["date"] },
  { cda: ["recordTarget", 0], fhir: ["subject"], rules: patient },
  { cda: ["author", "*"], fhir: ["author", { resourceType: "PractitionerRole" }], rules: practitionerRoleInHeader },
  { cda: ["author", "*"], fhir: ["author", { resourceType: "Practitioner" }], rules: practitionerRoleInHeader },
  { cda: ["author", "*"], fhir: ["author", { resourceType: "Device" }], rules: practitionerRoleInHeader },
  { cda: ["#AuthorParticipation", "*"], fhir: ["author", "*"], override: false, rules: practitionerRoleInHeader },
  { cda: ["custodian", "assignedCustodian", "representedCustodianOrganization"], fhir: ["custodian"], rules: organizationInHeader },
  { cda: ["relatedDocument", "*", "parentDocument"], fhir: ["event", "*", "detail", 0], rules: documentReference },
  { cda: ["documentationOf", 0, "serviceEvent", "effectiveTime", 0], fhir: ["encounter", "period"] },
  { fhir: ["encounter", "resourceType"], const: "Encounter" },
  { fhir: ["encounter", "status"], const: { "fhir/value": "finished", "fhir/type": "const" } },
  {
    fhir: ["encounter", "class"],
    const: { "fhir/type": "const", "fhir/value": { system: "http://terminology.hl7.org/CodeSystem/v3-ActCode", code: "AMB", display: "AMB" } },
  },
  { cda: ["documentationOf", 0, "serviceEvent", "_id"], fhir: ["encounter", "id"] },
  { cda: ["documentationOf", 0, "serviceEvent", "performer", "*"], fhir: ["encounter", "participant", "*"], rules: participant },
  {
    fhir: ["subject", "contact", "*", "relationship", 0],
    const: { coding: [{ code: "U", display: "Unknown", system: "http://terminology.hl7.org/CodeSystem/v2-0131" }], "fhir/type": "const" },
  },
];

const documentReferenceInDefault: readonly Rule[] = [
  { cda: ["_id"], fhir: ["id"] },
  { fhir: ["status"], const: "current" },
  { cda: ["code"], fhir: ["type"] },
  {
    fhir: ["category"],
    const: [
      {
        coding: [
          {
            code: "clinical-note",
            system: "http://hl7.org/fhir/us/core/CodeSystem/us-core-documentreference-category",
            display: "Clinical Note",
          },
        ],
        "fhir/type": "const",
      },
    ],
  },
  { cda: ["value"], fhir: ["content", 0, "attachment"] },
  { cda: ["text", { "-representation": "B64" }, 0, "-content"], fhir: ["content", 0, "attachment", "data"], override: false, default: "bnVsbA==" },
  { cda: ["text", { "-representation": "TXT" }, 0, "-content"], fhir: ["content", 0, "attachment", "data"], override: false, default: "null" },
  {
    cda: ["text", { "-representation": "B64" }, 0, "-representation"],
    fhir: ["content", 0, "attachment", "contentType"],
    translate: { map: { B64: "application/octet-stream" } },
  },
  {
    cda: ["text", { "-representation": "TXT" }, 0, "-representation"],
    fhir: ["content", 0, "attachment", "contentType"],
    override: false,
    translate: { map: { TXT: "text/plain" }, default: "application/octet-stream" },
  },
  {
    fhir: ["content", 0, "format"],
    const: {
      system: "http://ihe.net/fhir/ihe.formatcode.fhir/CodeSystem/formatcode",
      code: "urn:hl7-org:sdwg:ccda-nonXMLBody:2.1",
      display: "For documents following C-CDA 2.1 constraints using a non structured body.\t",
      "fhir/type": "const",
    },
  },
  { fhir: ["subject"], const: { id: "patient", resourceType: "Patient" } },
  { fhir: ["resourceType"], const: "DocumentReference" },
  { cda: ["_id"], fhir: ["id"] },
  { fhir: ["status"], const: "current" },
  { cda: ["code"], fhir: ["type"] },
  {
    fhir: ["category"],
    const: [
      {
        coding: [
          {
            code: "clinical-note",
            system: "http://hl7.org/fhir/us/core/CodeSystem/us-core-documentreference-category",
            display: "Clinical Note",
          },
        ],
        "fhir/type": "const",
      },
    ],
  },
  { cda: ["value"], fhir: ["content", 0, "attachment"] },
  { cda: ["text", { "-representation": "B64" }, 0, "-content"], fhir: ["content", 0, "attachment", "data"], override: false, default: "bnVsbA==" },
  { cda: ["text", { "-representation": "TXT" }, 0, "-content"], fhir: ["content", 0, "attachment", "data"], override: false, default: "null" },
  {
    cda: ["text", { "-representation": "B64" }, 0, "-representation"],
    fhir: ["content", 0, "attachment", "contentType"],
    translate: { map: { B64: "application/octet-stream" } },
  },
  {
    cda: ["text", { "-representation": "TXT" }, 0, "-representation"],
    fhir: ["content", 0, "attachment", "contentType"],
    override: false,
    translate: { map: { TXT: "text/plain" }, default: "application/octet-stream" },
  },
  {
    fhir: ["content", 0, "format"],
    const: {
      system: "http://ihe.net/fhir/ihe.formatcode.fhir/CodeSystem/formatcode",
      code: "urn:hl7-org:sdwg:ccda-nonXMLBody:2.1",
      display: "For documents following C-CDA 2.1 constraints using a non structured body.\t",
      "fhir/type": "const",
    },
  },
  { fhir: ["subject"], const: { id: "patient", resourceType: "Patient" } },
  { fhir: ["resourceType"], const: "DocumentReference" },
];

const specimen: readonly Rule[] = [
  { cda: ["_id"], fhir: ["id"] },
  { cda: ["specimenRole", "id"], fhir: ["identifier"] },
  { cda: ["specimenRole", "specimenPlayingEntity", "code"], fhir: ["type"] },
  { cda: ["specimenRole", "specimenPlayingEntity", "desc"], fhir: ["note", 0, "text"] },
  { fhir: ["status"], const: "available" },
  { fhir: ["resourceType"], const: "Specimen" },
];

const observation: readonly Rule[] = [
  {
    cda: ["-negationInd"],
    fhir: ["dataAbsentReason"],
    cdaValue: "true",
    fhirValue: {
      coding: [
        {
          system: "http://terminology.hl7.org/CodeSystem/data-absent-reason",
          code: "unknown",
          display: "The value is expected to exist but is not known.",
        },
      ],
      "fhir/type": "const",
    },
  },
  { cda: ["_id"], fhir: ["id"] },
  { cda: ["text", 0], fhir: ["note", 0] },
  { cda: ["targetSiteCode", 0], fhir: ["bodySite"] },
  { cda: ["methodCode", 0], fhir: ["method"] },
  { cda: ["-negationInd"], fhir: ["_deleted"] },
  { cda: ["referenceRange", "*"], fhir: ["referenceRange", "*"] },
  { cda: ["#AuthorParticipation", 0, "assignedAuthor"], fhir: ["performer", 0], rules: practitionerRole },
  { cda: ["#AuthorParticipation", 0, "time"], fhir: ["issued"] },
  { cda: ["#AuthorParticipation", 0, "time"], fhir: ["performer", 0, "period"] },
  { cda: ["interpretationCode", "*"], fhir: ["interpretation", "*"] },
  { fhir: ["status"], const: { "fhir/type": "const", "fhir/value": "final" } },
  { fhir: ["subject"], const: { id: "patient", resourceType: "Patient" } },
  { cda: ["specimen"], fhir: ["specimen"], rules: specimen },
  { fhir: ["resourceType"], const: "Observation" },
  {
    id: "code",
    cda: ["code"],
    fhir: ["code"],
    default: {
      coding: [{ system: "http://terminology.hl7.org/CodeSystem/v3-NullFlavor", code: "UNK", display: "Unknown" }],
      text: "Unknown",
      "fhir/type": "const",
    },
  },
  {
    id: "category",
    fhir: ["category", 0],
    const: {
      coding: [{ system: "http://terminology.hl7.org/CodeSystem/observation-category", code: "procedure", display: "Procedure" }],
      text: "Procedure",
      "fhir/type": "const",
    },
  },
  {
    cda: ["-negationInd"],
    fhir: ["dataAbsentReason"],
    cdaValue: "true",
    fhirValue: {
      coding: [
        {
          system: "http://terminology.hl7.org/CodeSystem/data-absent-reason",
          code: "unknown",
          display: "The value is expected to exist but is not known.",
        },
      ],
      "fhir/type": "const",
    },
  },
  { cda: ["_id"], fhir: ["id"] },
  { id: "value", cda: ["value"], fhir: ["value"] },
  { cda: ["text", 0], fhir: ["note", 0] },
  { id: "effective", cda: ["effectiveTime", 0], fhir: ["effective"] },
  { cda: ["targetSiteCode", 0], fhir: ["bodySite"] },
  { cda: ["methodCode", 0], fhir: ["method"] },
  { cda: ["-negationInd"], fhir: ["_deleted"] },
  { cda: ["referenceRange", "*"], fhir: ["referenceRange", "*"] },
  { cda: ["#AuthorParticipation", 0, "assignedAuthor"], fhir: ["performer", 0], rules: practitionerRole },
  { cda: ["#AuthorParticipation", 0, "time"], fhir: ["issued"] },
  { cda: ["#AuthorParticipation", 0, "time"], fhir: ["performer", 0, "period"] },
  { cda: ["interpretationCode", "*"], fhir: ["interpretation", "*"] },
  { fhir: ["status"], const: { "fhir/type": "const", "fhir/value": "final" } },
  { fhir: ["subject"], const: { id: "patient", resourceType: "Patient" } },
  { cda: ["specimen"], fhir: ["specimen"], rules: specimen },
  { fhir: ["resourceType"], const: "Observation" },
];

const defaultSection: readonly Rule[] = [
  {
    cda: ["entry", { observationMedia: {} }, "observationMedia"],
    fhir: ["entry", { resourceType: "DocumentReference" }],
    rules: documentReferenceInDefault,
  },
  { cda: ["entry", { observation: {} }, "observation"], fhir: ["entry", { resourceType: "Observation" }], rules: observation },
];

const observationInAdvanceDirectives: readonly Rule[] = [
  {
    cda: ["-negationInd"],
    fhir: ["dataAbsentReason"],
    cdaValue: "true",
    fhirValue: {
      coding: [
        {
          system: "http://terminology.hl7.org/CodeSystem/data-absent-reason",
          code: "unknown",
          display: "The value is expected to exist but is not known.",
        },
      ],
      "fhir/type": "const",
    },
  },
  { cda: ["_id"], fhir: ["id"] },
  { cda: ["text", 0], fhir: ["note", 0] },
  { cda: ["targetSiteCode", 0], fhir: ["bodySite"] },
  { cda: ["methodCode", 0], fhir: ["method"] },
  { cda: ["-negationInd"], fhir: ["_deleted"] },
  { cda: ["referenceRange", "*"], fhir: ["referenceRange", "*"] },
  { cda: ["#AuthorParticipation", 0, "assignedAuthor"], fhir: ["performer", 0], rules: practitionerRole },
  { cda: ["#AuthorParticipation", 0, "time"], fhir: ["issued"] },
  { cda: ["#AuthorParticipation", 0, "time"], fhir: ["performer", 0, "period"] },
  { cda: ["interpretationCode", "*"], fhir: ["interpretation", "*"] },
  { fhir: ["status"], const: { "fhir/type": "const", "fhir/value": "final" } },
  { fhir: ["subject"], const: { id: "patient", resourceType: "Patient" } },
  { cda: ["specimen"], fhir: ["specimen"], rules: specimen },
  { fhir: ["resourceType"], const: "Observation" },
  {
    id: "code",
    cda: ["code"],
    fhir: ["code"],
    default: {
      coding: [{ system: "http://terminology.hl7.org/CodeSystem/v3-NullFlavor", code: "UNK", display: "Unknown" }],
      text: "Unknown",
      "fhir/type": "const",
    },
  },
  {
    cda: ["-negationInd"],
    fhir: ["dataAbsentReason"],
    cdaValue: "true",
    fhirValue: {
      coding: [
        {
          system: "http://terminology.hl7.org/CodeSystem/data-absent-reason",
          code: "unknown",
          display: "The value is expected to exist but is not known.",
        },
      ],
      "fhir/type": "const",
    },
  },
  { cda: ["_id"], fhir: ["id"] },
  { id: "value", cda: ["value"], fhir: ["value"] },
  { cda: ["text", 0], fhir: ["note", 0] },
  { id: "effective", cda: ["effectiveTime", 0], fhir: ["effective"] },
  { cda: ["targetSiteCode", 0], fhir: ["bodySite"] },
  { cda: ["methodCode", 0], fhir: ["method"] },
  { cda: ["-negationInd"], fhir: ["_deleted"] },
  { cda: ["referenceRange", "*"], fhir: ["referenceRange", "*"] },
  { cda: ["#AuthorParticipation", 0, "assignedAuthor"], fhir: ["performer", 0], rules: practitionerRole },
  { cda: ["#AuthorParticipation", 0, "time"], fhir: ["issued"] },
  { cda: ["#AuthorParticipation", 0, "time"], fhir: ["performer", 0, "period"] },
  { cda: ["interpretationCode", "*"], fhir: ["interpretation", "*"] },
  { fhir: ["status"], const: { "fhir/type": "const", "fhir/value": "final" } },
  { fhir: ["subject"], const: { id: "patient", resourceType: "Patient" } },
  { cda: ["specimen"], fhir: ["specimen"], rules: specimen },
  { fhir: ["resourceType"], const: "Observation" },
];

const observationInAdvanceDirectives2: readonly Rule[] = [
  { cda: ["_id"], fhir: ["id"] },
  {
    cda: ["component.AdvanceDirectiveObservationV3", "*"],
    fhir: ["hasMember", { code: { coding: [{ code: "75320-2" }] } }],
    rules: observationInAdvanceDirectives,
  },
  {
    cda: ["code"],
    fhir: ["code"],
    default: {
      coding: [{ system: "http://terminology.hl7.org/CodeSystem/v3-NullFlavor", code: "UNK", display: "Unknown" }],
      text: "Unknown",
      "fhir/type": "const",
    },
  },
  { fhir: ["status"], const: { "fhir/type": "const", "fhir/value": "final" } },
  {
    fhir: ["category", 0],
    const: {
      coding: [{ system: "http://hl7.org/fhir/us/core/CodeSystem/us-core-category", code: "procedure", display: "Procedure" }],
      text: "Procedure",
      "fhir/type": "const",
    },
  },
  { fhir: ["resourceType"], const: "Observation" },
  { fhir: ["subject"], const: { id: "patient", resourceType: "Patient" } },
];

const advanceDirectivesSectionentriesop: readonly Rule[] = [
  {
    cda: ["entry.AdvanceDirectiveOrganizerV2", "*"],
    fhir: ["entry", { resourceType: "Observation", hasMember: [] }],
    rules: observationInAdvanceDirectives2,
  },
  {
    cda: ["entry.AdvanceDirectiveObservationV3", "*"],
    fhir: ["entry", { resourceType: "Observation", code: { coding: [{ code: "75320-2" }] } }],
    rules: observationInAdvanceDirectives,
  },
];

const reaction: readonly Rule[] = [
  {
    cda: ["value"],
    fhir: ["manifestation", 0],
    default: {
      coding: [{ system: "http://terminology.hl7.org/CodeSystem/v3-NullFlavor", code: "UNK", display: "Unknown" }],
      text: "Unknown",
      "fhir/type": "const",
    },
  },
  { cda: ["effectiveTime", 0], fhir: ["onset"] },
  {
    cda: ["entryRelationship.SeverityObservationV2", 0, "value"],
    fhir: ["severity"],
    translate: {
      map: {
        "2.16.840.1.113883.6.96/255604002": { "fhir/value": "mild" },
        "2.16.840.1.113883.6.96/6736007": { "fhir/value": "moderate" },
        "2.16.840.1.113883.6.96/24484000": { "fhir/value": "severe" },
      },
      default: null,
      merge: { "fhir/type": "const" },
    },
  },
];

const allergyIntolerance: readonly Rule[] = [
  { cda: ["_id"], fhir: ["id"] },
  { cda: ["id"], fhir: ["identifier"] },
  { cda: ["entryRelationship.ReactionObservationV2", "*"], fhir: ["reaction", "*"], rules: reaction },
  { cda: ["participant", { "-typeCode": "CSM" }, 0, "participantRole", "playingEntity", "code"], fhir: ["code"] },
  { fhir: ["clinicalStatus"], const: "active" },
  {
    cda: ["-negationInd"],
    fhir: ["verificationStatus"],
    translate: { map: { true: { "fhir/value": "refuted", "fhir/type": "const" }, false: { "fhir/value": "confirmed", "fhir/type": "const" } } },
  },
  { cda: ["value"], fhir: ["ext/allergy-observation-value", 0, "value", "CodeableConcept"] },
  { cda: ["#AuthorParticipation", 0], fhir: ["asserter"], rules: practitionerRoleInHeader },
  { fhir: ["patient"], const: { id: "patient", resourceType: "Patient" } },
  {
    cda: ["-negationInd"],
    fhir: ["code"],
    cdaValue: "true",
    fhirValue: { coding: [{ system: "http://snomed.info/sct", code: "716186003", display: "No Known Allergy (situation)" }], "fhir/type": "const" },
  },
  {
    fhir: ["code"],
    const: { coding: [{ system: "http://snomed.info/sct", code: "716186003", display: "No Known Allergy (situation)" }], "fhir/type": "const" },
    override: false,
  },
  { fhir: ["resourceType"], const: "AllergyIntolerance" },
  { fhir: ["meta"], const: { profile: ["http://hl7.org/fhir/us/core/StructureDefinition/us-core-allergyintolerance"] } },
  { cda: ["effectiveTime", 0, "low"], fhir: ["onset"] },
  { cda: ["effectiveTime", 0, "high"], fhir: ["lastOccurrence"] },
];

const allergiesandIntolerancesSectioner: readonly Rule[] = [
  { cda: ["entry.AllergyConcernActV3", "*", "entryRelationship.AllergyIntoleranceObservationV2", 0], fhir: ["entry", "*"], rules: allergyIntolerance },
  { cda: ["entry.AllergyConcernActV3", "*", "_id"], fhir: ["entry", "*", "id"] },
  {
    cda: ["entry.AllergyConcernActV3", "*", "statusCode"],
    fhir: ["entry", "*", "clinicalStatus"],
    translate: {
      map: {
        active: { coding: [{ code: "active", system: "http://terminology.hl7.org/CodeSystem/allergyintolerance-clinical" }] },
        suspended: { coding: [{ code: "inactive", system: "http://terminology.hl7.org/CodeSystem/allergyintolerance-clinical" }] },
        aborted: { coding: [{ code: "resolved", system: "http://terminology.hl7.org/CodeSystem/allergyintolerance-clinical" }] },
        completed: { coding: [{ code: "resolved", system: "http://terminology.hl7.org/CodeSystem/allergyintolerance-clinical" }] },
      },
      default: null,
      merge: { "fhir/type": "const" },
    },
  },
  { cda: ["entry.AllergyConcernActV3", "*", "effectiveTime", 0, "low"], fhir: ["entry", "*", "recordedDate"] },
  { cda: ["entry.AllergyConcernActV3", "*", "effectiveTime", 0, "high"], fhir: ["entry", "*", "lastOccurrence"] },
  { cda: ["entry.AllergyConcernActV3", "*", "#AuthorParticipation", 0], fhir: ["entry", "*", "recorder"], rules: practitionerRoleInHeader },
  {
    cda: [
      "entry.AllergyConcernActV3",
      "*",
      "entryRelationship.AllergyIntoleranceObservationV2",
      0,
      "entryRelationship.CriticalityObservation",
      0,
      "value",
    ],
    fhir: ["entry", "*", "criticality"],
    translate: {
      map: {
        "2.16.840.1.113883.5.1063/CRITH": { "fhir/value": "high" },
        "2.16.840.1.113883.5.1063/CRITL": { "fhir/value": "low" },
        "2.16.840.1.113883.5.1063/CRITU": { "fhir/value": "unable-to-assess" },
      },
      default: { "fhir/value": "unable-to-assess" },
      merge: { "fhir/type": "const" },
    },
  },
];

const vitalSignsSectionentriesoptional: readonly Rule[] = [
  {
    cda: ["entry.VitalSignsOrganizerV3", "*", "component", "*", "#VitalSignObservationV2"],
    fhir: ["entry", "**"],
    rules: observationInAdvanceDirectives,
  },
  {
    fhir: ["entry", "*", "category", 0],
    const: {
      "fhir/value": { coding: [{ code: "vital-signs", display: "Vital Signs", system: "http://terminology.hl7.org/CodeSystem/observation-category" }] },
      "fhir/type": "const",
    },
  },
  { fhir: ["entry", "*", "status"], const: { "fhir/value": "final", "fhir/type": "const" } },
  {
    cda: ["code", { "-code": "59408-5" }],
    fhir: ["entry", { code: { coding: [0, { code: "59408-5" }] } }, "code", "coding"],
    fhirValue: [
      { system: "http://loinc.org", code: "2708-6", display: "Oxygen saturation in Arterial blood" },
      { system: "http://loinc.org", code: "59408-5", display: "Oxygen saturation in Arterial blood by Pulse oximetry" },
    ],
  },
];

const location: readonly Rule[] = [
  { cda: ["addr", 0], fhir: ["address"] },
  { cda: ["telecom"], fhir: ["telecom"] },
  { cda: ["playingEntity", "name", 0], fhir: ["name"] },
  { cda: ["code"], fhir: ["type", 0] },
  { fhir: ["managingOrganization"], context: "managingOrganization", rules: organization },
  { cda: ["_id"], fhir: ["id"] },
  { fhir: ["resourceType"], const: "Location" },
];

const condition: readonly Rule[] = [
  { cda: ["_id"], fhir: ["id"] },
  { cda: ["value"], fhir: ["code"] },
  {
    fhir: ["clinicalStatus"],
    const: {
      coding: [{ code: "active", display: "Active", system: "http://terminology.hl7.org/CodeSystem/condition-clinical" }],
      text: "Active",
      "fhir/type": "const",
    },
  },
  {
    cda: ["-negationInd"],
    fhir: ["verificationStatus"],
    translate: { map: { true: { "fhir/value": "refuted", "fhir/type": "const" }, false: { "fhir/value": "confirmed", "fhir/type": "const" } } },
  },
  { cda: ["effectiveTime", 0, "low"], fhir: ["onset"] },
  { cda: ["effectiveTime", 0, "high"], fhir: ["abatement"] },
  { cda: ["#AuthorParticipation", 0], fhir: ["recorder"], rules: practitionerRoleInHeader },
  { id: "problem-observation-author-time", cda: ["#AuthorParticipation", 0, "time"], fhir: ["recordedDate"] },
  { cda: ["#AuthorParticipation", 0, "time"], fhir: ["ext/condition-assertedDate", 0, "value", "dateTime"] },
  { fhir: ["subject"], const: { id: "patient", resourceType: "Patient" } },
  { fhir: ["resourceType"], const: "Condition" },
  { cda: ["_id"], fhir: ["id"] },
  {
    cda: ["code"],
    fhir: ["category", 0],
    translate: {
      map: {
        "2.16.840.1.113883.6.96/55607006": {
          coding: [
            {
              code: "problem-list-item",
              system: "https://terminology.hl7.org/CodeSystem/condition-category",
            },
          ],
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.96/282291009": {
          coding: [
            {
              code: "encounter-diagnosis",
              system: "https://terminology.hl7.org/CodeSystem/condition-category",
            },
          ],
          "fhir/type": "const",
        },
      },
    },
  },
];

const observationInEncounters: readonly Rule[] = [
  {
    cda: ["-negationInd"],
    fhir: ["dataAbsentReason"],
    cdaValue: "true",
    fhirValue: {
      coding: [
        {
          system: "http://terminology.hl7.org/CodeSystem/data-absent-reason",
          code: "unknown",
          display: "The value is expected to exist but is not known.",
        },
      ],
      "fhir/type": "const",
    },
  },
  { cda: ["_id"], fhir: ["id"] },
  { cda: ["text", 0], fhir: ["note", 0] },
  { cda: ["targetSiteCode", 0], fhir: ["bodySite"] },
  { cda: ["methodCode", 0], fhir: ["method"] },
  { cda: ["-negationInd"], fhir: ["_deleted"] },
  { cda: ["referenceRange", "*"], fhir: ["referenceRange", "*"] },
  { cda: ["#AuthorParticipation", 0, "assignedAuthor"], fhir: ["performer", 0], rules: practitionerRole },
  { cda: ["#AuthorParticipation", 0, "time"], fhir: ["issued"] },
  { cda: ["#AuthorParticipation", 0, "time"], fhir: ["performer", 0, "period"] },
  { cda: ["interpretationCode", "*"], fhir: ["interpretation", "*"] },
  { fhir: ["status"], const: { "fhir/type": "const", "fhir/value": "final" } },
  { fhir: ["subject"], const: { id: "patient", resourceType: "Patient" } },
  { cda: ["specimen"], fhir: ["specimen"], rules: specimen },
  { fhir: ["resourceType"], const: "Observation" },
  {
    id: "code",
    cda: ["code"],
    fhir: ["code"],
    default: {
      coding: [{ system: "http://terminology.hl7.org/CodeSystem/v3-NullFlavor", code: "UNK", display: "Unknown" }],
      text: "Unknown",
      "fhir/type": "const",
    },
  },
  {
    id: "category",
    fhir: ["category", 0],
    const: {
      coding: [{ system: "http://terminology.hl7.org/CodeSystem/observation-category", code: "survey", display: "Survey" }],
      text: "Survey",
      "fhir/type": "const",
    },
  },
  {
    cda: ["-negationInd"],
    fhir: ["dataAbsentReason"],
    cdaValue: "true",
    fhirValue: {
      coding: [
        {
          system: "http://terminology.hl7.org/CodeSystem/data-absent-reason",
          code: "unknown",
          display: "The value is expected to exist but is not known.",
        },
      ],
      "fhir/type": "const",
    },
  },
  { cda: ["_id"], fhir: ["id"] },
  { id: "value", cda: ["value"], fhir: ["value"] },
  { cda: ["text", 0], fhir: ["note", 0] },
  { id: "effective", cda: ["effectiveTime", 0], fhir: ["effective"] },
  { cda: ["targetSiteCode", 0], fhir: ["bodySite"] },
  { cda: ["methodCode", 0], fhir: ["method"] },
  { cda: ["-negationInd"], fhir: ["_deleted"] },
  { cda: ["referenceRange", "*"], fhir: ["referenceRange", "*"] },
  { cda: ["#AuthorParticipation", 0, "assignedAuthor"], fhir: ["performer", 0], rules: practitionerRole },
  { cda: ["#AuthorParticipation", 0, "time"], fhir: ["issued"] },
  { cda: ["#AuthorParticipation", 0, "time"], fhir: ["performer", 0, "period"] },
  { cda: ["interpretationCode", "*"], fhir: ["interpretation", "*"] },
  { fhir: ["status"], const: { "fhir/type": "const", "fhir/value": "final" } },
  { fhir: ["subject"], const: { id: "patient", resourceType: "Patient" } },
  { cda: ["specimen"], fhir: ["specimen"], rules: specimen },
  { fhir: ["resourceType"], const: "Observation" },
];

const encounter: readonly Rule[] = [
  { cda: ["code"], fhir: ["type", 0], default: { coding: [{ system: "http://snomed.info/sct", code: "373067005", display: "Unknown" }] } },
  { cda: ["effectiveTime", 0], fhir: ["period"] },
  { cda: ["_id"], fhir: ["id"] },
  { cda: ["id"], fhir: ["identifier"] },
  {
    cda: ["-moodCode"],
    fhir: ["status"],
    translate: {
      map: { EVN: { "fhir/value": "finished" }, APT: { "fhir/value": "planned" }, INT: { "fhir/value": "planned" } },
      default: { "fhir/value": "unknown" },
      merge: { "fhir/type": "const" },
    },
  },
  {
    cda: ["code"],
    fhir: ["class"],
    translate: {
      map: {
        "2.16.840.1.113883.6.12/98006": {
          code: "VR",
          display: "virtual",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.12/99403": {
          code: "AMB",
          display: "ambulatory",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.12/99459": {
          code: "AMB",
          display: "ambulatory",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.12/99366": {
          code: "AMB",
          display: "ambulatory",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.96/9MV13": {
          code: "VR",
          display: "virtual",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.12/99479": {
          code: "IMP",
          display: "inpatient encounter",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.12/99484": {
          code: "AMB",
          display: "ambulatory",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.12/99205": {
          code: "AMB",
          display: "ambulatory",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.96/99221": {
          code: "IMP",
          display: "inpatient encounter",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.12/99214": {
          code: "AMB",
          display: "ambulatory",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.12/99495": {
          code: "AMB",
          display: "ambulatory",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.12/99424": {
          code: "AMB",
          display: "ambulatory",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.12/99478": {
          code: "IMP",
          display: "inpatient encounter",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.96/99058": {
          code: "AMB",
          display: "ambulatory",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.12/99384": {
          code: "AMB",
          display: "ambulatory",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.12/98007": {
          code: "VR",
          display: "virtual",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.96/99395-25": {
          code: "AMB",
          display: "ambulatory",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.96/439708006": {
          code: "HH",
          display: "home health",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.12/99310": {
          code: "NONAC",
          display: "inpatient non-acute",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.96/99387": {
          code: "AMB",
          display: "ambulatory",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.12/99221": {
          code: "IMP",
          display: "inpatient encounter",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.96/410151003": {
          code: "AMB",
          display: "ambulatory",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.12/99469": {
          code: "IMP",
          display: "inpatient encounter",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.12/99509": {
          code: "HH",
          display: "home health",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.96/98968": {
          code: "VR",
          display: "virtual",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.96/99391-25": {
          code: "AMB",
          display: "ambulatory",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.12/99455": {
          code: "AMB",
          display: "ambulatory",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.12/99499": {
          code: "AMB",
          display: "ambulatory",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.12/99394": {
          code: "AMB",
          display: "ambulatory",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.12/99385": {
          code: "AMB",
          display: "ambulatory",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.12/99494": {
          code: "AMB",
          display: "ambulatory",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.96/99356": {
          code: "IMP",
          display: "inpatient encounter",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.12/99091": {
          code: "AMB",
          display: "ambulatory",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.96/99215": {
          code: "AMB",
          display: "ambulatory",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.12/99453": {
          code: "VR",
          display: "virtual",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.12/99305": {
          code: "NONAC",
          display: "inpatient non-acute",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.96/99345": {
          code: "HH",
          display: "home health",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.12/98010": {
          code: "VR",
          display: "virtual",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.96/99281": {
          code: "EMER",
          display: "emergency",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.12/1013771": {
          code: "HH",
          display: "home health",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.96/99213-25": {
          code: "AMB",
          display: "ambulatory",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.96/99443": {
          code: "VR",
          display: "virtual",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.12/99233": {
          code: "IMP",
          display: "inpatient encounter",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.12/98016": {
          code: "VR",
          display: "virtual",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.96/473": {
          code: "VR",
          display: "virtual",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.12/﻿1013649": {
          code: "OBSENC",
          display: "observation encounter",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.96/AMB": {
          code: "AMB",
          display: "ambulatory",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.12/99203": {
          code: "AMB",
          display: "ambulatory",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.96/99220": {
          code: "OBSENC",
          display: "observation encounter",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.96/G0467": {
          code: "AMB",
          display: "ambulatory",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.12/99386": {
          code: "AMB",
          display: "ambulatory",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.12/99461": {
          code: "IMP",
          display: "inpatient encounter",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.12/99504": {
          code: "HH",
          display: "home health",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.12/99502": {
          code: "HH",
          display: "home health",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.12/99348": {
          code: "AMB",
          display: "ambulatory",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.12/99417": {
          code: "AMB",
          display: "ambulatory",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.96/99423": {
          code: "VR",
          display: "virtual",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.96/99305": {
          code: "NONAC",
          display: "inpatient non-acute",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.12/99288": {
          code: "EMER",
          display: "emergency",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.96/99384": {
          code: "AMB",
          display: "ambulatory",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.96/99392": {
          code: "AMB",
          display: "ambulatory",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.12/99437": {
          code: "AMB",
          display: "ambulatory",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.12/99498": {
          code: "AMB",
          display: "ambulatory",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.12/99342": {
          code: "AMB",
          display: "ambulatory",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.96/99315": {
          code: "NONAC",
          display: "inpatient non-acute",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.12/99236": {
          code: "OBSENC",
          display: "observation encounter",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.12/99406": {
          code: "AMB",
          display: "ambulatory",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.96/99284": {
          code: "EMER",
          display: "emergency",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.12/99291": {
          code: "ACUTE",
          display: "inpatient acute",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.12/99421": {
          code: "VR",
          display: "virtual",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.96/99393-25-DA": {
          code: "AMB",
          display: "ambulatory",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.96/98940": {
          code: "AMB",
          display: "ambulatory",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.96/0500F": {
          code: "AMB",
          display: "ambulatory",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.12/99485": {
          code: "FLD",
          display: "field",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.12/98013": {
          code: "VR",
          display: "virtual",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.96/99391": {
          code: "AMB",
          display: "ambulatory",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.12/1013796": {
          code: "AMB",
          display: "ambulatory",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.96/448337001": {
          code: "VR",
          display: "virtual",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.12/99486": {
          code: "FLD",
          display: "field",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.96/99402": {
          code: "AMB",
          display: "ambulatory",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.12/99252": {
          code: "IMP",
          display: "inpatient encounter",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.96/99306": {
          code: "NONAC",
          display: "inpatient non-acute",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.12/99306": {
          code: "NONAC",
          display: "inpatient non-acute",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.96/4525004": {
          code: "EMER",
          display: "emergency",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.12/99452": {
          code: "VR",
          display: "virtual",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.12/99512": {
          code: "HH",
          display: "home health",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.12/99375": {
          code: "AMB",
          display: "ambulatory",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.96/99296": {
          code: "IMP",
          display: "inpatient encounter",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.96/99392-25": {
          code: "AMB",
          display: "ambulatory",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.96/99308": {
          code: "NONAC",
          display: "inpatient non-acute",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.96/99446": {
          code: "VR",
          display: "virtual",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.12/99350": {
          code: "AMB",
          display: "ambulatory",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.12/99466": {
          code: "IMP",
          display: "inpatient encounter",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.12/99497": {
          code: "AMB",
          display: "ambulatory",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.12/99416": {
          code: "AMB",
          display: "ambulatory",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.96/OBSENC": {
          code: "OBSENC",
          display: "observation encounter",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.96/99447": {
          code: "VR",
          display: "virtual",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.96/99395": {
          code: "AMB",
          display: "ambulatory",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.96/RecurringOutpt": {
          code: "AMB",
          display: "ambulatory",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.96/99381": {
          code: "AMB",
          display: "ambulatory",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.12/99360": {
          code: "AMB",
          display: "ambulatory",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.12/99404": {
          code: "AMB",
          display: "ambulatory",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.12/99396": {
          code: "AMB",
          display: "ambulatory",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.12/99473": {
          code: "OUT",
          display: null,
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.96/99232": {
          code: "IMP",
          display: "inpatient encounter",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.12/99476": {
          code: "IMP",
          display: "inpatient encounter",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.96/99350": {
          code: "HH",
          display: "home health",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.96/99385": {
          code: "AMB",
          display: "ambulatory",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.12/99471": {
          code: "IMP",
          display: "inpatient encounter",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.12/99500": {
          code: "HH",
          display: "home health",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.12/99462": {
          code: "IMP",
          display: "inpatient encounter",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.96/99386": {
          code: "AMB",
          display: "ambulatory",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.96/92004": {
          code: "AMB",
          display: "ambulatory",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.12/99307": {
          code: "NONAC",
          display: "inpatient non-acute",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.12/99359": {
          code: "AMB",
          display: "ambulatory",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.12/99480": {
          code: "IMP",
          display: "inpatient encounter",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.96/VR": {
          code: "VR",
          display: "virtual",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.96/92014": {
          code: "AMB",
          display: "ambulatory",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.96/99349": {
          code: "HH",
          display: "home health",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.12/99458": {
          code: "VR",
          display: "virtual",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.96/59426": {
          code: "AMB",
          display: "ambulatory",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.96/59425": {
          code: "AMB",
          display: "ambulatory",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.12/98003": {
          code: "VR",
          display: "virtual",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.12/99213": {
          code: "AMB",
          display: "ambulatory",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.96/99245": {
          code: "AMB",
          display: "ambulatory",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.12/99468": {
          code: "IMP",
          display: "inpatient encounter",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.12/99380": {
          code: "NONAC",
          display: "inpatient non-acute",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.12/99202": {
          code: "AMB",
          display: "ambulatory",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.96/99241": {
          code: "AMB",
          display: "ambulatory",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.12/99358": {
          code: "AMB",
          display: "ambulatory",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.12/99407": {
          code: "AMB",
          display: "ambulatory",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.12/99474": {
          code: "OUT",
          display: null,
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.96/351": {
          code: "VR",
          display: "virtual",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.12/98968": {
          code: "VR",
          display: "virtual",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.96/99421": {
          code: "VR",
          display: "virtual",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.12/1013766": {
          code: "AMB",
          display: "ambulatory",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.12/99408": {
          code: "AMB",
          display: "ambulatory",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.96/99335": {
          code: "HH",
          display: "home health",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.96/I": {
          code: "IMP",
          display: "inpatient encounter",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.96/2102062": {
          code: "AMB",
          display: "ambulatory",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.96/92012": {
          code: "AMB",
          display: "ambulatory",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.12/99242": {
          code: "AMB",
          display: "ambulatory",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.12/99222": {
          code: "IMP",
          display: "inpatient encounter",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.12/98967": {
          code: "VR",
          display: "virtual",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.12/99215": {
          code: "AMB",
          display: "ambulatory",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.12/99395": {
          code: "AMB",
          display: "ambulatory",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.12/99402": {
          code: "AMB",
          display: "ambulatory",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.12/99446": {
          code: "VR",
          display: "virtual",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.12/99349": {
          code: "AMB",
          display: "ambulatory",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.12/99418": {
          code: "ACUTE",
          display: "inpatient acute",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.12/99507": {
          code: "HH",
          display: "home health",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.12/99374": {
          code: "AMB",
          display: "ambulatory",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.96/700": {
          code: "VR",
          display: "virtual",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.96/99382": {
          code: "AMB",
          display: "ambulatory",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.96/99285": {
          code: "EMER",
          display: "emergency",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.96/99393": {
          code: "AMB",
          display: "ambulatory",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.96/99381-25": {
          code: "AMB",
          display: "ambulatory",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.12/99304": {
          code: "NONAC",
          display: "inpatient non-acute",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.96/99213": {
          code: "AMB",
          display: "ambulatory",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.12/99492": {
          code: "AMB",
          display: "ambulatory",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.12/99392": {
          code: "AMB",
          display: "ambulatory",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.12/99309": {
          code: "NONAC",
          display: "inpatient non-acute",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.12/98966": {
          code: "VR",
          display: "virtual",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.12/99472": {
          code: "IMP",
          display: "inpatient encounter",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.12/99382": {
          code: "AMB",
          display: "ambulatory",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.12/99423": {
          code: "VR",
          display: "virtual",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.96/99214-25": {
          code: "AMB",
          display: "ambulatory",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.96/99222": {
          code: "IMP",
          display: "inpatient encounter",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.12/99487": {
          code: "NONAC",
          display: "inpatient non-acute",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.96/99318": {
          code: "HH",
          display: "home health",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.96/99203": {
          code: "AMB",
          display: "ambulatory",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.96/99422": {
          code: "VR",
          display: "virtual",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.12/99377": {
          code: "AMB",
          display: "ambulatory",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.12/98008": {
          code: "VR",
          display: "virtual",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.12/1013760": {
          code: "AMB",
          display: "ambulatory",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.96/99394": {
          code: "AMB",
          display: "ambulatory",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.12/98015": {
          code: "VR",
          display: "virtual",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.96/99451": {
          code: "VR",
          display: "virtual",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.96/99252": {
          code: "IMP",
          display: "inpatient encounter",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.12/99510": {
          code: "HH",
          display: "home health",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.96/99219": {
          code: "OBSENC",
          display: "observation encounter",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.12/98001": {
          code: "VR",
          display: "virtual",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.96/99282": {
          code: "EMER",
          display: "emergency",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.96/185320006": {
          code: "VR",
          display: "virtual",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.12/99412": {
          code: "AMB",
          display: "ambulatory",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.12/99501": {
          code: "HH",
          display: "home health",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.12/99450": {
          code: "AMB",
          display: "ambulatory",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.12/99341": {
          code: "AMB",
          display: "ambulatory",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.12/99315": {
          code: "NONAC",
          display: "inpatient non-acute",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.12/99387": {
          code: "AMB",
          display: "ambulatory",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.96/709063003": {
          code: "AMB",
          display: "ambulatory",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.96/99342": {
          code: "HH",
          display: "home health",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.12/99292": {
          code: "ACUTE",
          display: "inpatient acute",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.96/99401": {
          code: "AMB",
          display: "ambulatory",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.12/99456": {
          code: "AMB",
          display: "ambulatory",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.96/99204": {
          code: "AMB",
          display: "ambulatory",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.96/": {
          code: "OBSENC",
          display: "observation encounter",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.96/386473003": {
          code: "VR",
          display: "virtual",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.12/99253": {
          code: "IMP",
          display: "inpatient encounter",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.12/99234": {
          code: "OBSENC",
          display: "observation encounter",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.12/99344": {
          code: "AMB",
          display: "ambulatory",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.12/99602": {
          code: "HH",
          display: "home health",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.12/99231": {
          code: "IMP",
          display: "inpatient encounter",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.12/99425": {
          code: "AMB",
          display: "ambulatory",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.12/99391": {
          code: "AMB",
          display: "ambulatory",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.12/99243": {
          code: "AMB",
          display: "ambulatory",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.12/99284": {
          code: "EMER",
          display: "emergency",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.12/99467": {
          code: "IMP",
          display: "inpatient encounter",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.96/99283": {
          code: "EMER",
          display: "emergency",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.96/99304": {
          code: "NONAC",
          display: "inpatient non-acute",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.12/99439": {
          code: "AMB",
          display: "ambulatory",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.12/99239": {
          code: "IMP",
          display: "inpatient encounter",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.12/93793": {
          code: "AMB",
          display: "ambulatory",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.12/98014": {
          code: "VR",
          display: "virtual",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.12/99506": {
          code: "HH",
          display: "home health",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.12/98004": {
          code: "VR",
          display: "virtual",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.96/0502F": {
          code: "AMB",
          display: "ambulatory",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.12/99426": {
          code: "AMB",
          display: "ambulatory",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.96/99050": {
          code: "AMB",
          display: "ambulatory",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.96/99242": {
          code: "AMB",
          display: "ambulatory",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.12/99454": {
          code: "VR",
          display: "virtual",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.12/99465": {
          code: "IMP",
          display: "inpatient encounter",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.12/99235": {
          code: "OBSENC",
          display: "observation encounter",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.12/99245": {
          code: "AMB",
          display: "ambulatory",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.12/99491": {
          code: "NONAC",
          display: "inpatient non-acute",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.12/98005": {
          code: "VR",
          display: "virtual",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.12/99379": {
          code: "NONAC",
          display: "inpatient non-acute",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.12/99316": {
          code: "NONAC",
          display: "inpatient non-acute",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.12/99308": {
          code: "NONAC",
          display: "inpatient non-acute",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.12/98002": {
          code: "VR",
          display: "virtual",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.12/99449": {
          code: "VR",
          display: "virtual",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.96/99397": {
          code: "AMB",
          display: "ambulatory",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.12/99232": {
          code: "IMP",
          display: "inpatient encounter",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.12/99244": {
          code: "AMB",
          display: "ambulatory",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.96/173291009": {
          code: "AMB",
          display: "ambulatory",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.96/99392-25-DA": {
          code: "AMB",
          display: "ambulatory",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.12/99427": {
          code: "AMB",
          display: "ambulatory",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.96/E": {
          code: "EMER",
          display: "emergency",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.12/99463": {
          code: "IMP",
          display: "inpatient encounter",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.12/99347": {
          code: "AMB",
          display: "ambulatory",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.96/NC1": {
          code: "VR",
          display: "virtual",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.96/99024": {
          code: "AMB",
          display: "ambulatory",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.96/90021": {
          code: "AMB",
          display: "ambulatory",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.12/99429": {
          code: "AMB",
          display: "ambulatory",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.12/99282": {
          code: "EMER",
          display: "emergency",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.96/99336": {
          code: "HH",
          display: "home health",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.96/99347": {
          code: "HH",
          display: "home health",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.12/98000": {
          code: "VR",
          display: "virtual",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.96/0503F": {
          code: "AMB",
          display: "ambulatory",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.12/99281": {
          code: "EMER",
          display: "emergency",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.96/PVV-ProviderVirtualVisit": {
          code: "VR",
          display: "virtual",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.12/99409": {
          code: "AMB",
          display: "ambulatory",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.96/185317003": {
          code: "VR",
          display: "virtual",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.96/99406": {
          code: "AMB",
          display: "ambulatory",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.12/99505": {
          code: "HH",
          display: "home health",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.12/99254": {
          code: "IMP",
          display: "inpatient encounter",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.12/99238": {
          code: "IMP",
          display: "inpatient encounter",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.12/99393": {
          code: "AMB",
          display: "ambulatory",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.96/99212": {
          code: "AMB",
          display: "ambulatory",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.96/99344": {
          code: "HH",
          display: "home health",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.96/99396": {
          code: "AMB",
          display: "ambulatory",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.12/99600": {
          code: "HH",
          display: "home health",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.12/99451": {
          code: "VR",
          display: "virtual",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.12/99493": {
          code: "AMB",
          display: "ambulatory",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.12/99285": {
          code: "EMER",
          display: "emergency",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.96/99310": {
          code: "NONAC",
          display: "inpatient non-acute",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.12/99496": {
          code: "AMB",
          display: "ambulatory",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.96/99307": {
          code: "NONAC",
          display: "inpatient non-acute",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.96/99051": {
          code: "AMB",
          display: "ambulatory",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.96/99202": {
          code: "AMB",
          display: "ambulatory",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.96/99316": {
          code: "NONAC",
          display: "inpatient non-acute",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.96/472": {
          code: "VR",
          display: "virtual",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.12/99601": {
          code: "HH",
          display: "home health",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.96/12843005": {
          code: "IMP",
          display: "inpatient encounter",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.12/1013757": {
          code: "NONAC",
          display: "inpatient non-acute",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.12/99378": {
          code: "AMB",
          display: "ambulatory",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.12/99212": {
          code: "AMB",
          display: "ambulatory",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.96/99223": {
          code: "IMP",
          display: "inpatient encounter",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.12/99490": {
          code: "NONAC",
          display: "inpatient non-acute",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.12/1018505": {
          code: "AMB",
          display: "ambulatory",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.96/98966": {
          code: "VR",
          display: "virtual",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.12/98012": {
          code: "VR",
          display: "virtual",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.96/305335007": {
          code: "IMP",
          display: "inpatient encounter",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.12/1036687": {
          code: "AMB",
          display: "ambulatory",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.96/99243": {
          code: "AMB",
          display: "ambulatory",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.12/99223": {
          code: "IMP",
          display: "inpatient encounter",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.12/1013652": {
          code: "AMB",
          display: "ambulatory",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.12/99381": {
          code: "AMB",
          display: "ambulatory",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.96/Observation": {
          code: "OBSENC",
          display: "observation encounter",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.12/99255": {
          code: "IMP",
          display: "inpatient encounter",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.12/99477": {
          code: "IMP",
          display: "inpatient encounter",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.12/99397": {
          code: "AMB",
          display: "ambulatory",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.96/99201": {
          code: "AMB",
          display: "ambulatory",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.12/99489": {
          code: "NONAC",
          display: "inpatient non-acute",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.12/99368": {
          code: "AMB",
          display: "ambulatory",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.96/99334": {
          code: "HH",
          display: "home health",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.12/99401": {
          code: "AMB",
          display: "ambulatory",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.96/99442": {
          code: "VR",
          display: "virtual",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.96/D0145": {
          code: "AMB",
          display: "ambulatory",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.12/99411": {
          code: "AMB",
          display: "ambulatory",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.96/99393-25": {
          code: "AMB",
          display: "ambulatory",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.96/99383": {
          code: "AMB",
          display: "ambulatory",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.12/99367": {
          code: "AMB",
          display: "ambulatory",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.12/99415": {
          code: "AMB",
          display: "ambulatory",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.96/99348": {
          code: "HH",
          display: "home health",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.96/99394-25": {
          code: "AMB",
          display: "ambulatory",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.12/99460": {
          code: "IMP",
          display: "inpatient encounter",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.96/99244": {
          code: "AMB",
          display: "ambulatory",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.96/99354": {
          code: "AMB",
          display: "ambulatory",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.96/99233": {
          code: "IMP",
          display: "inpatient encounter",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.12/99447": {
          code: "VR",
          display: "virtual",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.96/99441": {
          code: "VR",
          display: "virtual",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.12/99475": {
          code: "IMP",
          display: "inpatient encounter",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.96/OBS": {
          code: "OBSENC",
          display: "observation encounter",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.96/99205": {
          code: "AMB",
          display: "ambulatory",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.96/99214": {
          code: "AMB",
          display: "ambulatory",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.12/99483": {
          code: "OUT",
          display: null,
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.12/99457": {
          code: "VR",
          display: "virtual",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.12/99503": {
          code: "HH",
          display: "home health",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.12/99448": {
          code: "VR",
          display: "virtual",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.12/99422": {
          code: "VR",
          display: "virtual",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.12/99345": {
          code: "AMB",
          display: "ambulatory",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.96/62": {
          code: "VR",
          display: "virtual",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.12/99464": {
          code: "IMP",
          display: "inpatient encounter",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.96/G0466": {
          code: "AMB",
          display: "ambulatory",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.12/98009": {
          code: "VR",
          display: "virtual",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.12/99511": {
          code: "HH",
          display: "home health",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.96/185349003": {
          code: "AMB",
          display: "ambulatory",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.96/S9083": {
          code: "AMB",
          display: "ambulatory",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.12/1020434": {
          code: "OBSENC",
          display: "observation encounter",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.12/99204": {
          code: "AMB",
          display: "ambulatory",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.96/86181006": {
          code: "IMP",
          display: "inpatient encounter",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.96/2531": {
          code: "VR",
          display: "virtual",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.12/98011": {
          code: "VR",
          display: "virtual",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.96/99309": {
          code: "NONAC",
          display: "inpatient non-acute",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.12/99283": {
          code: "EMER",
          display: "emergency",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.12/99211": {
          code: "AMB",
          display: "ambulatory",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.12/99383": {
          code: "AMB",
          display: "ambulatory",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
        "2.16.840.1.113883.6.96/99211": {
          code: "AMB",
          display: "ambulatory",
          system: "http://terminology.hl7.org/ValueSet/v3-ActEncounterCode",
          "fhir/type": "const",
        },
      },
      default: { code: "unknown", system: "http://terminology.hl7.org/CodeSystem/data-absent-reason", "fhir/type": "const" },
    },
  },
  { cda: ["code", "displayName"], fhir: ["class", "display"], override: false, default: "unknown" },
  { cda: ["participant.ServiceDeliveryLocation", "*"], fhir: ["location", "*", "location"], rules: location },
  {
    cda: ["entryRelationship.EncounterDiagnosisV3", "*", "entryRelationship.ProblemObservationV3", 0],
    fhir: ["diagnosis", "*", "condition"],
    rules: condition,
  },
  { cda: ["entryRelationship.IndicationV2", "*"], fhir: ["reasonReference", "*"], rules: observationInEncounters },
  { cda: ["sdtc:dischargeDispositionCode"], fhir: ["hospitalization", "dischargeDisposition"] },
  { cda: ["performer", "*", "assignedEntity"], fhir: ["participant", "*", "individual"], rules: practitionerRole },
  {
    fhir: ["participant", "*", "type", 0],
    const: {
      coding: [{ system: "http://terminology.hl7.org/CodeSystem/v3-ParticipationType", code: "PPRF", display: "primary performer" }],
      "fhir/type": "const",
    },
  },
  {
    fhir: ["diagnosis", "*", "condition", "category", 0],
    const: {
      coding: [{ system: "http://terminology.hl7.org/CodeSystem/condition-category", code: "encounter-diagnosis", display: "Encounter Diagnosis" }],
      "fhir/type": "const",
    },
  },
  { fhir: ["subject"], const: { id: "patient", resourceType: "Patient" } },
  { fhir: ["resourceType"], const: "Encounter" },
];

const encountersSectionentriesrequiredV3: readonly Rule[] = [
  { cda: ["entry.EncounterActivityV3"], fhir: ["entry", { resourceType: "Encounter" }], rules: encounter },
];

const problemSectionentriesoptionalV3: readonly Rule[] = [
  { cda: ["entry.ProblemConcernActV3", "*", "entryRelationship.ProblemObservationV3", 0], fhir: ["entry", "*"], rules: condition },
  { cda: ["entry.ProblemConcernActV3", "*", "_id"], fhir: ["entry", "*", "id"] },
  { cda: ["entry.ProblemConcernActV3", "*", "id"], fhir: ["entry", "*", "identifier"] },
  {
    cda: ["entry.ProblemConcernActV3", "*", "statusCode"],
    fhir: ["entry", "*", "clinicalStatus"],
    translate: {
      map: {
        aborted: { coding: [{ code: "inactive", system: "http://terminology.hl7.org/CodeSystem/condition-clinical" }], "fhir/type": "const" },
        active: { coding: [{ code: "active", system: "http://terminology.hl7.org/CodeSystem/condition-clinical" }], "fhir/type": "const" },
        completed: {
          coding: [{ code: "resolved", system: "http://terminology.hl7.org/CodeSystem/condition-clinical" }],
          "fhir/type": "const",
        },
        suspended: {
          coding: [{ code: "inactive", system: "http://terminology.hl7.org/CodeSystem/condition-clinical" }],
          "fhir/type": "const",
        },
      },
      default: null,
    },
  },
  { cda: ["entry.ProblemConcernActV3", "*", "effectiveTime", 0, "low"], fhir: ["entry", "*", "onset"] },
  { cda: ["entry.ProblemConcernActV3", "*", "effectiveTime", 0, "high"], fhir: ["entry", "*", "abatement"] },
  { fhir: ["entry", "*", "meta"], const: { profile: ["http://hl7.org/fhir/us/core/StructureDefinition/us-core-condition-problems-health-concerns"] } },
  {
    fhir: ["entry", "*", "category"],
    const: [
      {
        coding: [{ system: "http://terminology.hl7.org/CodeSystem/condition-category", code: "problem-list-item", display: "Problem List Item" }],
        "cda/type": "const",
      },
    ],
  },
];

const deviceInProcedures: readonly Rule[] = [
  { cda: ["_id"], fhir: ["id"] },
  { cda: ["id", 0, "-extension"], fhir: ["distinctIdentifier"] },
  { cda: ["id", 0, "-extension"], fhir: ["serialNumber"] },
  {
    fhir: ["type"],
    const: {
      coding: [{ system: "http://terminology.hl7.org/CodeSystem/v3-NullFlavor", code: "UNK", display: "Unknown" }],
      text: "Unknown",
      "fhir/type": "const",
    },
  },
  { fhir: ["patient"], const: { resourceType: "Patient", id: "patient" } },
  { cda: ["playingDevice", "code"], fhir: ["type"] },
  { fhir: ["resourceType"], const: "Device" },
  {
    id: "udi-identifier",
    cda: ["id", { "-root": "2.16.840.1.113883.3.3719" }, 0, "-extension"],
    fhir: ["udiCarrier", 0, "deviceIdentifier", "fhir/value"],
  },
  {
    id: "udi-issuer",
    cda: ["id", { "-root": "2.16.840.1.113883.3.3719" }, 0, "-assigningAuthorityName"],
    fhir: ["udiCarrier", 0, "issuer", "fhir/value"],
  },
];

const procedure: readonly Rule[] = [
  { cda: ["_id"], fhir: ["id"] },
  { cda: ["code"], fhir: ["code"] },
  { cda: ["id"], fhir: ["identifier"] },
  { cda: ["effectiveTime", 0], fhir: ["performed"] },
  { cda: ["#AuthorParticipation", 0], fhir: ["recorder"], rules: practitionerRoleInHeader },
  {
    cda: ["statusCode"],
    fhir: ["status"],
    translate: {
      map: {
        aborted: { "fhir/value": "stopped" },
        active: { "fhir/value": "in-progress" },
        cancelled: { "fhir/value": "stopped" },
        completed: { "fhir/value": "completed" },
      },
      default: { "fhir/value": "unknown" },
      merge: { "fhir/type": "const" },
    },
  },
  { cda: ["participant.ProductInstance", 0], fhir: ["focalDevice", 0, "manipulated"], rules: deviceInProcedures },
  { cda: ["participant.ProductInstance", "*", "playingDevice", "code"], fhir: ["focalDevice", "*", "action"] },
  { fhir: ["subject"], const: { id: "patient", resourceType: "Patient" } },
  { fhir: ["resourceType"], const: "Procedure" },
  { cda: ["_id"], fhir: ["id"] },
  { cda: ["code"], fhir: ["code"] },
  { cda: ["id"], fhir: ["identifier"] },
  { cda: ["effectiveTime", 0], fhir: ["performed"] },
  { cda: ["#AuthorParticipation", 0], fhir: ["recorder"], rules: practitionerRoleInHeader },
  {
    cda: ["statusCode"],
    fhir: ["status"],
    translate: {
      map: {
        aborted: { "fhir/value": "stopped" },
        active: { "fhir/value": "in-progress" },
        cancelled: { "fhir/value": "stopped" },
        completed: { "fhir/value": "completed" },
      },
      default: { "fhir/value": "unknown" },
      merge: { "fhir/type": "const" },
    },
  },
  { cda: ["participant.ProductInstance", 0], fhir: ["focalDevice", 0, "manipulated"], rules: deviceInProcedures },
  { cda: ["participant.ProductInstance", "*", "playingDevice", "code"], fhir: ["focalDevice", "*", "action"] },
  { fhir: ["subject"], const: { id: "patient", resourceType: "Patient" } },
  { fhir: ["resourceType"], const: "Procedure" },
];

const procedureInProcedures: readonly Rule[] = [
  { cda: ["_id"], fhir: ["id"] },
  { cda: ["code"], fhir: ["code"] },
  { cda: ["id"], fhir: ["identifier"] },
  { cda: ["effectiveTime", 0], fhir: ["performed"] },
  { cda: ["#AuthorParticipation", 0], fhir: ["recorder"], rules: practitionerRoleInHeader },
  {
    cda: ["statusCode"],
    fhir: ["status"],
    translate: {
      map: {
        aborted: { "fhir/value": "stopped" },
        active: { "fhir/value": "in-progress" },
        cancelled: { "fhir/value": "stopped" },
        completed: { "fhir/value": "completed" },
      },
      default: { "fhir/value": "unknown" },
      merge: { "fhir/type": "const" },
    },
  },
  { id: "target-site", cda: ["targetSiteCode"], fhir: ["bodySite"] },
  { cda: ["participant.ProductInstance", 0], fhir: ["focalDevice", 0, "manipulated"], rules: deviceInProcedures },
  { cda: ["participant.ProductInstance", "*", "playingDevice", "code"], fhir: ["focalDevice", "*", "action"] },
  { fhir: ["subject"], const: { id: "patient", resourceType: "Patient" } },
  { fhir: ["resourceType"], const: "Procedure" },
];

const proceduresSectionentriesrequiredV: readonly Rule[] = [
  { cda: ["entry.ProcedureActivityActV2", "*"], fhir: ["entry", { "ext/rim-class": [{ value: { code: "act" } }] }], rules: procedure },
  {
    cda: ["entry.ProcedureActivityProcedureV2", "*"],
    fhir: ["entry", { "ext/rim-class": [{ value: { code: "procedure" } }] }],
    rules: procedureInProcedures,
  },
  {
    cda: ["entry.ProcedureActivityObservationV2", "*"],
    fhir: ["entry", { "ext/rim-class": [{ value: { code: "observation" } }] }],
    rules: procedureInProcedures,
  },
];

const immunization: readonly Rule[] = [
  { cda: ["_id"], fhir: ["id"] },
  {
    cda: ["consumable", "#ImmunizationMedicationInformationV2", "manufacturedMaterial", "code"],
    fhir: ["vaccineCode"],
    default: { coding: [{ system: "http://terminology.hl7.org/CodeSystem/v3-NullFlavor", code: "UNK", display: "Unknown" }], "fhir/type": "const" },
  },
  { cda: ["performer", "*", "assignedEntity"], fhir: ["performer", "*", "actor"], rules: practitionerRole },
  { cda: ["#AuthorParticipation", 0], fhir: ["ext/author", 0, "value", "Reference"], rules: practitionerRoleInHeader },
  { cda: ["#AuthorParticipation", 0, "time"], fhir: ["recorded"] },
  { cda: ["consumable", "#ImmunizationMedicationInformationV2", "manufacturedMaterial", "lotNumberText"], fhir: ["lotNumber"] },
  { cda: ["effectiveTime", 0], fhir: ["occurrence"], default: { "fhir/type": "const", "fhir/value": { string: "unknown" } } },
  { cda: ["entryRelationship.ImmunizationRefusalReason", 0, "code"], fhir: ["statusReason"] },
  { fhir: ["meta"], const: { profile: ["http://hl7.org/fhir/us/core/StructureDefinition/us-core-immunization"] } },
  { fhir: ["resourceType"], const: "Immunization" },
  {
    cda: ["entryRelationship.ImmunizationRefusalReason", 0, "code"],
    fhir: ["status"],
    translate: {
      map: { "2.16.840.1.113883.5.8/PATOBJ": { "fhir/value": "not-done" } },
      default: { "fhir/value": "completed" },
      merge: { "fhir/type": "const" },
    },
  },
  { fhir: ["patient"], const: { resourceType: "Patient", id: "patient" } },
  { fhir: ["primarySource"], const: "false" },
];

const immunizationsSectionentriesrequire: readonly Rule[] = [
  { cda: ["entry.ImmunizationActivityV3", "*"], fhir: ["entry", "*"], rules: immunization },
];

const observationInResults: readonly Rule[] = [
  {
    cda: ["-negationInd"],
    fhir: ["dataAbsentReason"],
    cdaValue: "true",
    fhirValue: {
      coding: [
        {
          system: "http://terminology.hl7.org/CodeSystem/data-absent-reason",
          code: "unknown",
          display: "The value is expected to exist but is not known.",
        },
      ],
      "fhir/type": "const",
    },
  },
  { cda: ["_id"], fhir: ["id"] },
  { cda: ["text", 0], fhir: ["note", 0] },
  { cda: ["targetSiteCode", 0], fhir: ["bodySite"] },
  { cda: ["methodCode", 0], fhir: ["method"] },
  { cda: ["-negationInd"], fhir: ["_deleted"] },
  { cda: ["referenceRange", "*"], fhir: ["referenceRange", "*"] },
  { cda: ["#AuthorParticipation", 0, "assignedAuthor"], fhir: ["performer", 0], rules: practitionerRole },
  { cda: ["#AuthorParticipation", 0, "time"], fhir: ["issued"] },
  { cda: ["#AuthorParticipation", 0, "time"], fhir: ["performer", 0, "period"] },
  { cda: ["interpretationCode", "*"], fhir: ["interpretation", "*"] },
  { fhir: ["status"], const: { "fhir/type": "const", "fhir/value": "final" } },
  { fhir: ["subject"], const: { id: "patient", resourceType: "Patient" } },
  { cda: ["specimen"], fhir: ["specimen"], rules: specimen },
  { fhir: ["resourceType"], const: "Observation" },
  {
    id: "code",
    cda: ["code"],
    fhir: ["code"],
    default: {
      coding: [{ system: "http://terminology.hl7.org/CodeSystem/v3-NullFlavor", code: "UNK", display: "Unknown" }],
      text: "Unknown",
      "fhir/type": "const",
    },
  },
  {
    id: "category",
    fhir: ["category", 0],
    const: {
      coding: [{ system: "http://terminology.hl7.org/CodeSystem/observation-category", code: "laboratory", display: "Laboratory" }],
      text: "Laboratory",
      "fhir/type": "const",
    },
  },
  {
    cda: ["-negationInd"],
    fhir: ["dataAbsentReason"],
    cdaValue: "true",
    fhirValue: {
      coding: [
        {
          system: "http://terminology.hl7.org/CodeSystem/data-absent-reason",
          code: "unknown",
          display: "The value is expected to exist but is not known.",
        },
      ],
      "fhir/type": "const",
    },
  },
  { cda: ["_id"], fhir: ["id"] },
  { id: "value", cda: ["value"], fhir: ["value"] },
  { cda: ["text", 0], fhir: ["note", 0] },
  { id: "effective", cda: ["effectiveTime", 0], fhir: ["effective"] },
  { cda: ["targetSiteCode", 0], fhir: ["bodySite"] },
  { cda: ["methodCode", 0], fhir: ["method"] },
  { cda: ["-negationInd"], fhir: ["_deleted"] },
  { cda: ["referenceRange", "*"], fhir: ["referenceRange", "*"] },
  { cda: ["#AuthorParticipation", 0, "assignedAuthor"], fhir: ["performer", 0], rules: practitionerRole },
  { cda: ["#AuthorParticipation", 0, "time"], fhir: ["issued"] },
  { cda: ["#AuthorParticipation", 0, "time"], fhir: ["performer", 0, "period"] },
  { cda: ["interpretationCode", "*"], fhir: ["interpretation", "*"] },
  { fhir: ["status"], const: { "fhir/type": "const", "fhir/value": "final" } },
  { fhir: ["subject"], const: { id: "patient", resourceType: "Patient" } },
  { cda: ["specimen"], fhir: ["specimen"], rules: specimen },
  { fhir: ["resourceType"], const: "Observation" },
];

const observationInResults2: readonly Rule[] = [
  { cda: ["_id"], fhir: ["id"] },
  { cda: ["component", "*", "#ResultObservationV3"], fhir: ["hasMember", "*"], rules: observationInResults },
  {
    id: "organizer-code",
    cda: ["code"],
    fhir: ["code"],
    default: {
      coding: [{ system: "http://terminology.hl7.org/CodeSystem/v3-NullFlavor", code: "UNK", display: "Unknown" }],
      text: "Unknown",
      "fhir/type": "const",
    },
  },
  { fhir: ["status"], const: { "fhir/type": "const", "fhir/value": "final" } },
  { fhir: ["resourceType"], const: "Observation" },
  {
    fhir: ["category", 0],
    const: {
      coding: [{ code: "laboratory", display: "Laboratory", system: "http://terminology.hl7.org/CodeSystem/observation-category" }],
      "cda/type": "const",
    },
  },
  { cda: ["#AuthorParticipation", 0], fhir: ["performer", 0], rules: practitionerRoleInHeader },
  { fhir: ["subject"], const: { id: "patient", resourceType: "Patient" } },
  { cda: ["effectiveTime", 0], fhir: ["effective"] },
  { cda: ["specimen"], fhir: ["specimen"], rules: specimen },
];

const resultsSectionentriesrequiredV3: readonly Rule[] = [
  { cda: ["entry.ResultOrganizerV3", "*"], fhir: ["entry", { resourceType: "Observation", hasMember: [] }], rules: observationInResults2 },
];

const medicationStatement: readonly Rule[] = [
  {
    cda: ["consumable", "#MedicationInformationV2", "manufacturedMaterial", "code"],
    fhir: ["medication"],
    default: { CodeableConcept: { coding: [{ system: "http://snomed.info/sct", code: "373067005", display: "Unknown" }] }, "fhir/type": "const" },
  },
  { cda: ["_id"], fhir: ["id"] },
  {
    cda: ["statusCode"],
    fhir: ["status"],
    translate: {
      map: {
        active: { "fhir/value": "active" },
        completed: { "fhir/value": "completed" },
        aborted: { "fhir/value": "stopped" },
        nullified: { "fhir/value": "stopped" },
        suspended: { "fhir/value": "on-hold" },
      },
      default: { "fhir/value": "unknown" },
      merge: { "fhir/type": "const" },
    },
  },
  { cda: ["effectiveTiming", { "-operator": "A" }, 0], fhir: ["dosage", 0, "timing"] },
  { cda: ["routeCode"], fhir: ["dosage", 0, "route"] },
  { cda: ["text", 0], fhir: ["dosage", 0, "text"] },
  { cda: ["doseQuantity"], fhir: ["dosage", 0, "doseAndRate", 0, "dose"] },
  { cda: ["effectiveTime", { "-xsi:type": "IVL_TS" }, 0], fhir: ["effective"] },
  { cda: ["#AuthorParticipation", 0], fhir: ["informationSource"], rules: practitionerRoleInHeader },
  {
    cda: ["precondition", 0, "#PreconditionforSubstanceAdministrati", "value"],
    fhir: ["dosage", 0, "asNeeded"],
    default: { "fhir/value": null, "fhir/type": "const" },
  },
  { cda: ["entryRelationship.IndicationV2", "*"], fhir: ["reasonReference", "*"], rules: observationInEncounters },
  { fhir: ["resourceType"], const: "MedicationStatement" },
  { fhir: ["subject"], const: { resourceType: "Patient", id: "patient" } },
];

const medicationsSectionentriesrequired: readonly Rule[] = [
  { cda: ["entry.MedicationActivityV2"], fhir: ["entry", { resourceType: "MedicationStatement" }], rules: medicationStatement },
];

const goal: readonly Rule[] = [
  { cda: ["_id"], fhir: ["id"] },
  { cda: ["effectiveTime", 0, "low"], fhir: ["start"] },
  { cda: ["value"], fhir: ["target", 0, "detail"] },
  { cda: ["code"], fhir: ["target", 0, "measure"] },
  { cda: ["effectiveTime", 0], fhir: ["target", 0, "due"] },
  { cda: ["-negationInd"], fhir: ["_deleted"] },
  {
    cda: ["entryRelationship.PriorityPreference", 0, "value"],
    fhir: ["priority"],
    translate: {
      map: {
        "2.16.840.1.113883.6.96/394848005": {
          coding: [
            {
              code: "medium-priority",
              display: "Medium Priority",
              system: "http://terminology.hl7.org/CodeSystem/goal-priority",
            },
          ],
        },
        "2.16.840.1.113883.11.20.9.60/394848005": {
          coding: [
            {
              code: "medium-priority",
              display: "Medium Priority",
              system: "http://terminology.hl7.org/CodeSystem/goal-priority",
            },
          ],
        },
        "2.16.840.1.113883.6.96/394849002": {
          coding: [
            {
              code: "high-priority",
              display: "High Priority",
              system: "http://terminology.hl7.org/CodeSystem/goal-priority",
            },
          ],
        },
        "2.16.840.1.113883.11.20.9.60/394849002": {
          coding: [
            {
              code: "high-priority",
              display: "High Priority",
              system: "http://terminology.hl7.org/CodeSystem/goal-priority",
            },
          ],
        },
        "2.16.840.1.113883.6.96/441808003": {
          coding: [
            {
              code: "low-priority",
              display: "Low Priority",
              system: "http://terminology.hl7.org/CodeSystem/goal-priority",
            },
          ],
        },
        "2.16.840.1.113883.11.20.9.60/441808003": {
          coding: [
            {
              code: "low-priority",
              display: "Low Priority",
              system: "http://terminology.hl7.org/CodeSystem/goal-priority",
            },
          ],
        },
      },
      default: { "fhir/value": null },
      merge: { "fhir/type": "const" },
    },
  },
  { cda: ["#AuthorParticipation", 0], fhir: ["expressedBy"], rules: practitionerRoleInHeader },
  { fhir: ["resourceType"], const: "Goal" },
  { fhir: ["lifecycleStatus"], const: { "fhir/value": "active", "fhir/type": "const" } },
  {
    fhir: ["description"],
    const: {
      "fhir/type": "const",
      "fhir/value": {
        coding: [{ code: "404684003", display: "http://snomed.info/sct", system: "http://terminology.hl7.org/CodeSystem/goal-priority" }],
      },
    },
  },
  { fhir: ["subject"], const: { resourceType: "Patient", id: "patient" } },
];

const goalsSection: readonly Rule[] = [
  { cda: ["entry.GoalObservationU", "*"], fhir: ["entry", "*"], rules: goal },
];

const preoperativeDiagnosisSectionV3: readonly Rule[] = [
  { cda: ["entry.PreoperativeDiagnosisV3", "*", "entryRelationship.ProblemObservationV3", 0], fhir: ["entry", "*"], rules: condition },
  { cda: ["entry.PreoperativeDiagnosisV3", "*", "_id"], fhir: ["entry", "*", "id"] },
  {
    cda: ["entry.PreoperativeDiagnosisV3", "*", "statusCode"],
    fhir: ["entry", "*", "clinicalStatus"],
    translate: {
      map: {
        aborted: { coding: [{ code: "inactive", system: "http://terminology.hl7.org/CodeSystem/condition-clinical" }], "fhir/type": "const" },
        active: { coding: [{ code: "active", system: "http://terminology.hl7.org/CodeSystem/condition-clinical" }], "fhir/type": "const" },
        completed: {
          coding: [{ code: "resolved", system: "http://terminology.hl7.org/CodeSystem/condition-clinical" }],
          "fhir/type": "const",
        },
        suspended: {
          coding: [{ code: "inactive", system: "http://terminology.hl7.org/CodeSystem/condition-clinical" }],
          "fhir/type": "const",
        },
      },
      default: null,
    },
  },
  { cda: ["entry.PreoperativeDiagnosisV3", "*", "effectiveTime", 0, "low"], fhir: ["entry", "*", "onset"] },
  { cda: ["entry.PreoperativeDiagnosisV3", "*", "effectiveTime", 0, "high"], fhir: ["entry", "*", "abatement"] },
  { fhir: ["entry", "*", "meta"], const: { profile: ["http://hl7.org/fhir/us/core/StructureDefinition/us-core-condition-problems-health-concerns"] } },
  {
    fhir: ["entry", "*", "category"],
    const: [
      {
        coding: [{ system: "http://terminology.hl7.org/CodeSystem/condition-category", code: "problem-list-item", display: "Problem List Item" }],
        "cda/type": "const",
      },
    ],
  },
];

const observationInMentalStatus: readonly Rule[] = [
  {
    id: "code",
    cda: ["code"],
    fhir: ["code"],
    default: {
      coding: [{ system: "http://terminology.hl7.org/CodeSystem/v3-NullFlavor", code: "UNK", display: "Unknown" }],
      text: "Unknown",
      "fhir/type": "const",
    },
  },
  {
    id: "category",
    fhir: ["category", 0],
    const: {
      coding: [{ system: "http://terminology.hl7.org/CodeSystem/observation-category", code: "procedure", display: "Procedure" }],
      text: "Procedure",
      "fhir/type": "const",
    },
  },
  {
    cda: ["-negationInd"],
    fhir: ["dataAbsentReason"],
    cdaValue: "true",
    fhirValue: {
      coding: [
        {
          system: "http://terminology.hl7.org/CodeSystem/data-absent-reason",
          code: "unknown",
          display: "The value is expected to exist but is not known.",
        },
      ],
      "fhir/type": "const",
    },
  },
  { cda: ["_id"], fhir: ["id"] },
  { id: "value", cda: ["value"], fhir: ["value"] },
  { cda: ["text", 0], fhir: ["note", 0] },
  { id: "effective", cda: ["effectiveTime", 0], fhir: ["effective"] },
  { cda: ["targetSiteCode", 0], fhir: ["bodySite"] },
  { cda: ["methodCode", 0], fhir: ["method"] },
  { cda: ["-negationInd"], fhir: ["_deleted"] },
  { cda: ["referenceRange", "*"], fhir: ["referenceRange", "*"] },
  { cda: ["#AuthorParticipation", 0, "assignedAuthor"], fhir: ["performer", 0], rules: practitionerRole },
  { cda: ["#AuthorParticipation", 0, "time"], fhir: ["issued"] },
  { cda: ["#AuthorParticipation", 0, "time"], fhir: ["performer", 0, "period"] },
  { cda: ["interpretationCode", "*"], fhir: ["interpretation", "*"] },
  { fhir: ["status"], const: { "fhir/type": "const", "fhir/value": "final" } },
  { fhir: ["subject"], const: { id: "patient", resourceType: "Patient" } },
  { cda: ["specimen"], fhir: ["specimen"], rules: specimen },
  { fhir: ["resourceType"], const: "Observation" },
];

const observationInMentalStatus2: readonly Rule[] = [
  {
    cda: ["-negationInd"],
    fhir: ["dataAbsentReason"],
    cdaValue: "true",
    fhirValue: {
      coding: [
        {
          system: "http://terminology.hl7.org/CodeSystem/data-absent-reason",
          code: "unknown",
          display: "The value is expected to exist but is not known.",
        },
      ],
      "fhir/type": "const",
    },
  },
  { cda: ["_id"], fhir: ["id"] },
  { cda: ["text", 0], fhir: ["note", 0] },
  { cda: ["targetSiteCode", 0], fhir: ["bodySite"] },
  { cda: ["methodCode", 0], fhir: ["method"] },
  { cda: ["-negationInd"], fhir: ["_deleted"] },
  { cda: ["referenceRange", "*"], fhir: ["referenceRange", "*"] },
  { cda: ["#AuthorParticipation", 0, "assignedAuthor"], fhir: ["performer", 0], rules: practitionerRole },
  { cda: ["#AuthorParticipation", 0, "time"], fhir: ["issued"] },
  { cda: ["#AuthorParticipation", 0, "time"], fhir: ["performer", 0, "period"] },
  { cda: ["interpretationCode", "*"], fhir: ["interpretation", "*"] },
  { fhir: ["status"], const: { "fhir/type": "const", "fhir/value": "final" } },
  { fhir: ["subject"], const: { id: "patient", resourceType: "Patient" } },
  { cda: ["specimen"], fhir: ["specimen"], rules: specimen },
  { fhir: ["resourceType"], const: "Observation" },
  {
    id: "code",
    cda: ["code"],
    fhir: ["code"],
    default: {
      coding: [{ system: "http://terminology.hl7.org/CodeSystem/v3-NullFlavor", code: "UNK", display: "Unknown" }],
      text: "Unknown",
      "fhir/type": "const",
    },
  },
  {
    id: "category",
    fhir: ["category", 0],
    const: {
      coding: [{ system: "http://terminology.hl7.org/CodeSystem/observation-category", code: "survey", display: "Survey" }],
      text: "Survey",
      "fhir/type": "const",
    },
  },
  {
    cda: ["-negationInd"],
    fhir: ["dataAbsentReason"],
    cdaValue: "true",
    fhirValue: {
      coding: [
        {
          system: "http://terminology.hl7.org/CodeSystem/data-absent-reason",
          code: "unknown",
          display: "The value is expected to exist but is not known.",
        },
      ],
      "fhir/type": "const",
    },
  },
  { cda: ["_id"], fhir: ["id"] },
  { id: "value", cda: ["value"], fhir: ["value"] },
  { cda: ["text", 0], fhir: ["note", 0] },
  { id: "effective", cda: ["effectiveTime", 0], fhir: ["effective"] },
  { cda: ["targetSiteCode", 0], fhir: ["bodySite"] },
  { cda: ["methodCode", 0], fhir: ["method"] },
  { cda: ["-negationInd"], fhir: ["_deleted"] },
  { cda: ["referenceRange", "*"], fhir: ["referenceRange", "*"] },
  { cda: ["#AuthorParticipation", 0, "assignedAuthor"], fhir: ["performer", 0], rules: practitionerRole },
  { cda: ["#AuthorParticipation", 0, "time"], fhir: ["issued"] },
  { cda: ["#AuthorParticipation", 0, "time"], fhir: ["performer", 0, "period"] },
  { cda: ["interpretationCode", "*"], fhir: ["interpretation", "*"] },
  { fhir: ["status"], const: { "fhir/type": "const", "fhir/value": "final" } },
  { fhir: ["subject"], const: { id: "patient", resourceType: "Patient" } },
  { cda: ["specimen"], fhir: ["specimen"], rules: specimen },
  { fhir: ["resourceType"], const: "Observation" },
  {
    id: "ass-scale-supporting-obs",
    cda: ["entryRelationship.AssessmentScaleSupportingObservati", "*"],
    fhir: ["hasMember", "*"],
    rules: observationInMentalStatus,
  },
];

const observationInMentalStatus3: readonly Rule[] = [
  {
    cda: ["-negationInd"],
    fhir: ["dataAbsentReason"],
    cdaValue: "true",
    fhirValue: {
      coding: [
        {
          system: "http://terminology.hl7.org/CodeSystem/data-absent-reason",
          code: "unknown",
          display: "The value is expected to exist but is not known.",
        },
      ],
      "fhir/type": "const",
    },
  },
  { cda: ["_id"], fhir: ["id"] },
  { cda: ["text", 0], fhir: ["note", 0] },
  { cda: ["targetSiteCode", 0], fhir: ["bodySite"] },
  { cda: ["methodCode", 0], fhir: ["method"] },
  { cda: ["-negationInd"], fhir: ["_deleted"] },
  { cda: ["referenceRange", "*"], fhir: ["referenceRange", "*"] },
  { cda: ["#AuthorParticipation", 0, "assignedAuthor"], fhir: ["performer", 0], rules: practitionerRole },
  { cda: ["#AuthorParticipation", 0, "time"], fhir: ["issued"] },
  { cda: ["#AuthorParticipation", 0, "time"], fhir: ["performer", 0, "period"] },
  { cda: ["interpretationCode", "*"], fhir: ["interpretation", "*"] },
  { fhir: ["status"], const: { "fhir/type": "const", "fhir/value": "final" } },
  { fhir: ["subject"], const: { id: "patient", resourceType: "Patient" } },
  { cda: ["specimen"], fhir: ["specimen"], rules: specimen },
  { fhir: ["resourceType"], const: "Observation" },
  {
    id: "code",
    cda: ["code"],
    fhir: ["code"],
    default: {
      coding: [{ system: "http://terminology.hl7.org/CodeSystem/v3-NullFlavor", code: "UNK", display: "Unknown" }],
      text: "Unknown",
      "fhir/type": "const",
    },
  },
  {
    id: "category",
    fhir: ["category", 0],
    const: {
      coding: [{ system: "http://terminology.hl7.org/CodeSystem/observation-category", code: "procedure", display: "Procedure" }],
      text: "Procedure",
      "fhir/type": "const",
    },
  },
  {
    cda: ["-negationInd"],
    fhir: ["dataAbsentReason"],
    cdaValue: "true",
    fhirValue: {
      coding: [
        {
          system: "http://terminology.hl7.org/CodeSystem/data-absent-reason",
          code: "unknown",
          display: "The value is expected to exist but is not known.",
        },
      ],
      "fhir/type": "const",
    },
  },
  { cda: ["_id"], fhir: ["id"] },
  { id: "value", cda: ["value"], fhir: ["value"] },
  { cda: ["text", 0], fhir: ["note", 0] },
  { id: "effective", cda: ["effectiveTime", 0], fhir: ["effective"] },
  { cda: ["targetSiteCode", 0], fhir: ["bodySite"] },
  { cda: ["methodCode", 0], fhir: ["method"] },
  { cda: ["-negationInd"], fhir: ["_deleted"] },
  { cda: ["referenceRange", "*"], fhir: ["referenceRange", "*"] },
  { cda: ["#AuthorParticipation", 0, "assignedAuthor"], fhir: ["performer", 0], rules: practitionerRole },
  { cda: ["#AuthorParticipation", 0, "time"], fhir: ["issued"] },
  { cda: ["#AuthorParticipation", 0, "time"], fhir: ["performer", 0, "period"] },
  { cda: ["interpretationCode", "*"], fhir: ["interpretation", "*"] },
  { fhir: ["status"], const: { "fhir/type": "const", "fhir/value": "final" } },
  { fhir: ["subject"], const: { id: "patient", resourceType: "Patient" } },
  { cda: ["specimen"], fhir: ["specimen"], rules: specimen },
  { fhir: ["resourceType"], const: "Observation" },
  { id: "assessment-scale", cda: ["entryRelationship.AssessmentScaleObservation", "*"], fhir: ["hasMember", "*"], rules: observationInMentalStatus2 },
];

const observationInMentalStatus4: readonly Rule[] = [
  { cda: ["_id"], fhir: ["id"] },
  { cda: ["component.MentalStatusObservationV3", "*"], fhir: ["hasMember", "*"], rules: observationInMentalStatus3 },
  {
    cda: ["code"],
    fhir: ["code"],
    default: {
      coding: [{ system: "http://terminology.hl7.org/CodeSystem/v3-NullFlavor", code: "UNK", display: "Unknown" }],
      text: "Unknown",
      "fhir/type": "const",
    },
  },
  { fhir: ["value"], const: { "fhir/type": "const", "fhir/value": null } },
  { fhir: ["status"], const: { "fhir/type": "const", "fhir/value": "final" } },
  {
    fhir: ["category", 0],
    const: {
      coding: [{ system: "http://hl7.org/fhir/us/core/CodeSystem/us-core-category", code: "exam", display: "Exam" }],
      text: "Exam",
      "fhir/type": "const",
    },
  },
  { fhir: ["resourceType"], const: "Observation" },
  { fhir: ["subject"], const: { id: "patient", resourceType: "Patient" } },
];

const mentalStatusSectionV2: readonly Rule[] = [
  {
    cda: ["entry.AssessmentScaleObservation", "*"],
    fhir: [
      "entry",
      {
        resourceType: "Observation",
        category: [{ coding: [{ system: "http://terminology.hl7.org/CodeSystem/observation-category", code: "survey" }] }],
      },
    ],
    rules: observationInMentalStatus2,
  },
  {
    cda: ["entry.MentalStatusObservationV3", "*"],
    fhir: ["entry", { resourceType: "Observation", code: { coding: [{ code: "75275-8", system: "http://loinc.org" }] } }],
    rules: observationInMentalStatus3,
  },
  {
    cda: ["entry.MentalStatusOrganizerV3", "*"],
    fhir: ["entry", { resourceType: "Observation", code: { coding: [{ system: "http://hl7.org/fhir/sid/icf" }] }, hasMember: [] }],
    rules: observationInMentalStatus4,
  },
];

const observationInHealthConcerns: readonly Rule[] = [
  {
    cda: ["-negationInd"],
    fhir: ["dataAbsentReason"],
    cdaValue: "true",
    fhirValue: {
      coding: [
        {
          system: "http://terminology.hl7.org/CodeSystem/data-absent-reason",
          code: "unknown",
          display: "The value is expected to exist but is not known.",
        },
      ],
      "fhir/type": "const",
    },
  },
  { cda: ["_id"], fhir: ["id"] },
  { cda: ["text", 0], fhir: ["note", 0] },
  { cda: ["targetSiteCode", 0], fhir: ["bodySite"] },
  { cda: ["methodCode", 0], fhir: ["method"] },
  { cda: ["-negationInd"], fhir: ["_deleted"] },
  { cda: ["referenceRange", "*"], fhir: ["referenceRange", "*"] },
  { cda: ["#AuthorParticipation", 0, "assignedAuthor"], fhir: ["performer", 0], rules: practitionerRole },
  { cda: ["#AuthorParticipation", 0, "time"], fhir: ["issued"] },
  { cda: ["#AuthorParticipation", 0, "time"], fhir: ["performer", 0, "period"] },
  { cda: ["interpretationCode", "*"], fhir: ["interpretation", "*"] },
  { fhir: ["status"], const: { "fhir/type": "const", "fhir/value": "final" } },
  { fhir: ["subject"], const: { id: "patient", resourceType: "Patient" } },
  { cda: ["specimen"], fhir: ["specimen"], rules: specimen },
  { fhir: ["resourceType"], const: "Observation" },
  {
    id: "code",
    cda: ["code"],
    fhir: ["code"],
    default: {
      coding: [{ system: "http://terminology.hl7.org/CodeSystem/v3-NullFlavor", code: "UNK", display: "Unknown" }],
      text: "Unknown",
      "fhir/type": "const",
    },
  },
  {
    id: "category",
    fhir: ["category", 0],
    const: {
      coding: [{ system: "http://terminology.hl7.org/CodeSystem/observation-category", code: "procedure", display: "Procedure" }],
      text: "Procedure",
      "fhir/type": "const",
    },
  },
  { id: "value", cda: ["value"], fhir: ["value"] },
  { id: "effective", cda: ["effectiveTime", 0], fhir: ["effective"] },
];

const list: readonly Rule[] = [
  { fhir: ["resourceType"], const: "List" },
  { cda: ["_id"], fhir: ["id"] },
  { fhir: ["status"], const: { "fhir/type": "const", "fhir/value": "current" } },
  { fhir: ["mode"], const: { "fhir/type": "const", "fhir/value": "snapshot" } },
  { fhir: ["subject"], const: { "fhir/type": "const", "fhir/value": { id: "patient", resourceType: "Patient" } } },
  {
    cda: ["entryRelationship.ProblemObservationV3", "*"],
    fhir: ["entry", { flag: { "fhir/type": "const", coding: [{ code: "ProblemObservationV3" }] } }, "item"],
    rules: condition,
  },
  {
    cda: ["entryRelationship.ResultObservationV3", "*"],
    fhir: ["entry", { flag: { "fhir/type": "const", coding: [{ code: "ResultObservationV3" }] } }, "item"],
    rules: observationInMentalStatus,
  },
  {
    cda: ["entryRelationship.ResultObservationV3", "*"],
    fhir: ["entry", { flag: { "fhir/type": "const", coding: [{ code: "ResultObservationV3" }] } }, "item"],
    rules: observationInMentalStatus,
  },
  {
    cda: ["entryRelationship.VitalSignObservationV2", "*"],
    fhir: ["entry", { flag: { "fhir/type": "const", coding: [{ code: "VitalSignObservationV2" }] } }, "item"],
    rules: observationInMentalStatus,
  },
  {
    cda: ["entryRelationship.MentalStatusObservationV3", "*"],
    fhir: ["entry", { flag: { "fhir/type": "const", coding: [{ code: "MentalStatusObservationV3" }] } }, "item"],
    rules: observationInMentalStatus,
  },
  {
    cda: ["entryRelationship.FunctionalStatusObservationV2", "*"],
    fhir: ["entry", { flag: { "fhir/type": "const", coding: [{ code: "FunctionalStatusObservationV2" }] } }, "item"],
    rules: observationInMentalStatus,
  },
  {
    cda: ["entryRelationship.TobaccoUseV2", "*"],
    fhir: ["entry", { flag: { "fhir/type": "const", coding: [{ code: "TobaccoUseV2" }] } }, "item"],
    rules: observationInMentalStatus,
  },
  {
    cda: ["entryRelationship.PriorityPreference", "*"],
    fhir: ["entry", { flag: { "fhir/type": "const", coding: [{ code: "PriorityPreference" }] } }, "item"],
    rules: observationInHealthConcerns,
  },
  {
    cda: ["entryRelationship.AllergyIntoleranceObservationV2", "*"],
    fhir: ["entry", { flag: { "fhir/type": "const", coding: [{ code: "AllergyIntoleranceObservationV2" }] } }, "item"],
    rules: allergyIntolerance,
  },
  {
    cda: ["entryRelationship.SmokingStatusMeaningfulUseV2", "*"],
    fhir: ["entry", { flag: { "fhir/type": "const", coding: [{ code: "SmokingStatusMeaningfulUseV2" }] } }, "item"],
    rules: observationInMentalStatus,
  },
];

const healthConcernsSectionV2: readonly Rule[] = [
  { cda: ["entry.HealthConcernActV2", "*"], fhir: ["entry", { resourceType: "List", code: { coding: [{ code: "75310-3" }] } }], rules: list },
  { cda: ["entry.RiskConcernActV2", "*"], fhir: ["entry", { resourceType: "List", code: { coding: [{ code: "51898-5" }] } }], rules: list },
  {
    fhir: ["entry", { resourceType: "List", code: { coding: [{ code: "75310-3" }] } }, "code", "coding", 0, "display"],
    const: "Health Concerns Document",
  },
  {
    fhir: ["entry", { resourceType: "List", code: { coding: [{ code: "51898-5" }] } }, "code", "coding", 0, "display"],
    const: "Risk Concerns Document",
  },
  { fhir: ["entry", { resourceType: "List" }, "code", "fhir/type"], const: "const" },
  { fhir: ["entry", { resourceType: "List" }, "code", "coding", 0, "system"], const: "http://loinc.org" },
  {
    cda: ["entry.HealthStatusObservationV2", "*"],
    fhir: ["entry", { resourceType: "Observation", code: { coding: [{ code: "11323-3" }] } }],
    rules: observationInMentalStatus,
  },
];

const dischargeDiagnosisSectionV3: readonly Rule[] = [
  { cda: ["entry.HospitalDischargeDiagnosisV3", "*", "entryRelationship.ProblemObservationV3", 0], fhir: ["entry", "*"], rules: condition },
  { cda: ["entry.HospitalDischargeDiagnosisV3", "*", "_id"], fhir: ["entry", "*", "id"] },
  {
    cda: ["entry.HospitalDischargeDiagnosisV3", "*", "statusCode"],
    fhir: ["entry", "*", "clinicalStatus"],
    translate: {
      map: {
        aborted: { coding: [{ code: "inactive", system: "http://terminology.hl7.org/CodeSystem/condition-clinical" }], "fhir/type": "const" },
        active: { coding: [{ code: "active", system: "http://terminology.hl7.org/CodeSystem/condition-clinical" }], "fhir/type": "const" },
        completed: {
          coding: [{ code: "resolved", system: "http://terminology.hl7.org/CodeSystem/condition-clinical" }],
          "fhir/type": "const",
        },
        suspended: {
          coding: [{ code: "inactive", system: "http://terminology.hl7.org/CodeSystem/condition-clinical" }],
          "fhir/type": "const",
        },
      },
      default: null,
    },
  },
  { cda: ["entry.HospitalDischargeDiagnosisV3", "*", "effectiveTime", 0, "low"], fhir: ["entry", "*", "onset"] },
  { cda: ["entry.HospitalDischargeDiagnosisV3", "*", "effectiveTime", 0, "high"], fhir: ["entry", "*", "abatement"] },
  { fhir: ["entry", "*", "meta"], const: { profile: ["http://hl7.org/fhir/us/core/StructureDefinition/us-core-condition-problems-health-concerns"] } },
  {
    fhir: ["entry", "*", "category"],
    const: [
      {
        coding: [{ system: "http://terminology.hl7.org/CodeSystem/condition-category", code: "problem-list-item", display: "Problem List Item" }],
        "cda/type": "const",
      },
    ],
  },
];

const carePlan: readonly Rule[] = [
  { cda: ["_id"], fhir: ["id", 0] },
  { fhir: ["status"], const: "active" },
  { fhir: ["intent"], const: "plan" },
  { cda: ["text", 0], fhir: ["description"] },
  { cda: ["effectiveTime"], fhir: ["period"] },
  { cda: ["entryRelationship.GoalObservationU", "*"], fhir: ["goal", "*"], rules: goal },
  { cda: ["author", 0], fhir: ["author"], rules: practitionerRoleInHeader },
  { fhir: ["subject"], const: { resourceType: "Patient", id: "patient" } },
  { fhir: ["resourceType"], const: "CarePlan" },
];

const planofTreatmentSectionV2: readonly Rule[] = [
  { cda: ["entry.PlannedObservationV2", "*"], fhir: ["entry", { resourceType: "Observation" }], rules: observationInMentalStatus },
  { fhir: ["entry", { resourceType: "Observation" }, "status"], const: { "fhir/type": "const", "fhir/value": "registered" } },
  { cda: ["entry.PlannedProcedureV2", "*"], fhir: ["entry", { resourceType: "Procedure" }], rules: procedureInProcedures },
  { fhir: ["entry", { resourceType: "Procedure" }, "subject"], const: { id: "patient", resourceType: "Patient" } },
  { cda: ["entry.PlannedEncounterV2", "*"], fhir: ["entry", { resourceType: "Encounter" }], rules: encounter },
  { cda: ["entry.PlannedMedicationActivityV2", "*"], fhir: ["entry", { resourceType: "MedicationStatement" }], rules: medicationStatement },
  { fhir: ["entry", { resourceType: "Encounter" }, "status"], const: { "fhir/type": "const", "fhir/value": "planned" } },
  { fhir: ["entry", { resourceType: "MedicationStatement" }, "status"], const: { "fhir/type": "const", "fhir/value": "intended" } },
  { cda: ["entry.GoalObservationU", "*"], fhir: ["entry", { resourceType: "Goal" }], rules: goal },
  { fhir: ["entry", { resourceType: "Procedure" }, "subject"], const: { id: "patient", resourceType: "Patient" } },
  { cda: ["entry.CarePlanAct", "*"], fhir: ["entry", { resourceType: "CarePlan" }], rules: carePlan },
];

const admissionDiagnosisSectionV3: readonly Rule[] = [
  { cda: ["entry.HospitalAdmissionDiagnosisV3", "*", "entryRelationship.ProblemObservationV3", 0], fhir: ["entry", "*"], rules: condition },
  { cda: ["entry.HospitalAdmissionDiagnosisV3", "*", "_id"], fhir: ["entry", "*", "id"] },
  {
    cda: ["entry.HospitalAdmissionDiagnosisV3", "*", "statusCode"],
    fhir: ["entry", "*", "clinicalStatus"],
    translate: {
      map: {
        aborted: { coding: [{ code: "inactive", system: "http://terminology.hl7.org/CodeSystem/condition-clinical" }], "fhir/type": "const" },
        active: { coding: [{ code: "active", system: "http://terminology.hl7.org/CodeSystem/condition-clinical" }], "fhir/type": "const" },
        completed: {
          coding: [{ code: "resolved", system: "http://terminology.hl7.org/CodeSystem/condition-clinical" }],
          "fhir/type": "const",
        },
        suspended: {
          coding: [{ code: "inactive", system: "http://terminology.hl7.org/CodeSystem/condition-clinical" }],
          "fhir/type": "const",
        },
      },
      default: null,
    },
  },
  { cda: ["entry.HospitalAdmissionDiagnosisV3", "*", "effectiveTime", 0, "low"], fhir: ["entry", "*", "onset"] },
  { cda: ["entry.HospitalAdmissionDiagnosisV3", "*", "effectiveTime", 0, "high"], fhir: ["entry", "*", "abatement"] },
  { fhir: ["entry", "*", "meta"], const: { profile: ["http://hl7.org/fhir/us/core/StructureDefinition/us-core-condition-problems-health-concerns"] } },
  {
    fhir: ["entry", "*", "category"],
    const: [
      {
        coding: [{ system: "http://terminology.hl7.org/CodeSystem/condition-category", code: "problem-list-item", display: "Problem List Item" }],
        "cda/type": "const",
      },
    ],
  },
];

const observationInFunctionalStatus: readonly Rule[] = [
  { cda: ["_id"], fhir: ["id"] },
  {
    cda: ["component.FunctionalStatusObservationV2", "*"],
    fhir: ["hasMember", { code: { coding: [{ code: "54522-8" }] } }],
    rules: observationInAdvanceDirectives,
  },
  {
    cda: ["code"],
    fhir: ["code"],
    default: {
      coding: [{ system: "http://terminology.hl7.org/CodeSystem/v3-NullFlavor", code: "UNK", display: "Unknown" }],
      text: "Unknown",
      "fhir/type": "const",
    },
  },
  {
    fhir: ["category", 0],
    const: {
      coding: [{ system: "http://hl7.org/fhir/us/core/CodeSystem/us-core-category", code: "functional-status", display: "Functional Status" }],
      text: "Functional Status",
      "fhir/type": "const",
    },
  },
  { fhir: ["status"], const: { "fhir/type": "const", "fhir/value": "final" } },
  { fhir: ["resourceType"], const: "Observation" },
  { fhir: ["subject"], const: { id: "patient", resourceType: "Patient" } },
];

const functionalStatusSectionV2: readonly Rule[] = [
  {
    cda: ["entry.FunctionalStatusOrganizerV2", "*"],
    fhir: ["entry", { resourceType: "Observation", hasMember: [] }],
    rules: observationInFunctionalStatus,
  },
  {
    cda: ["entry.FunctionalStatusObservationV2", "*"],
    fhir: ["entry", { resourceType: "Observation", code: { coding: [{ code: "54522-8" }] } }],
    rules: observationInAdvanceDirectives,
  },
];

const dischargeMedsSectionentriesR: readonly Rule[] = [
  { cda: ["entry.DischargeMedV3", "*", "entryRelationship.MedicationActivityV2", "*"], fhir: ["entry", "**"], rules: medicationStatement },
];

const rows: readonly Rule[] = [
  { cda: [0], fhir: ["condition", "code", "text"] },
  { cda: [1], fhir: ["prediction", 0, "outcome", "text"] },
  { cda: [2], fhir: ["mitigation"] },
];

const riskAssessment: readonly Rule[] = [
  { cda: ["_id"], fhir: ["id"] },
  { cda: ["id"], fhir: ["identifier"] },
  { cda: ["effectiveTime", 0], fhir: ["occurence"] },
  { cda: ["text", 0, "rows"], fhir: [], rules: rows },
  { cda: ["#AuthorParticipation", 0], fhir: ["performer"], rules: practitionerRoleInHeader },
  { fhir: ["subject"], const: { id: "patient", resourceType: "Patient" } },
  {
    cda: ["statusCode", "-code"],
    fhir: ["status"],
    translate: {
      map: {
        new: { "fhir/value": "registered" },
        completed: { "fhir/value": "final" },
        normal: { "fhir/value": "registered" },
        obsolete: { "fhir/value": "registered" },
        held: { "fhir/value": "registered" },
        cancelled: { "fhir/value": "cancelled" },
        aborted: { "fhir/value": "cancelled" },
        active: { "fhir/value": "registered" },
        suspended: { "fhir/value": "registered" },
        nullified: { "fhir/value": "entered-in-error" },
      },
      merge: { "fhir/type": "const" },
    },
    default: { "fhir/value": "final", "fhir/type": "const" },
  },
  { fhir: ["resourceType"], const: "RiskAssessment" },
];

const assessmentSection: readonly Rule[] = [
  { cda: ["entry.NoteActivity", "*"], fhir: ["entry", "*"], rules: riskAssessment },
];

const complicationsSectionV3: readonly Rule[] = [
  { cda: ["entry.ProblemObservationV3", "*"], fhir: ["entry", "*"], rules: condition },
  {
    fhir: ["entry", "*", "category"],
    const: [
      {
        coding: [{ system: "http://terminology.hl7.org/CodeSystem/condition-category", code: "problem-list-item", display: "Problem List Item" }],
        "cda/type": "const",
      },
    ],
  },
];

const postprocedureDiagnosisSectionV3: readonly Rule[] = [
  { cda: ["entry.PostprocedureDiagnosisV3", "*", "entryRelationship.ProblemObservationV3", 0], fhir: ["entry", "*"], rules: condition },
  { cda: ["entry.PostprocedureDiagnosisV3", "*", "_id"], fhir: ["entry", "*", "id"] },
  {
    cda: ["entry.PostprocedureDiagnosisV3", "*", "statusCode"],
    fhir: ["entry", "*", "clinicalStatus"],
    translate: {
      map: {
        aborted: { coding: [{ code: "inactive", system: "http://terminology.hl7.org/CodeSystem/condition-clinical" }], "fhir/type": "const" },
        active: { coding: [{ code: "active", system: "http://terminology.hl7.org/CodeSystem/condition-clinical" }], "fhir/type": "const" },
        completed: {
          coding: [{ code: "resolved", system: "http://terminology.hl7.org/CodeSystem/condition-clinical" }],
          "fhir/type": "const",
        },
        suspended: {
          coding: [{ code: "inactive", system: "http://terminology.hl7.org/CodeSystem/condition-clinical" }],
          "fhir/type": "const",
        },
      },
      default: null,
    },
  },
  { cda: ["entry.PostprocedureDiagnosisV3", "*", "effectiveTime", 0, "low"], fhir: ["entry", "*", "onset"] },
  { cda: ["entry.PostprocedureDiagnosisV3", "*", "effectiveTime", 0, "high"], fhir: ["entry", "*", "abatement"] },
  { fhir: ["entry", "*", "meta"], const: { profile: ["http://hl7.org/fhir/us/core/StructureDefinition/us-core-condition-problems-health-concerns"] } },
  {
    fhir: ["entry", "*", "category"],
    const: [
      {
        coding: [{ system: "http://terminology.hl7.org/CodeSystem/condition-category", code: "problem-list-item", display: "Problem List Item" }],
        "cda/type": "const",
      },
    ],
  },
];

const nutritionSection: readonly Rule[] = [
  { cda: ["entry.NutritionalStatusObservation"], fhir: ["entry"], rules: observationInMentalStatus },
  {
    cda: ["entry.NutritionalStatusObservation", "*", "entryRelationship.NutritionAssessment"],
    fhir: ["entry", "*", "hasMember"],
    rules: observationInMentalStatus,
  },
];

const listInMedicalEquipment: readonly Rule[] = [
  { cda: ["component.ProcedureActivityProcedureV2", "*"], fhir: ["entry", "*", "item"], rules: procedureInProcedures },
  { cda: ["_id"], fhir: ["id"] },
  { cda: ["code"], fhir: ["code"] },
  { fhir: ["status"], const: "current" },
  { fhir: ["mode"], const: "snapshot" },
  { fhir: ["resourceType"], const: "List" },
];

const medicalEquipmentSectionV2: readonly Rule[] = [
  { cda: ["entry.MedicalEquipmentOrganizer", "*"], fhir: ["entry", { resourceType: "List" }], rules: listInMedicalEquipment },
  { cda: ["entry.ProcedureActivityProcedureV2", "*"], fhir: ["entry", { resourceType: "Procedure" }], rules: procedureInProcedures },
  {
    fhir: ["entry", { resourceType: "Procedure" }, "category"],
    const: {
      "fhir/value": { coding: [{ code: "225299006", display: "Equipment-related procedure (procedure)", system: "http://snomed.info/sct" }] },
      "fhir/type": "const",
    },
  },
];

const observationInHistoryofPresentIllness: readonly Rule[] = [
  { cda: ["_id"], fhir: ["id"] },
  { fhir: ["code"], const: { coding: [{ code: "xxx", system: "http://loinc.org", display: "xxx" }], "fhir/type": "const" } },
  { cda: ["code", "translation", 0, "-code"], fhir: ["code", "coding", 0, "code"], default: "99999-9" },
  { cda: ["code", "translation", 0, "-displayName"], fhir: ["code", "coding", 0, "display"], default: "No data available" },
  { cda: ["text", 0], fhir: ["note", 0] },
  { cda: ["effectiveTime", 0], fhir: ["effective"] },
  { cda: ["#AuthorParticipation", 0], fhir: ["performer", 0], rules: practitionerRoleInHeader },
  { fhir: ["status"], const: { "fhir/value": "final", "fhir/type": "const" } },
  { fhir: ["subject"], const: { id: "patient", resourceType: "Patient" } },
  {
    fhir: ["category", 0],
    const: {
      coding: [{ system: "http://hl7.org/fhir/us/core/CodeSystem/us-core-category", code: "procedure", display: "Procedure" }],
      text: "Procedure",
      "fhir/type": "const",
    },
  },
  { fhir: ["resourceType"], const: "Observation" },
];

const historyofPresentIllnessSection: readonly Rule[] = [
  { cda: ["entry.NoteActivity", "*"], fhir: ["entry", "*"], rules: observationInHistoryofPresentIllness },
];

const organizationInPayers: readonly Rule[] = [
  { cda: ["representedOrganization", "name", 0], fhir: ["name"] },
  { cda: ["playingEntity", "name", 0], fhir: ["name"], override: false },
  { fhir: ["active"], const: true },
  { id: "org-address", cda: ["addr"], fhir: ["address"] },
  { cda: ["telecom"], fhir: ["telecom"] },
  { cda: ["code"], fhir: ["ext/rolecode", 0, "value", "CodeableConcept"] },
  { cda: ["_id"], fhir: ["id"] },
  { cda: ["id"], fhir: ["identifier"] },
  { fhir: ["resourceType"], const: "Organization" },
];

const practitionerInPayers: readonly Rule[] = [
  { cda: ["addr"], fhir: ["address"] },
  { cda: ["telecom"], fhir: ["telecom"] },
  { cda: ["code"], fhir: ["qualification", 0, "code"] },
  { cda: ["_id"], fhir: ["id"] },
  { cda: ["id"], fhir: ["identifier"] },
  { fhir: ["resourceType"], const: "Practitioner" },
  { id: "pract-name", cda: ["assignedPerson", "name"], fhir: ["name"] },
];

const coverage: readonly Rule[] = [
  { cda: ["_id"], fhir: ["id"] },
  {
    fhir: ["identifier", 0],
    const: {
      type: { coding: [{ system: "http://terminology.hl7.org/CodeSystem/v2-0203", code: "MB", display: "Member Number" }] },
      system: "http://example.org/fhir/memberidentifier",
      "fhir/type": "const",
    },
  },
  { cda: ["id", 0, "-root"], fhir: ["identifier", 0, "value"] },
  { fhir: ["resourceType"], const: "Coverage" },
  { fhir: ["beneficiary"], const: { id: "patient", resourceType: "Patient" } },
  { fhir: ["status"], const: "active" },
  { cda: ["_attrs", "sequenceNumber"], fhir: ["order"] },
  { cda: ["id", 0, "-root"], fhir: ["class", 0, "value"] },
  {
    fhir: ["class", 0, "type"],
    const: { coding: [{ code: "group", system: "http://terminology.hl7.org/CodeSystem/coverage-class" }], "fhir/type": "const" },
    dependsOn: ["class", 0, "value"],
  },
  { cda: ["#InsuranceCompanyInformation", 0, "assignedEntity"], fhir: ["payor", 0], rules: organizationInPayers },
  { cda: ["#GuarantorInformation", "*", "assignedEntity"], fhir: ["ext/guarantor", "*", "value", "Reference"], rules: practitionerRole },
  { cda: ["#PolicyHolderInformation", 0, "participantRole"], fhir: ["policyHolder"], rules: practitionerInPayers },
  { fhir: ["policyHolder", "resourceType"], const: "RelatedPerson", dependsOn: ["policyHolder"] },
  { fhir: ["policyHolder", "patient"], const: { id: "patient", resourceType: "Patient" }, dependsOn: ["policyHolder"] },
  { cda: ["#CoveredPartyInformation", 0, "participantRole", "_id"], fhir: ["subscriber", "id"] },
  { fhir: ["subscriber", "resourceType"], const: "RelatedPerson" },
  { fhir: ["subscriber", "patient"], const: { id: "patient", resourceType: "Patient" } },
  { cda: ["#CoveredPartyInformation", 0, "participantRole", "addr"], fhir: ["subscriber", "address"] },
  { cda: ["#CoveredPartyInformation", 0, "participantRole", "playingEntity", "name"], fhir: ["subscriber", "name"] },
  { cda: ["#CoveredPartyInformation", 0, "participantRole", "playingEntity", "sdtc:birthTime"], fhir: ["subscriber", "birthDate"] },
  { cda: ["#CoveredPartyInformation", 0, "participantRole", "code"], fhir: ["subscriber", "ext/rolecode", 0, "value", "CodeableConcept"] },
  {
    cda: ["#CoveredPartyInformation", 0, "participantRole", "-classCode"],
    fhir: ["relationship"],
    translate: {
      map: {},
      default: {
        CON: { coding: [{ code: "oth", display: "Other", system: "http://terminology.hl7.org/CodeSystem/subscriber-relationship" }] },
        ECON: { coding: [{ code: "oth", display: "Other", system: "http://terminology.hl7.org/CodeSystem/subscriber-relationship" }] },
        NOK: { coding: [{ code: "oth", display: "Other", system: "http://terminology.hl7.org/CodeSystem/subscriber-relationship" }] },
        COVPTY: { coding: [{ code: "self", display: "Self", system: "http://terminology.hl7.org/CodeSystem/subscriber-relationship" }] },
        default: { coding: [{ code: "oth", display: "Other", system: "http://terminology.hl7.org/CodeSystem/subscriber-relationship" }] },
        merge: { "fhir/type": "const" },
      },
    },
  },
];

const payersSectionV3: readonly Rule[] = [
  { cda: ["entry.CoverageActivityV3", "*", "entryRelationship.PolicyActivityV3", "*"], fhir: ["entry", "**"], rules: coverage },
  { cda: ["entry.CoverageActivityV3", "*", "effectiveTime", 0], fhir: ["entry", { resourceType: "Coverage" }, "period"] },
];

const pastMedicalHistoryV3: readonly Rule[] = [
  { cda: ["entry.ProblemObservationV3", 0], fhir: ["entry", 0], rules: condition },
];

const familyMemberHistory: readonly Rule[] = [
  { cda: ["_id"], fhir: ["id"] },
  { cda: ["id"], fhir: ["identifier"] },
  { cda: ["subject", "relatedSubject", "code"], fhir: ["relationship"] },
  { cda: ["subject", "relatedSubject", "subject", "name", 0], fhir: ["name"] },
  { cda: ["subject", "relatedSubject", "subject", "administrativeGenderCode"], fhir: ["sex"] },
  { cda: ["subject", "relatedSubject", "subject", "birthTime"], fhir: ["born"] },
  { cda: ["component.FamilyHistoryObservationV3", { "-negationInd": null, code: { "-code": "64572001" } }, "value"], fhir: ["condition", "*", "code"] },
  {
    cda: ["component.FamilyHistoryObservationV3", { "-negationInd": null, code: { "-code": "64572001" } }, "effectiveTime", 0],
    fhir: ["condition", "*", "onset"],
  },
  {
    cda: ["component.FamilyHistoryObservationV3", { "-negationInd": null, code: { "-code": "64572001" } }, "text", 0],
    fhir: ["condition", "*", "note", 0],
  },
  { cda: ["component.FamilyHistoryObservationV3", { "-negationInd": null, code: { "-code": "64572001" } }, "_id"], fhir: ["condition", "*", "id"] },
  { fhir: ["patient"], const: { resourceType: "Patient", id: "patient" } },
  { fhir: ["status"], const: { "fhir/type": "const", "fhir/value": "completed" } },
  { fhir: ["resourceType"], const: "FamilyMemberHistory" },
];

const familyHistorySectionV3: readonly Rule[] = [
  { cda: ["entry.FamilyHistoryOrganizerV3"], fhir: ["entry"], rules: familyMemberHistory },
];

const observationInSocialHistory: readonly Rule[] = [
  {
    cda: ["-negationInd"],
    fhir: ["dataAbsentReason"],
    cdaValue: "true",
    fhirValue: {
      coding: [
        {
          system: "http://terminology.hl7.org/CodeSystem/data-absent-reason",
          code: "unknown",
          display: "The value is expected to exist but is not known.",
        },
      ],
      "fhir/type": "const",
    },
  },
  { cda: ["_id"], fhir: ["id"] },
  { cda: ["text", 0], fhir: ["note", 0] },
  { cda: ["targetSiteCode", 0], fhir: ["bodySite"] },
  { cda: ["methodCode", 0], fhir: ["method"] },
  { cda: ["-negationInd"], fhir: ["_deleted"] },
  { cda: ["referenceRange", "*"], fhir: ["referenceRange", "*"] },
  { cda: ["#AuthorParticipation", 0, "assignedAuthor"], fhir: ["performer", 0], rules: practitionerRole },
  { cda: ["#AuthorParticipation", 0, "time"], fhir: ["issued"] },
  { cda: ["#AuthorParticipation", 0, "time"], fhir: ["performer", 0, "period"] },
  { cda: ["interpretationCode", "*"], fhir: ["interpretation", "*"] },
  { fhir: ["status"], const: { "fhir/type": "const", "fhir/value": "final" } },
  { fhir: ["subject"], const: { id: "patient", resourceType: "Patient" } },
  { cda: ["specimen"], fhir: ["specimen"], rules: specimen },
  { fhir: ["resourceType"], const: "Observation" },
  {
    id: "code",
    cda: ["code"],
    fhir: ["code"],
    default: {
      coding: [{ system: "http://terminology.hl7.org/CodeSystem/v3-NullFlavor", code: "UNK", display: "Unknown" }],
      text: "Unknown",
      "fhir/type": "const",
    },
  },
  { id: "value", cda: ["value"], fhir: ["value"] },
  { id: "effective", cda: ["effectiveTime", 0], fhir: ["effective"] },
];

const socialHistorySectionV3: readonly Rule[] = [
  { cda: ["entry.*", "observation?"], fhir: ["entry", "*"], rules: observationInSocialHistory },
  {
    fhir: ["entry", "*", "category", 0],
    const: {
      "fhir/value": {
        coding: [
          {
            code: "social-history",
            display: "Social History",
            system: "http://terminology.hl7.org/CodeSystem/observation-category",
          },
        ],
      },
      "fhir/type": "const",
    },
  },
];

const endpoint: readonly Rule[] = [
  { cda: ["_id"], fhir: ["id"] },
  { cda: ["text", 0, "-content"], fhir: ["address"] },
  {
    fhir: ["connectionType"],
    const: {
      code: "dicom-wado-uri",
      system: "http://terminology.hl7.org/CodeSystem/endpoint-connection-type",
      display: "DICOM WADO-URI",
      "fhir/type": "const",
    },
  },
  { fhir: ["status"], const: "active" },
  {
    fhir: ["payloadType", 0],
    const: {
      coding: [
        {
          code: "urn:ihe:rad:CDA:ImagingReportStructuredHeadings:2013",
          system: "http://terminology.hl7.org/CodeSystem/endpoint-payload-type",
          display: "Radiology XDS-I Structured CDA",
        },
      ],
      "fhir/type": "const",
    },
  },
  { fhir: ["payloadMimeType"], const: ["application/dicom"] },
  { fhir: ["resourceType"], const: "Endpoint" },
];

const instance: readonly Rule[] = [
  { cda: ["_id"], fhir: ["uid"] },
  { cda: ["code"], fhir: ["sopClass"] },
];

const series: readonly Rule[] = [
  { cda: ["_id"], fhir: ["uid"] },
  { cda: ["code", "qualifier", 0, "value"], fhir: ["modality"] },
  { cda: ["entryRelationship.SOPInstanceObservation"], fhir: ["endpoint"], rules: endpoint },
  { cda: ["entryRelationship.SOPInstanceObservation"], fhir: ["instance"], rules: instance },
];

const imagingStudy: readonly Rule[] = [
  { cda: ["_id"], fhir: ["id"] },
  { cda: ["code"], fhir: ["procedureCode", 0] },
  { cda: ["effectiveTime", 0], fhir: ["started"] },
  { cda: ["entryRelationship.SeriesAct"], fhir: ["series"], rules: series },
  { fhir: ["status"], const: "registered" },
  { fhir: ["subject"], const: { id: "patient", resourceType: "Patient" } },
  { fhir: ["resourceType"], const: "ImagingStudy" },
];

const dICOMObjectCatalogSectionDCM121: readonly Rule[] = [
  { cda: ["entry.StudyAct"], fhir: ["entry"], rules: imagingStudy },
];

/** The rules of the document's header: the Composition and what it refers to. */
export const HEADER: readonly Rule[] = header;

/** The rules of a section no entry below names. */
export const DEFAULT_SECTION: readonly Rule[] = defaultSection;

/** The rules of each section, by the name of the section's template. A section with no rules of its own takes the default ones. */
export const SECTIONS: Readonly<Record<string, SectionRules>> = {
  AdvanceDirectivesSectionentriesop: { rules: advanceDirectivesSectionentriesop, entriesRequired: false },
  AllergiesandIntolerancesSectioner: { rules: allergiesandIntolerancesSectioner, entriesRequired: true },
  VitalSignsSectionentriesoptional: { rules: vitalSignsSectionentriesoptional, entriesRequired: false },
  EncountersSectionentriesrequiredV3: { rules: encountersSectionentriesrequiredV3, entriesRequired: true },
  AllergiesandIntolerancesSectioneo: { rules: allergiesandIntolerancesSectioner, entriesRequired: false },
  ProblemSectionentriesoptionalV3: { rules: problemSectionentriesoptionalV3, entriesRequired: false },
  ProblemSectionentriesrequiredV3: { rules: problemSectionentriesoptionalV3, entriesRequired: true },
  EncountersSectionentriesoptionalV3: { rules: encountersSectionentriesrequiredV3, entriesRequired: false },
  ProceduresSectionentriesrequiredV: { rules: proceduresSectionentriesrequiredV, entriesRequired: true },
  ImmunizationsSectionentriesrequire: { rules: immunizationsSectionentriesrequire, entriesRequired: true },
  ResultsSectionentriesrequiredV3: { rules: resultsSectionentriesrequiredV3, entriesRequired: true },
  MedicationsSectionentriesrequired: { rules: medicationsSectionentriesrequired, entriesRequired: true },
  GoalsSection: { rules: goalsSection },
  VitalSignsSectionentriesrequired: { rules: vitalSignsSectionentriesoptional, entriesRequired: true },
  PreoperativeDiagnosisSectionV3: { rules: preoperativeDiagnosisSectionV3 },
  MentalStatusSectionV2: { rules: mentalStatusSectionV2 },
  ImmunizationsSectionentriesoptiona: { rules: immunizationsSectionentriesrequire, entriesRequired: false },
  HealthConcernsSectionV2: { rules: healthConcernsSectionV2 },
  DischargeDiagnosisSectionV3: { rules: dischargeDiagnosisSectionV3 },
  PlanofTreatmentSectionV2: { rules: planofTreatmentSectionV2 },
  ProceduresSectionentriesoptionalV2: { rules: proceduresSectionentriesrequiredV, entriesRequired: false },
  MedicationsSectionentriesoptional: { rules: medicationsSectionentriesrequired, entriesRequired: false },
  AdmissionDiagnosisSectionV3: { rules: admissionDiagnosisSectionV3 },
  AdvanceDirectivesSectentriesre: { rules: advanceDirectivesSectionentriesop, entriesRequired: true },
  FunctionalStatusSectionV2: { rules: functionalStatusSectionV2 },
  DischargeMedsSectionentriesR: { rules: dischargeMedsSectionentriesR, entriesRequired: true },
  HospitalCourseSection: {  },
  AssessmentSection: { rules: assessmentSection },
  ComplicationsSectionV3: { rules: complicationsSectionV3 },
  PostprocedureDiagnosisSectionV3: { rules: postprocedureDiagnosisSectionV3 },
  ResultsSectionentriesoptionalV3: { rules: resultsSectionentriesrequiredV3, entriesRequired: false },
  NutritionSection: { rules: nutritionSection },
  MedicalEquipmentSectionV2: { rules: medicalEquipmentSectionV2 },
  HistoryofPresentIllnessSection: { rules: historyofPresentIllnessSection },
  DischargeMedsSecentriesOpt: { rules: dischargeMedsSectionentriesR },
  PayersSectionV3: { rules: payersSectionV3 },
  PastMedicalHistoryV3: { rules: pastMedicalHistoryV3 },
  FamilyHistorySectionV3: { rules: familyHistorySectionV3 },
  MedicationsAdministeredSectionV2: { rules: medicationsSectionentriesrequired, entriesRequired: false },
  SocialHistorySectionV3: { rules: socialHistorySectionV3 },
  HospitalDischargeInstructionsSectio: {  },
  NotesSection: { rules: historyofPresentIllnessSection },
  DICOMObjectCatalogSectionDCM121: { rules: dICOMObjectCatalogSectionDCM121 },
};
