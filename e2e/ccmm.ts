import type {
  DateEntry,
  Identifier,
  RdmRecordForm,
} from "@inveniosoftware/invenio-e2e";

/** A related resource, added in the "Add manually" dialog. */
export interface RelatedResource {
  /** label of the relation type, e.g. "Cites" */
  relationType: string;
  title: string;
  /** label of the resource type (required), e.g. "Dataset" */
  resourceType: string;
  identifier?: Identifier;
}

/** A geographic location: its name and a point. */
export interface GeoLocation {
  place: string;
  latitude: string;
  longitude: string;
}

/**
 * The CCMM deposit form: the RDM fields it has, and its own. The oarepo deposit and
 * preview pages read the deposition data as this type.
 */
export interface CcmmRecordForm extends RdmRecordForm {
  /** dates with the CCMM-only description */
  dates?: (DateEntry & { description?: string })[];
  relatedResources?: RelatedResource[];
  locations?: GeoLocation[];
}
