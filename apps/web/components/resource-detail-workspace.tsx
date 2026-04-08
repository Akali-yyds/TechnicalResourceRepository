"use client";

import Link from "next/link";
import { useEffect, useState, useTransition } from "react";
import {
  ApiRequestError,
  archiveResource,
  enrichResource,
  getMyResources,
  saveResourceToLibrary,
  updatePersonalResourceEntry,
  updateResource,
} from "@/lib/api";
import type {
  PersonalResourceStatus,
  ResourceResponse,
  UserResourceSummary,
} from "@/lib/contracts";
import {
  formatDateTime,
  formatFacetLabel,
  formatPersonalStatusLabel,
} from "@/lib/utils";

const personalStatuses: PersonalResourceStatus[] = [
  "inbox",
  "researching",
  "tested",
  "adopted",
  "discarded",
];

type PersonalDraft = {
  personal_status: PersonalResourceStatus;
  personal_note: string;
};

function DetailBlock({
  title,
  value,
}: {
  title: string;
  value: string | null | undefined;
}) {
  if (!value) {
    return null;
  }

  return (
    <section className="rounded-[28px] border border-white/8 bg-white/4 p-5">
      <p className="eyebrow mb-3 text-[0.64rem]">{title}</p>
      <p className="text-sm leading-8 text-white/76">{value}</p>
    </section>
  );
}

function toPersonalDraft(entry: UserResourceSummary): PersonalDraft {
  return {
    personal_status: entry.personal_status as PersonalResourceStatus,
    personal_note: entry.personal_note ?? "",
  };
}

export function ResourceDetailWorkspace({
  initialResource,
}: {
  initialResource: ResourceResponse;
}) {
  const [resource, setResource] = useState<ResourceResponse>(initialResource);
  const [personalEntry, setPersonalEntry] = useState<UserResourceSummary | null>(null);
  const [personalDraft, setPersonalDraft] = useState<PersonalDraft | null>(null);
  const [isEditing, setIsEditing] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [formState, setFormState] = useState({
    name: initialResource.name,
    summary: initialResource.summary,
    technical_overview: initialResource.technical_overview,
    use_cases: initialResource.use_cases,
    official_site_url: initialResource.official_site_url ?? "",
  });
  const [isPending, startTransition] = useTransition();

  useEffect(() => {
    let ignore = false;

    startTransition(async () => {
      try {
        const response = await getMyResources();
        const entry = (response.data ?? []).find((item) => item.resource_id === initialResource.id);
        if (!ignore && entry) {
          setPersonalEntry(entry);
          setPersonalDraft(toPersonalDraft(entry));
        }
      } catch {
        if (!ignore) {
          setPersonalEntry(null);
          setPersonalDraft(null);
        }
      }
    });

    return () => {
      ignore = true;
    };
  }, [initialResource.id]);

  const handleSaveToLibrary = () => {
    setMessage("");
    setError("");

    startTransition(async () => {
      try {
        const entry = await saveResourceToLibrary(resource.id);
        setPersonalEntry(entry);
        setPersonalDraft(toPersonalDraft(entry));
        setMessage("已经保存到个人库。现在可以直接记录自己的状态与备注。");
      } catch (caughtError) {
        setError(
          caughtError instanceof ApiRequestError
            ? caughtError.message
            : "保存到个人库失败，请先确认是否已经登录。",
        );
      }
    });
  };

  const handleArchiveToggle = () => {
    setMessage("");
    setError("");

    startTransition(async () => {
      try {
        const nextResource = await archiveResource(resource.id, {
          is_archived: !resource.public_state?.is_archived,
        });
        setResource(nextResource);
        setMessage(nextResource.public_state?.is_archived ? "资源已归档。" : "资源已恢复为活跃状态。");
      } catch (caughtError) {
        setError(
          caughtError instanceof ApiRequestError
            ? caughtError.message
            : "归档操作失败，请先确认是否已经登录。",
        );
      }
    });
  };

  const handleEnrich = () => {
    setMessage("");
    setError("");

    startTransition(async () => {
      try {
        const nextResource = await enrichResource(resource.id);
        setResource(nextResource);
        setFormState((current) => ({
          ...current,
          summary: nextResource.summary,
          official_site_url: nextResource.official_site_url ?? "",
        }));
        setMessage("元数据补全已完成，详情内容已经刷新。");
      } catch (caughtError) {
        setError(
          caughtError instanceof ApiRequestError
            ? caughtError.message
            : "补全失败，请稍后再试。",
        );
      }
    });
  };

  const handleUpdate = () => {
    setMessage("");
    setError("");

    startTransition(async () => {
      try {
        const nextResource = await updateResource(resource.id, {
          name: formState.name,
          summary: formState.summary,
          technical_overview: formState.technical_overview,
          use_cases: formState.use_cases,
          official_site_url: formState.official_site_url || null,
        });
        setResource(nextResource);
        setIsEditing(false);
        setMessage("资源内容已更新。");
      } catch (caughtError) {
        setError(
          caughtError instanceof ApiRequestError
            ? caughtError.message
            : "更新失败，请先确认是否已经登录。",
        );
      }
    });
  };

  const handleSavePersonalDraft = () => {
    if (!personalDraft) {
      return;
    }

    setMessage("");
    setError("");

    startTransition(async () => {
      try {
        const nextEntry = await updatePersonalResourceEntry(resource.id, personalDraft);
        setPersonalEntry(nextEntry);
        setPersonalDraft(toPersonalDraft(nextEntry));
        setMessage("个人状态与备注已保存。");
      } catch (caughtError) {
        setError(
          caughtError instanceof ApiRequestError
            ? caughtError.message
            : "保存个人层信息失败，请稍后再试。",
        );
      }
    });
  };

  const lastError = resource.metadata_snapshot?.last_error as
    | { provider?: string; message?: string; retry_after?: string | null }
    | undefined;

  return (
    <div className="space-y-6">
      <section className="animated-entry glass-panel rounded-[36px] p-8" data-delay="1">
        <div className="flex flex-col gap-6 lg:flex-row lg:items-start lg:justify-between">
          <div className="max-w-3xl">
            <p className="eyebrow mb-3 text-[0.68rem]">Resource Detail</p>
            <h1 className="text-4xl font-semibold text-white">{resource.name}</h1>
            <p className="mt-4 text-base leading-8 text-white/66">
              {resource.summary || "这个资源还没有补充摘要。"}
            </p>
            <div className="mt-5 flex flex-wrap gap-2">
              <span className="chip is-accent">{resource.resource_type}</span>
              <span className="chip">{resource.source_type}</span>
              <span className="chip">{formatDateTime(resource.created_at)}</span>
              {resource.public_state?.review_status ? (
                <span className="chip">审核 · {resource.public_state.review_status}</span>
              ) : null}
              {resource.public_state?.is_archived ? <span className="chip">已归档</span> : null}
            </div>
          </div>

          <div className="flex flex-wrap gap-3">
            <a href={resource.source_url} target="_blank" rel="noreferrer" className="primary-button">
              打开来源
            </a>
            <Link href="/import" className="ghost-button">
              继续导入更多
            </Link>
          </div>
        </div>
      </section>

      <section className="grid gap-6 lg:grid-cols-[1.1fr_0.9fr]">
        <div className="space-y-5">
          {isEditing ? (
            <section className="surface-panel rounded-[28px] p-5">
              <p className="eyebrow mb-3 text-[0.64rem]">Quick Edit</p>
              <div className="grid gap-4">
                <input
                  className="form-input"
                  value={formState.name}
                  onChange={(event) =>
                    setFormState((current) => ({ ...current, name: event.target.value }))
                  }
                />
                <input
                  className="form-input"
                  placeholder="官方站点"
                  value={formState.official_site_url}
                  onChange={(event) =>
                    setFormState((current) => ({
                      ...current,
                      official_site_url: event.target.value,
                    }))
                  }
                />
                <textarea
                  className="form-textarea"
                  placeholder="摘要"
                  value={formState.summary}
                  onChange={(event) =>
                    setFormState((current) => ({ ...current, summary: event.target.value }))
                  }
                />
                <textarea
                  className="form-textarea"
                  placeholder="技术介绍"
                  value={formState.technical_overview}
                  onChange={(event) =>
                    setFormState((current) => ({
                      ...current,
                      technical_overview: event.target.value,
                    }))
                  }
                />
                <textarea
                  className="form-textarea"
                  placeholder="使用场景"
                  value={formState.use_cases}
                  onChange={(event) =>
                    setFormState((current) => ({ ...current, use_cases: event.target.value }))
                  }
                />
                <div className="flex flex-wrap gap-3">
                  <button type="button" className="primary-button" disabled={isPending} onClick={handleUpdate}>
                    {isPending ? "正在保存..." : "保存修改"}
                  </button>
                  <button
                    type="button"
                    className="ghost-button"
                    onClick={() => {
                      setIsEditing(false);
                      setFormState({
                        name: resource.name,
                        summary: resource.summary,
                        technical_overview: resource.technical_overview,
                        use_cases: resource.use_cases,
                        official_site_url: resource.official_site_url ?? "",
                      });
                    }}
                  >
                    取消
                  </button>
                </div>
              </div>
            </section>
          ) : (
            <>
              <DetailBlock title="技术介绍" value={resource.technical_overview} />
              <DetailBlock title="使用场景" value={resource.use_cases} />
              <DetailBlock title="优势" value={resource.advantages} />
              <DetailBlock title="限制" value={resource.limitations} />
            </>
          )}
        </div>

        <div className="space-y-5">
          <section className="animated-entry surface-panel rounded-[28px] p-5" data-delay="2">
            <p className="eyebrow mb-3 text-[0.64rem]">Actions</p>
            <div className="grid gap-3">
              <button type="button" className="primary-button w-full" disabled={isPending} onClick={handleSaveToLibrary}>
                {personalEntry ? "已在个人库中" : "保存到个人库"}
              </button>
              <button type="button" className="ghost-button w-full" disabled={isPending} onClick={() => setIsEditing((current) => !current)}>
                {isEditing ? "收起编辑面板" : "快速编辑"}
              </button>
              <button type="button" className="ghost-button w-full" disabled={isPending} onClick={handleArchiveToggle}>
                {resource.public_state?.is_archived ? "取消归档" : "归档资源"}
              </button>
              <button type="button" className="ghost-button w-full" disabled={isPending} onClick={handleEnrich}>
                {resource.metadata_enriched ? "重新执行元数据补全" : "执行元数据补全"}
              </button>
            </div>

            {message ? (
              <p className="mt-4 rounded-[20px] border border-emerald-300/18 bg-emerald-300/8 px-4 py-3 text-sm text-emerald-50">
                {message}
              </p>
            ) : null}

            {error ? (
              <p className="mt-4 rounded-[20px] border border-rose-300/18 bg-rose-300/8 px-4 py-3 text-sm text-rose-100">
                {error}
              </p>
            ) : null}
          </section>

          <section className="animated-entry glass-panel rounded-[28px] p-5" data-delay="2">
            <p className="eyebrow mb-3 text-[0.64rem]">Personal Layer</p>
            {personalEntry && personalDraft ? (
              <div className="space-y-4">
                <div className="flex flex-wrap gap-2">
                  <span className="chip is-accent">{formatPersonalStatusLabel(personalEntry.personal_status)}</span>
                  <span className="chip">{personalEntry.source_kind}</span>
                </div>
                <select
                  className="form-select"
                  value={personalDraft.personal_status}
                  onChange={(event) =>
                    setPersonalDraft((current) =>
                      current
                        ? {
                            ...current,
                            personal_status: event.target.value as PersonalResourceStatus,
                          }
                        : current,
                    )
                  }
                >
                  {personalStatuses.map((status) => (
                    <option key={status} value={status}>
                      {formatPersonalStatusLabel(status)}
                    </option>
                  ))}
                </select>
                <textarea
                  className="form-textarea min-h-[160px]"
                  placeholder="记录你自己的备注、判断、风险提醒或下一步计划"
                  value={personalDraft.personal_note}
                  onChange={(event) =>
                    setPersonalDraft((current) =>
                      current
                        ? {
                            ...current,
                            personal_note: event.target.value,
                          }
                        : current,
                    )
                  }
                />
                <button type="button" className="primary-button w-full" disabled={isPending} onClick={handleSavePersonalDraft}>
                  保存个人层信息
                </button>
              </div>
            ) : (
              <div className="rounded-[20px] border border-white/8 bg-white/4 p-4 text-sm leading-7 text-white/68">
                这条资源还没有加入你的个人库。先点击“保存到个人库”，再记录自己的状态与备注。
              </div>
            )}
          </section>

          <section className="animated-entry surface-panel rounded-[28px] p-5" data-delay="2">
            <p className="eyebrow mb-3 text-[0.64rem]">Meta</p>
            <div className="space-y-3 text-sm leading-7 text-white/72">
              <p>官方站点：{resource.official_site_url ?? "未填写"}</p>
              <p>定价模型：{resource.pricing_model ?? "未填写"}</p>
              <p>
                平台支持：
                {resource.platform_support.length ? resource.platform_support.join(" / ") : "未填写"}
              </p>
              <p>规范化地址：{resource.normalized_source_url}</p>
              <p>元数据补全：{resource.metadata_enriched ? "已完成" : "待补全"}</p>
              {lastError ? (
                <p className="text-amber-100/90">
                  最近一次补全失败：{lastError.provider ?? "unknown"} / {lastError.message}
                  {lastError.retry_after ? ` / retry-after: ${lastError.retry_after}` : ""}
                </p>
              ) : null}
            </div>
          </section>

          <section className="animated-entry glass-panel rounded-[28px] p-5" data-delay="3">
            <p className="eyebrow mb-3 text-[0.64rem]">Public Tags</p>
            <div className="flex flex-wrap gap-2">
              {resource.public_tags?.length ? (
                resource.public_tags.map((assignment) => (
                  <span key={assignment.tag.id} className="chip">
                    {formatFacetLabel(assignment.tag.facet)} · {assignment.tag.display_name_zh}
                  </span>
                ))
              ) : (
                <p className="text-sm leading-7 text-white/62">暂时没有公共标签。</p>
              )}
            </div>
          </section>

          <section className="animated-entry surface-panel rounded-[28px] p-5" data-delay="3">
            <p className="eyebrow mb-3 text-[0.64rem]">Metadata Snapshot</p>
            <pre className="overflow-x-auto rounded-[20px] border border-white/8 bg-black/20 p-4 text-xs leading-6 text-white/68">
              <code>{JSON.stringify(resource.metadata_snapshot, null, 2)}</code>
            </pre>
          </section>
        </div>
      </section>
    </div>
  );
}
