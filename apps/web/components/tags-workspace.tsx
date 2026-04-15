"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState, useTransition } from "react";
import { ApiRequestError, createTag, getCurrentUser, mergeTag, updateTag } from "@/lib/api";
import type { TagFacet, TagResponse, UserResponse } from "@/lib/contracts";
import { formatFacetLabel, readCookie } from "@/lib/utils";

const resourceFacetQueryKey: Partial<Record<TagFacet, string>> = {
  scenario: "scenario_tags",
  technical: "technical_tags",
  language: "language_tags",
  framework: "framework_tags",
  dependency: "dependency_tags",
  form: "form_tags",
  resource: "resource_tags",
  platform: "platform_tags",
  personal_status: "personal_status_tags",
};

type FacetOption = {
  value: TagFacet;
  label: string;
};

type TagDraft = {
  display_name_zh: string;
  slug: string;
  display_name_en: string;
  aliases: string;
  description: string;
  is_active: boolean;
  merge_target_id: string;
};

function parseAliases(value: string): string[] {
  return value
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
}

function toDraft(tag: TagResponse): TagDraft {
  return {
    display_name_zh: tag.display_name_zh,
    slug: tag.slug,
    display_name_en: tag.display_name_en ?? "",
    aliases: tag.aliases.join(", "),
    description: tag.description,
    is_active: tag.is_active,
    merge_target_id: "",
  };
}

export function TagsWorkspace({
  initialTags,
  total,
  currentFacet,
  currentQuery,
  facets,
}: {
  initialTags: TagResponse[];
  total: number;
  currentFacet?: TagFacet;
  currentQuery?: string;
  facets: FacetOption[];
}) {
  const router = useRouter();
  const initialDraftMap = useMemo(
    () => Object.fromEntries(initialTags.map((tag) => [tag.id, toDraft(tag)])),
    [initialTags],
  );
  const [currentUser, setCurrentUser] = useState<UserResponse | null>(null);
  const [drafts, setDrafts] = useState<Record<string, TagDraft>>(initialDraftMap);
  const [createDraft, setCreateDraft] = useState({
    facet: currentFacet ?? ("technical" as TagFacet),
    display_name_zh: "",
    slug: "",
    display_name_en: "",
    aliases: "",
    description: "",
    is_active: true,
  });
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [isPending, startTransition] = useTransition();

  useEffect(() => {
    let ignore = false;
    if (!readCookie("trr_csrf_token")) {
      return;
    }

    startTransition(async () => {
      try {
        const response = await getCurrentUser();
        if (!ignore) {
          setCurrentUser(response.data ?? null);
        }
      } catch {
        if (!ignore) {
          setCurrentUser(null);
        }
      }
    });

    return () => {
      ignore = true;
    };
  }, []);

  const isAdmin = currentUser?.role === "admin";

  const tagsByFacet = useMemo(() => {
    return facets.reduce<Record<TagFacet, TagResponse[]>>((accumulator, facet) => {
      accumulator[facet.value] = initialTags.filter((tag) => tag.facet === facet.value);
      return accumulator;
    }, {} as Record<TagFacet, TagResponse[]>);
  }, [facets, initialTags]);

  const handleCreateTag = () => {
    setMessage("");
    setError("");

    startTransition(async () => {
      try {
        await createTag({
          facet: createDraft.facet,
          display_name_zh: createDraft.display_name_zh,
          slug: createDraft.slug || null,
          display_name_en: createDraft.display_name_en || null,
          aliases: parseAliases(createDraft.aliases),
          description: createDraft.description,
          is_active: createDraft.is_active,
        });
        setMessage("标签已创建。");
        router.refresh();
      } catch (caughtError) {
        setError(caughtError instanceof ApiRequestError ? caughtError.message : "创建标签失败，请稍后再试。");
      }
    });
  };

  const handleSaveTag = (tagId: string) => {
    const draft = drafts[tagId];
    if (!draft) {
      return;
    }

    setMessage("");
    setError("");

    startTransition(async () => {
      try {
        await updateTag(tagId, {
          display_name_zh: draft.display_name_zh,
          slug: draft.slug,
          display_name_en: draft.display_name_en || null,
          aliases: parseAliases(draft.aliases),
          description: draft.description,
          is_active: draft.is_active,
        });
        setMessage("标签已更新。");
        router.refresh();
      } catch (caughtError) {
        setError(caughtError instanceof ApiRequestError ? caughtError.message : "更新标签失败，请稍后再试。");
      }
    });
  };

  const handleMergeTag = (tagId: string) => {
    const draft = drafts[tagId];
    if (!draft?.merge_target_id) {
      setError("请先选择要合并到的目标标签。");
      return;
    }

    setMessage("");
    setError("");

    startTransition(async () => {
      try {
        await mergeTag(tagId, {
          target_tag_id: draft.merge_target_id,
        });
        setMessage("标签已合并。");
        router.refresh();
      } catch (caughtError) {
        setError(caughtError instanceof ApiRequestError ? caughtError.message : "合并标签失败，请稍后再试。");
      }
    });
  };

  return (
    <div className="grid gap-6 pb-10 2xl:grid-cols-[360px_minmax(0,1fr)] xl:pb-14">
      <aside className="animated-entry surface-panel h-fit rounded-[30px] p-6 2xl:sticky 2xl:top-28" data-delay="1">
        <p className="eyebrow mb-3 text-[0.68rem]">Tag Dictionary</p>
        <h1 className="text-2xl font-semibold text-white">标签字典与治理</h1>
        <p className="mt-3 text-sm leading-7 text-white/64">
          普通用户可以从这里浏览标签并跳到资源筛选页；管理员可以在同一页面完成标签创建、编辑、停用与合并。
        </p>

        <form className="mt-5 space-y-4" action="/tags" method="get">
          <input
            className="form-input"
            name="q"
            placeholder="搜索标签名称、slug 或别名"
            defaultValue={currentQuery ?? ""}
          />
          <select className="form-select" name="facet" defaultValue={currentFacet ?? ""}>
            <option value="">全部分面</option>
            {facets.map((item) => (
              <option key={item.value} value={item.value}>
                {item.label}
              </option>
            ))}
          </select>
          <button type="submit" className="primary-button w-full">
            应用筛选
          </button>
        </form>

        <div className="mt-6 flex flex-wrap gap-2">
          {facets.map((item) => (
            <Link
              key={item.value}
              href={`/tags?facet=${item.value}`}
              className={`chip transition ${currentFacet === item.value ? "is-accent" : ""}`}
            >
              {item.label}
            </Link>
          ))}
        </div>

        {isAdmin ? (
          <section className="mt-6 rounded-[24px] border border-white/8 bg-black/18 p-4">
            <p className="eyebrow mb-3 text-[0.62rem]">Create Tag</p>
            <div className="grid gap-3">
              <select
                className="form-select"
                value={createDraft.facet}
                onChange={(event) =>
                  setCreateDraft((current) => ({ ...current, facet: event.target.value as TagFacet }))
                }
              >
                {facets.map((item) => (
                  <option key={item.value} value={item.value}>
                    {item.label}
                  </option>
                ))}
              </select>
              <input
                className="form-input"
                placeholder="中文显示名"
                value={createDraft.display_name_zh}
                onChange={(event) =>
                  setCreateDraft((current) => ({ ...current, display_name_zh: event.target.value }))
                }
              />
              <input
                className="form-input"
                placeholder="slug（可选）"
                value={createDraft.slug}
                onChange={(event) => setCreateDraft((current) => ({ ...current, slug: event.target.value }))}
              />
              <input
                className="form-input"
                placeholder="英文显示名（可选）"
                value={createDraft.display_name_en}
                onChange={(event) =>
                  setCreateDraft((current) => ({ ...current, display_name_en: event.target.value }))
                }
              />
              <input
                className="form-input"
                placeholder="别名，逗号分隔"
                value={createDraft.aliases}
                onChange={(event) => setCreateDraft((current) => ({ ...current, aliases: event.target.value }))}
              />
              <textarea
                className="form-textarea min-h-[120px]"
                placeholder="标签说明"
                value={createDraft.description}
                onChange={(event) =>
                  setCreateDraft((current) => ({ ...current, description: event.target.value }))
                }
              />
              <label className="flex items-center gap-3 text-sm text-white/70">
                <input
                  type="checkbox"
                  checked={createDraft.is_active}
                  onChange={(event) =>
                    setCreateDraft((current) => ({ ...current, is_active: event.target.checked }))
                  }
                />
                创建后立即启用
              </label>
              <button
                type="button"
                className="primary-button w-full"
                disabled={isPending || !createDraft.display_name_zh.trim()}
                onClick={handleCreateTag}
              >
                创建标签
              </button>
            </div>
          </section>
        ) : null}
      </aside>

      <section className="space-y-5">
        <header className="animated-entry cut-corner-panel rounded-[30px] p-6" data-delay="2">
          <div className="flex flex-col gap-3 xl:flex-row xl:items-end xl:justify-between">
            <div>
              <p className="eyebrow mb-2 text-[0.68rem]">Browse Tags</p>
              <h2 className="text-3xl font-semibold text-white">标签字典</h2>
              <p className="mt-3 max-w-3xl text-sm leading-7 text-white/64">
                标签已经参与资源筛选、搜索聚合和公共治理。管理员现在也可以在这个页面直接维护别名、停用旧标签和做分面内合并。
              </p>
            </div>
            <span className="chip is-accent">{total} 个标签</span>
          </div>
        </header>

        {message ? <p className="status-note text-sm">{message}</p> : null}
        {error ? <p className="status-note is-error text-sm">{error}</p> : null}

        {initialTags.length ? (
          <div className="grid gap-4 xl:grid-cols-2">
            {initialTags.map((tag, index) => {
              const queryKey = resourceFacetQueryKey[tag.facet as TagFacet];
              const resourceLink = queryKey ? `/resources?${queryKey}=${encodeURIComponent(tag.slug)}` : "/resources";
              const draft = drafts[tag.id] ?? initialDraftMap[tag.id] ?? toDraft(tag);
              const mergeOptions = (tagsByFacet[tag.facet as TagFacet] ?? []).filter((item) => item.id !== tag.id);

              return (
                <article
                  key={tag.id}
                  className="animated-entry surface-panel rounded-[28px] p-5"
                  data-delay={String((index % 3) + 1)}
                >
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <div className="flex flex-wrap gap-2">
                        <span className="chip is-accent">{formatFacetLabel(tag.facet)}</span>
                        <span className="chip">{tag.slug}</span>
                        {!tag.is_active ? <span className="chip">已停用</span> : null}
                      </div>
                      <h3 className="mt-4 text-xl font-semibold text-white">{tag.display_name_zh}</h3>
                      {tag.display_name_en ? <p className="mt-1 text-sm text-white/52">{tag.display_name_en}</p> : null}
                    </div>
                    <Link href={resourceLink} className="ghost-button min-h-0 px-4 py-2 text-sm">
                      看资源
                    </Link>
                  </div>

                  {tag.description ? (
                    <p className="mt-4 text-sm leading-7 text-white/68">{tag.description}</p>
                  ) : (
                    <p className="mt-4 text-sm leading-7 text-white/48">这个标签还没有补充说明。</p>
                  )}

                  {tag.aliases.length ? (
                    <div className="mt-4 flex flex-wrap gap-2">
                      {tag.aliases.map((alias) => (
                        <span key={`${tag.id}-${alias}`} className="chip">
                          {alias}
                        </span>
                      ))}
                    </div>
                  ) : null}

                  {isAdmin ? (
                    <div className="mt-5 space-y-4 rounded-[22px] border border-white/8 bg-black/16 p-4">
                      <p className="eyebrow text-[0.62rem]">Admin Maintenance</p>
                      <div className="grid gap-3">
                        <input
                          className="form-input"
                          placeholder="中文显示名"
                          value={draft.display_name_zh}
                          onChange={(event) =>
                            setDrafts((current) => ({
                              ...current,
                              [tag.id]: { ...draft, display_name_zh: event.target.value },
                            }))
                          }
                        />
                        <input
                          className="form-input"
                          placeholder="slug"
                          value={draft.slug}
                          onChange={(event) =>
                            setDrafts((current) => ({
                              ...current,
                              [tag.id]: { ...draft, slug: event.target.value },
                            }))
                          }
                        />
                        <input
                          className="form-input"
                          placeholder="英文显示名"
                          value={draft.display_name_en}
                          onChange={(event) =>
                            setDrafts((current) => ({
                              ...current,
                              [tag.id]: { ...draft, display_name_en: event.target.value },
                            }))
                          }
                        />
                        <input
                          className="form-input"
                          placeholder="别名，逗号分隔"
                          value={draft.aliases}
                          onChange={(event) =>
                            setDrafts((current) => ({
                              ...current,
                              [tag.id]: { ...draft, aliases: event.target.value },
                            }))
                          }
                        />
                        <textarea
                          className="form-textarea min-h-[100px]"
                          placeholder="标签说明"
                          value={draft.description}
                          onChange={(event) =>
                            setDrafts((current) => ({
                              ...current,
                              [tag.id]: { ...draft, description: event.target.value },
                            }))
                          }
                        />
                        <label className="flex items-center gap-3 text-sm text-white/70">
                          <input
                            type="checkbox"
                            checked={draft.is_active}
                            onChange={(event) =>
                              setDrafts((current) => ({
                                ...current,
                                [tag.id]: { ...draft, is_active: event.target.checked },
                              }))
                            }
                          />
                          启用这个标签
                        </label>
                        <div className="flex flex-wrap gap-3">
                          <button
                            type="button"
                            className="primary-button"
                            disabled={isPending || !draft.display_name_zh.trim()}
                            onClick={() => handleSaveTag(tag.id)}
                          >
                            保存标签
                          </button>
                        </div>
                      </div>

                      {mergeOptions.length ? (
                        <div className="rounded-[18px] border border-white/8 bg-white/[0.03] p-4">
                          <p className="text-sm font-medium text-white/84">合并到其他标签</p>
                          <p className="mt-2 text-sm leading-7 text-white/60">
                            仅支持同一分面内合并。系统会迁移资源关联，并把当前标签词汇并入目标标签别名。
                          </p>
                          <div className="mt-3 flex flex-col gap-3 sm:flex-row">
                            <select
                              className="form-select"
                              value={draft.merge_target_id}
                              onChange={(event) =>
                                setDrafts((current) => ({
                                  ...current,
                                  [tag.id]: { ...draft, merge_target_id: event.target.value },
                                }))
                              }
                            >
                              <option value="">选择目标标签</option>
                              {mergeOptions.map((option) => (
                                <option key={option.id} value={option.id}>
                                  {option.display_name_zh} ({option.slug})
                                </option>
                              ))}
                            </select>
                            <button
                              type="button"
                              className="ghost-button"
                              disabled={isPending || !draft.merge_target_id}
                              onClick={() => handleMergeTag(tag.id)}
                            >
                              合并标签
                            </button>
                          </div>
                        </div>
                      ) : null}
                    </div>
                  ) : null}
                </article>
              );
            })}
          </div>
        ) : (
          <div className="surface-panel rounded-[28px] p-8">
            <p className="eyebrow mb-3 text-[0.68rem]">No Tags</p>
            <h2 className="text-2xl font-semibold text-white">没有匹配到标签</h2>
            <p className="mt-3 max-w-2xl text-sm leading-7 text-white/64">
              可以换一个关键字，或者切换到其他分面看看当前已有的标签字典。
            </p>
          </div>
        )}
      </section>
    </div>
  );
}
