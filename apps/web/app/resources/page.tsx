import Link from "next/link";
import { EmptyState } from "@/components/empty-state";
import { ResourceCard } from "@/components/resource-card";
import { getResources, getTags } from "@/lib/api";
import { facetLinks, resourceTypes, sortOptions, sourceTypes } from "@/lib/resource-browser";
import {
  buildResourceListQuery,
  readQueryValue,
  type SearchParamsRecord,
} from "@/lib/resource-filters";

export const dynamic = "force-dynamic";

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
    <div className="grid gap-6 pb-10 2xl:grid-cols-[360px_minmax(0,1fr)] xl:pb-14">
      <aside className="animated-entry surface-panel h-fit rounded-[30px] p-6 2xl:sticky 2xl:top-28" data-delay="1">
        <p className="eyebrow mb-3 text-[0.68rem]">Search Console</p>
        <h1 className="text-2xl font-semibold text-white">公共资源库筛选器</h1>
        <p className="mt-3 text-sm leading-7 text-white/64">
          资源库默认展示公共资源。你可以按关键字、排序、资源类型、来源类型和标签分面快速缩小范围。
        </p>

        <form className="mt-5 space-y-4" action="/resources" method="get">
          <input
            className="form-input"
            name="q"
            placeholder="输入关键字，例如 fastapi / rag / agent"
            defaultValue={readQueryValue(resolvedSearchParams, "q")}
          />

          <select className="form-select" name="sort" defaultValue={currentSort}>
            {sortOptions.map((item) => (
              <option key={item.value} value={item.value}>
                {item.label}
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
            const facetTags = tags.filter((tag) => tag.facet === facet.facet).slice(0, 8);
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
                      className="chip transition hover:border-white/28 hover:bg-white/10"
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
        <header className="animated-entry cut-corner-panel rounded-[30px] p-6" data-delay="2">
          <div className="flex flex-col gap-3 xl:flex-row xl:items-end xl:justify-between">
            <div>
              <p className="eyebrow mb-2 text-[0.68rem]">Resource Explorer</p>
              <h2 className="text-3xl font-semibold text-white">公共资源库</h2>
              <p className="mt-3 max-w-3xl text-sm leading-7 text-white/64">
                这里展示已经进入公共资源库的资源，可进一步加入个人库继续做个人层判断与沉淀。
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
              description="可以换一个关键字，或者先到导入页录入新的资源样本。"
            />
          )}
        </div>
      </section>
    </div>
  );
}
