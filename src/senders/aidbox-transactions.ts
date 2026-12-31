import { isEnvRef, type Str } from "@health-samurai/interbox";
import { defineSender, rejected, retry, wait, type ItemOutcome, type Sender } from "@health-samurai/interbox/chain";
import type { OperationOutcomeIssue } from "@health-samurai/interbox/fhir";

const CONCURRENT_BUNDLES = 8;
const REQUEST_TIMEOUT_MS = 30_000;
const HEALTH_TIMEOUT_MS = 10_000;
/** Holds the parallel requests and then every one of them again, one at a time, each to its timeout. */
const RUN_TIMEOUT_MS = 300_000;
const MAX_MESSAGE_CHARS = 2_000;

const UNREACHABLE = "sender/aidbox_unreachable";
const REJECTED = "sender/aidbox_rejected";
const EDIT_CONFLICT = "sender/edit_conflict";

/** The issue codes of a transaction that lost to another at the same time, as in a deadlock. Aidbox answers it 400 or 412, and the next try can pass. */
const RACE_CODES: ReadonlySet<string> = new Set(["conflict", "exception"]);
const TRANSIENT_CLIENT_STATUSES: ReadonlySet<number> = new Set([408, 425, 429]);

export interface AidboxTransactionsConfig {
  readonly url: Str;
  readonly auth: { readonly kind: "basic"; readonly user: Str; readonly password: Str };
}

/**
 * Sends each item, a FHIR transaction Bundle, to Aidbox in one request, which stores all of its entries or none.
 * Those that lose to another are sent again one at a time: Aidbox runs a Bundle with `ifNoneExist` as SERIALIZABLE, and
 * two of them at once can fail even when they share no resource.
 */
export function aidboxTransactions<Bundle extends object>({ url, auth }: AidboxTransactionsConfig): Sender<Bundle> {
  return defineSender<Bundle>({
    batch: CONCURRENT_BUNDLES,
    runTimeoutMs: RUN_TIMEOUT_MS,
    run: async (ctx, seeds) => {
      const base = valueOf(url).replace(/\/+$/, "");
      const authorization = `Basic ${Buffer.from(`${valueOf(auth.user)}:${valueOf(auth.password)}`).toString("base64")}`;
      const within = (ms: number): AbortSignal => AbortSignal.any([ctx.signal, AbortSignal.timeout(ms)]);

      let health: Promise<boolean> | undefined;
      const isUp = (): Promise<boolean> =>
        (health ??= fetch(`${base}/health`, { signal: within(HEALTH_TIMEOUT_MS), redirect: "manual" }).then(({ ok }) => ok, () => false));

      const notAnswered = async (message: string): Promise<ItemOutcome> => {
        const error = { kind: UNREACHABLE, message };
        return (await isUp()) ? retry(error) : wait(error);
      };

      const send = async (bundle: Bundle): Promise<ItemOutcome> => {
        try {
          const response = await fetch(`${base}/fhir`, {
            method: "POST",
            headers: { "content-type": "application/fhir+json", accept: "application/fhir+json", authorization },
            body: JSON.stringify(bundle),
            signal: within(REQUEST_TIMEOUT_MS),
            redirect: "manual",
          });
          return outcomeOf(response.status, await response.text()) ?? (await notAnswered(`Aidbox answered ${response.status}`));
        } catch (error) {
          return notAnswered(error instanceof Error ? error.message : String(error));
        }
      };

      const items = await Promise.all(seeds.map(async ({ id, payload }) => ({ id, payload, outcome: await send(payload) })));
      for (const item of items) if (lostRace(item.outcome)) item.outcome = await send(item.payload);
      return { items: items.map(({ id, outcome }) => ({ id, outcome })) };
    },
  });
}

/** What Aidbox decided about the Bundle, or undefined when this is not an answer of Aidbox to it, such as a 503 or a proxy's page. */
function outcomeOf(status: number, body: string): ItemOutcome | undefined {
  const answer = jsonOf(body);
  if (status >= 200 && status < 300) return answer?.type === "transaction-response" ? "sent" : undefined;
  if (status < 400 || status >= 500 || TRANSIENT_CLIENT_STATUSES.has(status)) return undefined;
  const issues = answer?.issue ?? [];
  const message = (issues.map(lineOf).join("; ") || `Aidbox answered ${status}: ${body}`).slice(0, MAX_MESSAGE_CHARS);
  return issues.some(({ code }) => RACE_CODES.has(code)) ? retry({ kind: EDIT_CONFLICT, message }) : rejected({ kind: REJECTED, message });
}

const lostRace = (outcome: ItemOutcome): boolean => typeof outcome === "object" && "retry" in outcome && outcome.retry.kind === EDIT_CONFLICT;

function jsonOf(body: string): { type?: string; issue?: OperationOutcomeIssue[] } | undefined {
  try {
    return JSON.parse(body) ?? undefined;
  } catch {
    return undefined;
  }
}

const lineOf = ({ expression, diagnostics, details, code }: OperationOutcomeIssue): string =>
  [expression?.[0], diagnostics ?? details?.text ?? code].filter(Boolean).join(": ");

function valueOf(value: Str): string {
  if (!isEnvRef(value)) return value;
  const set = process.env[value.$env] || value.$default;
  if (set === undefined) throw new Error(`the environment variable ${value.$env} is not set`);
  return set;
}
