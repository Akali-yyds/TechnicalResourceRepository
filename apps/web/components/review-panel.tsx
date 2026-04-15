"use client";

import Link from "next/link";
import { useEffect, useState, useTransition } from "react";
import {
  ApiRequestError,
  getCurrentUser,
  getReviewSubmissionHistory,
  getReviewSubmissions,
  mergeReviewSubmission,
  reviewSubmission,
} from "@/lib/api";
import type { ReviewActionLogItem, ReviewQueueItem, UserResponse } from "@/lib/contracts";
import { formatDateTime, formatReviewStatusLabel, readCookie } from "@/lib/utils";

export function ReviewPanel() {
  const [currentUser, setCurrentUser] = useState<UserResponse | null>(null);
  const [submissions, setSubmissions] = useState<ReviewQueueItem[]>([]);
  const [historyByResource, setHistoryByResource] = useState<Record<string, ReviewActionLogItem[]>>({});
  const [expandedHistory, setExpandedHistory] = useState<Record<string, boolean>>({});
  const [adminNotes, setAdminNotes] = useState<Record<string, string>>({});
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
        const meResponse = await getCurrentUser();
        const me = meResponse.data ?? null;

        if (!me) {
          return;
        }

        if (me.role !== "admin") {
          if (!ignore) {
            setCurrentUser(me);
            setSubmissions([]);
            setError("当前账号不是管理员，无法访问审核队列。");
          }
          return;
        }

        const reviewResponse = await getReviewSubmissions();
        const nextSubmissions = reviewResponse.data ?? [];
        if (!ignore) {
          setCurrentUser(me);
          setSubmissions(nextSubmissions);
          setAdminNotes(
            Object.fromEntries(
              nextSubmissions.map((item) => [item.resource.id, item.resource.public_state?.admin_notes ?? ""]),
            ),
          );
          setError("");
        }
      } catch (caughtError) {
        if (!ignore) {
          setCurrentUser(null);
          setSubmissions([]);
          setError(
            caughtError instanceof ApiRequestError
              ? caughtError.message
              : "审核队列暂时不可用。",
          );
        }
      }
    });

    return () => {
      ignore = true;
    };
  }, []);

  const removeSubmission = (resourceId: string) => {
    setSubmissions((current) => current.filter((item) => item.resource.id !== resourceId));
    setExpandedHistory((current) => {
      const next = { ...current };
      delete next[resourceId];
      return next;
    });
    setHistoryByResource((current) => {
      const next = { ...current };
      delete next[resourceId];
      return next;
    });
  };

  const handleDecision = (resourceId: string, decision: "approve" | "reject") => {
    setMessage("");
    setError("");

    startTransition(async () => {
      try {
        const nextResource = await reviewSubmission(resourceId, {
          decision,
          admin_notes: adminNotes[resourceId] ?? "",
        });
        removeSubmission(resourceId);
        setMessage(
          decision === "approve"
            ? `已发布 ${nextResource.name} 到公共资源库。`
            : `已驳回 ${nextResource.name} 的公共发布申请。`,
        );
      } catch (caughtError) {
        setError(
          caughtError instanceof ApiRequestError
            ? caughtError.message
            : "审核操作失败，请稍后再试。",
        );
      }
    });
  };

  const handleMerge = (item: ReviewQueueItem) => {
    const targetResourceId = item.duplicate_public_resource_id;
    if (!targetResourceId) {
      return;
    }

    setMessage("");
    setError("");

    startTransition(async () => {
      try {
        const targetResource = await mergeReviewSubmission(item.resource.id, {
          target_resource_id: targetResourceId,
          admin_notes: adminNotes[item.resource.id] ?? "",
        });
        removeSubmission(item.resource.id);
        setMessage(`已将 ${item.resource.name} 合并到公共条目 ${targetResource.name}。`);
      } catch (caughtError) {
        setError(
          caughtError instanceof ApiRequestError
            ? caughtError.message
            : "合并失败，请稍后再试。",
        );
      }
    });
  };

  const handleToggleHistory = (resourceId: string) => {
    const isOpen = expandedHistory[resourceId] ?? false;
    if (isOpen) {
      setExpandedHistory((current) => ({ ...current, [resourceId]: false }));
      return;
    }

    setExpandedHistory((current) => ({ ...current, [resourceId]: true }));
    if (historyByResource[resourceId]) {
      return;
    }

    startTransition(async () => {
      try {
        const response = await getReviewSubmissionHistory(resourceId);
        setHistoryByResource((current) => ({
          ...current,
          [resourceId]: response.data ?? [],
        }));
      } catch (caughtError) {
        setError(
          caughtError instanceof ApiRequestError
            ? caughtError.message
            : "审核历史暂时不可用。",
        );
      }
    });
  };

  if (!currentUser && !readCookie("trr_csrf_token")) {
    return (
      <section className="surface-panel rounded-[28px] p-8">
        <p className="eyebrow mb-3 text-[0.68rem]">Moderation Access</p>
        <h1 className="text-3xl font-semibold text-white">审核页需要管理员登录</h1>
        <p className="mt-3 max-w-2xl text-sm leading-7 text-white/64">
          当前页面已经接入真实权限保护。未登录状态下不会展示审核队列。
        </p>
        <div className="mt-6 flex flex-wrap gap-3">
          <Link href="/auth" className="primary-button">
            前往登录
          </Link>
          <Link href="/resources" className="ghost-button">
            返回资源库
          </Link>
        </div>
      </section>
    );
  }

  return (
    <div className="space-y-6">
      <section className="cut-corner-panel rounded-[30px] p-8">
        <p className="eyebrow mb-3 text-[0.7rem]">Moderation Console</p>
        <h1 className="max-w-4xl text-4xl font-semibold text-white sm:text-5xl">公共资源审核队列</h1>
        <p className="mt-5 max-w-3xl text-sm leading-8 text-white/68">
          这里展示普通用户提交到公共资源库的候选资源。管理员可以在这里完成审核通过、驳回、备注记录和重复条目合并。
        </p>
        <div className="mt-6 flex flex-wrap gap-3">
          <span className="chip is-accent">{submissions.length} 条待审核</span>
          <Link href="/resources" className="ghost-button">
            返回资源库
          </Link>
        </div>
      </section>

      {message ? <p className="status-note text-sm">{message}</p> : null}
      {error ? <p className="status-note is-error text-sm">{error}</p> : null}

      <section className="grid gap-4">
        {submissions.length ? (
          submissions.map((item) => (
            <article key={item.resource.id} className="surface-panel rounded-[28px] p-6">
              <div className="flex flex-col gap-5">
                <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                  <div className="min-w-0">
                    <div className="mb-3 flex flex-wrap items-center gap-2 text-xs text-white/55">
                      <span className="chip is-accent">{item.resource.resource_type}</span>
                      <span className="chip">{item.resource.source_type}</span>
                      <span className="chip">提交者 · {item.submitter_name}</span>
                      <span className="chip">{formatDateTime(item.submitted_at)}</span>
                      {item.resource.public_state?.review_status ? (
                        <span className="chip">
                          当前状态 · {formatReviewStatusLabel(item.resource.public_state.review_status)}
                        </span>
                      ) : null}
                    </div>
                    <h2 className="text-2xl font-semibold text-white">{item.resource.name}</h2>
                    <p className="mt-2 text-sm text-white/46">{item.resource.source_url}</p>
                    <p className="mt-4 text-sm leading-7 text-white/72">
                      {item.resource.summary || "这条资源还没有补充摘要。"}
                    </p>

                    {item.duplicate_public_resource_id ? (
                      <div className="mt-4 rounded-[18px] border border-white/10 bg-white/[0.03] p-4 text-sm leading-7 text-white/68">
                        <p className="font-medium text-white/84">
                          检测到可能重复的公共条目：{item.duplicate_public_resource_name ?? "已有公共资源"}
                        </p>
                        <p className="mt-2">
                          这条提交与现有公共资源的规范化地址一致。你可以直接合并到已有公共条目，系统会迁移个人层备注、状态和私有标签。
                        </p>
                        <div className="mt-3 flex flex-wrap gap-3">
                          <Link
                            href={`/resources/${item.duplicate_public_resource_id}`}
                            className="ghost-button min-h-0 px-4 py-2 text-sm"
                          >
                            查看现有公共条目
                          </Link>
                        </div>
                      </div>
                    ) : null}
                  </div>

                  <Link href={`/resources/${item.resource.id}`} className="ghost-button min-h-0 px-4 py-2 text-sm">
                    查看详情
                  </Link>
                </div>

                <textarea
                  className="form-textarea min-h-[140px]"
                  placeholder="管理员备注：记录通过理由、驳回原因、合并建议或治理说明。"
                  value={adminNotes[item.resource.id] ?? ""}
                  onChange={(event) =>
                    setAdminNotes((current) => ({
                      ...current,
                      [item.resource.id]: event.target.value,
                    }))
                  }
                />

                <div className="rounded-[22px] border border-white/8 bg-black/10 p-4">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <p className="eyebrow mb-1 text-[0.62rem]">Review History</p>
                      <p className="text-sm text-white/58">查看这条资源的提交与审核轨迹。</p>
                    </div>
                    <button
                      type="button"
                      className="ghost-button min-h-0 px-4 py-2 text-sm"
                      disabled={isPending}
                      onClick={() => handleToggleHistory(item.resource.id)}
                    >
                      {expandedHistory[item.resource.id] ? "收起历史" : "查看历史"}
                    </button>
                  </div>

                  {expandedHistory[item.resource.id] ? (
                    <div className="mt-4 space-y-3">
                      {(historyByResource[item.resource.id] ?? []).length ? (
                        historyByResource[item.resource.id].map((historyItem) => (
                          <div
                            key={historyItem.id}
                            className="rounded-[18px] border border-white/8 bg-white/[0.03] p-3"
                          >
                            <div className="flex flex-wrap items-center gap-2 text-xs text-white/52">
                              <span className="chip">{formatReviewStatusLabel(historyItem.action)}</span>
                              <span>{historyItem.actor_name}</span>
                              <span>{formatDateTime(historyItem.created_at)}</span>
                            </div>
                            {historyItem.notes ? (
                              <p className="mt-3 text-sm leading-7 text-white/72">{historyItem.notes}</p>
                            ) : (
                              <p className="mt-3 text-sm leading-7 text-white/46">这一条记录没有备注。</p>
                            )}
                          </div>
                        ))
                      ) : (
                        <p className="text-sm text-white/46">还没有可显示的审核历史。</p>
                      )}
                    </div>
                  ) : null}
                </div>

                <div className="flex flex-wrap justify-end gap-3">
                  {item.duplicate_public_resource_id ? (
                    <button
                      type="button"
                      className="ghost-button"
                      disabled={isPending}
                      onClick={() => handleMerge(item)}
                    >
                      合并到现有公共条目
                    </button>
                  ) : null}
                  <button
                    type="button"
                    className="ghost-button"
                    disabled={isPending}
                    onClick={() => handleDecision(item.resource.id, "reject")}
                  >
                    驳回
                  </button>
                  <button
                    type="button"
                    className="primary-button"
                    disabled={isPending}
                    onClick={() => handleDecision(item.resource.id, "approve")}
                  >
                    审核通过并发布
                  </button>
                </div>
              </div>
            </article>
          ))
        ) : (
          <div className="surface-panel rounded-[28px] p-8 text-center">
            <p className="eyebrow mb-3 text-[0.68rem]">Queue Empty</p>
            <h2 className="text-2xl font-semibold text-white">当前没有待审核资源</h2>
            <p className="mx-auto mt-3 max-w-xl text-sm leading-7 text-white/64">
              普通用户提交公共审核后，资源会在这里出现。
            </p>
          </div>
        )}
      </section>
    </div>
  );
}
