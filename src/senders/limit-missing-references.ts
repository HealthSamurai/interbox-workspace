import { retry, type ItemOutcome, type Sender } from "@health-samurai/interbox/chain";

/**
 * A resource that references what the destination does not have is tried `maxRetries` times, and then its unit ends at `error`.
 * Without this the Aidbox sender tries it again without limit.
 */
export function limitMissingReferences<Item>(sender: Sender<Item>): Sender<Item> {
  return {
    ...sender,
    run: async (ctx, seeds) => {
      const { items } = await sender.run(ctx, seeds);
      return { items: items.map(({ id, outcome }) => ({ id, outcome: retryMissingReference(outcome) })) };
    },
  };
}

function retryMissingReference(outcome: ItemOutcome): ItemOutcome {
  return typeof outcome === "object" && "wait" in outcome && outcome.wait.kind === "sender/reference_missing" ? retry(outcome.wait) : outcome;
}
