import { PreviewPage, type RdmRecordForm } from "@inveniosoftware/invenio-e2e";
import { expect } from "@playwright/test";
import type { CcmmRecordForm } from "../ccmm";

/** The oarepo preview / landing page. */
export class OarepoPreviewPage extends PreviewPage {
  /**
   * The RDM texts and the CCMM ones.
   * @param form A `CcmmRecordForm`.
   * @returns The texts, one per value.
   */
  metadataTexts(form: RdmRecordForm): string[] {
    const f = form as CcmmRecordForm;
    return [
      ...super.metadataTexts(f),
      ...(f.dates ?? []).flatMap((d) => (d.description ? [d.description] : [])),
      // the landing page shows a related resource's identifier and its relation type as
      // the raw id ("cites"), not its title nor the relation's label
      ...(f.relatedResources ?? []).flatMap((r) =>
        r.identifier ? [r.identifier.identifier] : [],
      ),
      ...(f.locations ?? []).map((l) => l.place),
    ];
  }

  /**
   * oarepo shows the resource type as a label with its title only (no search link with
   * the id), so the expected title is looked up in the vocabulary.
   * @param id Expected resource type id, e.g. "dataset".
   */
  async verifyResourceType(id: string): Promise<void> {
    const response = await this.page.request.get(
      `/api/vocabularies/resourcetypes/${id}`,
    );
    expect(response.ok(), `resource type "${id}"`).toBeTruthy();
    const { title } = (await response.json()) as {
      title: Record<string, string>;
    };
    // ponytail: the English title; take the page's language if the tests ever run in another
    await expect(
      this.page.locator(this.locators.previewPage.resourceTypeLabel),
    ).toHaveText(title.en);
  }
}
