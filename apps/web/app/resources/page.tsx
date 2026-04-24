import Link from "next/link";
import { EmptyState } from "@/components/empty-state";
import { ResourceCard } from "@/components/resource-card";
import { ResourceFilterPanel } from "@/components/resource-filter-panel";
import { getResources, getTags } from "@/lib/api";
import { buildResourceListQuery, type SearchParamsRecord } from "@/lib/resource-filters";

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

  return (
    <div className="grid items-start gap-6 pb-10 2xl:grid-cols-[360px_minmax(0,1fr)] xl:pb-14">
      <ResourceFilterPanel
        eyebrow="Search Console"
        title="公共资源库筛选器"
        description="资源库默认展示已经进入公共资源库的资源。你可以按关键词、排序、资源类型、来源类型和标签分面快速缩小范围。"
        action="/resources"
        paramsRecord={resolvedSearchParams}
        tags={tags}
        basePath="/resources"
      />

      <section className="space-y-5">
        <header className="animated-entry cut-corner-panel rounded-[30px] p-6" data-delay="2">
          <div className="flex flex-col gap-5">
            <div className="flex flex-col gap-3 xl:flex-row xl:items-end xl:justify-between">
              <div>
                <p className="eyebrow mb-2 text-[0.68rem]">Resource Explorer</p>
                <h2 className="text-3xl font-semibold text-white">公共资源库</h2>
                <p className="mt-3 max-w-3xl text-sm leading-7 text-white/64">
                  这里展示已经公开发布的资源。你可以查看详情，或直接加入个人库继续沉淀自己的判断。
                </p>
              </div>
              <span className="chip is-accent">{resourcesResponse?.meta?.total ?? resources.length} 条结果</span>
            </div>

            <div className="mt-1 flex flex-wrap gap-3">
              <Link href="/import" className="ghost-button min-h-0 px-4 py-2 text-sm">
                导入新的候选资源
              </Link>
              <span className="chip">列表中可直接加入个人库</span>
            </div>
          </div>
        </header>

        <section className="animated-entry surface-panel rounded-[28px] p-6" data-delay="3">
          <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
            <div>
              <p className="eyebrow mb-2 text-[0.68rem]">Featured Shelf</p>
              <h3 className="text-2xl font-semibold text-white">精选资源位预留</h3>
              <p className="mt-3 max-w-3xl text-sm leading-7 text-white/62">
                这里预留给后续的精选资源、推荐资源和运营位。当前阶段先保留结构，方便下一步接入管理员配置和公共资源治理策略。
              </p>
            </div>
            <span className="chip">P1 后续配置接入</span>
          </div>
        </section>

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
