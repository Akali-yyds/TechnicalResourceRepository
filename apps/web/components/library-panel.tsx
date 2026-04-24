"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState, useTransition } from "react";
import { EmptyState } from "@/components/empty-state";
import { ResourceCard } from "@/components/resource-card";
import { ResourceFilterPanel } from "@/components/resource-filter-panel";
import {
  ApiRequestError,
  getCurrentUser,
  getMyResources,
  getTags,
  submitResourceForReview,
} from "@/lib/api";
import { buildLibraryListQuery, type SearchParamsRecord } from "@/lib/resource-filters";
import type { TagResponse, UserResourceSummary, UserResponse } from "@/lib/contracts";
import { readCookie } from "@/lib/utils";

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

  return "http://127.0.0.1:8000";
}

export function LibraryPanel() {
  const searchParams = useSearchParams();
  const paramsRecord = useMemo(() => toRecord(searchParams), [searchParams]);
  const query = useMemo(() => buildLibraryListQuery(paramsRecord), [paramsRecord]);
  const queryString = searchParams.toString();

  const [currentUser, setCurrentUser] = useState<UserResponse | null>(null);
  const [resources, setResources] = useState<UserResourceSummary[]>([]);
  const [tags, setTags] = useState<TagResponse[]>([]);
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
          setCurrentUser(meResponse.data ?? null);
          setResources(resourcesResponse.data ?? []);
          setTags(tagsResponse?.data ?? []);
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

  const handleSubmitReview = (resourceId: string) => {
    setMessage("");
    setError("");

    startTransition(async () => {
      try {
        const reviewedResource = await submitResourceForReview(resourceId);
        setResources((current) =>
          current.map((entry) =>
            entry.resource_id === resourceId
              ? { ...entry, resource: reviewedResource }
              : entry,
          ),
        );
        setMessage("资源已提交到公共审核队列。");
      } catch (caughtError) {
        setError(
          caughtError instanceof ApiRequestError
            ? caughtError.message
            : "提交审核失败，请稍后再试。",
        );
      }
    });
  };

  const exportHref = `${getApiBaseUrl()}/api/library/export`;

  return (
    <div className="grid items-start gap-6 pb-10 2xl:grid-cols-[360px_minmax(0,1fr)] xl:pb-14">
      <ResourceFilterPanel
        eyebrow="Private Library Filters"
        title="个人库筛选器"
        description="用和资源库相同的方式检索你的私有资源与公共收藏。"
        action="/library"
        paramsRecord={paramsRecord}
        tags={tags}
        basePath="/library"
        showPersonalStatus
      />

      <section className="space-y-5">
        <header className="animated-entry cut-corner-panel rounded-[30px] p-6" data-delay="2">
          <div className="flex flex-col gap-5 xl:flex-row xl:items-start xl:justify-between">
            <div className="max-w-3xl">
              <p className="eyebrow mb-2 text-[0.68rem]">Private Resource Repository</p>
              <h2 className="text-3xl font-semibold text-white">个人库</h2>
              <p className="mt-3 text-sm leading-7 text-white/64">
                这里是当前登录用户的独立资源空间。你可以查看自己导入的私有资源，也可以管理从公共资源库加入的公共收藏。
              </p>
            </div>

            <div className="grid gap-3 sm:min-w-[320px] sm:grid-cols-2">
              <div className="glass-panel rounded-[24px] p-4">
                <p className="text-xs uppercase tracking-[0.24em] text-white/42">Current User</p>
                <p className="mt-3 text-lg font-semibold text-white">
                  {currentUser?.display_name ?? "未登录"}
                </p>
                <p className="mt-1 text-sm text-white/55">
                  {currentUser?.immutable_handle ?? "需要先登录后查看个人库"}
                </p>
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
                  前往导入页
                </Link>
                <Link href="/resources" className="ghost-button">
                  去公共资源库继续添加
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
                const isOwned = entry.source_kind === "owned";
                const reviewStatus = entry.resource.public_state?.review_status;
                const isPublished = reviewStatus === "approved" && entry.resource.public_state?.is_public;
                const submitLabel = reviewStatus === "pending" ? "审核中" : isPublished ? "已发布" : "提交发布";

                return (
                  <div key={entry.resource_id} className="space-y-3">
                    <ResourceCard
                      resource={entry.resource}
                      showLibraryAction={false}
                      extraChips={[
                        { label: isOwned ? "私有资源" : "公共收藏", accent: isOwned },
                        ...(reviewStatus ? [{ label: `审核 / ${reviewStatus}` }] : []),
                      ]}
                      actions={
                        isOwned
                          ? [
                              { label: "查看详情", href: `/resources/${entry.resource_id}` },
                              {
                                label: submitLabel,
                                disabled: Boolean(isPending || reviewStatus === "pending" || isPublished),
                                onClick: () => handleSubmitReview(entry.resource_id),
                              },
                            ]
                          : [{ label: "查看详情", href: `/resources/${entry.resource_id}` }]
                      }
                    />
                    {entry.resource.public_state?.admin_notes ? (
                      <div className="rounded-[22px] border border-white/10 bg-white/[0.03] px-4 py-3 text-sm leading-7 text-white/68">
                        审核备注：{entry.resource.public_state.admin_notes}
                      </div>
                    ) : null}
                  </div>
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
            description="登录后你会看到自己的私有资源列表和公共收藏。"
          />
        )}
      </section>
    </div>
  );
}
