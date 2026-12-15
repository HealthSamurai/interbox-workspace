// HTTP transport: one POST per document, to a webhook source. The counterpart
// of mllp.ts for traffic that is not HL7v2, such as C-CDA.
//
// An Interbox webhook answers once the body is stored or refused, so the status
// is the acknowledgement: 2xx is an accept, anything else a refusal, and a
// request that never gets a response is unanswered.
import type { ReliableResult } from "./mllp.ts";

const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));

const DEFAULT_TIMEOUT_MS = 10_000;
// Requests in flight at once from one stream. A target slower than the stream's
// rate would otherwise pile up requests without bound.
const MAX_IN_FLIGHT = 32;
// How long a finished stream waits for the answers still on their way.
const ANSWER_LINGER_MS = 1000;
const MAX_LAG_MS = 250;
const WEBHOOK_SECRET = process.env.CCDA_WEBHOOK_SECRET || "secret";

export interface HttpOpts {
  url: string;
  contentType?: string;
  timeoutMs?: number;
}

/** POST one document; the response status, or a throw when no response came. */
export async function postDocument(body: string, opts: HttpOpts): Promise<number> {
  const response = await fetch(opts.url, {
    method: "POST",
    headers: { "content-type": opts.contentType ?? "application/xml", "x-interbox-secret": WEBHOOK_SECRET },
    body,
    signal: AbortSignal.timeout(opts.timeoutMs ?? DEFAULT_TIMEOUT_MS),
  });
  await response.body?.cancel();
  return response.status;
}

const accepted = (status: number): boolean => status >= 200 && status < 300;

export interface HttpBatchOpts extends HttpOpts {
  concurrency?: number;
}

/**
 * POST every document once and count the answers. Nothing is retried: a refusal
 * would be refused again, and a retry of a request that was stored but answered
 * too late would store the document twice.
 */
export async function sendOverHttp(documents: string[], opts: HttpBatchOpts): Promise<ReliableResult> {
  const result: ReliableResult = { acked: 0, refused: 0, silent: 0, failed: 0, retries: 0 };
  let next = 0;
  const worker = async (): Promise<void> => {
    while (next < documents.length) {
      const body = documents[next++]!;
      try {
        if (accepted(await postDocument(body, opts))) result.acked += 1;
        else result.refused += 1;
      } catch {
        result.silent += 1;
      }
    }
  };
  await Promise.all(Array.from({ length: Math.max(1, Math.min(opts.concurrency ?? 8, documents.length)) }, worker));
  result.failed = result.refused + result.silent;
  return result;
}

export interface HttpStreamOpts extends HttpOpts {
  /** Pull the next document to send; return null/undefined to end the stream. */
  next: () => string | null | undefined;
  /** Gap (ms) to wait before the NEXT send. */
  gapMs: () => number;
  onSent?: (n: number, body: string) => void;
  /** "AA" for a 2xx answer, "AE" for any other status, as the MLLP stream reports ACKs. */
  onAck?: (code: string) => void;
  signal?: AbortSignal;
}

/**
 * Stream documents to a webhook, paced by absolute deadline as `streamOverMllp`
 * is. Requests overlap, so a slow answer does not hold the pace back. A request
 * that gets no response leaves its document counted as sent and unanswered, and
 * ends the stream with that error, so the caller can back off and start again.
 */
export async function streamOverHttp(opts: HttpStreamOpts): Promise<number> {
  const aborted = (): boolean => opts.signal?.aborted ?? false;
  const inFlight = new Set<Promise<void>>();
  // Held in an object: the assignment happens in a callback, which a `let` would not show the type checker.
  const state: { failure: Error | null } = { failure: null };
  let sent = 0;
  let nextAt = performance.now();
  try {
    while (!aborted()) {
      if (state.failure) throw state.failure;
      if (inFlight.size >= MAX_IN_FLIGHT) {
        await Promise.race(inFlight);
        continue;
      }
      const body = opts.next();
      if (body == null) break;
      const request: Promise<void> = postDocument(body, opts)
        .then((status) => opts.onAck?.(accepted(status) ? "AA" : "AE"))
        .catch((e) => {
          state.failure = e instanceof Error ? e : new Error(String(e));
        })
        .finally(() => inFlight.delete(request));
      inFlight.add(request);
      sent++;
      opts.onSent?.(sent, body);

      nextAt += Math.max(0, opts.gapMs());
      const now = performance.now();
      if (nextAt < now - MAX_LAG_MS) nextAt = now; // long stall — resync, don't burst
      const wait = nextAt - now;
      if (wait > 0 && !aborted()) await sleep(wait);
    }
  } finally {
    if (inFlight.size > 0) await Promise.race([Promise.allSettled([...inFlight]), sleep(ANSWER_LINGER_MS)]);
  }
  if (state.failure && !aborted()) throw state.failure;
  return sent;
}
