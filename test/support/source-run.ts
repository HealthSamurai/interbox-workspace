import type { ChainSource, SourceDefinition, SourceRunContext, State, StateHandle } from "@health-samurai/interbox/chain";

interface Declared {
  readonly config: Readonly<Record<string, unknown>>;
  readonly definition: SourceDefinition;
}

/** Runs a pull source as the engine does: what `state` sets is saved by the next `receive`, together with its input, or not at all. */
export class SourceRun<Row> {
  readonly received: Row[] = [];
  /** Called with each input before it is stored. Throw to refuse it. */
  onReceive: (input: Row) => void | Promise<void> = () => undefined;
  readonly #saved = new Map<string, unknown>();
  readonly #stop = new AbortController();
  #unsaved = new Map<string, unknown>();

  /** Assign another source to go on as after an edit of the pipeline: the saved state stays. */
  constructor(public source: ChainSource<Row>) {}

  /** One poll of a source that has just started, so nothing but the saved state carries over from the poll before. */
  async poll(): Promise<void> {
    const { config, definition } = this.source as unknown as Declared;
    if (definition.kind !== "pull") throw new Error("not a pull source");
    this.#unsaved.clear();
    await (await definition.start(config, this.#context() as SourceRunContext<unknown>))();
  }

  /** Tells the source to stop, as the engine does at shutdown or on a workspace reload. */
  stop(): void {
    this.#stop.abort();
  }

  #context(): SourceRunContext<Row> {
    return {
      signal: this.#stop.signal,
      ready: () => undefined,
      state: <V>(handle: StateHandle<V>) => this.#state(handle),
      receive: async (input) => {
        const writes = this.#unsaved;
        this.#unsaved = new Map();
        await this.onReceive(input);
        for (const [key, value] of writes) this.#saved.set(key, value);
        this.received.push(input);
        return { received: 1, skipped: 0 };
      },
    };
  }

  #state<V>({ namespace }: StateHandle<V>): State<V> {
    const nameOf = (key: string): string => `${namespace}/${key}`;
    const read = (key: string): V | null => (this.#unsaved.get(nameOf(key)) ?? this.#saved.get(nameOf(key)) ?? null) as V | null;
    return {
      get: (async (keys: string | readonly string[]) =>
        typeof keys === "string" ? read(keys) : new Map(keys.flatMap((key) => (read(key) === null ? [] : [[key, read(key)]])))) as State<V>["get"],
      set: (entries: string | Iterable<readonly [string, V]>, value?: V) => {
        for (const [key, set] of typeof entries === "string" ? [[entries, value] as const] : entries) this.#unsaved.set(nameOf(key), set);
      },
      del: () => {
        throw new Error("the sources under test delete no state");
      },
    };
  }
}
