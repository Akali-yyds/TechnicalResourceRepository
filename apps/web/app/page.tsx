import Link from "next/link";
import { EmptyState } from "@/components/empty-state";
import { ResourceCard } from "@/components/resource-card";
import { getResources, getTags } from "@/lib/api";

export const dynamic = "force-dynamic";

export default async function Home() {
  const [recentResourcesResponse, featuredResourcesResponse, tagsResponse] = await Promise.all([
    getResources({ sort: "recent_created" }),
    getResources({ featured_only: true }),
    getTags({ is_active: true }),
  ]);

  const recentResources = recentResourcesResponse?.data?.slice(0, 4) ?? [];
  const featuredResources = featuredResourcesResponse?.data?.slice(0, 3) ?? [];
  const tags = tagsResponse?.data?.slice(0, 8) ?? [];
  const totalResources = recentResourcesResponse?.meta?.total ?? recentResources.length;
  const totalTags = tagsResponse?.meta?.total ?? tags.length;
  const hasConnection = Boolean(recentResourcesResponse || tagsResponse);

  return (
    <div className="space-y-8">
      <section
        className="animated-entry cut-corner-panel overflow-hidden px-6 py-10 sm:px-8 xl:px-10 xl:py-12"
        data-delay="1"
      >
        <div className="absolute inset-y-0 right-[-8%] w-[32%] rounded-full bg-white/6 blur-3xl" />
        <div className="absolute bottom-[-10rem] left-[44%] h-64 w-64 rounded-full border border-white/6 bg-white/4 blur-3xl" />

        <div className="relative grid gap-8 xl:grid-cols-[1.25fr_0.75fr] xl:items-end">
          <div className="space-y-6">
            <p className="eyebrow text-[0.72rem]">Monochrome Workspace</p>
            <div className="max-w-4xl space-y-4">
              <h1 className="text-4xl font-semibold tracking-tight text-white sm:text-5xl xl:text-7xl">
                把技术资源的收集、筛选、沉淀和个人判断，放进一个真正可工作的仓库界面。
              </h1>
              <p className="max-w-3xl text-base leading-8 text-white/66 sm:text-lg">
                这一版界面收紧成黑白主调，把空间更多留给信息密度、检索效率和治理入口。精选资源位现在也已经接到真实配置。
              </p>
            </div>

            <div className="flex flex-wrap gap-3">
              <Link href="/resources" className="primary-button">
                进入资源库
              </Link>
              <Link href="/import" className="ghost-button">
                打开导入工作台
              </Link>
              <Link href="/library" className="ghost-button">
                查看个人库
              </Link>
            </div>
          </div>

          <div className="grid gap-4 md:grid-cols-3 xl:grid-cols-1">
            <div className="glass-panel rounded-[28px] p-5">
              <p className="eyebrow mb-3 text-[0.62rem]">Resources</p>
              <p className="text-4xl font-semibold text-white">{totalResources}</p>
              <p className="mt-3 text-sm leading-7 text-white/58">
                资源浏览、详情、个人层沉淀、审核发布和导出恢复已经进入同一条实际工作流。
              </p>
            </div>
            <div className="glass-panel rounded-[28px] p-5">
              <p className="eyebrow mb-3 text-[0.62rem]">Facets</p>
              <p className="text-4xl font-semibold text-white">{totalTags}</p>
              <p className="mt-3 text-sm leading-7 text-white/58">
                标签分面已经接入搜索、筛选、别名归一化和管理员治理动作。
              </p>
            </div>
            <div className="glass-panel rounded-[28px] p-5">
              <p className="eyebrow mb-3 text-[0.62rem]">Status</p>
              <p className="text-lg font-semibold text-white">{hasConnection ? "后端已连接" : "离线占位中"}</p>
              <p className="mt-3 text-sm leading-7 text-white/58">
                即使接口暂时不可用，页面结构也会优先保留，方便持续推进产品界面与流程。
              </p>
            </div>
          </div>
        </div>
      </section>

      <section className="grid gap-6 xl:grid-cols-[1.2fr_0.8fr]">
        <div className="animated-entry surface-panel rounded-[30px] p-6" data-delay="2">
          <div className="mb-5 flex items-center justify-between gap-4">
            <div>
              <p className="eyebrow mb-2 text-[0.68rem]">Recent Additions</p>
              <h2 className="text-2xl font-semibold text-white">最近录入的资源</h2>
            </div>
            <Link href="/resources" className="ghost-button min-h-0 px-4 py-2 text-sm">
              查看全部
            </Link>
          </div>

          <div className="space-y-4">
            {recentResources.length ? (
              recentResources.map((resource) => <ResourceCard key={resource.id} resource={resource} />)
            ) : (
              <EmptyState
                title="资源列表等待填充"
                description="如果当前还没有公开资源，可以先去导入页录入一条资源，再回到首页查看最近新增。"
              />
            )}
          </div>
        </div>

        <div className="space-y-6">
          <section className="animated-entry surface-panel rounded-[30px] p-6" data-delay="3">
            <div className="flex items-center justify-between gap-4">
              <div>
                <p className="eyebrow mb-2 text-[0.68rem]">Featured</p>
                <h2 className="text-2xl font-semibold text-white">精选资源位</h2>
              </div>
              <span className="chip">管理员配置</span>
            </div>

            <div className="mt-5 grid gap-4">
              {featuredResources.length ? (
                featuredResources.map((resource) => (
                  <ResourceCard key={`featured-${resource.id}`} resource={resource} showSummary={false} />
                ))
              ) : (
                <EmptyState
                  title="精选资源位待配置"
                  description="管理员可以在资源详情页的 Public Maintenance 面板里设置精选状态和显示顺序。"
                />
              )}
            </div>
          </section>

          <section className="animated-entry glass-panel rounded-[30px] p-6" data-delay="3">
            <p className="eyebrow mb-2 text-[0.68rem]">Hot Facets</p>
            <h2 className="text-2xl font-semibold text-white">热门标签入口</h2>
            <div className="mt-5 flex flex-wrap gap-2">
              {tags.length ? (
                tags.map((tag) => (
                  <Link
                    key={tag.id}
                    href={`/resources?${tag.facet}_tags=${encodeURIComponent(tag.slug)}`}
                    className="chip transition hover:border-white/28 hover:bg-white/10"
                  >
                    {tag.facet} / {tag.display_name_zh}
                  </Link>
                ))
              ) : (
                <p className="text-sm leading-7 text-white/62">
                  标签字典还在继续补齐，随着公共资源增长，这里会逐步成为更好的发现入口。
                </p>
              )}
            </div>
          </section>

          <section className="animated-entry cut-corner-panel rounded-[30px] p-6" data-delay="4">
            <p className="eyebrow mb-2 text-[0.68rem]">Primary Workflows</p>
            <h2 className="text-2xl font-semibold text-white">当前已经可用的主线</h2>
            <div className="mt-5 grid gap-3">
              {[
                ["发现资源", "首页承接最近新增、热门标签和精选资源，作为进入公共资源库的第一层入口。"],
                ["搜索筛选", "按关键字、资源类型、来源类型和标签分面快速定位内容。"],
                ["导入沉淀", "先用 AI 辅助导入收录资源，再逐步补全元数据和标签。"],
                ["审核治理", "普通用户提交审核，管理员完成发布、合并、标签治理和精选配置。"],
              ].map(([title, description]) => (
                <div key={title} className="glass-panel rounded-[24px] p-4">
                  <h3 className="text-base font-semibold text-white">{title}</h3>
                  <p className="mt-2 text-sm leading-7 text-white/62">{description}</p>
                </div>
              ))}
            </div>
          </section>
        </div>
      </section>
    </div>
  );
}
