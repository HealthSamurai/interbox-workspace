import type { FhirSystem } from "@health-samurai/interbox/builtins";
import type { Bundle, BundleEntry, Resource } from "@health-samurai/interbox/fhir";

export interface FhirServerOptions {
  /** The server ignores `_sort` and answers in the order the resources were created, as a server may. */
  readonly ignoresSort?: boolean;
  /** Its `self` link lists `_sort` all the same. */
  readonly claimsSort?: boolean;
  readonly withoutVersions?: boolean;
  /** The server leaves out `search.mode`, which FHIR does not require. */
  readonly withoutModes?: boolean;
  /** The `next` link keeps the search in it, as Aidbox's does. Without it the link is the base URL with a token, as HAPI's is. */
  readonly nextKeepsSearch?: boolean;
  /** The server answers at most this many resources a page, whatever `_count` asks, as a server may. */
  readonly maxCount?: number;
  /** The server ignores `_id`, as a server may ignore a parameter. */
  readonly ignoresId?: boolean;
}

export const SERVER_START = Date.parse("2026-12-01T10:00:00Z");

export const BASE = "https://ehr.example.com/fhir/";

/** The fields of the search parameters an `_include` names, where the two differ. */
const FIELDS: Readonly<Record<string, string>> = { organization: "managingOrganization" };

interface Paged {
  readonly search: string;
  readonly offset: number;
}

/**
 * A FHIR server in memory. It pages by offset over the live data, as Aidbox does, so a write between two pages moves the rest. HAPI pages over what its first page found.
 * `_include=Encounter:subject` follows the `subject` field, and `:iterate` goes on from the resources already included.
 * fhir-server.contract.test.ts checks what it claims about Aidbox and HAPI against them.
 */
export class FhirServer {
  /** The searches asked for, decoded. One that followed a `next` link ends in `from <offset>`. */
  readonly requests: string[] = [];
  readonly #resources = new Map<string, Resource>();
  readonly #paged: Paged[] = [];
  readonly #faults = new Map<string, string>();
  #now = SERVER_START;

  constructor(private readonly options: FhirServerOptions = {}) {}

  /** Moves the server's clock, which each `put` also moves by a second. */
  pass(ms: number): void {
    this.#now += ms;
  }

  put(resourceType: Resource["resourceType"], id: string, fields: object = {}, { lastUpdated }: { lastUpdated?: string } = {}): string {
    const key = `${resourceType}/${id}`;
    const version = Number(this.#resources.get(key)?.meta?.versionId ?? 0) + 1;
    this.pass(1_000);
    const instant = lastUpdated ?? new Date(this.#now).toISOString();
    this.#resources.set(key, { resourceType, id, ...fields, meta: { versionId: String(version), lastUpdated: instant } });
    return instant;
  }

  /** Requests for `type` fail with an error of `kind`, as a system's error carries it, until `recover`. */
  fail(type: string, kind: string): void {
    this.#faults.set(type, kind);
  }

  recover(): void {
    this.#faults.clear();
  }

  get system(): FhirSystem {
    return { get: async (path: string) => this.#get(path) } as unknown as FhirSystem;
  }

  #get(path: string): Bundle | undefined {
    const url = new URL(path.replace(/^\/+/, ""), BASE);
    if (!url.href.startsWith(BASE)) throw new Error(`refused: the path must stay under ${BASE}, and resolved to ${url.href}`);
    const token = url.searchParams.get("_page");
    const { search, offset } = token === null ? { search: url.href.slice(BASE.length), offset: 0 } : this.#paged[Number(token)]!;
    return this.#search(search, offset);
  }

  #search(search: string, offset: number): Bundle | undefined {
    const { ignoresSort = false, claimsSort = !ignoresSort, withoutModes = false, nextKeepsSearch = false, maxCount = Infinity, ignoresId = false } = this.options;
    const { pathname, searchParams: params } = new URL(search, BASE);
    const type = pathname.split("/").at(-1)!;
    this.requests.push(`${decodeURIComponent(search)}${offset === 0 ? "" : ` from ${offset}`}`);
    const kind = this.#faults.get(type);
    if (kind !== undefined) throw Object.assign(new Error(`${type} is down`), { kind });
    if (params.has("unknown")) return undefined;

    const bounds = params.getAll("_lastUpdated");
    if (bounds.filter((bound) => bound.startsWith("ge")).length > 1) throw new Error("400: two lower bounds");
    const found = [...this.#resources.values()]
      .filter(({ resourceType }) => resourceType === type)
      .filter((resource) => !params.has("status") || (resource as { status?: string }).status === params.get("status"))
      .filter(({ id }) => ignoresId || !params.has("_id") || params.get("_id")!.split(",").includes(id!))
      .filter(({ meta }) => bounds.every((bound) => {
        const behind = Date.parse(meta!.lastUpdated!) - Date.parse(bound.slice(2));
        return bound.startsWith("ge") ? behind >= 0 : behind < 0;
      }));
    if (!ignoresSort) found.sort((a, b) => Date.parse(a.meta!.lastUpdated!) - Date.parse(b.meta!.lastUpdated!) || a.id!.localeCompare(b.id!));

    const end = offset + Math.min(Number(params.get("_count") ?? 20), maxCount);
    const matches = found.slice(offset, end);
    const entry = (mode: "match" | "include") => (resource: Resource): BundleEntry => ({ resource: this.#shown(resource), ...(withoutModes ? {} : { search: { mode } }) });
    const self = offset > 0 ? "?_page=0" : claimsSort ? search : type;
    const next = `${nextKeepsSearch ? search + "&" : "?"}_page=${this.#paged.push({ search, offset: end }) - 1}`;
    return {
      resourceType: "Bundle",
      type: "searchset",
      link: [{ relation: "self", url: BASE + self }, ...(end < found.length ? [{ relation: "next", url: nextKeepsSearch ? BASE + next : BASE.slice(0, -1) + next }] : [])],
      entry: [...matches.map(entry("match")), ...this.#included(matches, params).map(entry("include")), { resource: { resourceType: "OperationOutcome" }, search: { mode: "outcome" } }],
    };
  }

  #included(matches: readonly Resource[], params: URLSearchParams): Resource[] {
    const follow = (from: readonly Resource[], includes: readonly string[]): Resource[] =>
      includes.flatMap((include) => {
        const [type, param] = include.split(":") as [string, string];
        return from.filter(({ resourceType }) => resourceType === type).flatMap((resource) => {
          const { reference } = (resource as unknown as Record<string, { reference?: string }>)[FIELDS[param] ?? param] ?? {};
          return this.#resources.get(reference ?? "") ?? [];
        });
      });
    const direct = follow(matches, params.getAll("_include"));
    return [...new Set([...direct, ...follow(direct, params.getAll("_include:iterate"))])];
  }

  #shown({ meta, ...resource }: Resource): Resource {
    return { ...resource, meta: this.options.withoutVersions ? { lastUpdated: meta!.lastUpdated } : meta } as Resource;
  }
}
