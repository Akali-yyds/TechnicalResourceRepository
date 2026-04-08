"use client";

import Link from "next/link";
import { useEffect, useState, useTransition } from "react";
import { ApiRequestError, getCurrentUser, getMyResources, updatePersonalResourceEntry } from "@/lib/api";
import type { PersonalResourceStatus, UserResourceSummary, UserResponse } from "@/lib/contracts";
import { formatDateTime, formatPersonalStatusLabel } from "@/lib/utils";

const apiBaseUrl = process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:8000";
const personalStatuses: PersonalResourceStatus[] = [
  "inbox",
  "researching",
  "tested",
  "adopted",
  "discarded",
];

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

export function LibraryPanel() {
  const [currentUser, setCurrentUser] = useState<UserResponse | null>(null);
  const [resources, setResources] = useState<UserResourceSummary[]>([]);
  const [drafts, setDrafts] = useState<Record<string, DraftState>>({});
  const [message, setMessage] = useState("");
  const [error, setError] = useState<string>("");
  const [isPending, startTransition] = useTransition();

  useEffect(() => {
    let ignore = false;

    startTransition(async () => {
      try {
        const [meResponse, resourcesResponse] = await Promise.all([
          getCurrentUser(),
          getMyResources(),
        ]);

        if (!ignore) {
          const nextResources = resourcesResponse.data ?? [];
          setCurrentUser(meResponse.data ?? null);
          setResources(nextResources);
          setDrafts(
            Object.fromEntries(nextResources.map((entry) => [entry.resource_id, toDraft(entry)])),
          );
        }
      } catch (caughtError) {
        if (!ignore) {
          setResources([]);
          setCurrentUser(null);
          setError(
            caughtError instanceof ApiRequestError
              ? caughtError.message
              : "暂时无法读取个人资源，请先确认是否已经登录。",
          );
        }
      }
    });

    return () => {
      ignore = true;
    };
  }, []);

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
    setMessage("");
    setError("");

    const draft = drafts[resourceId];
    if (!draft) {
      return;
    }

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
        setMessage("个人状态已更新。");
      } catch (caughtError) {
        setError(
          caughtError instanceof ApiRequestError
            ? caughtError.message
            : "保存个人状态失败，请稍后再试。",
        );
      }
    });
  };

  return (
    <div className="grid gap-6 lg:grid-cols-[0.9fr_1.1fr]">
      <section className="animated-entry glass-panel rounded-[32px] p-8" data-delay="1">
        <p className="eyebrow mb-3 text-[0.7rem]">Personal Library</p>
        <h1 className="text-4xl font-semibold text-white">我的资源与个人状态</h1>
        <p className="mt-4 max-w-2xl text-sm leading-8 text-white/68">
          这里直接消费 `GET /api/auth/me` 和 `GET /api/resources/mine`，现在也支持在前端更新个人状态与备注。
        </p>

        <div className="mt-6 rounded-[24px] border border-white/8 bg-white/4 p-5">
          <p className="text-sm text-white/50">当前会话</p>
          {currentUser ? (
            <div className="mt-2">
              <p className="text-xl font-semibold text-white">{currentUser.display_name}</p>
              <p className="mt-1 text-sm text-white/65">{currentUser.email}</p>
              <div className="mt-4 flex flex-wrap gap-3">
                <a
                  href={`${apiBaseUrl}/api/library/export`}
                  className="ghost-button"
                  target="_blank"
                  rel="noreferrer"
                >
                  导出个人库 ZIP
                </a>
                <Link href="/import" className="ghost-button">
                  去导入页恢复 ZIP
                </Link>
              </div>
            </div>
          ) : (
            <div className="mt-3 space-y-3">
              <p className="text-sm leading-7 text-white/65">
                当前没有可用会话，或者浏览器尚未登录。你可以先去认证页建立会话，再回到这里刷新。
              </p>
              <Link href="/auth" className="primary-button">
                前往登录页
              </Link>
            </div>
          )}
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

      <section className="animated-entry surface-panel rounded-[32px] p-6" data-delay="2">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <p className="eyebrow mb-2 text-[0.68rem]">Library Feed</p>
            <h2 className="text-2xl font-semibold text-white">我的资源列表</h2>
          </div>
          <span className="chip is-accent">{isPending ? "同步中" : `${resources.length} 条`}</span>
        </div>

        <div className="mt-4 space-y-4">
          {resources.length ? (
            resources.map((entry) => {
              const draft = drafts[entry.resource_id] ?? toDraft(entry);

              return (
                <article key={entry.resource_id} className="rounded-[24px] border border-white/8 bg-white/4 p-4">
                  <div className="flex flex-col gap-4">
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                      <div>
                        <h3 className="text-lg font-semibold text-white">{entry.resource.name}</h3>
                        <p className="mt-1 text-sm text-white/55">
                          {entry.resource.summary || "暂未填写摘要。"}
                        </p>
                        <div className="mt-3 flex flex-wrap gap-2 text-xs text-white/55">
                          <span className="chip">{formatPersonalStatusLabel(entry.personal_status)}</span>
                          <span className="chip">{entry.source_kind}</span>
                          <span className="chip">{formatDateTime(entry.resource.created_at)}</span>
                        </div>
                      </div>

                      <Link href={`/resources/${entry.resource_id}`} className="ghost-button min-h-0 px-4 py-2 text-sm">
                        查看详情
                      </Link>
                    </div>

                    <div className="grid gap-4 rounded-[20px] border border-white/8 bg-black/10 p-4">
                      <div className="grid gap-4 sm:grid-cols-[220px_1fr]">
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
                          {personalStatuses.map((status) => (
                            <option key={status} value={status}>
                              {formatPersonalStatusLabel(status)}
                            </option>
                          ))}
                        </select>
                        <textarea
                          className="form-textarea min-h-[120px]"
                          aria-label={`个人备注-${entry.resource_id}`}
                          placeholder="记录你自己的使用判断、风险提醒或下一步计划"
                          value={draft.personal_note}
                          onChange={(event) =>
                            updateDraft(entry.resource_id, { personal_note: event.target.value })
                          }
                        />
                      </div>
                      <div className="flex justify-end">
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
                  </div>
                </article>
              );
            })
          ) : (
            <div className="rounded-[24px] border border-white/8 bg-white/4 p-6 text-sm leading-7 text-white/65">
              个人库暂时还是空的。你可以先在资源详情页或导入页把内容录进来。
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
