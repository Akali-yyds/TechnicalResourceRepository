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
    <article className="glass-panel rounded-[28px] p-5 transition hover:-translate-y-1">
      <div className="mb-4 flex flex-wrap items-center gap-2 text-xs text-white/55">
        <span className="chip is-accent">{resource.resource_type}</span>
        <span className="chip">{resource.source_type}</span>
        <span className="chip">{formatDateTime(resource.created_at)}</span>
      </div>

      <div className="space-y-3">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h3 className="text-xl font-semibold text-white">{resource.name}</h3>
            <p className="mt-1 text-sm text-white/45">{resource.source_url}</p>
          </div>

          <Link
            href={`/resources/${resource.id}`}
            className="ghost-button min-h-0 px-4 py-2 text-sm"
          >
            查看详情
          </Link>
        </div>

        {showSummary && (
          <p className="line-clamp-3 text-sm leading-7 text-white/72">
            {resource.summary || "还没有摘要，这个资源等待进一步补全。"}
          </p>
        )}

        {resource.public_tags?.length ? (
          <div className="flex flex-wrap gap-2">
            {resource.public_tags.slice(0, 4).map((assignment) => (
              <span key={`${resource.id}-${assignment.tag.id}`} className="chip">
                {formatFacetLabel(assignment.tag.facet)} · {assignment.tag.display_name_zh}
              </span>
            ))}
          </div>
        ) : null}
      </div>
    </article>
  );
}
