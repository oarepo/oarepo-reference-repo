import {
  communityRoles,
  test as invenio_test,
  registerPages,
  seedSteps,
  updateLocators,
} from "@inveniosoftware/invenio-e2e";
import { APIRequestContext, expect } from "@playwright/test";

import { locators } from "../locators";
import { OarepoDepositPage } from "../pages/depositPage";
import { OarepoPreviewPage } from "../pages/previewPage";

async function ok<T>(
  response: Awaited<ReturnType<APIRequestContext["get"]>>,
  what: string,
) {
  expect(
    response.ok(),
    `${what}: ${response.status()} ${await response.text()}`,
  ).toBe(true);
  return (await response.json()) as T;
}

// oarepo's community roles (oarepo_config communities.py): "submitter" instead of RDM's
// "manager"; only curators and owners manage the records and read the restricted ones
// (CommunityWorkflow record_manage_community_roles, read_restricted_community_roles)
Object.assign(communityRoles, {
  submitter: "submitter",
  all: [
    { id: "reader", canEdit: false, canReadRestricted: false },
    { id: "submitter", canEdit: false, canReadRestricted: false },
    { id: "curator", canEdit: true, canReadRestricted: true },
    { id: "owner", canEdit: true, canReadRestricted: true },
  ],
});

// A record in a community (CommunityWorkflow) is published only through a publish request
// ("publish_new_version", "publish_changed_metadata") that the community's curator
// accepts; records outside communities are published directly (role direct-publisher).
const publishDirectly = seedSteps.publish;
seedSteps.publish = async (api, draftId, reviewer) => {
  if (!reviewer) return publishDirectly(api, draftId);
  const applicable = await ok<{ hits: { hits: { type_id: string }[] } }>(
    await api.get("/api/requests/applicable", {
      params: { topic: `record:${draftId}` },
    }),
    "applicable requests",
  );
  const type = applicable.hits.hits
    .map((hit) => hit.type_id)
    .find((id) => id.startsWith("publish_"));
  expect(type, `a publish request for draft ${draftId}`).toBeTruthy();
  const request = await ok<{ id: string; status: string }>(
    await api.post(`/api/requests/record:${draftId}/${type}`, { data: {} }),
    `create ${type}`,
  );
  if (request.status === "created")
    await ok(
      await api.post(`/api/requests/${request.id}/actions/submit`, {
        data: {},
      }),
      `submit ${type}`,
    );
  await ok(
    await reviewer.post(`/api/requests/${request.id}/actions/accept`, {
      data: {},
    }),
    `accept ${type}`,
  );
};

// A community created through the UI (e.g. a new subcommunity) gets no workflow of its
// own: set its allowed and default workflow (the CommunityWorkflow, "community" in
// invenio.cfg) before records are added. ponytail: the configured default only, read
// it from the parent if communities ever get other workflows.
seedSteps.prepareCommunity = async (admin, community) => {
  const url = `/api/communities/${community.id}`;
  const current = await ok<Record<string, unknown>>(
    await admin.get(url),
    "read community",
  );
  await ok(
    await admin.put(url, {
      data: {
        ...current,
        custom_fields: {
          workflow: "community",
          allowed_workflows: ["community"],
        },
      },
    }),
    "set community workflow",
  );
};

export const test = invenio_test.extend({
  // Replace the locators within invenio-e2e with customized ones
  locators: updateLocators(locators),
  // the oarepo deposit form (tabs, publishing through a request) and its preview
  ...registerPages({
    depositPage: OarepoDepositPage,
    previewPage: OarepoPreviewPage,
  }),
});
