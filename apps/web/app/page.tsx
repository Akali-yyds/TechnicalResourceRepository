import Link from "next/link";
import { EmptyState } from "@/components/empty-state";
import { ResourceCard } from "@/components/resource-card";
import { getResources, getTags } from "@/lib/api";

export const dynamic = "force-dynamic";

export default async function Home() {
  const [resourcesResponse, tagsResponse] = await Promise.all([
    getResources({ sort: "recent_created" }),
    getTags({ is_active: true }),
  ]);

  const resources = resourcesResponse?.data?.slice(0, 3) ?? [];
  const tags = tagsResponse?.data?.slice(0, 8) ?? [];
  const hasApiConnection = Boolean(resourcesResponse || tagsResponse);

  return (
    <div className="space-y-8">
      <section className="animated-entry relative overflow-hidden rounded-[36px] border border-white/10 bg-[linear-gradient(135deg,rgba(11,24,33,0.92),rgba(8,18,28,0.76))] px-6 py-10 shadow-[0_40px_120px_rgba(0,0,0,0.35)] sm:px-8 lg:px-10" data-delay="1">
        <div className="absolute inset-y-0 right-[-10%] hidden w-[48%] rounded-full bg-emerald-300/10 blur-3xl lg:block" />
        <div className="absolute bottom-[-4rem] right-[16%] hidden h-64 w-64 rounded-full border border-emerald-200/10 bg-emerald-300/8 blur-2xl lg:block" />

        <div className="relative grid gap-8 lg:grid-cols-[1.15fr_0.85fr] lg:items-end">
          <div className="space-y-6">
            <p className="eyebrow text-[0.72rem]">P0 Frontend Workspace</p>
            <div className="max-w-3xl space-y-4">
              <h1 className="text-4xl font-semibold tracking-tight text-white sm:text-5xl lg:text-6xl">
                把资源管理、检索、导入和个人库收进同一个前端工作台。
              </h1>
              <p className="max-w-2xl text-base leading-8 text-white/68 sm:text-lg">
                前端现在已经正式接上后端接口，不再只是模板展示页。首页承担发现入口，资源页负责检索，导入页负责录入，个人库页负责闭环验证。
              </p>
            </div>

            <div className="flex flex-wrap gap-3">
              <Link href="/resources" className="primary-button">
                进入资源库
              </Link>
              <Link href="/import" className="ghost-button">
                打开导入工作台
              </Link>
              <Link href="/auth" className="ghost-button">
                建立登录会话
              </Link>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-3 lg:grid-cols-1">
            <div className="glass-panel rounded-[28px] p-5">
              <p className="text-xs uppercase tracking-[0.24em] text-emerald-200/75">资源</p>
              <p className="mt-3 text-4xl font-semibold text-white">{resourcesResponse?.meta?.total ?? resources.length}</p>
              <p className="mt-2 text-sm leading-7 text-white/58">最近新增资源会优先出现在这里。</p>
            </div>
            <div className="glass-panel rounded-[28px] p-5">
              <p className="text-xs uppercase tracking-[0.24em] text-cyan-200/75">标签</p>
              <p className="mt-3 text-4xl font-semibold text-white">{tagsResponse?.meta?.total ?? tags.length}</p>
              <p className="mt-2 text-sm leading-7 text-white/58">分面标签已经接入筛选与检索。</p>
            </div>
            <div className="glass-panel rounded-[28px] p-5">
              <p className="text-xs uppercase tracking-[0.24em] text-white/60">状态</p>
              <p className="mt-3 text-lg font-semibold text-white">{hasApiConnection ? "API 已连接" : "离线占位中"}</p>
              <p className="mt-2 text-sm leading-7 text-white/58">后端不可用时页面会保留结构，不阻塞开发。</p>
            </div>
          </div>
        </div>
      </section>

      <section className="grid gap-6 lg:grid-cols-[1.05fr_0.95fr]">
        <div className="animated-entry surface-panel rounded-[32px] p-6" data-delay="2">
          <div className="mb-5 flex items-center justify-between">
            <div>
              <p className="eyebrow mb-2 text-[0.68rem]">Recent Additions</p>
              <h2 className="text-2xl font-semibold text-white">最近资源</h2>
            </div>
            <Link href="/resources" className="ghost-button min-h-0 px-4 py-2 text-sm">
              查看全部
            </Link>
          </div>

          <div className="space-y-4">
            {resources.length ? (
              resources.map((resource) => <ResourceCard key={resource.id} resource={resource} />)
            ) : (
              <EmptyState
                title="资源列表等待填充"
                description="如果后端暂时没有数据，你可以先去导入页录入一条资源，再回来刷新首页。"
              />
            )}
          </div>
        </div>

        <div className="space-y-6">
          <section className="animated-entry glass-panel rounded-[32px] p-6" data-delay="2">
            <p className="eyebrow mb-2 text-[0.68rem]">Tag Facets</p>
            <h2 className="text-2xl font-semibold text-white">热门标签入口</h2>
            <div className="mt-5 flex flex-wrap gap-2">
              {tags.length ? (
                tags.map((tag) => (
                  <Link
                    key={tag.id}
                    href={`/resources?${tag.facet}_tags=${encodeURIComponent(tag.slug)}`}
                    className="chip transition hover:border-emerald-300/30 hover:bg-emerald-300/10"
                  >
                    {tag.facet} · {tag.display_name_zh}
                  </Link>
                ))
              ) : (
                <p className="text-sm leading-7 text-white/62">标签字典还没有填充，这里会在后续补全中越来越丰富。</p>
              )}
            </div>
          </section>

          <section className="animated-entry surface-panel rounded-[32px] p-6" data-delay="3">
            <p className="eyebrow mb-2 text-[0.68rem]">Workflows</p>
            <h2 className="text-2xl font-semibold text-white">P0 主线路径</h2>
            <div className="mt-5 grid gap-3">
              {[
                ["登录认证", "建立 Cookie 会话，为个人库和后续写操作做准备。"],
                ["搜索浏览", "按关键词、类型、标签与排序快速定位资源。"],
                ["快速导入", "先录入链接和一句话摘要，后续再补元数据。"],
                ["个人库验证", "确认我的资源接口和前端读链路已经打通。"],
              ].map(([title, description]) => (
                <div key={title} className="rounded-[24px] border border-white/8 bg-white/4 p-4">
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
