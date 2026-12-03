import { expect, test } from "bun:test";
import { CCDA_TYPE_NAMES } from "../utils/traffic-generator/src/ccda/catalog.ts";
import { buildCcda } from "../utils/traffic-generator/src/ccda/document.ts";
import { CCDA_FAULTS } from "../utils/traffic-generator/src/ccda/faults.ts";
import { Rng } from "../utils/traffic-generator/src/gen/rng.ts";
import { makeIdentity } from "../utils/traffic-generator/src/gen/sample/identity.ts";
import type { Profile } from "../utils/traffic-generator/src/profile/schema.ts";
import example from "../utils/traffic-generator/fixtures/profile.example.json";
import { convertedUnit } from "../src/mappers/ccda-to-fhir/index.ts";

// The traffic generator's C-CDA documents are written for this workspace's ccda-to-fhir
// pipeline, so this is where they are checked against it. The imports reach only
// the traffic generator's own source, never its dependencies, which the root install
// does not carry.
const profile = example as unknown as Profile;
const names = { firstName: () => "Marta", lastName: () => "Sample" };

function document(type: string, seed: number): string {
  const rng = new Rng(seed);
  return buildCcda({ rng, profile, id: makeIdentity(rng, names, profile, seed), index: seed }, type);
}

test("every document type the traffic generator sends converts with no repair", async () => {
  for (const [n, type] of CCDA_TYPE_NAMES.entries()) {
    for (let seed = 1; seed <= 5; seed++) {
      const { attrs } = await convertedUnit(document(type, n * 10 + seed), { validFhir: true });
      expect(attrs.repairs, type).toBe("0");
      expect(attrs.patient_id, type).not.toBe("");
      expect(attrs.document_type, type).not.toBe("");
      const kinds = attrs.resource_types as Record<string, number>;
      for (const resource of ["Composition", "Patient", "Condition", "AllergyIntolerance", "MedicationStatement", "Observation"]) {
        expect(kinds[resource] ?? 0, `${type}: ${resource}`).toBeGreaterThan(0);
      }
    }
  }
});

test("each document type is told apart by its LOINC code", async () => {
  const codes = await Promise.all(CCDA_TYPE_NAMES.map(async (type) => (await convertedUnit(document(type, 1), { validFhir: true })).attrs.document_type));
  expect(codes).toEqual(["34133-9", "18842-5", "57133-1"]);
});

test("each fault the traffic generator injects does what it says to the pipeline", async () => {
  const doc = document("CCD", 7);
  for (const fault of CCDA_FAULTS) {
    const converting = convertedUnit(fault.apply(doc), { validFhir: true });
    if (fault.intendedKind === "parse_error") await expect(converting, fault.id).rejects.toThrow();
    else expect((await converting).resources.length, fault.id).toBeGreaterThan(0);
  }
});
