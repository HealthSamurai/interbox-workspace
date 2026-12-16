import { defineSystem, env } from "@health-samurai/interbox";
import { fhirSystem } from "@health-samurai/interbox/builtins";

export const ehr = defineSystem(fhirSystem, {
  id: "ehr",
  fhirBaseUrl: env("EHR_FHIR_URL"),
  tokenUrl: env("EHR_FHIR_URL"), // Required, but only "client-secret" and "jwt-assertion" ask it for a token.
  auth: { kind: "basic", user: env("EHR_USER"), password: env("EHR_PASSWORD") },
});
