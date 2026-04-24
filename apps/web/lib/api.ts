import type {
  AdminInviteCreateRequest,
  AdminInviteResponse,
  AdminUserSummary,
  ApiEnvelope,
  AuthSessionResponse,
  LibraryImportCommitResponse,
  LibraryImportPreviewResponse,
  ListResourcesQuery,
  PersonalResourceEntryUpdateRequest,
  QuickImportRequest,
  ResourcePublicStateLogItem,
  ReviewActionLogItem,
  ReviewDecisionRequest,
  ReviewMergeRequest,
  ReviewQueueItem,
  ResourceArchiveRequest,
  ResourceImportContract,
  ResourcePublicStateUpdateRequest,
  ResourceResponse,
  ResourceSummary,
  TagFacet,
  TagCreateRequest,
  TagMergeRequest,
  TagResponse,
  TagUpdateRequest,
  UserProfileUpdateRequest,
  ResourceUpdateRequest,
  UserRoleUpdateRequest,
  UserResourceSummary,
  UserResponse,
} from "@/lib/contracts";
import type { LibraryListQuery } from "@/lib/resource-filters";
import { readCookie } from "@/lib/utils";

const ENV_API_BASE_URL = process.env.NEXT_PUBLIC_API_BASE_URL;
const CSRF_COOKIE_NAME = "trr_csrf_token";
const CSRF_HEADER_NAME = "X-CSRF-Token";

type Primitive = string | number | boolean;

type QueryParams = Record<string, Primitive | Primitive[] | null | undefined>;
type AuthRequiredDetail = {
  message: string;
};

export class ApiRequestError extends Error {
  code?: string;
  details?: unknown;

  constructor(message: string, options?: { code?: string; details?: unknown }) {
    super(message);
    this.name = "ApiRequestError";
    this.code = options?.code;
    this.details = options?.details;
  }
}

function notifyAuthRequired(message: string): void {
  if (typeof window === "undefined") {
    return;
  }

  window.dispatchEvent(
    new CustomEvent<AuthRequiredDetail>("trr:auth-required", {
      detail: { message },
    }),
  );
}

function getCsrfHeaders(): Record<string, string> {
  const csrf = readCookie(CSRF_COOKIE_NAME) ?? "";
  return csrf ? { [CSRF_HEADER_NAME]: csrf } : {};
}

function getApiBaseUrl(): string {
  if (ENV_API_BASE_URL) {
    return ENV_API_BASE_URL;
  }

  if (typeof window !== "undefined") {
    return `${window.location.protocol}//${window.location.hostname}:8000`;
  }

  return "http://127.0.0.1:8000";
}

function buildUrl(path: string, query?: QueryParams): string {
  const url = new URL(path, getApiBaseUrl());

  if (!query) {
    return url.toString();
  }

  for (const [key, value] of Object.entries(query)) {
    if (value === undefined || value === null || value === "") {
      continue;
    }

    if (Array.isArray(value)) {
      for (const item of value) {
        url.searchParams.append(key, String(item));
      }
      continue;
    }

    url.searchParams.set(key, String(value));
  }

  return url.toString();
}

async function requestEnvelope<T>(
  path: string,
  init?: RequestInit,
  query?: QueryParams,
): Promise<ApiEnvelope<T>> {
  const response = await fetch(buildUrl(path, query), {
    ...init,
    headers: {
      Accept: "application/json",
      ...(init?.headers ?? {}),
    },
    cache: init?.cache ?? "no-store",
  });

  if (response.status === 204) {
    return { data: null, error: null, meta: null } as ApiEnvelope<T>;
  }

  const payload = (await response.json()) as ApiEnvelope<T>;
  if (response.status === 401 || payload.error?.code === "authentication_required") {
    notifyAuthRequired(payload.error?.message ?? "Authentication required");
  }
  if (!response.ok || payload.error) {
    throw new ApiRequestError(payload.error?.message ?? "Request failed", {
      code: payload.error?.code,
      details: payload.error?.details,
    });
  }

  return payload;
}

export async function safeRequestEnvelope<T>(
  path: string,
  init?: RequestInit,
  query?: QueryParams,
): Promise<ApiEnvelope<T> | null> {
  try {
    return await requestEnvelope<T>(path, init, query);
  } catch {
    return null;
  }
}

export async function getResources(
  query?: ListResourcesQuery & QueryParams,
): Promise<ApiEnvelope<ResourceSummary[]> | null> {
  return safeRequestEnvelope<ResourceSummary[]>("/api/resources", undefined, query);
}

export async function getResource(resourceId: string): Promise<ApiEnvelope<ResourceResponse> | null> {
  return safeRequestEnvelope<ResourceResponse>(`/api/resources/${resourceId}`);
}

export async function getSimilarResources(
  resourceId: string,
  limit = 6,
): Promise<ApiEnvelope<ResourceSummary[]> | null> {
  return safeRequestEnvelope<ResourceSummary[]>(
    `/api/resources/${resourceId}/similar`,
    undefined,
    { limit },
  );
}

export async function getTags(query?: {
  facet?: TagFacet;
  q?: string;
  is_active?: boolean;
}): Promise<ApiEnvelope<TagResponse[]> | null> {
  return safeRequestEnvelope<TagResponse[]>("/api/tags", undefined, query);
}

export async function createTag(payload: TagCreateRequest): Promise<TagResponse> {
  const response = await requestEnvelope<TagResponse>("/api/tags", {
    method: "POST",
    credentials: "include",
    headers: {
      "Content-Type": "application/json",
      ...getCsrfHeaders(),
    },
    body: JSON.stringify(payload),
  });

  return response.data as TagResponse;
}

export async function updateTag(tagId: string, payload: TagUpdateRequest): Promise<TagResponse> {
  const response = await requestEnvelope<TagResponse>(`/api/tags/${tagId}`, {
    method: "PATCH",
    credentials: "include",
    headers: {
      "Content-Type": "application/json",
      ...getCsrfHeaders(),
    },
    body: JSON.stringify(payload),
  });

  return response.data as TagResponse;
}

export async function mergeTag(tagId: string, payload: TagMergeRequest): Promise<TagResponse> {
  const response = await requestEnvelope<TagResponse>(`/api/tags/${tagId}/merge`, {
    method: "POST",
    credentials: "include",
    headers: {
      "Content-Type": "application/json",
      ...getCsrfHeaders(),
    },
    body: JSON.stringify(payload),
  });

  return response.data as TagResponse;
}

export async function getCurrentUser(): Promise<ApiEnvelope<UserResponse>> {
  return requestEnvelope<UserResponse>("/api/auth/me", {
    credentials: "include",
  });
}

export async function getAdminUsers(): Promise<ApiEnvelope<AdminUserSummary[]>> {
  return requestEnvelope<AdminUserSummary[]>("/api/admin/users", {
    credentials: "include",
  });
}

export async function updateAdminUserRole(
  userId: string,
  payload: UserRoleUpdateRequest,
): Promise<AdminUserSummary> {
  const response = await requestEnvelope<AdminUserSummary>(`/api/admin/users/${userId}/role`, {
    method: "PATCH",
    credentials: "include",
    headers: {
      "Content-Type": "application/json",
      ...getCsrfHeaders(),
    },
    body: JSON.stringify(payload),
  });

  return response.data as AdminUserSummary;
}

export async function getAdminInvites(): Promise<ApiEnvelope<AdminInviteResponse[]>> {
  return requestEnvelope<AdminInviteResponse[]>("/api/admin/invites", {
    credentials: "include",
  });
}

export async function createAdminInvite(payload: AdminInviteCreateRequest): Promise<AdminInviteResponse> {
  const response = await requestEnvelope<AdminInviteResponse>("/api/admin/invites", {
    method: "POST",
    credentials: "include",
    headers: {
      "Content-Type": "application/json",
      ...getCsrfHeaders(),
    },
    body: JSON.stringify(payload),
  });

  return response.data as AdminInviteResponse;
}

export async function getMyResources(query?: LibraryListQuery & QueryParams): Promise<ApiEnvelope<UserResourceSummary[]>> {
  return requestEnvelope<UserResourceSummary[]>("/api/resources/mine", {
    credentials: "include",
  }, query);
}

export async function login(payload: { email: string; password: string }): Promise<AuthSessionResponse> {
  const response = await requestEnvelope<AuthSessionResponse>("/api/auth/login", {
    method: "POST",
    credentials: "include",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify(payload),
  });

  return response.data as AuthSessionResponse;
}

export async function register(payload: {
  email: string;
  immutable_handle: string;
  display_name: string;
  password: string;
}): Promise<AuthSessionResponse> {
  const response = await requestEnvelope<AuthSessionResponse>("/api/auth/register", {
    method: "POST",
    credentials: "include",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify(payload),
  });

  return response.data as AuthSessionResponse;
}

export async function registerAdmin(payload: {
  invite_token: string;
  email: string;
  immutable_handle: string;
  display_name: string;
  password: string;
}): Promise<AuthSessionResponse> {
  const response = await requestEnvelope<AuthSessionResponse>("/api/auth/admin/register", {
    method: "POST",
    credentials: "include",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify(payload),
  });

  return response.data as AuthSessionResponse;
}

export async function logout(): Promise<void> {
  await requestEnvelope<void>("/api/auth/logout", {
    method: "POST",
    credentials: "include",
    headers: {
      ...getCsrfHeaders(),
    },
  });
}

export async function updateProfile(payload: UserProfileUpdateRequest): Promise<UserResponse> {
  const response = await requestEnvelope<UserResponse>("/api/auth/profile", {
    method: "PATCH",
    credentials: "include",
    headers: {
      "Content-Type": "application/json",
      ...getCsrfHeaders(),
    },
    body: JSON.stringify(payload),
  });

  return response.data as UserResponse;
}

export async function quickImport(payload: QuickImportRequest): Promise<ResourceResponse> {
  const response = await requestEnvelope<ResourceResponse>("/api/imports/quick", {
    method: "POST",
    credentials: "include",
    headers: {
      "Content-Type": "application/json",
      ...getCsrfHeaders(),
    },
    body: JSON.stringify(payload),
  });

  return response.data as ResourceResponse;
}

export async function validateImport(resource: ResourceImportContract): Promise<{
  preview: {
    resource_type: string;
    normalized_name: string;
    normalized_source_url: string;
    duplicate_detected: boolean;
    duplicate_resource_id?: string | null;
  };
}> {
  const response = await requestEnvelope<{
    preview: {
      resource_type: string;
      normalized_name: string;
      normalized_source_url: string;
      duplicate_detected: boolean;
      duplicate_resource_id?: string | null;
    };
  }>("/api/imports/json/validate", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ resource }),
  });

  return response.data as {
    preview: {
      resource_type: string;
      normalized_name: string;
      normalized_source_url: string;
      duplicate_detected: boolean;
      duplicate_resource_id?: string | null;
    };
  };
}

export async function commitImport(resource: ResourceImportContract): Promise<ResourceResponse> {
  const response = await requestEnvelope<{ resource: ResourceResponse }>("/api/imports/json", {
    method: "POST",
    credentials: "include",
    headers: {
      "Content-Type": "application/json",
      ...getCsrfHeaders(),
    },
    body: JSON.stringify({ resource }),
  });

  return (response.data as { resource: ResourceResponse }).resource;
}

export async function saveResourceToLibrary(resourceId: string): Promise<UserResourceSummary> {
  const response = await requestEnvelope<UserResourceSummary>(`/api/resources/${resourceId}/save`, {
    method: "POST",
    credentials: "include",
    headers: {
      ...getCsrfHeaders(),
    },
  });

  return response.data as UserResourceSummary;
}

export async function archiveResource(
  resourceId: string,
  payload: ResourceArchiveRequest,
): Promise<ResourceResponse> {
  const response = await requestEnvelope<ResourceResponse>(`/api/resources/${resourceId}/archive`, {
    method: "PATCH",
    credentials: "include",
    headers: {
      "Content-Type": "application/json",
      ...getCsrfHeaders(),
    },
    body: JSON.stringify(payload),
  });

  return response.data as ResourceResponse;
}

export async function updateResourcePublicState(
  resourceId: string,
  payload: ResourcePublicStateUpdateRequest,
): Promise<ResourceResponse> {
  const response = await requestEnvelope<ResourceResponse>(`/api/resources/${resourceId}/public-state`, {
    method: "PATCH",
    credentials: "include",
    headers: {
      "Content-Type": "application/json",
      ...getCsrfHeaders(),
    },
    body: JSON.stringify(payload),
  });

  return response.data as ResourceResponse;
}

export async function getResourcePublicHistory(
  resourceId: string,
): Promise<ApiEnvelope<ResourcePublicStateLogItem[]>> {
  return requestEnvelope<ResourcePublicStateLogItem[]>(`/api/resources/${resourceId}/public-history`, {
    credentials: "include",
  });
}

export async function updateResource(
  resourceId: string,
  payload: ResourceUpdateRequest,
): Promise<ResourceResponse> {
  const response = await requestEnvelope<ResourceResponse>(`/api/resources/${resourceId}`, {
    method: "PUT",
    credentials: "include",
    headers: {
      "Content-Type": "application/json",
      ...getCsrfHeaders(),
    },
    body: JSON.stringify(payload),
  });

  return response.data as ResourceResponse;
}

export async function uploadResourceCoverImage(
  resourceId: string,
  file: File,
): Promise<ResourceResponse> {
  const formData = new FormData();
  formData.append("cover_image", file);

  const response = await requestEnvelope<ResourceResponse>(`/api/resources/${resourceId}/cover-image`, {
    method: "POST",
    credentials: "include",
    headers: {
      ...getCsrfHeaders(),
    },
    body: formData,
  });

  return response.data as ResourceResponse;
}

export async function enrichResource(resourceId: string): Promise<ResourceResponse> {
  const response = await requestEnvelope<ResourceResponse>(`/api/resources/${resourceId}/enrich`, {
    method: "POST",
    credentials: "include",
    headers: {
      ...getCsrfHeaders(),
    },
  });

  return response.data as ResourceResponse;
}

export async function updatePersonalResourceEntry(
  resourceId: string,
  payload: PersonalResourceEntryUpdateRequest,
): Promise<UserResourceSummary> {
  const response = await requestEnvelope<UserResourceSummary>(`/api/resources/${resourceId}/personal-entry`, {
    method: "PATCH",
    credentials: "include",
    headers: {
      "Content-Type": "application/json",
      ...getCsrfHeaders(),
    },
    body: JSON.stringify(payload),
  });

  return response.data as UserResourceSummary;
}

export async function submitResourceForReview(resourceId: string): Promise<ResourceResponse> {
  const response = await requestEnvelope<ResourceResponse>(`/api/resources/${resourceId}/submit-review`, {
    method: "POST",
    credentials: "include",
    headers: {
      ...getCsrfHeaders(),
    },
  });

  return response.data as ResourceResponse;
}

export async function getReviewSubmissions(): Promise<ApiEnvelope<ReviewQueueItem[]>> {
  return requestEnvelope<ReviewQueueItem[]>("/api/review/submissions", {
    credentials: "include",
  });
}

export async function getReviewSubmissionHistory(
  resourceId: string,
): Promise<ApiEnvelope<ReviewActionLogItem[]>> {
  return requestEnvelope<ReviewActionLogItem[]>(`/api/review/submissions/${resourceId}/history`, {
    credentials: "include",
  });
}

export async function reviewSubmission(
  resourceId: string,
  payload: ReviewDecisionRequest,
): Promise<ResourceResponse> {
  const response = await requestEnvelope<ResourceResponse>(`/api/review/submissions/${resourceId}`, {
    method: "PATCH",
    credentials: "include",
    headers: {
      "Content-Type": "application/json",
      ...getCsrfHeaders(),
    },
    body: JSON.stringify(payload),
  });

  return response.data as ResourceResponse;
}

export async function mergeReviewSubmission(
  resourceId: string,
  payload: ReviewMergeRequest,
): Promise<ResourceResponse> {
  const response = await requestEnvelope<ResourceResponse>(`/api/review/submissions/${resourceId}/merge`, {
    method: "POST",
    credentials: "include",
    headers: {
      "Content-Type": "application/json",
      ...getCsrfHeaders(),
    },
    body: JSON.stringify(payload),
  });

  return response.data as ResourceResponse;
}

export async function previewLibraryImport(
  file: File,
  mode: "merge" | "overwrite" = "merge",
): Promise<LibraryImportPreviewResponse> {
  const response = await requestEnvelope<LibraryImportPreviewResponse>("/api/library/import/preview", {
    method: "POST",
    credentials: "include",
    headers: {
      "Content-Type": "application/zip",
      ...getCsrfHeaders(),
    },
    body: await file.arrayBuffer(),
  }, { mode });

  return response.data as LibraryImportPreviewResponse;
}

export async function commitLibraryImport(
  file: File,
  mode: "merge" | "overwrite" = "merge",
): Promise<LibraryImportCommitResponse> {
  const response = await requestEnvelope<LibraryImportCommitResponse>("/api/library/import", {
    method: "POST",
    credentials: "include",
    headers: {
      "Content-Type": "application/zip",
      ...getCsrfHeaders(),
    },
    body: await file.arrayBuffer(),
  }, { mode });

  return response.data as LibraryImportCommitResponse;
}
