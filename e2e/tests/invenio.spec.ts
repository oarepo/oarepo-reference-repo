import {
  accessibilityTests,
  administrationPageTests,
  communityFiltersTests,
  communityMemberVisibilityTests,
  communityMembersTests,
  communityRequestsTests,
  communityRolesTests,
  communitySettingsTests,
  dashboardTests,
  depositionTests,
  errorPagesTests,
  homepageTests,
  loginTests,
  membershipRequestTests,
  newCommunityTests,
  recordAccessTests,
  recordLandingExtrasTests,
  recordLandingPageTests,
  recordsCrudTests,
  recordSharingTests,
  searchTests,
  subcommunityTests,
  collectionTests,
} from "@inveniosoftware/invenio-e2e";

// use the local fixture so that overrides in ../fixtures and ../locators apply
import { test } from "../fixtures";
import { models } from "../models";

// the suites below seed their records in the first model
test.use({ model: models[0] });

homepageTests(test);
accessibilityTests(test);
loginTests(test);
newCommunityTests(test);
administrationPageTests(test);
communityMembersTests(test);
membershipRequestTests(test);
communityRolesTests(test);
communityRequestsTests(test);
communitySettingsTests(test);
communityMemberVisibilityTests(test);
communityFiltersTests(test);
subcommunityTests(test);
collectionTests(test);
searchTests(test);
dashboardTests(test);

// the record suites, once per model
for (const model of models) {
  test.describe(model.name, () => {
    test.use({ model });
    depositionTests(test);
    recordLandingPageTests(test);
    recordsCrudTests(test);
    recordSharingTests(test);
    // oarepo v14 names the exports dcat and jsonld (maintrunk: dcat-ap, json-ld)
    recordLandingExtrasTests(test, {
      exportFormats: ["dcat", "jsonld", "json", "datacite-json"],
    });
    recordAccessTests(test);
    errorPagesTests(test);
  });
}
