import {
  addMember,
  communityRoles,
  createCommunity,
  createRecord,
} from "@inveniosoftware/invenio-e2e";
import { APIRequestContext, expect } from "@playwright/test";

import { test } from "../fixtures";
import { models } from "../models";

// Deleting a published record goes through oarepo's "delete_published_record" request
// (oarepo-config workflows): in a community a curator or owner accepts it, outside a
// community it is auto-approved. RDM's direct DELETE is admin-only.
const model = models[0];
test.use({ model });

/**
 * Requests the deletion of a published record and submits the request.
 * ponytail: through the API, the record page has no button for this request (oarepo-ui
 * renders only the publish requests of `request_types`); click it once there is one.
 * @param owner API context of the record's owner.
 * @param id The record's id.
 * @returns The request's status after the submit.
 */
async function requestDeletion(owner: APIRequestContext, id: string) {
  const created = await owner.post(
    `/api/requests/record:${id}/delete_published_record`,
    { data: { payload: { removal_reason: "e2e test" } } },
  );
  expect(created.ok(), await created.text()).toBe(true);
  const { id: requestId } = (await created.json()) as { id: string };
  const submitted = await owner.post(`/api/requests/${requestId}/actions/submit`, {
    data: {},
  });
  expect(submitted.ok(), await submitted.text()).toBe(true);
  return ((await submitted.json()) as { status: string }).status;
}

test.describe("Delete a published record through a request", () => {
  test("Community record: the curator accepts the deletion", async ({
    api,
    apiAs,
    loginAs,
    myDashboardPage,
    page,
    recordDetailPage,
  }) => {
    const curator = await apiAs("curator");
    const owner = await apiAs("submitter");
    const community = await createCommunity(api, {}, { curator });
    await addMember(api, community, owner, communityRoles.submitter);
    const record = await createRecord(owner, { community });

    expect(await requestDeletion(owner, record.id)).toBe("submitted");
    // not deleted until the curator decides
    expect((await owner.get(`${model.apiBaseUrl}/${record.id}`)).status()).toBe(200);

    await loginAs("curator");
    await page.goto("/me/requests");
    await myDashboardPage.acceptRequest(`Delete record (${record.title})`);

    await expectDeleted(await apiAs("admin"), record.id);
    await loginAs("anonymous");
    expect(await recordDetailPage.isAccessible(record.id)).toBe(false);
  });

  test("Individual record: the owner's request is auto-approved", async ({
    apiAs,
    loginAs,
    recordDetailPage,
  }) => {
    const owner = await apiAs("submitter");
    const record = await createRecord(owner);

    expect(await requestDeletion(owner, record.id)).toBe("accepted");

    await expectDeleted(await apiAs("admin"), record.id);
    await loginAs("submitter");
    expect(await recordDetailPage.isAccessible(record.id)).toBe(false);
  });
});

/**
 * Checks that a record is deleted: a tombstone (410) and no longer in the search.
 * ponytail: only the admin gets the 410 tombstone; everyone else gets 403 (RDM: 410 with
 * the tombstone for anyone when it is visible), see oarepo.md.
 * @param admin API context of the admin.
 * @param id The record's id.
 */
async function expectDeleted(admin: APIRequestContext, id: string) {
  const response = await admin.get(`${model.apiBaseUrl}/${id}`);
  expect(response.status()).toBe(410);
  expect(await response.json()).toMatchObject({
    tombstone: { removal_reason: { id: "e2e test" } },
  });
  await expect
    .poll(async () => {
      const found = await admin.get(model.apiBaseUrl, { params: { q: `id:${id}` } });
      return ((await found.json()) as { hits: { total: number } }).hits.total;
    })
    .toBe(0);
}
