"use client";

import type { ClipboardEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { ResourceCard } from "@/components/resource-card";
import {
  ApiRequestError,
  archiveResource,
  enrichResource,
  getCurrentUser,
  getMyResources,
  getResourcePublicHistory,
  saveResourceToLibrary,
  uploadResourceCoverImage,
  updatePersonalResourceEntry,
  updateResource,
  updateResourcePublicState,
} from "@/lib/api";
import type {
  PersonalResourceStatus,
  ResourcePublicStateLogItem,
  ResourcePublicStateUpdateRequest,
  ResourceResponse,
  ResourceSummary,
  UserResourceSummary,
  UserResponse,
} from "@/lib/contracts";
import {
  formatDateTime,
  formatFacetLabel,
  formatPersonalStatusLabel,
  formatReviewStatusLabel,
  readCookie,
} from "@/lib/utils";

const personalStatuses: PersonalResourceStatus[] = ["inbox", "researching", "tested", "adopted", "discarded"];
const AUTH_REQUIRED_MESSAGE = "登录状态已失效，请重新登录后再继续当前操作。";

type PersonalDraft = {
  personal_status: PersonalResourceStatus;
  personal_note: string;
};

type AdminDraft = {
  is_public: boolean;
  is_featured: boolean;
  is_archived: boolean;
  display_order: number;
  version_status: "current" | "needs_review" | "superseded";
  admin_notes: string;
};

type ResourceFormState = {
  name: string;
  summary: string;
  technical_overview: string;
  use_cases: string;
  official_site_url: string;
  cover_image_url: string;
};

function DetailBlock({ title, value }: { title: string; value: string | null | undefined }) {
  if (!value) {
    return null;
  }

  return (
    <section className="glass-panel p-5">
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

function toAdminDraft(resource: ResourceResponse): AdminDraft {
  return {
    is_public: resource.public_state?.is_public ?? false,
    is_featured: resource.public_state?.is_featured ?? false,
    is_archived: resource.public_state?.is_archived ?? false,
    display_order: resource.public_state?.display_order ?? 0,
    version_status:
      (resource.public_state?.version_status as AdminDraft["version_status"] | undefined) ?? "current",
    admin_notes: resource.public_state?.admin_notes ?? "",
  };
}

function toFormState(resource: ResourceResponse): ResourceFormState {
  return {
    name: resource.name,
    summary: resource.summary,
    technical_overview: resource.technical_overview,
    use_cases: resource.use_cases,
    official_site_url: resource.official_site_url ?? "",
    cover_image_url: resource.cover_image_url ?? "",
  };
}

export function ResourceDetailWorkspace({
  initialResource,
  initialSimilarResources,
}: {
  initialResource: ResourceResponse;
  initialSimilarResources: ResourceSummary[];
}) {
  const router = useRouter();
  const [resource, setResource] = useState<ResourceResponse>(initialResource);
  const [similarResources] = useState<ResourceSummary[]>(initialSimilarResources);
  const [currentUser, setCurrentUser] = useState<UserResponse | null>(null);
  const [personalEntry, setPersonalEntry] = useState<UserResourceSummary | null>(null);
  const [personalDraft, setPersonalDraft] = useState<PersonalDraft | null>(null);
  const [adminDraft, setAdminDraft] = useState<AdminDraft>(() => toAdminDraft(initialResource));
  const [publicHistory, setPublicHistory] = useState<ResourcePublicStateLogItem[]>([]);
  const [formState, setFormState] = useState<ResourceFormState>(() => toFormState(initialResource));
  const [isEditing, setIsEditing] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [isPending, startTransition] = useTransition();
  const isAuthenticated = Boolean(currentUser);
  const canManageResource = currentUser?.role === "admin";

  useEffect(() => {
    let ignore = false;

    if (!readCookie("trr_csrf_token")) {
      return () => {
        ignore = true;
      };
    }

    startTransition(async () => {
      try {
        const [meResponse, myResourcesResponse] = await Promise.all([getCurrentUser(), getMyResources()]);
        const user = meResponse.data ?? null;
        const entry = (myResourcesResponse.data ?? []).find((item) => item.resource_id === initialResource.id);
        const publicHistoryResponse =
          user?.role === "admin" ? await getResourcePublicHistory(initialResource.id) : null;

        if (!ignore) {
          setCurrentUser(user);
          setPersonalEntry(entry ?? null);
          setPersonalDraft(entry ? toPersonalDraft(entry) : null);
          setPublicHistory(publicHistoryResponse?.data ?? []);
        }
      } catch {
        if (!ignore) {
          setCurrentUser(null);
          setPersonalEntry(null);
          setPersonalDraft(null);
          setPublicHistory([]);
        }
      }
    });

    return () => {
      ignore = true;
    };
  }, [initialResource.id]);

  useEffect(() => {
    if (!canManageResource) {
      setIsEditing(false);
    }
  }, [canManageResource]);

  const resetAuthenticatedState = () => {
    setCurrentUser(null);
    setPersonalEntry(null);
    setPersonalDraft(null);
    setPublicHistory([]);
    setIsEditing(false);
  };

  const applyActionError = (caughtError: unknown, fallbackMessage: string) => {
    if (caughtError instanceof ApiRequestError) {
      if (caughtError.code === "authentication_required") {
        resetAuthenticatedState();
        setError(AUTH_REQUIRED_MESSAGE);
        return;
      }

      setError(caughtError.message);
      return;
    }

    setError(fallbackMessage);
  };

  const handleSaveToLibrary = () => {
    setMessage("");
    setError("");

    startTransition(async () => {
      try {
        const entry = await saveResourceToLibrary(resource.id);
        setPersonalEntry(entry);
        setPersonalDraft(toPersonalDraft(entry));
        setMessage("已加入个人库，现在可以记录你的状态和备注了。");
      } catch (caughtError) {
        applyActionError(caughtError, "加入个人库失败，请先确认已经登录。");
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
        setAdminDraft(toAdminDraft(nextResource));
        setMessage(nextResource.public_state?.is_archived ? "资源已归档。" : "资源已恢复为活跃状态。");
      } catch (caughtError) {
        applyActionError(caughtError, "归档操作失败，请稍后再试。");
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
          cover_image_url: nextResource.cover_image_url ?? "",
        }));
        setMessage("元数据补全已完成，详情内容已经刷新。");
      } catch (caughtError) {
        applyActionError(caughtError, "元数据补全失败，请稍后再试。");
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
          cover_image_url: formState.cover_image_url || null,
        });
        setResource(nextResource);
        setFormState(toFormState(nextResource));
        setIsEditing(false);
        setMessage("资源内容已更新。");
      } catch (caughtError) {
        applyActionError(caughtError, "更新失败，请稍后再试。");
      }
    });
  };

  const handleCoverUpload = (file: File | null) => {
    if (!file) {
      return;
    }

    setMessage("");
    setError("");

    startTransition(async () => {
      try {
        const nextResource = await uploadResourceCoverImage(resource.id, file);
        setResource(nextResource);
        setFormState(toFormState(nextResource));
        setMessage("封面图已上传并应用到资源卡片。");
      } catch (caughtError) {
        applyActionError(caughtError, "封面图上传失败，请稍后再试。");
      }
    });
  };

  const handleCoverPaste = (event: ClipboardEvent<HTMLDivElement>) => {
    const imageItem = Array.from(event.clipboardData.items).find((item) => item.type.startsWith("image/"));
    if (!imageItem) {
      return;
    }

    const file = imageItem.getAsFile();
    if (!file) {
      return;
    }

    event.preventDefault();
    handleCoverUpload(file);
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
        applyActionError(caughtError, "保存个人层信息失败，请稍后再试。");
      }
    });
  };

  const handleSaveAdminDraft = () => {
    setMessage("");
    setError("");

    const payload: ResourcePublicStateUpdateRequest = {
      is_public: adminDraft.is_public,
      is_featured: adminDraft.is_featured,
      is_archived: adminDraft.is_archived,
      display_order: adminDraft.display_order,
      version_status: adminDraft.version_status,
      admin_notes: adminDraft.admin_notes,
    };

    startTransition(async () => {
      try {
        const nextResource = await updateResourcePublicState(resource.id, payload);
        setResource(nextResource);
        setAdminDraft(toAdminDraft(nextResource));
        setPublicHistory((current) => [
          {
            id: `optimistic-${Date.now()}`,
            resource_id: nextResource.id,
            actor_user_id: currentUser?.id ?? "",
            actor_name: currentUser?.display_name ?? "Admin",
            before_state: {
              is_public: resource.public_state?.is_public ?? false,
              is_featured: resource.public_state?.is_featured ?? false,
              is_archived: resource.public_state?.is_archived ?? false,
              display_order: resource.public_state?.display_order ?? 0,
              admin_notes: resource.public_state?.admin_notes ?? "",
              version_status: resource.public_state?.version_status ?? "current",
            },
            after_state: {
              is_public: nextResource.public_state?.is_public ?? false,
              is_featured: nextResource.public_state?.is_featured ?? false,
              is_archived: nextResource.public_state?.is_archived ?? false,
              display_order: nextResource.public_state?.display_order ?? 0,
              admin_notes: nextResource.public_state?.admin_notes ?? "",
              version_status: nextResource.public_state?.version_status ?? "current",
            },
            notes: nextResource.public_state?.admin_notes ?? "",
            created_at: new Date().toISOString(),
          },
          ...current,
        ]);
        setMessage("公共条目维护信息已更新。");
      } catch (caughtError) {
        applyActionError(caughtError, "公共条目维护保存失败，请稍后再试。");
      }
    });
  };

  const resetEditor = () => {
    setIsEditing(false);
    setFormState(toFormState(resource));
  };

  const lastError = resource.metadata_snapshot?.last_error as
    | { provider?: string; message?: string; retry_after?: string | null }
    | undefined;

  const handleGoBack = () => {
    if (typeof window !== "undefined" && window.history.length > 1) {
      router.back();
      return;
    }

    router.push("/resources");
  };

  const previewResource: ResourceSummary = {
    ...resource,
    name: formState.name.trim() || resource.name,
    summary: formState.summary.trim() || resource.summary,
    cover_image_url: formState.cover_image_url.trim() || null,
  };

  return (
    <div className="space-y-6">
      <section className="animated-entry cut-corner-panel p-8" data-delay="1">
        <div className="flex flex-col gap-6 lg:flex-row lg:items-start lg:justify-between">
          <div className="max-w-3xl">
            <p className="eyebrow mb-3 text-[0.68rem]">Resource Detail</p>
            <h1 className="text-4xl font-semibold text-white sm:text-5xl">{resource.name}</h1>
            <p className="mt-4 text-base leading-8 text-white/66">{resource.summary || "这个资源还没有补充摘要。"}</p>
            <div className="mt-5 flex flex-wrap gap-2">
              <span className="chip is-accent">{resource.resource_type}</span>
              <span className="chip">{resource.source_type}</span>
              <span className="chip">{formatDateTime(resource.created_at)}</span>
              {resource.public_state?.review_status ? (
                <span className="chip">审核 · {formatReviewStatusLabel(resource.public_state.review_status)}</span>
              ) : null}
              {resource.public_state?.is_archived ? <span className="chip">已归档</span> : null}
            </div>
          </div>

          <div className="flex flex-wrap gap-3">
            <button type="button" className="ghost-button" onClick={handleGoBack}>
              返回上一级
            </button>
            <a href={resource.source_url} target="_blank" rel="noreferrer" className="primary-button">
              打开来源
            </a>
            <Link href="/import" className="hidden">
              继续导入更多
            </Link>
          </div>
        </div>
      </section>

      <section className="grid gap-6 lg:grid-cols-[1.1fr_0.9fr]">
        <div className="space-y-5">
          {isEditing ? (
            <section className="surface-panel p-5">
              <p className="eyebrow mb-3 text-[0.64rem]">Quick Edit</p>
              <div className="grid gap-4">
                <input
                  className="form-input"
                  value={formState.name}
                  onChange={(event) => setFormState((current) => ({ ...current, name: event.target.value }))}
                />
                <input
                  className="form-input"
                  placeholder="官网地址"
                  value={formState.official_site_url}
                  onChange={(event) =>
                    setFormState((current) => ({ ...current, official_site_url: event.target.value }))
                  }
                />
                <input
                  className="form-input"
                  placeholder="资源卡片配图 URL"
                  value={formState.cover_image_url}
                  onChange={(event) =>
                    setFormState((current) => ({ ...current, cover_image_url: event.target.value }))
                  }
                />
                <div
                  className="rounded-[24px] border border-dashed border-white/12 bg-white/[0.03] p-4 text-sm text-white/68"
                  onPaste={handleCoverPaste}
                >
                  <p className="font-medium text-white/86">封面图上传</p>
                  <p className="mt-2 leading-7">
                    可以继续填写外部图片 URL，也可以直接上传本地图片，或者先复制图片后在这里按 `Ctrl + V`
                    粘贴。
                  </p>
                  <div className="mt-4 flex flex-wrap gap-3">
                    <label className="ghost-button cursor-pointer px-4 py-2 text-sm">
                      选择图片
                      <input
                        className="hidden"
                        type="file"
                        accept="image/jpeg,image/png,image/webp,image/gif"
                        onChange={(event) => {
                          handleCoverUpload(event.target.files?.[0] ?? null);
                          event.currentTarget.value = "";
                        }}
                      />
                    </label>
                    <span className="inline-flex items-center rounded-full border border-white/10 px-3 py-2 text-xs text-white/45">
                      支持 JPG / PNG / WEBP / GIF，最大 10 MB
                    </span>
                  </div>
                </div>
                {formState.cover_image_url ? (
                  <>
                    <div className="rounded-[24px] border border-white/8 bg-black/16 p-3">
                      <p className="px-1 text-xs uppercase tracking-[0.24em] text-white/40">card preview</p>
                      <div className="mt-3">
                        <ResourceCard resource={previewResource} previewMode />
                      </div>
                    </div>
                    <div className="hidden overflow-hidden rounded-[24px] border border-white/8 bg-black/20">
                    <div className="relative h-40 w-full">
                      <img
                        src={formState.cover_image_url}
                        alt={`${resource.name} cover preview`}
                        className="absolute inset-0 h-full w-full object-cover object-right"
                        style={{
                          maskImage: "linear-gradient(to left, rgba(0, 0, 0, 1), rgba(0, 0, 0, 0.12))",
                          WebkitMaskImage:
                            "linear-gradient(to left, rgba(0, 0, 0, 1), rgba(0, 0, 0, 0.12))",
                        }}
                      />
                      <div className="absolute inset-0 bg-[linear-gradient(90deg,rgba(10,10,10,0.92),rgba(10,10,10,0.18),rgba(10,10,10,0))]" />
                      <div className="relative z-10 flex h-full max-w-[58%] items-end p-4">
                        <p className="text-sm leading-6 text-white/70">
                          这里预览的是资源卡片右侧配图效果，实际会显示在资源库列表每条资源的右侧。
                        </p>
                      </div>
                    </div>
                    </div>
                  </>
                ) : null}
                <textarea
                  className="form-textarea"
                  placeholder="摘要"
                  value={formState.summary}
                  onChange={(event) => setFormState((current) => ({ ...current, summary: event.target.value }))}
                />
                <textarea
                  className="form-textarea"
                  placeholder="技术介绍"
                  value={formState.technical_overview}
                  onChange={(event) =>
                    setFormState((current) => ({ ...current, technical_overview: event.target.value }))
                  }
                />
                <textarea
                  className="form-textarea"
                  placeholder="使用场景"
                  value={formState.use_cases}
                  onChange={(event) => setFormState((current) => ({ ...current, use_cases: event.target.value }))}
                />
                <div className="flex flex-wrap gap-3">
                  <button type="button" className="primary-button" disabled={isPending} onClick={handleUpdate}>
                    {isPending ? "正在保存..." : "保存修改"}
                  </button>
                  <button type="button" className="ghost-button" onClick={resetEditor}>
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
          <section className="animated-entry surface-panel p-5" data-delay="2">
            <p className="eyebrow mb-3 text-[0.64rem]">Actions</p>
            <div className="grid gap-3">
              <button
                type="button"
                className="primary-button w-full"
                disabled={isPending || Boolean(personalEntry)}
                onClick={() => {
                  if (!isAuthenticated) {
                    setError(AUTH_REQUIRED_MESSAGE);
                    router.push("/auth");
                    return;
                  }

                  handleSaveToLibrary();
                }}
              >
                {personalEntry ? "已在个人库中" : isAuthenticated ? "加入个人库" : "登录后加入"}
              </button>
              <button
                type="button"
                className="ghost-button w-full"
                disabled={isPending}
                onClick={() => {
                  if (!isAuthenticated) {
                    setError(AUTH_REQUIRED_MESSAGE);
                    router.push("/auth");
                    return;
                  }

                  if (!canManageResource) {
                    setError("当前账号没有资源维护权限。");
                    return;
                  }

                  setError("");
                  setIsEditing((current) => !current);
                }}
              >
                {isEditing ? "收起编辑面板" : canManageResource ? "快速编辑" : isAuthenticated ? "管理员可编辑" : "登录后编辑"}
              </button>
              {canManageResource ? (
                <>
                  <button type="button" className="ghost-button w-full" disabled={isPending} onClick={handleArchiveToggle}>
                    {resource.public_state?.is_archived ? "取消归档" : "归档资源"}
                  </button>
                  <button type="button" className="ghost-button w-full" disabled={isPending} onClick={handleEnrich}>
                    {resource.metadata_enriched ? "重新执行元数据补全" : "执行元数据补全"}
                  </button>
                </>
              ) : null}
            </div>

            {message ? <p className="status-note mt-4 text-sm">{message}</p> : null}
            {error ? <p className="status-note is-error mt-4 text-sm">{error}</p> : null}
          </section>

          <section className="animated-entry glass-panel p-5" data-delay="2">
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
                      current ? { ...current, personal_status: event.target.value as PersonalResourceStatus } : current,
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
                  placeholder="记录自己的判断、风险提示、适用边界或下一步计划。"
                  value={personalDraft.personal_note}
                  onChange={(event) =>
                    setPersonalDraft((current) =>
                      current ? { ...current, personal_note: event.target.value } : current,
                    )
                  }
                />
                <button type="button" className="primary-button w-full" disabled={isPending} onClick={handleSavePersonalDraft}>
                  保存个人层信息
                </button>
              </div>
            ) : (
              <div className="rounded-[20px] border border-white/8 bg-white/4 p-4 text-sm leading-7 text-white/68">
                这条资源还没有加入你的个人库。先点击“加入个人库”，再记录自己的状态与备注。
              </div>
            )}
          </section>

          {resource.public_state?.admin_notes ? (
            <section className="animated-entry glass-panel p-5" data-delay="3">
              <p className="eyebrow mb-3 text-[0.64rem]">Moderation Feedback</p>
              <p className="text-sm leading-8 text-white/72">{resource.public_state.admin_notes}</p>
            </section>
          ) : null}

          {currentUser?.role === "admin" ? (
            <section className="animated-entry glass-panel p-5" data-delay="3">
              <p className="eyebrow mb-3 text-[0.64rem]">Public History</p>
              {publicHistory.length ? (
                <div className="space-y-3">
                  {publicHistory.map((item) => (
                    <article key={item.id} className="rounded-[20px] border border-white/8 bg-black/16 p-4 text-sm text-white/72">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="font-medium text-white/88">{item.actor_name}</p>
                        <p className="text-xs text-white/42">{formatDateTime(item.created_at)}</p>
                      </div>
                      <p className="mt-2 text-xs uppercase tracking-[0.24em] text-white/35">public state update</p>
                      <div className="mt-3 grid gap-2 text-xs text-white/62 sm:grid-cols-2">
                        <p>公开状态：{String(item.before_state.is_public ?? false)} → {String(item.after_state.is_public ?? false)}</p>
                        <p>精选状态：{String(item.before_state.is_featured ?? false)} → {String(item.after_state.is_featured ?? false)}</p>
                        <p>归档状态：{String(item.before_state.is_archived ?? false)} → {String(item.after_state.is_archived ?? false)}</p>
                        <p>版本状态：{String(item.before_state.version_status ?? "current")} → {String(item.after_state.version_status ?? "current")}</p>
                      </div>
                      {item.notes ? (
                        <p className="mt-3 rounded-[16px] border border-white/8 bg-white/4 px-3 py-2 leading-7 text-white/74">
                          {item.notes}
                        </p>
                      ) : null}
                    </article>
                  ))}
                </div>
              ) : (
                <p className="text-sm leading-7 text-white/62">这个资源还没有公共维护记录。</p>
              )}
            </section>
          ) : null}

          {currentUser?.role === "admin" ? (
            <section className="animated-entry surface-panel p-5" data-delay="3">
              <p className="eyebrow mb-3 text-[0.64rem]">Public Maintenance</p>
              <div className="grid gap-4">
                <div className="grid gap-3 sm:grid-cols-3">
                  <label className="glass-panel flex items-center gap-3 rounded-[20px] px-4 py-3 text-sm text-white/72">
                    <input type="checkbox" checked={adminDraft.is_public} onChange={(event) => setAdminDraft((current) => ({ ...current, is_public: event.target.checked }))} />
                    公开可见
                  </label>
                  <label className="glass-panel flex items-center gap-3 rounded-[20px] px-4 py-3 text-sm text-white/72">
                    <input type="checkbox" checked={adminDraft.is_featured} onChange={(event) => setAdminDraft((current) => ({ ...current, is_featured: event.target.checked }))} />
                    设为精选
                  </label>
                  <label className="glass-panel flex items-center gap-3 rounded-[20px] px-4 py-3 text-sm text-white/72">
                    <input type="checkbox" checked={adminDraft.is_archived} onChange={(event) => setAdminDraft((current) => ({ ...current, is_archived: event.target.checked }))} />
                    归档隐藏
                  </label>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <input
                    className="form-input"
                    type="number"
                    min={0}
                    value={adminDraft.display_order}
                    onChange={(event) => setAdminDraft((current) => ({ ...current, display_order: Number(event.target.value || 0) }))}
                    placeholder="显示顺序"
                  />
                  <select
                    className="form-select"
                    value={adminDraft.version_status}
                    onChange={(event) => setAdminDraft((current) => ({ ...current, version_status: event.target.value as AdminDraft["version_status"] }))}
                  >
                    <option value="current">current</option>
                    <option value="needs_review">needs_review</option>
                    <option value="superseded">superseded</option>
                  </select>
                </div>

                <textarea
                  className="form-textarea min-h-[150px]"
                  placeholder="记录管理员维护备注、运营说明或治理意见。"
                  value={adminDraft.admin_notes}
                  onChange={(event) => setAdminDraft((current) => ({ ...current, admin_notes: event.target.value }))}
                />

                <button type="button" className="primary-button w-full" disabled={isPending} onClick={handleSaveAdminDraft}>
                  保存公共条目维护信息
                </button>
              </div>
            </section>
          ) : null}

          <section className="animated-entry surface-panel p-5" data-delay="3">
            <p className="eyebrow mb-3 text-[0.64rem]">Meta</p>
            <div className="space-y-3 text-sm leading-7 text-white/72">
              <p>上传人：{resource.uploader_handle ?? "未标注"}</p>
              <p>官方网站：{resource.official_site_url ?? "未填写"}</p>
              <p>定价模式：{resource.pricing_model ?? "未填写"}</p>
              <p>平台支持：{resource.platform_support.length ? resource.platform_support.join(" / ") : "未填写"}</p>
              <p>规范化地址：{resource.normalized_source_url}</p>
              <p>元数据补全：{resource.metadata_enriched ? "已完成" : "待补全"}</p>
              {lastError ? (
                <p className="text-white/76">
                  最近一次补全失败：{lastError.provider ?? "unknown"} / {lastError.message}
                  {lastError.retry_after ? ` / retry-after: ${lastError.retry_after}` : ""}
                </p>
              ) : null}
            </div>
          </section>

          <section className="animated-entry glass-panel p-5" data-delay="3">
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

          <section className="animated-entry surface-panel p-5" data-delay="4">
            <p className="eyebrow mb-3 text-[0.64rem]">Metadata Snapshot</p>
            <pre className="overflow-x-auto rounded-[20px] border border-white/8 bg-black/20 p-4 text-xs leading-6 text-white/68">
              <code>{JSON.stringify(resource.metadata_snapshot, null, 2)}</code>
            </pre>
          </section>
        </div>
      </section>

      <section className="animated-entry surface-panel rounded-[32px] p-6 sm:p-8" data-delay="4">
        <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="eyebrow mb-2 text-[0.64rem]">Similar Resources</p>
            <h2 className="text-2xl font-semibold text-white">相似资源推荐</h2>
          </div>
          <p className="max-w-2xl text-sm leading-7 text-white/58">
            当前推荐基于资源类型、公共标签、来源类型、平台支持和关键词重合度生成，后续会继续增强。
          </p>
        </div>

        {similarResources.length ? (
          <div className="grid gap-4 xl:grid-cols-2">
            {similarResources.map((item) => (
              <ResourceCard key={item.id} resource={item} showLibraryAction={false} />
            ))}
          </div>
        ) : (
          <div className="rounded-[24px] border border-white/8 bg-black/18 px-5 py-6 text-sm leading-7 text-white/62">
            暂时还没有足够接近的公开资源。随着标签治理和元数据补全继续完善，这里的推荐会更稳定。
          </div>
        )}
      </section>
    </div>
  );
}
