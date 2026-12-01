import { expect, test } from "bun:test";
import { idAt, mapped, sequence } from "../src/mappers/ccda-to-fhir/rules/engine.ts";
import type { Rule, Value } from "../src/mappers/ccda-to-fhir/rules/types.ts";

const map = (rules: readonly Rule[], source: Value, acc: Value = null): Value => mapped(rules, acc, source, ["HEADER"], {});

test("a rule copies the value at its cda path to its fhir path", () => {
  expect(map([{ cda: ["code", "-code"], fhir: ["type", "code"] }], { code: { "-code": "34133-9" } })).toEqual({ type: { code: "34133-9" } });
});

test("a const rule writes its value whatever the document holds", () => {
  expect(map([{ fhir: ["status"], const: "final" }], { anything: "else" })).toEqual({ status: "final" });
});

test("a value marked as not given is not copied, unless it is marked unknown", () => {
  const rules: Rule[] = [{ cda: ["code"], fhir: ["code"] }];
  expect(map(rules, { code: { "-nullFlavor": "NI" } })).toEqual({ code: null });
  expect(map(rules, { code: { "-nullFlavor": "UNK" } })).toEqual({ code: { "-nullFlavor": "UNK" } });
});

test("a rule with rules of its own maps each item of a list apart", () => {
  const rules: Rule[] = [{ cda: ["name"], fhir: ["name"], rules: [{ cda: ["family", "-content"], fhir: ["family"] }] }];
  const source = { name: sequence([{ family: { "-content": "Sample" } }, { family: { "-content": "Example" } }]) };
  expect(map(rules, source)).toEqual({ name: [{ family: "Sample" }, { family: "Example" }] });
});

test("a pattern in the fhir path gives every item it makes the pattern's fields", () => {
  const rules: Rule[] = [{ cda: ["author", "*"], fhir: ["author", { resourceType: "Practitioner" }], rules: [{ cda: ["-id"], fhir: ["id"] }] }];
  expect(map(rules, { author: sequence([{ "-id": "a" }, { "-id": "b" }]) })).toEqual({
    author: [
      { resourceType: "Practitioner", id: "a" },
      { resourceType: "Practitioner", id: "b" },
    ],
  });
});

test("a default is written where the document holds nothing", () => {
  expect(map([{ cda: ["missing"], fhir: ["text"], default: "Unknown" }], { other: "x" })).toEqual({ text: "Unknown" });
});

test("override false leaves a field an earlier rule filled", () => {
  const rules: Rule[] = [
    { cda: ["first"], fhir: ["name"] },
    { cda: ["second"], fhir: ["name"], override: false },
  ];
  expect(map(rules, { first: "kept", second: "ignored" })).toEqual({ name: "kept" });
  expect(map(rules, { second: "taken" })).toEqual({ name: "taken" });
});

test("a rule that depends on a field is skipped while that field is empty", () => {
  const rules: Rule[] = [
    { cda: ["value"], fhir: ["value"] },
    { fhir: ["unit"], const: "mg", dependsOn: ["value"] },
  ];
  expect(map(rules, { value: "5" })).toEqual({ value: "5", unit: "mg" });
  expect(map(rules, { other: "x" })).toEqual({ value: null });
});

test("cdaValue with fhirValue writes the one only where the document holds the other", () => {
  const rules: Rule[] = [{ cda: ["-negationInd"], fhir: ["status"], cdaValue: "true", fhirValue: "not-done" }];
  expect(map(rules, { "-negationInd": "true" })).toEqual({ status: "not-done" });
  expect(map(rules, { "-negationInd": "false" }, { id: "1" })).toEqual({ id: "1" });
});

test("a translation replaces a code by the table, takes the default for any other, and writes nothing without one", () => {
  const withDefault: Rule[] = [{ cda: ["statusCode", "-code"], fhir: ["status"], translate: { map: { completed: "final" }, default: "unknown" } }];
  const withoutDefault: Rule[] = [{ cda: ["statusCode", "-code"], fhir: ["status"], translate: { map: { completed: "final" } } }];
  expect(map(withDefault, { statusCode: { "-code": "completed" } })).toEqual({ status: "final" });
  expect(map(withDefault, { statusCode: { "-code": "held" } })).toEqual({ status: "unknown" });
  expect(map(withoutDefault, { statusCode: { "-code": "held" } }, { id: "1" })).toEqual({ id: "1" });
});

test("an element with no id of its own gets one made from where it stands, the same every time", () => {
  const rules: Rule[] = [{ cda: ["_id"], fhir: ["id"] }];
  expect(map(rules, { _id: "2.16.840.1.113883.19.5" })).toEqual({ id: "2.16.840.1.113883.19.5" });
  expect(map(rules, { _id: null, title: "x" })).toEqual({ id: idAt(["HEADER", "id"]) });
  expect(idAt(["HEADER", "id"])).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/);
  expect(idAt(["HEADER", "id"])).not.toBe(idAt(["HEADER", "subject", "id"]));
});
