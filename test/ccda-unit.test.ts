import { expect, test } from "bun:test";
import { join } from "node:path";
import { convertedUnit, ingestId } from "../src/mappers/ccda-to-fhir/index.ts";

const SAMPLE = join(import.meta.dir, "fixtures", "ccda", "problems.xml");
const MRN = `<id root="2.16.840.1.113883.19.5.99999.2" extension="MRN-48213"/>`;
const SSN = `<id root="2.16.840.1.113883.4.1" extension="000-00-0000"/>`;

const sample = (): Promise<string> => Bun.file(SAMPLE).text();

test("a unit's attrs name the document's title, type and patient, and count what it holds", async () => {
  const text = await sample();
  const { resources, attrs } = await convertedUnit(text, { validFhir: true });
  expect(attrs).toEqual({
    ingest_id: ingestId(text),
    title: "Continuity of Care Document",
    document_type: "34133-9",
    patient_id: "MRN-48213",
    resources: String(resources.length),
    resource_types: { Composition: 1, Condition: 2, Encounter: 1, Organization: 1, Patient: 1, Practitioner: 1, PractitionerRole: 1 },
    valid_fhir: "true",
    repairs: "0",
  });
});

test.each<[string, string, string]>([
  ["before the medical record number", `${SSN}${MRN}`, "MRN-48213"],
  ["as the only identifier", SSN, ""],
])("patient_id never takes a social security number written %s", async (_case, ids, expected) => {
  const text = (await sample()).replace(MRN, ids);
  expect((await convertedUnit(text, { validFhir: true })).attrs["patient_id"]).toBe(expected);
});

test("each resource is stored under the document's ingest id, the same for the same document", async () => {
  const text = await sample();
  const unit = await convertedUnit(text, { validFhir: false });
  expect(unit.resources.map((resource) => resource.id.slice(0, 28))).toEqual(unit.resources.map(() => `${ingestId(text)}-`));
  expect(unit.attrs["valid_fhir"]).toBe("false");
  expect(await convertedUnit(text, { validFhir: false })).toEqual(unit);
});
