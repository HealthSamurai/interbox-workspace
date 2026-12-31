import { afterAll, expect, test } from "bun:test";
import { $ } from "bun";

const PIPELINE = "bundle-to-aidbox";
const FETCH_TIMEOUT_MS = 10_000;

const fromEnv = (name: string, composeDefault: string): string => process.env[name] || composeDefault;
const webhookUrl = fromEnv("E2E_WEBHOOK_URL", "http://localhost:3002");
const webhookSecret = fromEnv("BUNDLE_WEBHOOK_SECRET", "secret");
const aidboxUrl = fromEnv("E2E_AIDBOX_URL", "http://localhost:8080");
const aidboxLogin = `${fromEnv("AIDBOX_CLIENT_ID", "root")}:${fromEnv("AIDBOX_CLIENT_SECRET", "secret")}`;
const dashboardUrl = fromEnv("INTERBOX_PUBLIC_URL", "http://localhost:3001");
const timeoutMs = Number(fromEnv("E2E_TIMEOUT_MS", "90000"));
/** An outage holds the test for Aidbox's stop and start, and then for the sender's delay before the next try. */
const outageTimeoutMs = 3 * timeoutMs;

const run = `e2e-${Date.now().toString(36)}`;

interface UnitRow {
  readonly status: string;
  readonly errorKind: string | null;
  readonly errorMessage: string | null;
}

const put = (resource: { resourceType: string; id: string; [field: string]: unknown }): object => ({ resource, request: { method: "PUT", url: `${resource.resourceType}/${resource.id}` } });
const post = (resource: { resourceType: string }, fullUrl: string): object => ({ fullUrl, resource, request: { method: "POST", url: resource.resourceType } });
const visitOf = (reference: string) => ({
  resourceType: "Encounter",
  status: "finished",
  class: { system: "http://terminology.hl7.org/CodeSystem/v3-ActCode", code: "AMB" },
  subject: { reference },
});

async function send(...entry: object[]): Promise<void> {
  const response = await fetch(`${webhookUrl}/${PIPELINE}`, {
    method: "POST",
    headers: { "content-type": "application/fhir+json", "x-interbox-secret": webhookSecret },
    body: JSON.stringify({ resourceType: "Bundle", type: "transaction", entry }),
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
  });
  expect(response.status).toBe(200);
}

/** What Aidbox answers to a read or a search: its status, and how many resources a search found. */
async function inAidbox(path: string): Promise<{ status: number; total?: number }> {
  const response = await fetch(`${aidboxUrl}/fhir/${path}`, { headers: { authorization: `Basic ${btoa(aidboxLogin)}` }, signal: AbortSignal.timeout(FETCH_TIMEOUT_MS) });
  return { status: response.status, total: ((await response.json()) as { total?: number }).total };
}

async function units(): Promise<UnitRow[]> {
  const response = await fetch(`${dashboardUrl}/api/pipelines/${PIPELINE}/units?order=desc&limit=20`, { signal: AbortSignal.timeout(FETCH_TIMEOUT_MS) });
  return ((await response.json()) as { rows: UnitRow[] }).rows;
}

async function eventually<T>(what: string, withinMs: number, read: () => Promise<T | undefined>): Promise<T> {
  const deadline = Date.now() + withinMs;
  let failure = "";
  while (Date.now() < deadline) {
    try {
      const value = await read();
      if (value !== undefined) return value;
    } catch (error) {
      failure = `: ${String(error)}`;
    }
    await Bun.sleep(500);
  }
  throw new Error(`${what} did not happen within ${withinMs} ms${failure}`);
}

const stored = (path: string, withinMs = timeoutMs): Promise<true> =>
  eventually(`${path} in Aidbox`, withinMs, async () => ((await inAidbox(path)).status === 200 ? true : undefined));

let stopped = false;
async function startAidbox(): Promise<void> {
  if (stopped) await $`docker compose start aidbox`.quiet();
  stopped = false;
}
afterAll(startAidbox);

test("a Bundle of PUT entries is stored whole", async () => {
  await send(put({ ...visitOf(`Patient/${run}-put`), id: `${run}-put` }), put({ resourceType: "Patient", id: `${run}-put` }));
  await stored(`Encounter/${run}-put`);
  expect(await inAidbox(`Patient/${run}-put`)).toMatchObject({ status: 200 });
}, timeoutMs);

test("a Bundle of POST entries is stored whole, and once when it is sent twice", async () => {
  const system = "http://hospital.example.com/mrn";
  const patient = { resourceType: "Patient", identifier: [{ system, value: run }] };
  const entries = [post(patient, "urn:uuid:3f1c9a52-6d0e-4b7a-9a43-0c5f1e7d2b10"), post(visitOf("urn:uuid:3f1c9a52-6d0e-4b7a-9a43-0c5f1e7d2b10"), "urn:uuid:8b2d4c16-1f3a-4e59-b0c8-7a9e6d5f4c21")];
  await send(...entries);
  await send(...entries);
  await send(put({ resourceType: "Patient", id: `${run}-after` }));
  await stored(`Patient/${run}-after`);
  await eventually("every Bundle sent", timeoutMs, async () => ((await units()).slice(0, 3).every(({ status }) => status === "sent") ? true : undefined));
  expect(await inAidbox(`Patient?identifier=${system}|${run}`)).toEqual({ status: 200, total: 1 });
  expect(await inAidbox(`Encounter?subject:Patient.identifier=${system}|${run}`)).toEqual({ status: 200, total: 1 });
}, timeoutMs);

test("one invalid resource keeps the whole Bundle out, and the unit ends at error with what Aidbox said", async () => {
  const id = `${run}-invalid`;
  await send(put({ resourceType: "Patient", id }), put({ ...visitOf(`Patient/${id}`), id, status: 5 }));
  const unit = await eventually("the unit's error", timeoutMs, async () => (await units()).find(({ errorMessage }) => errorMessage?.includes(id)));
  expect(unit).toMatchObject({ status: "error", errorKind: "sender/aidbox_rejected" });
  expect(unit.errorMessage).toContain("Encounter.status");
  expect(await inAidbox(`Patient/${id}`)).toMatchObject({ status: 404 });
}, timeoutMs);

test("a Bundle sent while Aidbox is down is stored once Aidbox is back", async () => {
  stopped = true;
  await $`docker compose stop aidbox`.quiet();
  await send(put({ resourceType: "Patient", id: `${run}-outage` }));
  await Bun.sleep(5_000);
  expect((await units())[0]).toMatchObject({ status: "processed" });
  await startAidbox();
  await stored(`Patient/${run}-outage`, outageTimeoutMs);
}, 2 * outageTimeoutMs);
