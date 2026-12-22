import { createCommunity, createRecord } from "@inveniosoftware/invenio-e2e";
import { APIRequestContext, expect } from "@playwright/test";

import { test } from "../fixtures";
import { models } from "../models";

// oarepo's global collections (invenio.cfg `config.configure_collections()`): the
// sections of the community `COLLECTIONS_COMMUNITY_SLUG` ("global", restricted) search
// the whole repository and are listed at /collections ("Collections" in the menu).
// InvenioRDM has only collections of a community (invenio-e2e `collectionTests`).
test.use({ model: models[0] });

const holderSlug = "global";
const tree = { slug: "e2e", title: "E2E" };

/**
 * Creates the holder community and its "E2E" section unless they exist.
 * ponytail: on demand in the test; a fixture in app_data if more tests need it.
 * @param admin API context of the superuser.
 * @returns Base URL of the holder's collection trees API.
 */
async function prepareHolder(admin: APIRequestContext): Promise<string> {
  let holder = await admin.get(`/api/communities/${holderSlug}`);
  if (holder.status() === 404) {
    const created = await admin.post("/api/communities", {
      data: {
        slug: holderSlug,
        metadata: { title: "Global collections" },
        access: { visibility: "restricted" },
      },
    });
    expect(created.ok(), await created.text()).toBe(true);
    holder = await admin.get(`/api/communities/${holderSlug}`);
  }
  const { id } = (await holder.json()) as { id: string };
  const trees = `/api/communities/${id}/collection-trees`;
  if ((await admin.get(`${trees}/${tree.slug}`)).status() === 404) {
    const created = await admin.post(trees, { data: tree });
    expect(created.ok(), await created.text()).toBe(true);
  }
  return trees;
}

test.describe("Global collections", () => {
  test("A global collection lists records from the whole repository", async ({
    api,
    apiAs,
    communityDetailPage,
    loginAs,
    page,
  }) => {
    const admin = await apiAs("admin");
    const trees = await prepareHolder(admin);
    const community = await createCommunity(api);
    const word = `global${community.slug.replace(/-/g, "")}`; // unique
    const [inCommunity, alone, other] = await Promise.all([
      createRecord(api, { community, title: `E2E ${word} in a community` }),
      createRecord(api, { title: `E2E ${word} in no community` }),
      createRecord(api, { title: "E2E record outside the collection" }),
    ]);
    const collection = { slug: word, title: `Collection ${word}` };

    // the admin makes the collection in the settings of the holder community
    await loginAs("admin");
    await communityDetailPage.openPage(holderSlug, "settings/collections");
    await communityDetailPage.createCollection(
      tree.title,
      collection.title,
      collection.slug,
      `metadata.title:${word}`,
    );

    try {
      // anyone finds it through the "Collections" menu, though the holder is restricted
      await loginAs("anonymous");
      await page.goto("/");
      await page
        .locator('#invenio-menu .item > a[href="/collections"]')
        .click();
      await communityDetailPage
        .collectionLink(tree.slug, collection.slug)
        .click();
      await expect(page).toHaveURL(
        new RegExp(`/collections/${tree.slug}/${collection.slug}(\\?|$)`),
      );

      // the records matching the query, in a community or not; no others
      await expect(
        communityDetailPage.collectionRecord(inCommunity.id),
      ).toBeVisible();
      await expect(
        communityDetailPage.collectionRecord(alone.id),
      ).toBeVisible();
      await expect(communityDetailPage.collectionRecord(other.id)).toHaveCount(
        0,
      );
    } finally {
      // the section holds at most 100 collections (COLLECTIONS_MAX_COLLECTIONS_PER_TREE)
      await admin.delete(
        `${trees}/${tree.slug}/collections/${collection.slug}`,
      );
    }
  });
});
