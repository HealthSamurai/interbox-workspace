import { expect, test } from "bun:test";
import type { Value } from "../src/mappers/ccda-to-fhir/rules/types.ts";
import { validBundle } from "../src/mappers/ccda-to-fhir/valid.ts";

const repaired = (resource: Value): { resource: Value; fixes: string[] } => {
  const { bundle, repairs } = validBundle({ resourceType: "Bundle", entry: [{ resource }] });
  return { resource: (bundle as { entry: { resource: Value }[] }).entry[0]!.resource, fixes: repairs.map((repair) => repair.fix) };
};

test("a verificationStatus written as a code becomes a CodeableConcept", () => {
  const { resource, fixes } = repaired({ resourceType: "Condition", id: "c", verificationStatus: "confirmed" });
  expect(resource).toMatchObject({ verificationStatus: { coding: [{ system: "http://terminology.hl7.org/CodeSystem/condition-ver-status", code: "confirmed" }] } });
  expect(fixes).toEqual(["wrote verificationStatus as a CodeableConcept"]);
});

test("a condition with an abatement is not left active", () => {
  const { resource } = repaired({ resourceType: "Condition", id: "c", abatementDateTime: "2023-02-24", clinicalStatus: { coding: [{ code: "active", display: "Active" }] } });
  expect(resource).toMatchObject({ clinicalStatus: { coding: [{ code: "inactive" }] } });
});

test("a period that ends before it starts loses its end", () => {
  const { resource, fixes } = repaired({ resourceType: "Encounter", id: "e", period: { start: "2024-03-12", end: "2024-03-01" } });
  expect(resource).toMatchObject({ period: { start: "2024-03-12" } });
  expect(JSON.stringify(resource)).not.toContain("2024-03-01");
  expect(fixes).toEqual(["removed the end of a period that ended before it started"]);
});

test("a date with an impossible month or day is cut down to what is possible", () => {
  expect(repaired({ resourceType: "Patient", id: "p", birthDate: "1972-13-01" }).resource).toMatchObject({ birthDate: "1972" });
  expect(repaired({ resourceType: "Patient", id: "p", birthDate: "1972-02-31" }).resource).toMatchObject({ birthDate: "1972-02" });
});

test("an organization with neither a name nor an identifier is named Unknown", () => {
  expect(repaired({ resourceType: "Organization", id: "o", active: true }).resource).toMatchObject({ name: "Unknown" });
  expect(repaired({ resourceType: "Organization", id: "o", name: "Example Clinic" }).fixes).toEqual([]);
});

test("a reference written as uri is written as reference, and a wrapped primitive is unwrapped", () => {
  const { resource } = repaired({ resourceType: "Immunization", id: "i", occurrenceDateTime: "2024-03-12", extension: [{ url: "x", valueReference: { uri: "urn:uuid:1" } }], instantiatesUri: [{ "fhir/value": "http://example.org" }] });
  expect(resource).toMatchObject({ extension: [{ valueReference: { reference: "urn:uuid:1" } }], instantiatesUri: ["http://example.org"] });
});

test("a section with only a title gets the title as its text, and a document with no author says so", () => {
  const { resource, fixes } = repaired({ resourceType: "Composition", id: "c", section: [{ title: "Plan <draft>" }, { code: { text: "untitled" } }] });
  expect(resource).toMatchObject({
    section: [{ title: "Plan <draft>", text: { status: "generated", div: `<div xmlns="http://www.w3.org/1999/xhtml">Plan &lt;draft&gt;</div>` } }],
    author: [{ extension: [{ url: "http://hl7.org/fhir/StructureDefinition/data-absent-reason", valueCode: "unknown" }] }],
  });
  expect((resource as { section: unknown[] }).section).toHaveLength(1);
  expect(fixes).toContain("removed a section with no title, text or entries");
});
