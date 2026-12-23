import {
  type Contributor,
  type DateEntry,
  DepositPage,
  apiPath,
  type ExpectedError,
  type AdditionalText,
  type RecordForm,
  type FieldValue,
  type FileObject,
  type Funding,
  type Identifier,
  switchUser,
} from "@inveniosoftware/invenio-e2e";
import { expect, type Locator, Request, test } from "@playwright/test";
import type { CcmmRecordForm, GeoLocation, RelatedResource } from "../ccmm";

/** Tabs of the deposit form that the bundled tests use. */
type Tab =
  | "community-and-access"
  | "files"
  | "general-information"
  | "funding"
  | "alternative-identifiers"
  | "related-works"
  | "locations";

/**
 * The oarepo deposit form: a wizard whose tabs render only their own fields (switching
 * tabs saves the draft), and publishing through a publish request that the test user
 * (role direct-publisher) accepts.
 */
export class OarepoDepositPage extends DepositPage {
  /** id of the draft being published, for opening its landing page afterwards */
  private draftId = "";
  /** draft saves still waiting for their answer (see `settleSaves`) */
  private pendingSaves?: Set<Request>;

  /** Whether a request saves the draft (creates it or updates it). */
  private isSave(r: Request): boolean {
    const api = apiPath(this.model);
    return (
      ["POST", "PUT"].includes(r.method()) &&
      new RegExp(`^${api}(/[^/]+/draft)?$`).test(new URL(r.url()).pathname)
    );
  }

  /**
   * Waits until no draft save is running. Each save's answer resets the form to the
   * saved draft, so what is typed before a (slow) save answers is lost.
   */
  private async settleSaves(): Promise<void> {
    if (!this.pendingSaves) {
      const pending = (this.pendingSaves = new Set<Request>());
      this.page.on("request", (r) => {
        if (this.isSave(r)) pending.add(r);
      });
      const done = (r: Request) => pending.delete(r);
      this.page.on("requestfinished", done);
      this.page.on("requestfailed", done);
    }
    while (this.pendingSaves.size)
      await Promise.all([...this.pendingSaves].map((r) => r.response().catch(() => null)));
  }

  /**
   * Activates a tab of the form (if it is not active yet).
   * @param tab Tab key.
   */
  async openTab(tab: Tab): Promise<void> {
    const content = this.page.locator(this.locators.uploadPage.tabContent(tab));
    if (await content.isVisible()) return;
    // the switch saves the draft; a new draft then moves to its own URL, and the form
    // resets to the saved draft when a save answers: wait for the save this click starts
    // and for any other one still running (e.g. a dialog's, which may answer later), so
    // no answer arrives after we type (not "networkidle": the files tab polls)
    await this.settleSaves();
    const api = apiPath(this.model);
    const saved = this.page
      .waitForRequest((r) => this.isSave(r), { timeout: 10_000 })
      .then((r) => r.response())
      .catch(() => undefined);
    const preselected =
      /\/uploads\/new\b/.test(this.page.url()) &&
      !!(await this.page
        .locator('input[name="deposits-draft-community"]')
        .getAttribute("value", { timeout: 1_000 })
        .catch(() => null));
    // a new draft of a user with communities gets one preselected (PUT …/draft/review),
    // then the form reloads the draft (GET …/draft) and resets what was typed meanwhile
    const reloaded = this.page
      .waitForResponse(
        (r) =>
          r.request().method() === "GET" &&
          new RegExp(`^${api}/[^/]+/draft$`).test(new URL(r.url()).pathname),
        { timeout: 3_000 },
      )
      .catch(() => undefined);
    await this.page.locator(this.locators.uploadPage.formTab(tab)).click();
    // ponytail: a switch without changes may not save; then this waits the 10 s out
    await saved;
    await this.settleSaves();
    await this.page.waitForURL(/\/uploads\/(?!new\b)[^/?]+/);
    if (preselected) await reloaded;
    await content.waitFor();
  }

  // fields, each on its tab

  /**
   * Fills a simple field on the tab that has it (the active one, else the
   * first that shows it): the steps need not know the tabs of the model's form.
   * @param path Formik path of the field.
   * @param value See `FieldValue`.
   */
  async fillField(path: string, value: FieldValue): Promise<void> {
    const { uploadPage } = this.locators;
    const field = this.page
      .locator(uploadPage.input(path))
      .or(this.page.locator(uploadPage.dropdown(path)));
    // ponytail: tries the tabs in order, each switch saves (up to 10 s without changes);
    // a path → tab map in the model when forms get long
    const tabs = this.page.locator('[data-testid^="form-tab-"]');
    for (const key of await tabs.evaluateAll((els) =>
      els.map((el) =>
        el.getAttribute("data-testid")!.slice("form-tab-".length),
      ),
    )) {
      if (await field.count()) break;
      await this.openTab(key as Tab);
    }
    await super.fillField(path, value);
  }

  async fillTitle(title: string): Promise<void> {
    await this.openTab("general-information");
    await super.fillTitle(title);
  }

  async selectResourceType(id: string): Promise<void> {
    await this.openTab("general-information");
    await super.selectResourceType(id);
  }

  async addCreator(data: {
    givenName?: string;
    familyName?: string;
  }): Promise<void> {
    await this.openTab("general-information");
    await super.addCreator(data);
  }

  async fillPublicationDate(date?: string): Promise<void> {
    await this.openTab("general-information");
    const input = this.page.locator(
      this.locators.uploadPage.publicationDateField,
    );
    if (await input.isEditable()) await super.fillPublicationDate(date);
    else await this.pickToday(input, date);
  }

  /**
   * oarepo v14: the date inputs are read-only, a date is picked in the calendar.
   * ponytail: only today's date; navigate the month/year dropdowns if another is needed
   * @param input The date input.
   * @param date The date wanted, today when not given.
   */
  private async pickToday(input: Locator, date?: string): Promise<void> {
    const today = new Date().toISOString().slice(0, 10);
    if (date && date !== today)
      throw new Error(
        `read-only date input: only today (${today}) can be picked`,
      );
    await input.click();
    await this.page.locator(".react-datepicker__day--today").click();
    await expect(input).not.toHaveValue("");
  }

  async fillDescription(text: string): Promise<void> {
    await this.openTab("general-information");
    await super.fillDescription(text);
  }

  async addContributor(contributor: Contributor): Promise<void> {
    await this.openTab("general-information");
    await super.addContributor(contributor);
  }

  async addSubject(keyword: string): Promise<void> {
    await this.openTab("general-information");
    await super.addSubject(keyword);
  }

  async addLicense(title: string): Promise<void> {
    await this.openTab("general-information");
    await super.addLicense(title);
  }

  async addDate(
    index: number,
    entry: DateEntry & { description?: string },
  ): Promise<void> {
    await this.openTab("general-information");
    const path = `metadata.dates.${index}`;
    await this.addRow("metadata.dates", "Add date", `${path}.date`);
    const input = this.page.locator(
      this.locators.uploadPage.input(`${path}.date`),
    );
    if (await input.isEditable()) await super.addDate(index, entry);
    else {
      // v14 starts in Range mode: switch to Single first
      await this.page
        .locator(".ui.datepicker.field", { has: input })
        .locator(".ui.buttons > .button")
        .first()
        .click();
      await this.pickToday(input, entry.date);
      await this.selectOption(
        this.locators.uploadPage.dropdown(`${path}.type`),
        entry.type,
      );
    }
    if (entry.description)
      await this.fillField(
        `metadata.dates.${index}.description`,
        entry.description,
      );
  }

  async addAdditionalTitle(
    index: number,
    entry: AdditionalText,
  ): Promise<void> {
    await this.openTab("general-information");
    await super.addAdditionalTitle(index, entry);
  }

  async addAdditionalDescription(
    index: number,
    entry: AdditionalText,
  ): Promise<void> {
    await this.openTab("general-information");
    await super.addAdditionalDescription(index, entry);
  }

  // the CCMM fields

  /**
   * Fills the RDM fields, then the CCMM ones.
   * @param form A `CcmmRecordForm`.
   */
  async fill(form: RecordForm): Promise<void> {
    const f = form as CcmmRecordForm;
    await super.fill(f);
    for (const resource of f.relatedResources ?? [])
      await this.addRelatedResource(resource);
    for (const [i, location] of (f.locations ?? []).entries())
      await this.addLocation(i, location);
  }

  /**
   * Adds a related resource in the "Add manually" dialog (a form of its own, with the
   * record's Formik paths).
   * @param resource The relation, title and identifier.
   */
  async addRelatedResource(resource: RelatedResource): Promise<void> {
    const { uploadPage } = this.locators;
    await this.openTab("related-works");
    await this.openModal(
      this.page.locator(
        uploadPage.fieldButton("metadata.related_resources", "Add manually"),
      ),
    );
    const modal = this.page.locator(uploadPage.modal);
    await this.selectOption(
      `${uploadPage.modal} ${uploadPage.dropdown("metadata.relation_type")}`,
      resource.relationType,
    );
    await modal
      .locator(uploadPage.input("metadata.title"))
      .fill(resource.title);
    await this.selectOption(
      `${uploadPage.modal} ${uploadPage.dropdown("metadata.resource_type")}`,
      resource.resourceType,
    );
    if (resource.identifier) {
      await modal
        .locator(uploadPage.input("metadata.identifiers.0.identifier"))
        .fill(resource.identifier.identifier);
      await this.selectOption(
        `${uploadPage.modal} ${uploadPage.dropdown("metadata.identifiers.0.scheme")}`,
        resource.identifier.scheme,
      );
    }
    await modal.locator('button[name="submit"]:text-is("Save")').click();
    await expect(modal).toHaveCount(0);
  }

  /**
   * Adds a location by its name and coordinates (not on the map).
   * @param index Position of the location in the form.
   * @param location The name and the point.
   */
  async addLocation(index: number, location: GeoLocation): Promise<void> {
    await this.openTab("locations");
    const path = `metadata.locations.features.${index}`;
    await this.addRow("metadata.locations", "Add location", `${path}.place`);
    await this.fillField(`${path}.place`, location.place);
    await this.fillField(`${path}.geometry.coordinates.1`, location.latitude);
    await this.fillField(`${path}.geometry.coordinates.0`, location.longitude);
  }

  async addIdentifier(index: number, entry: Identifier): Promise<void> {
    await this.openTab("alternative-identifiers");
    await super.addIdentifier(index, entry);
  }

  async addFunding(funding: Funding): Promise<void> {
    await this.openTab("funding");
    await super.addFunding(funding);
  }

  /**
   * Files are enabled by default, so only "metadata-only" needs the toggle. The form
   * shows it only with the permission `can_manage_files`, which this repository's
   * workflows deny for new uploads: then this fails waiting for the toggle.
   * @param checked True for a metadata-only record.
   */
  async fillMetadataOnly(checked: boolean): Promise<void> {
    if (!checked) return;
    await this.openTab("files");
    await super.fillMetadataOnly(checked);
  }

  async importPreviousFiles(): Promise<void> {
    await this.openTab("files");
    await super.importPreviousFiles();
  }

  async uploadFile(file: string | FileObject): Promise<void> {
    await this.openTab("files");
    await super.uploadFile(file);
  }

  async setFullRecordAccess(level: "restricted" | "public"): Promise<void> {
    await this.openTab("community-and-access");
    await super.setFullRecordAccess(level);
  }

  async setFilesOnlyAccess(level: "restricted" | "public"): Promise<void> {
    await this.openTab("community-and-access");
    await super.setFilesOnlyAccess(level);
  }

  async enableEmbargo(enabled: boolean): Promise<void> {
    await this.openTab("community-and-access");
    await super.enableEmbargo(enabled);
  }

  /** The field errors are shown on their tab: all the required fields are on the general one. */
  async verifyErrorMessages(
    expectedErrors: ExpectedError[],
    onlyThese = true,
  ): Promise<void> {
    await this.openTab("general-information");
    await super.verifyErrorMessages(expectedErrors, onlyThese);
  }

  // publishing: the button submits a request (a publish request, or with a community
  // the community submission) and opens the request's page

  /**
   * Submits the publish request, or the community submission (confirming RDM's
   * "Submit for review" dialog). Ends on the request's page, or on the form when it
   * shows validation errors instead.
   */
  async clickPublish(): Promise<void> {
    const { uploadPage } = this.locators;
    this.draftId = this.page.url().match(/\/uploads\/([^/?]+)/)?.[1] ?? "";
    const button = this.page.locator(uploadPage.publishButton);
    await expect(button).toBeEnabled();
    await button.click();
    // the publish request's page, or the form with its validation errors
    await this.page
      .locator(`${uploadPage.requestActions}, ${uploadPage.validationErrors}`)
      .first()
      .waitFor();
  }

  /** RDM's "Submit for review" dialog; ends on the page of the community-submission request. */
  async submitToCommunity(): Promise<void> {
    const { uploadPage } = this.locators;
    this.draftId = this.page.url().match(/\/uploads\/([^/?]+)/)?.[1] ?? "";
    await this.page.locator(uploadPage.submitReviewButton).click();
    const confirm = this.page.locator(uploadPage.confirmSubmitReviewButton);
    await confirm.waitFor();
    const unticked = this.page.locator(uploadPage.submitReviewCheckbox);
    while ((await unticked.count()) > 0) await unticked.first().click();
    await confirm.click();
    await this.page.locator(uploadPage.requestActions).waitFor();
  }

  /**
   * Accepts the request on its page and opens the published record. A request to the
   * record's community (CommunityWorkflow: its curators) is accepted by the worker's
   * curator user, who must be the community's curator; the user is switched back after.
   */
  async confirmPublication(): Promise<void> {
    const context = this.page.context();
    const requestId = this.page.url().match(/\/requests\/([^/?#]+)/)?.[1];
    const response = await this.page.request.get(`/api/requests/${requestId}`);
    expect(response.ok(), `request ${requestId}`).toBeTruthy();
    const { receiver } = (await response.json()) as {
      receiver: Record<string, string>;
    };
    const ownCookies =
      "community" in receiver || "community_role" in receiver
        ? await context.cookies()
        : undefined;
    if (ownCookies) {
      const url = this.page.url();
      // (switchUser leaves the page: open it again)
      await switchUser(context, "curator", test.info().parallelIndex);
      await this.page.goto(url);
    }
    await this.page
      .locator(this.locators.uploadPage.requestAcceptButton)
      .click();
    await this.clickAndWaitForApi(
      this.page.locator(this.locators.uploadPage.confirmAcceptButton),
      /^POST \/api\/requests\/[^/]+\/actions\/accept$/,
    );
    if (ownCookies) {
      await context.clearCookies();
      await context.addCookies(ownCookies);
    }
    // the request page reloads itself after the accept (invenio-requests
    // updateRequestAfterAction) and aborts a goto started before that reload
    await expect(async () => {
      await this.page.goto(`${this.model.uiBaseUrl}/records/${this.draftId}`, {
        timeout: 5_000,
      });
    }).toPass({ timeout: 30_000 });
    await this.availablePages.recordDetailPage.validatePageLoaded();
  }

  async confirmPublicationIfPresent(): Promise<void> {
    if (/\/me\/requests\//.test(this.page.url()))
      await this.confirmPublication();
  }
}
