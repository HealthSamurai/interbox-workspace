import { expect, test } from "bun:test";
import { ingestId, storedResources, type DocumentBundle } from "../src/mappers/ccda-to-fhir/persist.ts";

const INGEST = "0123456789abcdef0123456789a";

const bundle: DocumentBundle = {
  entry: [
    {
      fullUrl: "urn:uuid:11111111-1111-1111-1111-111111111111",
      resource: {
        resourceType: "Composition",
        id: "doc-1",
        subject: { reference: "urn:uuid:22222222-2222-2222-2222-222222222222" },
        section: [{ entry: [{ reference: "urn:uuid:33333333-3333-3333-3333-333333333333" }, { reference: "urn:uuid:99999999-9999-9999-9999-999999999999" }] }],
      },
    },
    { fullUrl: "urn:uuid:22222222-2222-2222-2222-222222222222", resource: { resourceType: "Patient", id: "p" } },
    {
      fullUrl: "urn:uuid:33333333-3333-3333-3333-333333333333",
      resource: { resourceType: "Observation", id: "2.16.840.1.113883.19.5.99999.1.1234567890.0987654321", subject: { reference: "urn:uuid:22222222-2222-2222-2222-222222222222" } },
    },
  ],
};

test("the ingest id is the first 27 hex digits of the md5 of the document's text", () => {
  expect(ingestId("<ClinicalDocument/>")).toBe("2ae0efb1d2056c7d197e48d00bd");
  expect(ingestId("привет")).toBe("608333adc72f545078ede3aad71");
});

test("each resource is stored under its id prefixed with the ingest id", () => {
  const [composition, patient] = storedResources(bundle, INGEST);
  expect(composition?.id).toBe(`${INGEST}-doc-1`);
  expect(patient?.id).toBe(`${INGEST}-p`);
});

test("an id too long for FHIR once prefixed is replaced by its md5, and stays within 64 characters", () => {
  const observation = storedResources(bundle, INGEST)[2]!;
  expect(observation.id).toMatch(new RegExp(`^${INGEST}-[0-9a-f]{32}$`));
  expect(observation.id.length).toBeLessThanOrEqual(64);
});

test("a reference to an entry of the bundle becomes that entry's stored Type/id, at any depth", () => {
  const [composition, , observation] = storedResources(bundle, INGEST);
  expect(composition?.subject).toEqual({ reference: `Patient/${INGEST}-p` });
  expect(observation?.subject).toEqual({ reference: `Patient/${INGEST}-p` });
  const entries = (composition?.section as { entry: { reference: string }[] }[])[0]!.entry;
  expect(entries[0]?.reference).toBe(`Observation/${observation!.id}`);
});

test("a reference to something outside the bundle is left as it is", () => {
  const composition = storedResources(bundle, INGEST)[0]!;
  const entries = (composition.section as { entry: { reference: string }[] }[])[0]!.entry;
  expect(entries[1]?.reference).toBe("urn:uuid:99999999-9999-9999-9999-999999999999");
});

test("the bundle given is not changed", () => {
  const before = JSON.stringify(bundle);
  storedResources(bundle, INGEST);
  expect(JSON.stringify(bundle)).toBe(before);
});
