import type {
  PersonalResourceStatus,
  ResourceSortOption,
  ResourceType,
  SourceType,
  TagFacet,
} from "@/lib/contracts";

export const sortOptions: { value: ResourceSortOption; label: string }[] = [
  { value: "recent_created", label: "最近新增" },
  { value: "recent_updated", label: "最近更新" },
  { value: "name", label: "按名称" },
  { value: "rating", label: "按评分" },
];

export const resourceTypes: ResourceType[] = [
  "repository",
  "framework",
  "website",
  "service",
  "local_project",
  "application",
  "toolkit",
  "model",
  "dataset",
];

export const sourceTypes: SourceType[] = [
  "github",
  "gitlab",
  "website",
  "manual",
  "local",
  "npm",
  "pypi",
  "huggingface",
  "dockerhub",
];

export const personalStatusOptions: { value: PersonalResourceStatus; label: string }[] = [
  { value: "inbox", label: "待处理" },
  { value: "researching", label: "调研中" },
  { value: "tested", label: "已试用" },
  { value: "adopted", label: "已采用" },
  { value: "discarded", label: "已放弃" },
];

export const facetLinks: { key: string; label: string; facet: TagFacet }[] = [
  { key: "scenario_tags", label: "场景", facet: "scenario" },
  { key: "technical_tags", label: "技术", facet: "technical" },
  { key: "language_tags", label: "语言", facet: "language" },
  { key: "framework_tags", label: "框架", facet: "framework" },
  { key: "platform_tags", label: "平台", facet: "platform" },
];
