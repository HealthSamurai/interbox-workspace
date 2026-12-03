import { expect, test } from "bun:test";
import { convertedTypes } from "../src/mappers/ccda-to-fhir/datatypes/convert.ts";
import { sequence } from "../src/mappers/ccda-to-fhir/rules/engine.ts";

test("a timestamp becomes a dateTime with its zone, and one with no zone is read as UTC", () => {
  expect(convertedTypes({ "cda/type": "TS", "-value": "20240312093000-0500", "fhir/type": "dateTime" })).toBe("2024-03-12T09:30:00-05:00");
  expect(convertedTypes({ "cda/type": "TS", "-value": "202403120930", "fhir/type": "dateTime" })).toBe("2024-03-12T09:30:00Z");
  expect(convertedTypes({ "cda/type": "TS", "-value": "19720418", "fhir/type": "date" })).toBe("1972-04-18");
});

test("an interval becomes a period of the bounds it gives", () => {
  const interval = { "cda/type": "IVL_TS", low: { "-value": "20230203" }, high: null, "fhir/type": "Period" };
  expect(convertedTypes(interval)).toEqual({ start: "2023-02-03" });
});

test("a coded value becomes a CodeableConcept with its translations, each code system as its FHIR system", () => {
  const value = {
    "cda/type": "CD",
    "fhir/type": "CodeableConcept",
    "-code": "427295004",
    "-codeSystem": "2.16.840.1.113883.6.96",
    "-displayName": "Moderate persistent asthma",
    translation: sequence([{ "-code": "J45.40", "-codeSystem": "2.16.840.1.113883.6.90" }]),
  };
  expect(convertedTypes(value)).toEqual({
    text: "Moderate persistent asthma",
    coding: [
      { code: "427295004", display: "Moderate persistent asthma", system: "http://snomed.info/sct" },
      { code: "J45.40", display: "J45.40", system: "http://hl7.org/fhir/sid/icd-10" },
    ],
  });
});

test("a coded value with no code is written as unknown", () => {
  expect(convertedTypes({ "cda/type": "CD", "fhir/type": "CodeableConcept", "-nullFlavor": "UNK" })).toEqual({
    coding: [{ system: "http://terminology.hl7.org/CodeSystem/v3-NullFlavor", code: "UNK", display: "Unknown" }],
    text: "Unknown",
  });
});

test("an identifier takes its system from the root, as urn:oid where the tables do not know it", () => {
  expect(convertedTypes({ "cda/type": "II", "fhir/type": "Identifier", "-root": "2.16.840.1.113883.19.5", "-extension": "MRN-1" })).toMatchObject({ value: "MRN-1", system: "urn:oid:2.16.840.1.113883.19.5" });
  expect(convertedTypes({ "cda/type": "II", "fhir/type": "Identifier", "-root": "2.16.840.1.113883.4.6", "-extension": "1234567893" })).toMatchObject({ system: "http://hl7.org/fhir/sid/us-npi" });
});

test("a quantity keeps its number, its unit and a comparator written into the value", () => {
  expect(convertedTypes({ "cda/type": "PQ", "fhir/type": "Quantity", "-value": "5.5", "-unit": "mg" })).toEqual({ value: 5.5, unit: "mg" });
  expect(convertedTypes({ "cda/type": "PQ", "fhir/type": "Quantity", "-value": "<10", "-unit": "mg" })).toEqual({ value: 10, unit: "mg", comparator: "<" });
});

test("a name, an address and a telecom become their FHIR types", () => {
  const name = { "cda/type": "EN", "fhir/type": "HumanName", "-use": "L", given: sequence([{ "-content": "Marta" }]), family: { "-content": "Sample" } };
  expect(convertedTypes(name)).toMatchObject({ given: ["Marta"], family: "Sample", use: "official" });
  const address = { "cda/type": "AD", "fhir/type": "Address", "-use": "HP", streetAddressLine: sequence([{ "-content": "1 Example St" }]), city: { "-content": "Ann Arbor" } };
  expect(convertedTypes(address)).toMatchObject({ line: ["1 Example St"], city: "Ann Arbor", use: "home" });
  expect(convertedTypes({ "cda/type": "TEL", "fhir/type": "ContactPoint", "-value": "tel:+1-555-0100", "-use": "WP" })).toEqual({ system: "phone", value: "+1-555-0100", use: "work" });
});

test("a field of several types takes the first one the value's type converts to, named by that type", () => {
  const choices = ["CodeableConcept", "Quantity", "string"];
  expect(convertedTypes({ "cda/type": "PQ", "-value": "5", "-unit": "mg", "fhir/polymorphic": true, "fhir/choices": choices })).toEqual({ Quantity: { value: 5, unit: "mg" } });
  expect(convertedTypes({ "cda/type": "ST", "-content": "positive", "fhir/polymorphic": true, "fhir/choices": choices })).toEqual({ string: "positive" });
});

test("a value that does not go with the type of its field is left out", () => {
  expect(convertedTypes({ status: { "cda/type": "PQ", "-value": "5", "fhir/type": "HumanName" } })).toEqual({ status: null });
  expect(convertedTypes({ "cda/type": "PQ", "fhir/type": "Quantity", "-value": "five" })).toEqual({ value: "five" });
  expect(convertedTypes({ "cda/type": "INT", "fhir/type": "integer", "-value": "five" })).toBeNull();
});
