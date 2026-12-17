import { expect, test } from "bun:test";
import { beforeStore, ChainRegistry, type SenderRunContext, type StepContext } from "@health-samurai/interbox/chain";
import "../src/pipelines/fhir-to-aidbox/index.ts";

const PIPELINE = "fhir-to-aidbox";

test("fhir-to-aidbox stores each resource of a page as a unit of its own, with its type to filter by", async () => {
  const def = ChainRegistry.defs().find(({ name }) => name === PIPELINE);
  expect(def?.steps.map(({ side }) => side)).toEqual(["before", "after", "after"]);
  expect(def?.store).toMatchObject({ codec: "json", index: { resource_type: "btree" } });

  const patient = { resourceType: "Patient", id: "p1" };
  const encounter = { resourceType: "Encounter", id: "e1" };
  const run = beforeStore([patient, encounter]);
  const split = ChainRegistry.handlers(PIPELINE).steps[0]!;
  const rows = await Array.fromAsync(run.rows(await split(run.batch, {} as StepContext)));
  expect(rows).toMatchObject([
    { kind: "unit", value: patient, attrs: { resource_type: "Patient" } },
    { kind: "unit", value: encounter, attrs: { resource_type: "Encounter" } },
  ]);
});

test("fhir-to-aidbox counts a retry when Aidbox does not have what a resource references", async () => {
  const issue = {
    severity: "fatal",
    code: "invalid",
    expression: ["Encounter.subject"],
    details: { coding: [{ system: "http://aidbox.app/CodeSystem/operation-outcome-type", code: "non-existent-resource" }] },
    diagnostics: "Referenced resource Patient/p1 does not exist",
  };
  using aidbox = Bun.serve({
    port: 0,
    fetch: () => Response.json({ resourceType: "Bundle", type: "batch-response", entry: [{ resource: { resourceType: "OperationOutcome", issue: [issue] }, response: { status: "422" } }] }),
  });
  const { AIDBOX_URL, AIDBOX_CLIENT_SECRET } = process.env;
  Object.assign(process.env, { AIDBOX_URL: aidbox.url.origin, AIDBOX_CLIENT_SECRET: "secret" });
  try {
    const ctx = {
      signal: new AbortController().signal,
      items: { oldest: async () => ({ items: [], busy: [] }) },
      state: () => ({ get: async (keys: string | readonly string[]) => (typeof keys === "string" ? null : new Map()), set: () => undefined, del: () => undefined }),
    } as unknown as SenderRunContext;
    const payload = { resourceType: "Encounter", id: "e1", subject: { reference: "Patient/p1" } };
    const result = await ChainRegistry.handlers(PIPELINE).run!(ctx, [{ id: 1n, unitId: 1n, key: "Encounter/e1", payload, meta: { refs: ["Patient/p1"] } }]);
    expect(result.items).toEqual([{ id: 1n, outcome: { retry: { kind: "sender/reference_missing", message: "Patient/p1" } } }]);
  } finally {
    for (const [name, value] of Object.entries({ AIDBOX_URL, AIDBOX_CLIENT_SECRET })) {
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
    }
  }
});
