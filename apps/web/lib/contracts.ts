import type { components, operations } from "../../../packages/shared/generated/api-types";

export type ApiEnvelope<T> = {
  data?: T | null;
  error?: components["schemas"]["ApiError"] | null;
  meta?: components["schemas"]["ResponseMeta"] | null;
};

export type ResourceSummary = components["schemas"]["ResourceSummary"];
export type ResourceResponse = components["schemas"]["ResourceResponse"];
export type ResourceType = components["schemas"]["ResourceType"];
export type ResourceSortOption = components["schemas"]["ResourceSortOption"];
export type SourceType = components["schemas"]["SourceType"];
export type PersonalResourceStatus = components["schemas"]["PersonalResourceStatus"];
export type TagFacet = components["schemas"]["TagFacet"];
export type TagResponse = components["schemas"]["TagResponse"];
export type UserResponse = components["schemas"]["UserResponse"];
export type UserResourceSummary = components["schemas"]["UserResourceSummary"];
export type QuickImportRequest = components["schemas"]["QuickImportRequest"];
export type ResourceImportContract = components["schemas"]["ResourceImportContract"];
export type AuthSessionResponse = components["schemas"]["AuthSessionResponse"];
export type ResourceTagInput = components["schemas"]["ResourceTagInput"];
export type ResourceUpdateRequest = components["schemas"]["ResourceUpdateRequest"];
export type ResourceArchiveRequest = components["schemas"]["ResourceArchiveRequest"];
export type PersonalResourceEntryUpdateRequest =
  components["schemas"]["PersonalResourceEntryUpdateRequest"];
export type LibraryImportPreviewResponse =
  components["schemas"]["LibraryImportPreviewResponse"];
export type LibraryImportCommitResponse =
  components["schemas"]["LibraryImportCommitResponse"];

export type ListResourcesQuery =
  operations["list_resource_endpoint_api_resources_get"]["parameters"]["query"];
