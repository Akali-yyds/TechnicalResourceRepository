import type { ResourceType, ResourceSortOption, SourceType, TagFacet } from "@/lib/contracts";
import Link from "next/link";
import { EmptyState } from "@/components/empty-state";
import { ResourceCard } from "@/components/resource-card";
import { getResources, getTags } from "@/lib/api";
import { buildResourceListQuery, readQueryValue, type SearchParamsRecord } from "@/lib/resource-filters";

export const dynamic = "force-dynamic";

const sortOptions: ResourceSortOption[] = [
  "recent_created",
  "recent_updated",
  "name",
  "rating",
];

const resourceTypes: ResourceType[] = [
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

const sourceTypes: SourceType[] = [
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

const facetLinks: { key: string; label: string; facet: TagFacet }[] = [
  { key: "scenario_tags", label: "场景", facet: "scenario" },
  { key: "technical_tags", label: "技术", facet: "technical" },
  { key: "language_tags", label: "语言", facet: "language" },
  { key: "framework_tags", label: "框架", facet: "framework" },
];

type PageProps = {
  searchParams: Promise<SearchParamsRecord>;
};

export default async function ResourcesPage({ searchParams }: PageProps) {
  const resolvedSearchParams = await searchParams;
  const query = buildResourceListQuery(resolvedSearchParams);

  const [resourcesResponse, tagsResponse] = await Promise.all([
    getResources(query),
    getTags({ is_active: true }),
  ]);

  const resources = resourcesResponse?.data ?? [];
  const tags = tagsResponse?.data ?? [];
  const currentSort = query.sort ?? "recent_created";

  return (
    <div className="grid gap-6 xl:grid-cols-[320px_minmax(0,1fr)]">
      <aside className="animated-entry glass-panel h-fit rounded-[32px] p-6 xl:sticky xl:top-28" data-delay="1">
        <p className="eyebrow mb-3 text-[0.68rem]">Search Console</p>
        <h1 className="text-2xl font-semibold text-white">资源筛选</h1>

        <form className="mt-5 space-y-4" action="/resources" method="get">
          <input
            className="form-input"
            name="q"
            placeholder="关键词，例如 fastapi / rag / agent"
            defaultValue={readQueryValue(resolvedSearchParams, "q")}
          />

          <select className="form-select" name="sort" defaultValue={currentSort}>
            {sortOptions.map((item) => (
              <option key={item} value={item}>
                {item}
              </option>
            ))}
          </select>

          <select
            className="form-select"
            name="resource_type"
            defaultValue={readQueryValue(resolvedSearchParams, "resource_type")}
          >
            <option value="">全部资源类型</option>
            {resourceTypes.map((item) => (
              <option key={item} value={item}>
                {item}
              </option>
            ))}
          </select>

          <select
            className="form-select"
            name="source_type"
            defaultValue={readQueryValue(resolvedSearchParams, "source_type")}
          >
            <option value="">全部来源类型</option>
            {sourceTypes.map((item) => (
              <option key={item} value={item}>
                {item}
              </option>
            ))}
          </select>

          <button type="submit" className="primary-button w-full">
            应用筛选
          </button>
        </form>

        <div className="mt-7 space-y-5">
          {facetLinks.map((facet) => {
            const facetTags = tags.filter((tag) => tag.facet === facet.facet).slice(0, 6);
            if (!facetTags.length) {
              return null;
            }

            return (
              <section key={facet.key}>
                <p className="mb-3 text-sm font-semibold text-white">{facet.label}</p>
                <div className="flex flex-wrap gap-2">
                  {facetTags.map((tag) => (
                    <Link
                      key={tag.id}
                      href={`/resources?${facet.key}=${encodeURIComponent(tag.slug)}`}
                      className="chip transition hover:border-emerald-300/30 hover:bg-emerald-300/10"
                    >
                      {tag.display_name_zh}
                    </Link>
                  ))}
                </div>
              </section>
            );
          })}
        </div>
      </aside>

      <section className="space-y-5">
        <header className="animated-entry surface-panel rounded-[32px] p-6" data-delay="2">
          <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
            <div>
              <p className="eyebrow mb-2 text-[0.68rem]">Resource Explorer</p>
              <h2 className="text-3xl font-semibold text-white">资源列表</h2>
              <p className="mt-3 max-w-2xl text-sm leading-7 text-white/64">
                已接入后端 `关键词搜索 + 标签分面筛选 + 类型筛选 + 排序`。当前接口还没有分页，所以这里优先保证检索体验和信息结构。
              </p>
            </div>

            <span className="chip is-accent">{resourcesResponse?.meta?.total ?? resources.length} 条结果</span>
          </div>
        </header>

        <div className="grid gap-4">
          {resources.length ? (
            resources.map((resource) => <ResourceCard key={resource.id} resource={resource} />)
          ) : (
            <EmptyState
              title="没有匹配到资源"
              description="可以换一个关键词，或者先到导入页录入新的资源样本。"
            />
          )}
        </div>
      </section>
    </div>
  );
}
