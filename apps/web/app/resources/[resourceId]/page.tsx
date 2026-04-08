import { EmptyState } from "@/components/empty-state";
import { ResourceDetailWorkspace } from "@/components/resource-detail-workspace";
import { getResource } from "@/lib/api";

export const dynamic = "force-dynamic";

type PageProps = {
  params: Promise<{ resourceId: string }>;
};

export default async function ResourceDetailPage({ params }: PageProps) {
  const { resourceId } = await params;
  const response = await getResource(resourceId);
  const resource = response?.data;

  if (!resource) {
    return (
      <EmptyState
        title="资源不存在或暂时无法访问"
        description="如果你刚刚导入过资源，可以回到资源列表刷新；如果是 API 临时不可用，页面结构会先保留下来。"
      />
    );
  }

  return <ResourceDetailWorkspace initialResource={resource} />;
}
