import type {
  ListResourcesQuery,
  PersonalResourceStatus,
  ResourceSortOption,
  ResourceType,
  SourceType,
} from "@/lib/contracts";

export type SearchParamsRecord = Record<string, string | string[] | undefined>;

export function readQueryValue(
  params: SearchParamsRecord,
  key: string,
): string | undefined {
  const value = params[key];
  if (Array.isArray(value)) {
    return value[0];
  }
  return value;
}

export function readQueryValues(params: SearchParamsRecord, key: string): string[] {
  const value = params[key];
  if (!value) {
    return [];
  }
  return Array.isArray(value) ? value.filter(Boolean) : [value];
}

export function buildResourceListQuery(params: SearchParamsRecord): NonNullable<ListResourcesQuery> {
  return {
    q: readQueryValue(params, "q"),
    resource_type: readQueryValues(params, "resource_type") as ResourceType[],
    source_type: readQueryValues(params, "source_type") as SourceType[],
    sort: (readQueryValue(params, "sort") as ResourceSortOption | undefined) ?? "recent_created",
    scenario_tags: readQueryValues(params, "scenario_tags"),
    technical_tags: readQueryValues(params, "technical_tags"),
    language_tags: readQueryValues(params, "language_tags"),
    framework_tags: readQueryValues(params, "framework_tags"),
    dependency_tags: readQueryValues(params, "dependency_tags"),
    form_tags: readQueryValues(params, "form_tags"),
    resource_tags: readQueryValues(params, "resource_tags"),
    platform_tags: readQueryValues(params, "platform_tags"),
    personal_status_tags: readQueryValues(params, "personal_status_tags"),
  };
}

export type LibraryListQuery = {
  q?: string;
  resource_type?: ResourceType[];
  source_type?: SourceType[];
  sort?: ResourceSortOption;
  personal_status?: PersonalResourceStatus[];
  scenario_tags?: string[];
  technical_tags?: string[];
  language_tags?: string[];
  framework_tags?: string[];
  dependency_tags?: string[];
  form_tags?: string[];
  resource_tags?: string[];
  platform_tags?: string[];
};

export function buildLibraryListQuery(params: SearchParamsRecord): LibraryListQuery {
  return {
    q: readQueryValue(params, "q"),
    resource_type: readQueryValues(params, "resource_type") as ResourceType[],
    source_type: readQueryValues(params, "source_type") as SourceType[],
    sort: (readQueryValue(params, "sort") as ResourceSortOption | undefined) ?? "recent_created",
    personal_status: readQueryValues(params, "personal_status") as PersonalResourceStatus[],
    scenario_tags: readQueryValues(params, "scenario_tags"),
    technical_tags: readQueryValues(params, "technical_tags"),
    language_tags: readQueryValues(params, "language_tags"),
    framework_tags: readQueryValues(params, "framework_tags"),
    dependency_tags: readQueryValues(params, "dependency_tags"),
    form_tags: readQueryValues(params, "form_tags"),
    resource_tags: readQueryValues(params, "resource_tags"),
    platform_tags: readQueryValues(params, "platform_tags"),
  };
}
