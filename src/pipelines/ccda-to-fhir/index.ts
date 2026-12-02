import { env } from "@health-samurai/interbox";
import { aidbox, fhirItems, skipUnchanged } from "@health-samurai/interbox/aidbox";
import { defineStep, pipeline, postgresStore, webhookSource, type Batch } from "@health-samurai/interbox/chain";
import type { Resource } from "@health-samurai/interbox/fhir";
import { convertedUnit, type ConvertedUnit } from "../../mappers/ccda-to-fhir/index.ts";

// The switch. `true` repairs what the Aidbox C-CDA module wrote that is not FHIR R4,
// so Aidbox accepts every resource. `false` sends what that module produced as it was,
// and a resource Aidbox refuses fails its unit.
const VALID_FHIR = true;

const ccdaConverted = defineStep("ccda.convert", (documents: Batch<string>) =>
  documents.map((text) => convertedUnit(text, { validFhir: VALID_FHIR })).withAttrs((unit) => unit.attrs),
);

const ccdaStored = defineStep("ccda.stored-resources", (units: Batch<ConvertedUnit>) =>
  units.flatMap((unit) => unit.resources as unknown as Resource[]),
);

pipeline("ccda-to-fhir")
  .source(webhookSource({ path: "/ccda-to-fhir" }))
  .store(postgresStore({ codec: "text" }), {
    index: { patient_id: "btree", document_type: "btree" },
  })
  .step(ccdaConverted)
  .step(ccdaStored)
  .step(fhirItems())
  .step(skipUnchanged())
  .sender(
    aidbox({
      url: env("AIDBOX_URL"),
      auth: { kind: "basic", user: env("AIDBOX_CLIENT_ID", "root"), password: env("AIDBOX_CLIENT_SECRET") },
    }),
  );
