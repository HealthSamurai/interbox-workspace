import { env } from "@health-samurai/interbox";
import { defineStep, pipeline, postgresStore, webhookSource, type Batch } from "@health-samurai/interbox/chain";
import { aidboxTransactions } from "../../senders/aidbox-transactions.ts";
import { patientKey, transactionOf } from "./bundle.ts";

/** Bundles with one key are sent one at a time, in the order they came. For one order across all patients, use one key: `{ key: "all" }`. */
const bundleItem = defineStep("bundle.item", (messages: Batch<string>) =>
  messages.map((text) => transactionOf(text)).withMeta((bundle) => ({ key: patientKey(bundle) })),
);

pipeline("bundle-to-aidbox")
  .source(webhookSource({ path: "/bundle-to-aidbox", secret: env("BUNDLE_WEBHOOK_SECRET") }))
  .store(postgresStore({ codec: "text" }))
  .step(bundleItem)
  .sender(
    aidboxTransactions({
      url: env("AIDBOX_URL"),
      auth: { kind: "basic", user: env("AIDBOX_CLIENT_ID", "root"), password: env("AIDBOX_CLIENT_SECRET") },
    }),
  );
