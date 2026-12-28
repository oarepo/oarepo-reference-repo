import {
  defaultDepositionData,
  type Model,
} from "@inveniosoftware/invenio-e2e";
import type { CcmmRecordForm } from "./ccmm";

// the CCMM form has no related works (it has "related resources"), no references and no
// copyright;
// "metadata-only" is not offered for new uploads (see pages/depositPage.ts), so the
// record needs a file for its preview
const fullRecord: CcmmRecordForm = {
  ...defaultDepositionData.fullRecord,
  relatedIdentifiers: undefined,
  references: undefined,
  copyright: undefined,
  metadataOnly: undefined,
  files: ["Anon.jpg"],
  dates: [
    {
      ...defaultDepositionData.fullRecord.dates[0],
      // oarepo v14 picks dates in the calendar: today is the one it can pick
      date: new Date().toISOString().slice(0, 10),
      description: "E2E date description",
    },
  ],
  relatedResources: [
    {
      relationType: "Cites",
      title: "E2E related resource",
      resourceType: "Dataset",
      identifier: {
        identifier: "https://example.org/e2e-related",
        scheme: "URL",
      },
    },
  ],
  locations: [{ place: "E2E place", latitude: "50.1", longitude: "14.4" }],
};

/*
 * The record models of the repository: the record suites run once per model, the first
 * one is the default for the other suites and holds the app_data fixture records
 * (README "Multiple models").
 */
export const models: Model[] = [
  {
    name: "datasets",
    apiBaseUrl: "/api/datasets",
    uiBaseUrl: "/datasets",
    depositionData: { ...defaultDepositionData, fullRecord },
  },
];
