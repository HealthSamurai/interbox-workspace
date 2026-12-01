import { expect, test } from "bun:test";
import { cdaDocument } from "../src/mappers/ccda-to-fhir/cda/tree.ts";

const document = (body: string): string => `<ClinicalDocument xmlns="urn:hl7-org:v3" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">${body}</ClinicalDocument>`;

test("an attribute is under -name, text under -content, and an element that repeats is a list", async () => {
  const tree = await cdaDocument(document(`<title>Summary</title><author><time value="20240312"/></author><author><time value="20240313"/></author>`));
  expect(tree["title"]).toMatchObject({ "-content": "Summary" });
  expect(tree["author"]).toMatchObject([{ time: { "-value": "20240312" } }, { time: { "-value": "20240313" } }]);
});

test("an element carries the data type its place or its xsi:type gives it", async () => {
  const tree = await cdaDocument(document(`<effectiveTime value="20240312"/><code code="34133-9"/><value xsi:type="PQ" value="5" unit="mg"/>`));
  expect(tree["effectiveTime"]).toMatchObject([{ "cda/type": "TS" }]);
  expect(tree["code"]).toMatchObject({ "cda/type": "CD", "-code": "34133-9" });
  expect(tree["value"]).toMatchObject({ "cda/type": "PQ", "-xsi:type": "PQ" });
});

test("the id with no extension is the element's own id, and the ids with one are its identifiers", async () => {
  const tree = await cdaDocument(document(`<id root="2.16.840.1.113883.19.5"/><id root="2.16.840.1.113883.19.6" extension="DOC-1"/><custodian><id root="1.2.3" extension="only"/></custodian>`));
  expect(tree["_id"]).toBe("2.16.840.1.113883.19.5");
  expect(tree["id"]).toMatchObject([{ "-root": "2.16.840.1.113883.19.6", "-extension": "DOC-1" }]);
  expect(tree["custodian"]).toMatchObject({ _id: null });
});

test("a child that declares a template is under the template's name, and an entry is listed under the template of what it holds", async () => {
  const tree = await cdaDocument(
    document(
      `<component><structuredBody><component><section><templateId root="2.16.840.1.113883.10.20.22.2.5.1"/><title>Problems</title>` +
        `<entry><act><templateId root="2.16.840.1.113883.10.20.22.4.3"/><code code="CONC"/></act></entry></section></component></structuredBody></component>`,
    ),
  );
  const [component] = tree["component"] as [{ structuredBody: { component: Record<string, Record<string, unknown>>[] } }];
  const [section] = component.structuredBody.component;
  expect(Object.keys(section!)).toEqual(["#ProblemSectionentriesrequiredV3"]);
  expect(Object.keys(section!["#ProblemSectionentriesrequiredV3"]!)).toContain("entry.ProblemConcernActV3");
});

test("a reference to the narrative is replaced by the text it points at", async () => {
  const tree = await cdaDocument(
    document(
      `<component><structuredBody><component><section><text><content ID="p1">Asthma</content></text>` +
        `<entry><observation><value xsi:type="CD"><originalText><reference value="#p1"/></originalText></value></observation></entry></section></component></structuredBody></component>`,
    ),
  );
  expect(JSON.stringify(tree)).toContain(`"originalText":{"-content":"Asthma"`);
});
