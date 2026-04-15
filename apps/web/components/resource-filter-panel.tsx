import Link from "next/link";
import type { TagResponse } from "@/lib/contracts";
import { personalStatusOptions, facetLinks, resourceTypes, sortOptions, sourceTypes } from "@/lib/resource-browser";
import { readQueryValue, type SearchParamsRecord } from "@/lib/resource-filters";

type ResourceFilterPanelProps = {
  eyebrow: string;
  title: string;
  description: string;
  action: string;
  paramsRecord: SearchParamsRecord;
  tags: TagResponse[];
  basePath: string;
  showPersonalStatus?: boolean;
};

export function ResourceFilterPanel({
  eyebrow,
  title,
  description,
  action,
  paramsRecord,
  tags,
  basePath,
  showPersonalStatus = false,
}: ResourceFilterPanelProps) {
  const currentSort = readQueryValue(paramsRecord, "sort") ?? "recent_created";
  const currentPersonalStatus = readQueryValue(paramsRecord, "personal_status") ?? "";

  return (
    <aside className="animated-entry surface-panel h-fit rounded-[30px] p-6 2xl:sticky 2xl:top-28" data-delay="1">
      <p className="eyebrow mb-3 text-[0.68rem]">{eyebrow}</p>
      <h1 className="text-2xl font-semibold text-white">{title}</h1>
      <p className="mt-3 text-sm leading-7 text-white/64">{description}</p>

      <form className="mt-5 space-y-4" action={action} method="get">
        <input
          className="form-input"
          name="q"
          placeholder={showPersonalStatus ? "搜索名称、摘要、备注或私有标签" : "输入关键字，例如 fastapi / rag / agent"}
          defaultValue={readQueryValue(paramsRecord, "q")}
        />

        <select className="form-select" name="sort" defaultValue={currentSort}>
          {sortOptions.map((item) => (
            <option key={item.value} value={item.value}>
              {item.label}
            </option>
          ))}
        </select>

        {showPersonalStatus ? (
          <select className="form-select" name="personal_status" defaultValue={currentPersonalStatus}>
            <option value="">全部个人状态</option>
            {personalStatusOptions.map((item) => (
              <option key={item.value} value={item.value}>
                {item.label}
              </option>
            ))}
          </select>
        ) : null}

        <select
          className="form-select"
          name="resource_type"
          defaultValue={readQueryValue(paramsRecord, "resource_type")}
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
          defaultValue={readQueryValue(paramsRecord, "source_type")}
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
                    href={`${basePath}?${facet.key}=${encodeURIComponent(tag.slug)}`}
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
  );
}
