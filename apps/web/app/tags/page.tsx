import Link from "next/link";
import { EmptyState } from "@/components/empty-state";
import { getTags } from "@/lib/api";
import type { TagFacet } from "@/lib/contracts";
import { formatFacetLabel } from "@/lib/utils";

export const dynamic = "force-dynamic";

const facets: { value: TagFacet; label: string }[] = [
  { value: "scenario", label: "场景" },
  { value: "technical", label: "技术" },
  { value: "language", label: "语言" },
  { value: "framework", label: "框架" },
  { value: "dependency", label: "依赖" },
  { value: "form", label: "形态" },
  { value: "resource", label: "资源" },
  { value: "platform", label: "平台" },
  { value: "personal_status", label: "个人状态" },
];

const resourceFacetQueryKey: Partial<Record<TagFacet, string>> = {
  scenario: "scenario_tags",
  technical: "technical_tags",
  language: "language_tags",
  framework: "framework_tags",
  dependency: "dependency_tags",
  form: "form_tags",
  resource: "resource_tags",
  platform: "platform_tags",
  personal_status: "personal_status_tags",
};

type SearchParams = Promise<{
  facet?: string;
  q?: string;
}>;

export default async function TagsPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  const resolved = await searchParams;
  const facet = facets.find((item) => item.value === resolved.facet)?.value;
  const q = resolved.q?.trim() || undefined;
  const response = await getTags({
    facet,
    q,
    is_active: true,
  });
  const tags = response?.data ?? [];

  return (
    <div className="grid gap-6 pb-10 2xl:grid-cols-[340px_minmax(0,1fr)] xl:pb-14">
      <aside className="animated-entry surface-panel h-fit rounded-[30px] p-6 2xl:sticky 2xl:top-28" data-delay="1">
        <p className="eyebrow mb-3 text-[0.68rem]">Tag Dictionary</p>
        <h1 className="text-2xl font-semibold text-white">标签管理页</h1>
        <p className="mt-3 text-sm leading-7 text-white/64">
          当前优先提供标签浏览、筛选和跳转入口，后续再逐步补上治理动作和审核能力。
        </p>

        <form className="mt-5 space-y-4" action="/tags" method="get">
          <input
            className="form-input"
            name="q"
            placeholder="搜索标签名称、slug 或别名"
            defaultValue={resolved.q ?? ""}
          />
          <select className="form-select" name="facet" defaultValue={facet ?? ""}>
            <option value="">全部分面</option>
            {facets.map((item) => (
              <option key={item.value} value={item.value}>
                {item.label}
              </option>
            ))}
          </select>
          <button type="submit" className="primary-button w-full">
            应用筛选
          </button>
        </form>

        <div className="mt-6 flex flex-wrap gap-2">
          {facets.map((item) => (
            <Link
              key={item.value}
              href={`/tags?facet=${item.value}`}
              className={`chip transition ${facet === item.value ? "is-accent" : ""}`}
            >
              {item.label}
            </Link>
          ))}
        </div>
      </aside>

      <section className="space-y-5">
        <header className="animated-entry cut-corner-panel rounded-[30px] p-6" data-delay="2">
          <div className="flex flex-col gap-3 xl:flex-row xl:items-end xl:justify-between">
            <div>
              <p className="eyebrow mb-2 text-[0.68rem]">Browse Tags</p>
              <h2 className="text-3xl font-semibold text-white">标签字典</h2>
              <p className="mt-3 max-w-3xl text-sm leading-7 text-white/64">
                标签已经参与资源筛选、搜索聚合和公共治理。这一页主要帮助你从标签视角理解整个资源空间。
              </p>
            </div>
            <span className="chip is-accent">{response?.meta?.total ?? tags.length} 个标签</span>
          </div>
        </header>

        {tags.length ? (
          <div className="grid gap-4 xl:grid-cols-2">
            {tags.map((tag, index) => {
              const queryKey = resourceFacetQueryKey[tag.facet as TagFacet];
              const resourceLink = queryKey
                ? `/resources?${queryKey}=${encodeURIComponent(tag.slug)}`
                : "/resources";

              return (
                <article
                  key={tag.id}
                  className="animated-entry surface-panel rounded-[28px] p-5"
                  data-delay={String((index % 3) + 1)}
                >
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <div className="flex flex-wrap gap-2">
                        <span className="chip is-accent">{formatFacetLabel(tag.facet)}</span>
                        <span className="chip">{tag.slug}</span>
                      </div>
                      <h3 className="mt-4 text-xl font-semibold text-white">{tag.display_name_zh}</h3>
                      {tag.display_name_en ? (
                        <p className="mt-1 text-sm text-white/52">{tag.display_name_en}</p>
                      ) : null}
                    </div>
                    <Link href={resourceLink} className="ghost-button min-h-0 px-4 py-2 text-sm">
                      看资源
                    </Link>
                  </div>

                  {tag.description ? (
                    <p className="mt-4 text-sm leading-7 text-white/68">{tag.description}</p>
                  ) : (
                    <p className="mt-4 text-sm leading-7 text-white/48">这个标签还没有补充说明。</p>
                  )}

                  {tag.aliases.length ? (
                    <div className="mt-4 flex flex-wrap gap-2">
                      {tag.aliases.map((alias) => (
                        <span key={`${tag.id}-${alias}`} className="chip">
                          {alias}
                        </span>
                      ))}
                    </div>
                  ) : null}
                </article>
              );
            })}
          </div>
        ) : (
          <EmptyState title="没有匹配到标签" description="可以换一个关键字，或者切换到其他分面看看当前已有的标签字典。" />
        )}
      </section>
    </div>
  );
}
