import Link from "next/link";
import type { ResourceSummary } from "@/lib/contracts";
import { formatDateTime, formatFacetLabel } from "@/lib/utils";

export function ResourceCard({
  resource,
  showSummary = true,
}: {
  resource: ResourceSummary;
  showSummary?: boolean;
}) {
  return (
    <article className="surface-panel rounded-[28px] p-6 transition duration-200 hover:-translate-y-1">
      <div className="mb-4 flex flex-wrap items-center gap-2 text-xs text-white/55">
        <span className="chip is-accent">{resource.resource_type}</span>
        <span className="chip">{resource.source_type}</span>
        <span className="chip">{formatDateTime(resource.created_at)}</span>
      </div>

      <div className="space-y-4">
        <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
          <div className="min-w-0">
            <h3 className="text-xl font-semibold text-white">{resource.name}</h3>
            <p className="mt-2 truncate text-sm text-white/46">{resource.source_url}</p>
          </div>

          <Link href={`/resources/${resource.id}`} className="ghost-button min-h-0 px-4 py-2 text-sm">
            查看详情
          </Link>
        </div>

        {showSummary ? (
          <p className="line-clamp-3 text-sm leading-7 text-white/72">
            {resource.summary || "这条资源还没有补充摘要，适合继续执行元数据补全或人工整理。"}
          </p>
        ) : null}

        {resource.public_tags?.length ? (
          <div className="flex flex-wrap gap-2">
            {resource.public_tags.slice(0, 4).map((assignment) => (
              <span key={`${resource.id}-${assignment.tag.id}`} className="chip">
                {formatFacetLabel(assignment.tag.facet)} / {assignment.tag.display_name_zh}
              </span>
            ))}
          </div>
        ) : null}
      </div>
    </article>
  );
}
