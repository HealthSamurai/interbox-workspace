import { env } from "@health-samurai/interbox";
import { aidbox, fhirItems, skipUnchanged } from "@health-samurai/interbox/aidbox";
import { pipeline, postgresStore } from "@health-samurai/interbox/chain";
import { limitMissingReferences } from "../../senders/limit-missing-references.ts";
import { fhirSource } from "../../sources/fhir.ts";
import { ehr } from "../../systems/ehr.ts";

pipeline("fhir-to-aidbox")
  .source(
    fhirSource({
      system: ehr,
      searches: ["Encounter?_include=Encounter:subject&_include=Encounter:participant&_include=Encounter:service-provider&_include:iterate=Patient:organization"],
      readReferences: ["Patient", "Practitioner", "Organization", "Location"],
      pollIntervalMs: 60_000,
    }),
  )
  .step((pages) => pages.flatMap((resources) => resources).withAttrs(({ resourceType }) => ({ resource_type: resourceType })))
  .store(postgresStore({ codec: "json" }), { index: { resource_type: "btree" } })
  .step(fhirItems())
  .step(skipUnchanged())
  .sender(
    limitMissingReferences(
      aidbox({
        url: env("AIDBOX_URL"),
        auth: { kind: "basic", user: env("AIDBOX_CLIENT_ID", "root"), password: env("AIDBOX_CLIENT_SECRET") },
        maxRetries: 10,
      }),
    ),
  );
