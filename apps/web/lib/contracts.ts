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
export type TagCreateRequest = {
  facet: TagFacet;
  display_name_zh: string;
  slug?: string | null;
  display_name_en?: string | null;
  aliases?: string[];
  description?: string;
  is_active?: boolean;
};
export type TagUpdateRequest = {
  display_name_zh?: string | null;
  slug?: string | null;
  display_name_en?: string | null;
  aliases?: string[] | null;
  description?: string | null;
  is_active?: boolean | null;
};
export type TagMergeRequest = {
  target_tag_id: string;
};
export type UserResponse = components["schemas"]["UserResponse"] & {
  role: "member" | "admin";
};
export type UserProfileUpdateRequest = components["schemas"]["UserProfileUpdateRequest"];
export type AdminUserSummary = UserResponse & {
  admin_invite_count: number;
};
export type AdminInviteCreateRequest = {
  email: string;
  expires_in_days?: number;
};
export type AdminInviteResponse = {
  id: string;
  email: string;
  token: string;
  invite_url: string;
  created_by_user_id: string;
  expires_at: string;
  used_at?: string | null;
  created_at: string;
};
export type UserRoleUpdateRequest = {
  role: "member" | "admin";
};
export type UserResourceSummary = components["schemas"]["UserResourceSummary"];
export type QuickImportRequest = components["schemas"]["QuickImportRequest"];
export type ResourceImportContract = components["schemas"]["ResourceImportContract"];
export type AuthSessionResponse = {
  user: UserResponse;
  csrf_token: string;
};
export type ResourceTagInput = components["schemas"]["ResourceTagInput"];
export type ResourceUpdateRequest = components["schemas"]["ResourceUpdateRequest"];
export type ResourceArchiveRequest = components["schemas"]["ResourceArchiveRequest"];
export type ResourcePublicStateUpdateRequest = {
  is_public?: boolean | null;
  is_featured?: boolean | null;
  is_archived?: boolean | null;
  display_order?: number | null;
  admin_notes?: string | null;
  version_status?: "current" | "needs_review" | "superseded" | null;
};
export type PersonalResourceEntryUpdateRequest =
  components["schemas"]["PersonalResourceEntryUpdateRequest"];
export type LibraryImportPreviewResponse =
  components["schemas"]["LibraryImportPreviewResponse"];
export type LibraryImportCommitResponse =
  components["schemas"]["LibraryImportCommitResponse"];
export type ReviewQueueItem = {
  resource: ResourceResponse;
  submitter_id: string;
  submitter_name: string;
  submitter_email: string;
  submitted_at: string;
  source_kind: string;
  duplicate_public_resource_id?: string | null;
  duplicate_public_resource_name?: string | null;
};
export type ReviewActionLogItem = {
  id: string;
  resource_id: string;
  actor_user_id: string;
  actor_name: string;
  action: "submitted" | "approved" | "rejected" | "merged";
  notes: string;
  created_at: string;
};
export type ResourcePublicStateLogItem = {
  id: string;
  resource_id: string;
  actor_user_id: string;
  actor_name: string;
  before_state: Record<string, unknown>;
  after_state: Record<string, unknown>;
  notes: string;
  created_at: string;
};
export type ReviewDecisionRequest = {
  decision: "approve" | "reject";
  admin_notes?: string;
};
export type ReviewMergeRequest = {
  target_resource_id: string;
  admin_notes?: string;
};

export type ListResourcesQuery =
  operations["list_resource_endpoint_api_resources_get"]["parameters"]["query"];
