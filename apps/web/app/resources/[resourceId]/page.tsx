import { EmptyState } from "@/components/empty-state";
import { ResourceDetailWorkspace } from "@/components/resource-detail-workspace";
import { getResource, getSimilarResources } from "@/lib/api";

export const dynamic = "force-dynamic";

type PageProps = {
  params: Promise<{ resourceId: string }>;
};

export default async function ResourceDetailPage({ params }: PageProps) {
  const { resourceId } = await params;
  const [response, similarResponse] = await Promise.all([
    getResource(resourceId),
    getSimilarResources(resourceId, 6),
  ]);

  const resource = response?.data;
  const similarResources = (similarResponse?.data ?? []).filter((item) => item.id !== resourceId);

  if (!resource) {
    return (
      <EmptyState
        title="资源不存在或暂时无法访问"
        description="如果你刚刚导入过资源，可以回到资源库刷新列表；如果是接口暂时不可用，页面结构也会先保留下来。"
      />
    );
  }

  return (
    <ResourceDetailWorkspace
      initialResource={resource}
      initialSimilarResources={similarResources}
    />
  );
}
