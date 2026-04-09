"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState, useTransition } from "react";
import { EmptyState } from "@/components/empty-state";
import {
  ApiRequestError,
  getCurrentUser,
  getMyResources,
  getTags,
  updatePersonalResourceEntry,
} from "@/lib/api";
import {
  facetLinks,
  personalStatusOptions,
  resourceTypes,
  sortOptions,
  sourceTypes,
} from "@/lib/resource-browser";
import { buildLibraryListQuery, readQueryValue, type SearchParamsRecord } from "@/lib/resource-filters";
import type { PersonalResourceStatus, TagResponse, UserResourceSummary, UserResponse } from "@/lib/contracts";
import { formatDateTime, formatFacetLabel, formatPersonalStatusLabel, readCookie } from "@/lib/utils";

type DraftState = {
  personal_status: PersonalResourceStatus;
  personal_note: string;
};

function toDraft(entry: UserResourceSummary): DraftState {
  return {
    personal_status: entry.personal_status as PersonalResourceStatus,
    personal_note: entry.personal_note ?? "",
  };
}

function toRecord(searchParams: URLSearchParams): SearchParamsRecord {
  const record: SearchParamsRecord = {};

  for (const [key, value] of searchParams.entries()) {
    const existing = record[key];
    if (!existing) {
      record[key] = value;
      continue;
    }

    if (Array.isArray(existing)) {
      record[key] = [...existing, value];
      continue;
    }

    record[key] = [existing, value];
  }

  return record;
}

function getApiBaseUrl(): string {
  if (process.env.NEXT_PUBLIC_API_BASE_URL) {
    return process.env.NEXT_PUBLIC_API_BASE_URL;
  }

  if (typeof window !== "undefined") {
    return `${window.location.protocol}//${window.location.hostname}:8000`;
  }

  return "http://localhost:8000";
}

export function LibraryPanel() {
  const searchParams = useSearchParams();
  const paramsRecord = useMemo(() => toRecord(searchParams), [searchParams]);
  const query = useMemo(() => buildLibraryListQuery(paramsRecord), [paramsRecord]);
  const currentSort = query.sort ?? "recent_created";
  const currentStatus = readQueryValue(paramsRecord, "personal_status") ?? "";
  const queryString = searchParams.toString();

  const [currentUser, setCurrentUser] = useState<UserResponse | null>(null);
  const [resources, setResources] = useState<UserResourceSummary[]>([]);
  const [tags, setTags] = useState<TagResponse[]>([]);
  const [drafts, setDrafts] = useState<Record<string, DraftState>>({});
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [isPending, startTransition] = useTransition();

  useEffect(() => {
    let ignore = false;

    if (!readCookie("trr_csrf_token")) {
      return () => {
        ignore = true;
      };
    }

    startTransition(async () => {
      try {
        const [meResponse, resourcesResponse, tagsResponse] = await Promise.all([
          getCurrentUser(),
          getMyResources(query),
          getTags({ is_active: true }),
        ]);

        if (!ignore) {
          const nextResources = resourcesResponse.data ?? [];
          setCurrentUser(meResponse.data ?? null);
          setResources(nextResources);
          setTags(tagsResponse?.data ?? []);
          setDrafts(Object.fromEntries(nextResources.map((entry) => [entry.resource_id, toDraft(entry)])));
          setError("");
        }
      } catch (caughtError) {
        if (!ignore) {
          setCurrentUser(null);
          setResources([]);
          setTags([]);
          setError(
            caughtError instanceof ApiRequestError
              ? caughtError.message
              : "暂时无法读取个人库，请先确认是否已经登录。",
          );
        }
      }
    });

    return () => {
      ignore = true;
    };
  }, [query, queryString]);

  const updateDraft = (resourceId: string, patch: Partial<DraftState>) => {
    setDrafts((current) => ({
      ...current,
      [resourceId]: {
        ...(current[resourceId] ?? { personal_status: "inbox", personal_note: "" }),
        ...patch,
      },
    }));
  };

  const handleSaveDraft = (resourceId: string) => {
    const draft = drafts[resourceId];
    if (!draft) {
      return;
    }

    setMessage("");
    setError("");

    startTransition(async () => {
      try {
        const updatedEntry = await updatePersonalResourceEntry(resourceId, draft);
        setResources((current) =>
          current.map((entry) => (entry.resource_id === resourceId ? updatedEntry : entry)),
        );
        setDrafts((current) => ({
          ...current,
          [resourceId]: toDraft(updatedEntry),
        }));
        setMessage("个人库条目已更新。");
      } catch (caughtError) {
        setError(
          caughtError instanceof ApiRequestError
            ? caughtError.message
            : "保存个人层信息失败，请稍后再试。",
        );
      }
    });
  };

  const exportHref = `${getApiBaseUrl()}/api/library/export`;

  return (
    <div className="grid gap-6 pb-10 2xl:grid-cols-[360px_minmax(0,1fr)] xl:pb-14">
      <aside className="animated-entry surface-panel h-fit rounded-[30px] p-6 2xl:sticky 2xl:top-28" data-delay="1">
        <p className="eyebrow mb-3 text-[0.68rem]">Private Library Filters</p>
        <h1 className="text-2xl font-semibold text-white">个人库筛选器</h1>
        <p className="mt-3 text-sm leading-7 text-white/64">
          用和资源库相同的方式检索你的私有资源，同时把个人状态、备注和个人判断一起纳入日常整理。
        </p>

        <form className="mt-5 space-y-4" action="/library" method="get">
          <input
            className="form-input"
            name="q"
            placeholder="搜索名称、摘要、备注或私有标签"
            defaultValue={readQueryValue(paramsRecord, "q")}
          />

          <select className="form-select" name="sort" defaultValue={currentSort}>
            {sortOptions.map((item) => (
              <option key={item.value} value={item.value}>
                {item.label}
              </option>
            ))}
          </select>

          <select
            className="form-select"
            name="personal_status"
            defaultValue={currentStatus}
          >
            <option value="">全部个人状态</option>
            {personalStatusOptions.map((item) => (
              <option key={item.value} value={item.value}>
                {item.label}
              </option>
            ))}
          </select>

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
                      href={`/library?${facet.key}=${encodeURIComponent(tag.slug)}`}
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

      <section className="space-y-5">
        <header className="animated-entry cut-corner-panel rounded-[30px] p-6" data-delay="2">
          <div className="flex flex-col gap-5 xl:flex-row xl:items-start xl:justify-between">
            <div className="max-w-3xl">
              <p className="eyebrow mb-2 text-[0.68rem]">Private Resource Repository</p>
              <h2 className="text-3xl font-semibold text-white">个人库</h2>
              <p className="mt-3 text-sm leading-7 text-white/64">
                这里是当前登录用户的私有资源库。你可以继续补充备注、维护个人状态、导出个人库，或把公共资源纳入自己的判断流程。
              </p>
            </div>

            <div className="grid gap-3 sm:min-w-[320px] sm:grid-cols-2">
              <div className="glass-panel rounded-[24px] p-4">
                <p className="text-xs uppercase tracking-[0.24em] text-white/42">Current User</p>
                <p className="mt-3 text-lg font-semibold text-white">
                  {currentUser?.display_name ?? "未登录"}
                </p>
                <p className="mt-1 text-sm text-white/55">{currentUser?.email ?? "需要先登录后查看个人库"}</p>
              </div>
              <div className="glass-panel rounded-[24px] p-4">
                <p className="text-xs uppercase tracking-[0.24em] text-white/42">Library Stats</p>
                <p className="mt-3 text-3xl font-semibold text-white">{resources.length}</p>
                <p className="mt-1 text-sm text-white/55">当前条件下的个人资源条目数</p>
              </div>
            </div>
          </div>

          <div className="mt-5 flex flex-wrap gap-3">
            {currentUser ? (
              <>
                <a href={exportHref} className="ghost-button" target="_blank" rel="noreferrer">
                  导出个人库 ZIP
                </a>
                <Link href="/import" className="ghost-button">
                  前往导入页恢复
                </Link>
                <Link href="/resources" className="ghost-button">
                  去公共资源库继续加入
                </Link>
              </>
            ) : (
              <Link href="/auth" className="primary-button">
                前往登录
              </Link>
            )}
          </div>
        </header>

        {message ? <p className="status-note text-sm">{message}</p> : null}
        {error ? <p className="status-note is-error text-sm">{error}</p> : null}

        {currentUser ? (
          <div className="grid gap-4">
            {resources.length ? (
              resources.map((entry) => {
                const draft = drafts[entry.resource_id] ?? toDraft(entry);

                return (
                  <article key={entry.resource_id} className="surface-panel rounded-[28px] p-6">
                    <div className="flex flex-col gap-5">
                      <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                        <div className="min-w-0">
                          <div className="mb-3 flex flex-wrap items-center gap-2 text-xs text-white/55">
                            <span className="chip is-accent">{formatPersonalStatusLabel(entry.personal_status)}</span>
                            <span className="chip">{entry.source_kind}</span>
                            <span className="chip">{entry.resource.resource_type}</span>
                            <span className="chip">{formatDateTime(entry.resource.created_at)}</span>
                          </div>
                          <h3 className="text-xl font-semibold text-white">{entry.resource.name}</h3>
                          <p className="mt-2 text-sm text-white/46">{entry.resource.source_url}</p>
                          <p className="mt-4 text-sm leading-7 text-white/72">
                            {entry.resource.summary || "这条资源还没有补充摘要，适合继续执行元数据补全或人工整理。"}
                          </p>
                        </div>

                        <div className="flex flex-wrap gap-3">
                          <Link href={`/resources/${entry.resource_id}`} className="ghost-button min-h-0 px-4 py-2 text-sm">
                            查看详情
                          </Link>
                          {entry.source_kind === "owned" ? (
                            <button type="button" className="ghost-button min-h-0 px-4 py-2 text-sm opacity-65" disabled>
                              提交公共审核（P1）
                            </button>
                          ) : null}
                        </div>
                      </div>

                      <div className="flex flex-wrap gap-2">
                        {(entry.resource.public_tags ?? []).slice(0, 4).map((assignment) => (
                          <span key={`${entry.resource_id}-${assignment.tag.id}`} className="chip">
                            {formatFacetLabel(assignment.tag.facet)} / {assignment.tag.display_name_zh}
                          </span>
                        ))}
                        {entry.private_tags.map((tag) => (
                          <span key={`${entry.resource_id}-private-${tag}`} className="chip">
                            私有 / {tag}
                          </span>
                        ))}
                      </div>

                      <div className="grid gap-4 rounded-[24px] border border-white/8 bg-black/10 p-4 lg:grid-cols-[220px_1fr]">
                        <select
                          className="form-select"
                          aria-label={`个人状态-${entry.resource_id}`}
                          value={draft.personal_status}
                          onChange={(event) =>
                            updateDraft(entry.resource_id, {
                              personal_status: event.target.value as PersonalResourceStatus,
                            })
                          }
                        >
                          {personalStatusOptions.map((status) => (
                            <option key={status.value} value={status.value}>
                              {status.label}
                            </option>
                          ))}
                        </select>

                        <textarea
                          className="form-textarea min-h-[128px]"
                          aria-label={`个人备注-${entry.resource_id}`}
                          placeholder="记录自己的判断、风险提醒、使用经验或下一步计划。这里的搜索也会覆盖这部分内容。"
                          value={draft.personal_note}
                          onChange={(event) =>
                            updateDraft(entry.resource_id, { personal_note: event.target.value })
                          }
                        />
                      </div>

                      <div className="flex items-center justify-between gap-3">
                        <p className="text-xs text-white/44">
                          保存时间：{entry.saved_at ? entry.saved_at : "尚未记录"}
                        </p>
                        <button
                          type="button"
                          className="primary-button min-h-0 px-5 py-2.5 text-sm"
                          disabled={isPending}
                          onClick={() => handleSaveDraft(entry.resource_id)}
                        >
                          保存个人层信息
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })
            ) : (
              <div className="space-y-4">
                <EmptyState
                  title="个人库里还没有匹配条目"
                  description="可以去公共资源库把资源加入个人库，或者直接前往导入页新增你自己的私有资源。"
                />
                <div className="flex flex-wrap justify-center gap-3">
                  <Link href="/resources" className="ghost-button">
                    前往资源库加入个人库
                  </Link>
                  <Link href="/import" className="primary-button">
                    前往导入页新增资源
                  </Link>
                </div>
              </div>
            )}
          </div>
        ) : (
          <EmptyState
            title="个人库需要登录后查看"
            description="登录后你会看到自己的私有资源列表、个人状态、备注编辑入口，以及导出与恢复能力。"
          />
        )}
      </section>
    </div>
  );
}
