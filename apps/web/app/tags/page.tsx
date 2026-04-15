import { TagsWorkspace } from "@/components/tags-workspace";
import { getTags } from "@/lib/api";
import type { TagFacet } from "@/lib/contracts";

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
    is_active: undefined,
  });

  return (
    <TagsWorkspace
      initialTags={response?.data ?? []}
      total={response?.meta?.total ?? response?.data?.length ?? 0}
      currentFacet={facet}
      currentQuery={q}
      facets={facets}
    />
  );
}
