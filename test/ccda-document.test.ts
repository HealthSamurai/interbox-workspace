import { expect, test } from "bun:test";
import { join } from "node:path";
import { ccdaToFhir, ccdaToValidFhir } from "../src/mappers/ccda-to-fhir/index.ts";

const SAMPLE = join(import.meta.dir, "fixtures", "ccda", "problems.xml");
const FIXED = { uuid: () => "00000000-0000-0000-0000-000000000000", timestamp: () => "2024-03-12T00:00:00Z" };

interface Resource {
  readonly resourceType: string;
  readonly id: string;
  readonly [field: string]: unknown;
}
interface Bundle {
  readonly type: string;
  readonly entry: readonly { readonly fullUrl: string; readonly resource: Resource }[];
}

const converted = async (): Promise<Bundle> => (await ccdaToFhir(await Bun.file(SAMPLE).text(), { fields: FIXED })) as unknown as Bundle;
const ofType = (bundle: Bundle, type: string): Resource[] => bundle.entry.map((entry) => entry.resource).filter((resource) => resource.resourceType === type);
const referencesIn = (value: unknown): string[] => {
  const found: string[] = [];
  JSON.stringify(value, (key, item) => {
    if (key === "reference" && typeof item === "string") found.push(item);
    return item as unknown;
  });
  return found;
};

test("a document becomes a document bundle that starts with its Composition and holds every resource once", async () => {
  const bundle = await converted();
  expect(bundle.type).toBe("document");
  expect(bundle.entry[0]?.resource.resourceType).toBe("Composition");
  expect(bundle.entry.map((entry) => entry.resource.resourceType).sort()).toEqual(["Composition", "Condition", "Condition", "Encounter", "Organization", "Patient", "Practitioner", "PractitionerRole"]);
});

test("the patient has the name, gender, birth date and identifier of the record target", async () => {
  const [patient] = ofType(await converted(), "Patient");
  expect(patient).toMatchObject({
    id: "patient",
    name: [{ given: ["Marta", "Ines"], family: "Sample", use: "official" }],
    gender: "female",
    birthDate: "1972-04-18",
    identifier: [{ value: "MRN-48213", system: "urn:oid:2.16.840.1.113883.19.5.99999.2" }],
  });
});

test("each problem of the problems section is a Condition with its codes, its onset and its status", async () => {
  const conditions = ofType(await converted(), "Condition");
  const asthma = conditions.find((condition) => JSON.stringify(condition["code"]).includes("427295004"));
  const pneumonia = conditions.find((condition) => JSON.stringify(condition["code"]).includes("233604007"));
  expect(asthma).toMatchObject({
    code: {
      coding: [
        { code: "427295004", display: "Moderate persistent asthma", system: "http://snomed.info/sct" },
        { code: "J45.40", display: "Moderate persistent asthma, uncomplicated", system: "http://hl7.org/fhir/sid/icd-10" },
      ],
    },
    clinicalStatus: { coding: [{ code: "active", system: "http://terminology.hl7.org/CodeSystem/condition-clinical" }] },
    onsetDateTime: "2019-01-15",
    identifier: [{ value: "CONCERN-1", system: "urn:oid:2.16.840.1.113883.19.5.99999.4" }],
  });
  expect(pneumonia).toMatchObject({
    code: { text: "Pneumonia of the left lower lobe" },
    clinicalStatus: { coding: [{ code: "resolved" }] },
    onsetDateTime: "2023-02-03",
    abatementDateTime: "2023-02-24",
  });
});

test("a code system the tables know is written as its FHIR system", async () => {
  const [practitioner] = ofType(await converted(), "Practitioner");
  expect(practitioner?.["identifier"]).toEqual([{ value: "1234567893", system: "http://hl7.org/fhir/sid/us-npi" }]);
});

test("the section lists its conditions, and every reference in the bundle points at one of its entries", async () => {
  const bundle = await converted();
  const urls = new Set(bundle.entry.map((entry) => entry.fullUrl));
  const [composition] = ofType(bundle, "Composition");
  const [section] = composition?.["section"] as { title: string; entry: { reference: string }[] }[];
  const conditions = new Set(bundle.entry.filter((entry) => entry.resource.resourceType === "Condition").map((entry) => entry.fullUrl));
  expect(section?.title).toBe("Problems");
  expect(new Set(section?.entry.map((entry) => entry.reference))).toEqual(conditions);
  expect(referencesIn(bundle).filter((reference) => !urls.has(reference))).toEqual([]);
});

test("the narrative of a section is written as XHTML, without the elements XHTML does not have", async () => {
  const [composition] = ofType(await converted(), "Composition");
  const [section] = composition?.["section"] as { text: { status: string; div: string } }[];
  expect(section?.text.status).toBe("generated");
  expect(section?.text.div.startsWith("<div xmlns='http://www.w3.org/1999/xhtml'>")).toBe(true);
  expect(section?.text.div).toContain("<td id='problem1'>");
  expect(section?.text.div).not.toContain("<content");
});

test("the same document gives the same bundle, ids included", async () => {
  expect(await converted()).toEqual(await converted());
});

test("valid mode leaves a bundle with nothing to repair as it is", async () => {
  const { bundle, repairs } = await ccdaToValidFhir(await Bun.file(SAMPLE).text(), { fields: FIXED });
  expect(repairs).toEqual([]);
  expect(bundle as unknown).toEqual(await converted());
});
