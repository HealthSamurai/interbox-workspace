import { expect, test } from "bun:test";
import { join } from "node:path";
import { afterStore, ChainRegistry, type ItemOutcome, type SenderRunContext, type StepContext } from "@health-samurai/interbox/chain";
import { patientKey, transactionOf } from "../src/pipelines/bundle-to-aidbox/bundle.ts";
import "../src/pipelines/bundle-to-aidbox/index.ts";

const PIPELINE = "bundle-to-aidbox";
const MRN = "http://hospital.example.com/mrn|SAMPLE-2";

const sample = (name: "put" | "post" | "invalid"): Promise<string> =>
  Bun.file(join(import.meta.dir, "../src/pipelines/bundle-to-aidbox/samples", `${name}.json`)).text();

const bundle = (...entry: object[]): string => JSON.stringify({ resourceType: "Bundle", type: "transaction", entry });
const put = (url: string, resource: object = {}): object => ({ resource: { resourceType: url.split(/[/?]/)[0], ...resource }, request: { method: "PUT", url } });
const post = (resourceType: string, resource: object = {}, request: object = {}): object => ({ resource: { resourceType, ...resource }, request: { method: "POST", url: resourceType, ...request } });
const keyOf = (...entry: object[]): string | undefined => patientKey(transactionOf(bundle(...entry)));

test("a Bundle of PUT entries goes out as it came, with its entries in one order", async () => {
  const text = await sample("put");
  const sent = transactionOf(text);
  expect(sent.entry.map(({ request }) => request.url)).toEqual(["Encounter/sample-put-visit", "Observation/sample-put-glucose", "Organization/sample-hospital", "Patient/sample-put"]);
  expect(new Set<unknown>(sent.entry)).toEqual(new Set(JSON.parse(text).entry));
  expect(patientKey(sent)).toBe("Patient/sample-put");
});

test("a Bundle of POST entries goes out with ids of its own, so sending it again creates nothing twice", async () => {
  const text = await sample("post");
  const sent = transactionOf(text);
  const [encounter, observation, patient] = sent.entry;

  expect(encounter).toMatchObject({ fullUrl: JSON.parse(text).entry[1].fullUrl, request: { method: "PUT", url: `Encounter/${encounter!.resource!.id}` } });
  expect(observation).toMatchObject({ request: { method: "PUT", url: `Observation/${observation!.resource!.id}` } });
  expect(patient).toEqual(JSON.parse(text).entry[0]);
  expect(patient!.request).toEqual({ method: "POST", url: "Patient", ifNoneExist: `identifier=${MRN}` });

  expect(transactionOf(text)).toEqual(sent);
  expect(transactionOf(`${text} `).entry[0]!.resource!.id).not.toBe(encounter!.resource!.id);
});

test("an id a posted resource carries is not used, so it cannot overwrite a resource Aidbox has", () => {
  const { entry } = transactionOf(bundle(post("Patient", { id: "1" })));
  expect(entry[0]!.request.url).toMatch(/^Patient\/[0-9a-f]{32}-0$/);
  expect(entry[0]!.resource!.id).toBe(entry[0]!.request.url.replace("Patient/", ""));
});

test.each<[string, string, string]>([
  ["text that is not JSON", "MSH|^~\\&|", "parse/not_json"],
  ["another resource", JSON.stringify({ resourceType: "Patient" }), "structure/not_a_transaction"],
  ["a batch", JSON.stringify({ resourceType: "Bundle", type: "batch", entry: [] }), "structure/not_a_transaction"],
  ["an entry without a request", bundle({ resource: { resourceType: "Patient" } }), "structure/entry_without_request"],
  ["a PATCH", bundle({ request: { method: "PATCH", url: "Patient/1" } }), "unsupported/entry_request"],
  ["a PUT on a version", bundle({ resource: { resourceType: "Patient", id: "1" }, request: { method: "PUT", url: "Patient/1", ifMatch: 'W/"3"' } }), "unsupported/entry_condition"],
  ["a PUT that only creates", bundle({ resource: { resourceType: "Patient", id: "1" }, request: { method: "PUT", url: "Patient/1", ifNoneMatch: "*" } }), "unsupported/entry_condition"],
  ["a POST of an operation", bundle({ resource: { resourceType: "Parameters" }, request: { method: "POST", url: "Patient/$merge" } }), "unsupported/entry_request"],
])("%s ends its own unit at error, and the next Bundle goes on", async (_name, text, kind) => {
  const step = ChainRegistry.handlers(PIPELINE).steps[0]!;
  const run = afterStore([{ id: 1n, value: text, createdAt: new Date(0) }, { id: 2n, value: await sample("put"), createdAt: new Date(0) }]);
  const outcomes = await run.settle(await step(run.batch, {} as StepContext));
  expect(outcomes.get(1n)).toMatchObject({ kind: "error", error: { kind } });
  expect(outcomes.get(2n)).toMatchObject({ kind: "items", items: [{ meta: { key: "Patient/sample-put" } }] });
});

test("the key is the Bundle's patient, however its entries name it", () => {
  const visit = (reference: string): object => put("Encounter/e1", { subject: { reference } });
  expect(keyOf(put("Observation/o1"), put("Patient/p1"))).toBe("Patient/p1");
  expect(keyOf({ request: { method: "DELETE", url: "Patient/p1" } })).toBe("Patient/p1");
  expect(keyOf(put("Account/a1"), visit("Patient/p1"))).toBe("Patient/p1");
  expect(keyOf(put("Organization/o1"))).toBe("Organization/o1");
  expect(keyOf()).toBeUndefined();

  const byIdentifier = keyOf(put(`Patient?identifier=${MRN}`));
  expect(byIdentifier).toMatch(/^Patient\?[0-9a-f]{32}$/);
  expect(keyOf(post("Patient", {}, { ifNoneExist: `identifier=${MRN}` }))).toBe(byIdentifier);
  expect(keyOf(visit(`Patient?identifier=${MRN}`))).toBe(byIdentifier);
});

/** Runs the pipeline's sender on Bundles against an Aidbox at `url`, and gives the outcome of each. */
async function sendAllTo(url: string, payloads: readonly object[]): Promise<ItemOutcome[]> {
  const { AIDBOX_URL, AIDBOX_CLIENT_SECRET } = process.env;
  Object.assign(process.env, { AIDBOX_URL: url, AIDBOX_CLIENT_SECRET: "secret" });
  try {
    const ctx = { signal: new AbortController().signal } as SenderRunContext;
    const { items } = await ChainRegistry.handlers(PIPELINE).run!(ctx, payloads.map((payload, i) => ({ id: BigInt(i), unitId: BigInt(i), key: `Patient/p${i}`, payload, meta: {} })));
    expect(items.map(({ id }) => id)).toEqual(payloads.map((_, i) => BigInt(i)));
    return items.map(({ outcome }) => outcome);
  } finally {
    for (const [name, value] of Object.entries({ AIDBOX_URL, AIDBOX_CLIENT_SECRET })) {
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
    }
  }
}

const sendTo = async (url: string, payload: object = { resourceType: "Bundle", type: "transaction", entry: [] }): Promise<ItemOutcome | undefined> => (await sendAllTo(url, [payload]))[0];

/** An Aidbox that answers every transaction with `answer`, and its health check with `health`. */
const aidbox = (answer: () => Response, health = 200, port = 0) =>
  Bun.serve({ port, fetch: ({ url }) => (new URL(url).pathname === "/health" ? new Response(null, { status: health }) : answer()) });
const refusal = (status: number, ...issue: object[]) => () => Response.json({ resourceType: "OperationOutcome", issue }, { status });
const stored = () => Response.json({ resourceType: "Bundle", type: "transaction-response", entry: [] });

test("the whole Bundle is one request: a transaction, signed in as the client", async () => {
  const requests: object[] = [];
  using server = Bun.serve({
    port: 0,
    fetch: async (request) => {
      requests.push({ method: request.method, path: new URL(request.url).pathname, authorization: request.headers.get("authorization"), body: await request.json() });
      return stored();
    },
  });
  const payload = transactionOf(await sample("post"));
  expect(await sendTo(`${server.url.origin}/`, payload)).toBe("sent");
  expect(requests).toEqual([{ method: "POST", path: "/fhir", authorization: `Basic ${btoa("root:secret")}`, body: payload }]);
});

const invalidType = { severity: "fatal", code: "invalid", expression: ["Observation.valueQuantity.value"], diagnostics: "Invalid type for the field. Expected 'decimal', but got 'string'" };
const noPatient = { severity: "fatal", code: "invalid", expression: ["Encounter.subject"], diagnostics: "Referenced resource Patient/p1 does not exist" };

test.each<[string, () => Response, ItemOutcome]>([
  ["an invalid resource", refusal(400, invalidType), { rejected: { kind: "sender/aidbox_rejected", message: `Observation.valueQuantity.value: ${invalidType.diagnostics}` } }],
  ["two problems", refusal(400, invalidType, noPatient), { rejected: { kind: "sender/aidbox_rejected", message: `Observation.valueQuantity.value: ${invalidType.diagnostics}; Encounter.subject: ${noPatient.diagnostics}` } }],
  ["an answer without issues", () => new Response("no access", { status: 403 }), { rejected: { kind: "sender/aidbox_rejected", message: "Aidbox answered 403: no access" } }],
  ["a deadlock", refusal(400, { severity: "fatal", code: "exception", diagnostics: "ERROR: deadlock detected" }), { retry: { kind: "sender/edit_conflict", message: "ERROR: deadlock detected" } }],
  ["a resource another transaction wrote first", refusal(412, { severity: "fatal", code: "conflict", diagnostics: "Edit Version Conflict" }), { retry: { kind: "sender/edit_conflict", message: "Edit Version Conflict" } }],
  ["a 5xx", refusal(500, { severity: "fatal", code: "exception" }), { retry: { kind: "sender/aidbox_unreachable", message: "Aidbox answered 500" } }],
  ["a 429", () => new Response(null, { status: 429 }), { retry: { kind: "sender/aidbox_unreachable", message: "Aidbox answered 429" } }],
  ["a page of a proxy with status 200", () => new Response("<html>Sign in</html>"), { retry: { kind: "sender/aidbox_unreachable", message: "Aidbox answered 200" } }],
])("the sender answers %s", async (_name, answer, outcome) => {
  using server = aidbox(answer);
  expect(await sendTo(server.url.origin)).toEqual(outcome);
});

test("Bundles go out at once, and those that lose to another go again one at a time in the same run", async () => {
  let running = 0;
  const together: number[] = [];
  using server = Bun.serve({
    port: 0,
    fetch: async () => {
      const rivals = ++running;
      together.push(rivals);
      await Bun.sleep(20);
      running--;
      return rivals === 1 ? stored() : refusal(400, { severity: "fatal", code: "conflict", diagnostics: "Requested resource has been changed since the start of transaction" })();
    },
  });
  expect(await sendAllTo(server.url.origin, [{}, {}, {}])).toEqual(["sent", "sent", "sent"]);
  expect(together).toEqual([1, 2, 3, 1, 1]);
});

test("while Aidbox is down the Bundle waits without counting tries, and it is sent once Aidbox is back", async () => {
  const server = aidbox(stored);
  const { origin } = server.url;
  await server.stop(true);
  expect(await sendTo(origin)).toMatchObject({ wait: { kind: "sender/aidbox_unreachable" } });

  using unhealthy = aidbox(() => new Response(null, { status: 503 }), 503);
  expect(await sendTo(unhealthy.url.origin)).toEqual({ wait: { kind: "sender/aidbox_unreachable", message: "Aidbox answered 503" } });

  using back = aidbox(stored, 200, Number(new URL(origin).port));
  expect(await sendTo(back.url.origin)).toBe("sent");
});
