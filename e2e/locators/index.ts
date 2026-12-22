import type { LocatorOverrides } from "@inveniosoftware/invenio-e2e";

// Locators of the oarepo deposit form (a wizard with tabs, see pages/depositPage.ts)
// and of the request page its publishing goes through.
declare module "@inveniosoftware/invenio-e2e" {
  interface UploadPageLocators {
    /** tab of the deposit form, by key, e.g. "general-information" */
    formTab: (key: string) => string;
    /** content of a tab; only the active tab's fields are in the page */
    tabContent: (key: string) => string;
    /** the actions of a request's page, where publishing continues */
    requestActions: string;
    /** "Accept" ("Accept and publish") on the request's page, and in its dialog */
    requestAcceptButton: string;
    confirmAcceptButton: string;
  }
  interface PreviewPageLocators {
    /** the resource type label (its title, no id) */
    resourceTypeLabel: string;
  }
}

export const locators: LocatorOverrides = {
  // the dashboard's record title link has no "truncate-lines-2" class
  myDashboardPage: {
    firstRecordDetail: ".item h2.header > a",
  },
  // oarepo-ui's own tombstone page: a table of the removal details, no .error-page
  recordDetailPage: {
    tombstone: "h1:has(> i.lightning.icon) ~ table.ui.table",
  },
  previewPage: {
    resourceTypeLabel: 'span[role="note"][aria-label="Resource type"]',
  },
  uploadPage: {
    formTab: (key) => `[data-testid="form-tab-${key}"]`,
    tabContent: (key) => `[data-testid="tab-content-body-${key}"]`,
    requestActions: "#request-actions",
    requestAcceptButton:
      "#request-actions button.positive:has(> i.checkmark.icon)",
    confirmAcceptButton:
      ".ui.modal.active button.positive:has(> i.checkmark.icon)",
    // the files table row with the checksum, shown once the upload is committed (Uppy's
    // own file list shows the name before that, and a save then misses the file); a
    // multipart upload shows "multipart:…" until the checksum task replaces it by "md5:…"
    uploadedFile: (filename) =>
      `tr:has-text("${filename}"):has-text("md5:"), tr:has-text("${filename}"):has-text("multipart:")`,
    // Uppy has two file inputs: files and folders
    fileInput: 'input[type="file"]:not([webkitdirectory])',
    resourceTypeOptionText: '[role="option"]',
    // the form's actions row, no RDM sidebar: "Submit publish request" and, for a draft
    // with a community, RDM's "Submit for review" with its dialog
    publishButton: 'button[name="publish"]',
    submitReviewButton: 'button[name="SubmitReview"]',
    deleteButton: "button.negative:has(> i.trash.icon)",
    previewButton: 'button[name="preview"]',
    saveFeedback: '[data-testid="form-feedback-inline"]',
    // field errors, or the "saved with validation feedback" message (e.g. missing files)
    validationErrors:
      '.field.error, [data-testid="form-feedback-inline"].warning',
    fullRecordAccessButton: (level) =>
      `[data-testid="tab-content-body-community-and-access"] button[data-testid="protection-buttons-component-${level}"] >> nth=0`,
  },
};
