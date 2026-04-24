"use client";

import Link from "next/link";
import { useEffect, useMemo, useState, useTransition } from "react";
import {
  ApiRequestError,
  commitImport,
  commitLibraryImport,
  getCurrentUser,
  previewLibraryImport,
  validateImport,
} from "@/lib/api";
import type {
  LibraryImportCommitResponse,
  LibraryImportPreviewResponse,
  ResourceImportContract,
  SourceType,
  UserResponse,
} from "@/lib/contracts";
import { readCookie, trimLines } from "@/lib/utils";

type Tab = "resource" | "library";

type ImportSeed = {
  name: string;
  source_type: SourceType;
  source_url: string;
  notes: string;
};

const sourceTypes: SourceType[] = [
  "github",
  "gitlab",
  "website",
  "manual",
  "local",
  "npm",
  "pypi",
  "huggingface",
  "dockerhub",
];

function formatApiError(caughtError: unknown, fallback: string): string {
  if (caughtError instanceof SyntaxError) {
    return "JSON 解析失败，请检查括号、引号和逗号。";
  }

  if (caughtError instanceof ApiRequestError) {
    return caughtError.message;
  }

  return fallback;
}

function buildPrompt(template: string, seed: ImportSeed): string {
  return template
    .replaceAll("{{name}}", seed.name.trim())
    .replaceAll("{{source_type}}", seed.source_type)
    .replaceAll("{{source_url}}", seed.source_url.trim())
    .replaceAll("{{notes}}", seed.notes.trim() || "无");
}

export function ImportWorkspace({
  promptTemplate,
  entryMode = "default",
}: {
  promptTemplate: string;
  entryMode?: "default" | "admin-public";
}) {
  const [tab, setTab] = useState<Tab>("resource");
  const [seed, setSeed] = useState<ImportSeed>({
    name: "",
    source_type: "github",
    source_url: "",
    notes: "",
  });
  const [generatedPrompt, setGeneratedPrompt] = useState("");
  const [jsonText, setJsonText] = useState("");
  const [preview, setPreview] = useState<{
    normalized_name: string;
    normalized_source_url: string;
    duplicate_detected: boolean;
    duplicate_resource_id?: string | null;
  } | null>(null);
  const [libraryFile, setLibraryFile] = useState<File | null>(null);
  const [libraryImportMode, setLibraryImportMode] = useState<"merge" | "overwrite">("merge");
  const [libraryPreview, setLibraryPreview] = useState<LibraryImportPreviewResponse | null>(null);
  const [libraryResult, setLibraryResult] = useState<LibraryImportCommitResponse | null>(null);
  const [currentUser, setCurrentUser] = useState<UserResponse | null>(null);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [createdResourceId, setCreatedResourceId] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const commitBlockedByDuplicate = Boolean(preview?.duplicate_detected);
  const hasAuthSession = Boolean(readCookie("trr_csrf_token")) && Boolean(currentUser);

  const generationReady = useMemo(() => {
    return Boolean(seed.name.trim() && seed.source_type && seed.source_url.trim());
  }, [seed]);

  const parseJsonPayload = (): ResourceImportContract => {
    return JSON.parse(trimLines(jsonText)) as ResourceImportContract;
  };

  useEffect(() => {
    let ignore = false;

    if (!readCookie("trr_csrf_token")) {
      setCurrentUser(null);
      return () => {
        ignore = true;
      };
    }

    startTransition(async () => {
      try {
        const meResponse = await getCurrentUser();
        if (!ignore) {
          setCurrentUser(meResponse.data ?? null);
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

  const resetMessages = () => {
    setError("");
    setMessage("");
    setCreatedResourceId(null);
  };

  const handleGeneratePrompt = () => {
    resetMessages();
    setLibraryPreview(null);
    setLibraryResult(null);
    setPreview(null);

    if (!generationReady) {
      setError("请先填写资源名称、来源类型和来源地址。");
      return;
    }

    const nextPrompt = buildPrompt(promptTemplate, seed);
    setGeneratedPrompt(nextPrompt);
    setMessage("提示模板已生成。复制这一份内容发给 LLM 即可。");
  };

  const handleCopyTemplate = async () => {
    if (!generatedPrompt) {
      setError("请先生成提示模板。");
      return;
    }

    try {
      await navigator.clipboard.writeText(generatedPrompt);
      setMessage("提示模板已复制到剪贴板。");
      setError("");
    } catch {
      setError("复制失败，请手动复制模板内容。");
    }
  };

  const handleValidate = () => {
    resetMessages();
    setLibraryResult(null);

    startTransition(async () => {
      try {
        const result = await validateImport(parseJsonPayload());
        setPreview(result.preview);
        setMessage(
          result.preview.duplicate_detected
            ? "JSON 结构校验通过，但发现了重复资源。请先查看已有条目，避免重复入库。"
            : "JSON 结构校验通过，可以继续预览确认后入库。",
        );
      } catch (caughtError) {
        setPreview(null);
        setError(formatApiError(caughtError, "校验失败，请检查 JSON 格式和字段内容。"));
      }
    });
  };

  const handleCommit = () => {
    resetMessages();
    setLibraryResult(null);

    if (!hasAuthSession) {
      setError("确认入库需要先登录。请先完成登录，再提交 JSON 导入。");
      return;
    }

    startTransition(async () => {
      try {
        const resource = await commitImport(parseJsonPayload());
        setCreatedResourceId(resource.id);
        setMessage("资源已成功入库。");
      } catch (caughtError) {
        setError(formatApiError(caughtError, "入库失败，请稍后再试。"));
      }
    });
  };

  const handlePreviewLibraryImport = () => {
    resetMessages();
    setPreview(null);
    setLibraryResult(null);

    if (!hasAuthSession) {
      setError("恢复个人库 ZIP 需要先登录。请先完成登录，再执行预览或导入。");
      return;
    }

    if (!libraryFile) {
      setError("请先选择一个 ZIP 导入包。");
      return;
    }

    startTransition(async () => {
      try {
        const result = await previewLibraryImport(libraryFile, libraryImportMode);
        setLibraryPreview(result);
        setMessage(
          libraryImportMode === "overwrite"
            ? "ZIP 覆盖导入预览已生成。现有个人条目会被导入包内容覆盖。"
            : "ZIP 导入预览已生成，可以继续执行合并导入。",
        );
      } catch (caughtError) {
        setLibraryPreview(null);
        setError(formatApiError(caughtError, "导入预览失败，请确认 ZIP 包格式正确。"));
      }
    });
  };

  const handleCommitLibraryImport = () => {
    resetMessages();
    setPreview(null);

    if (!hasAuthSession) {
      setError("恢复个人库 ZIP 需要先登录。请先完成登录，再执行导入。");
      return;
    }

    if (!libraryFile) {
      setError("请先选择一个 ZIP 导入包。");
      return;
    }

    startTransition(async () => {
      try {
        const result = await commitLibraryImport(libraryFile, libraryImportMode);
        setLibraryResult(result);
        setMessage(
          libraryImportMode === "overwrite"
            ? "个人库 ZIP 已按覆盖模式导入。"
            : "个人库 ZIP 已成功导入。",
        );
      } catch (caughtError) {
        setError(formatApiError(caughtError, "导入失败，请稍后再试。"));
      }
    });
  };

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_1fr]">
      <section className="animated-entry cut-corner-panel p-8" data-delay="1">
        <p className="eyebrow mb-3 text-[0.7rem]">Import Portal</p>
        <h1 className="text-4xl font-semibold text-white sm:text-5xl">资源导入工作台</h1>
        <p className="mt-5 max-w-3xl text-sm leading-8 text-white/68">
          普通资源导入现在统一成一条主线：填写最小种子信息，动态生成单次 AI 模板，复制给 LLM，拿回
          JSON 后再粘贴回平台做校验、预览和入库。最终提交入库需要登录后的浏览器会话。
        </p>

        {entryMode === "admin-public" ? (
          <div className="mt-6 rounded-[24px] border border-white/10 bg-white/[0.04] p-4 text-sm leading-7 text-white/72">
            你是从管理员入口进入的，但当前阶段所有导入都会先进入个人库，再由管理员在审核流中决定是否发布到公共资源库。
          </div>
        ) : null}

        <div className="mt-8 grid gap-4 md:grid-cols-4">
          {[
            "1. 填种子信息",
            "2. 生成并复制提示模板",
            "3. 将 LLM 返回的 JSON 粘贴回来",
            "4. 校验、预览、确认入库",
          ].map((item) => (
            <div key={item} className="glass-panel rounded-[24px] p-4 text-sm leading-7 text-white/72">
              {item}
            </div>
          ))}
        </div>

        <div className="mt-6 inline-flex rounded-full border border-white/10 bg-white/5 p-1">
          {[
            ["resource", "资源导入"],
            ["library", "ZIP 恢复"],
          ].map(([key, label]) => (
            <button
              key={key}
              type="button"
              className={`rounded-full px-4 py-2 text-sm transition ${
                tab === key ? "bg-white/12 text-white" : "text-white/55"
              }`}
              onClick={() => setTab(key as Tab)}
            >
              {label}
            </button>
          ))}
        </div>

        {tab === "resource" ? (
          <div className="mt-6 space-y-6">
            <section className="glass-panel rounded-[28px] p-5">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <p className="eyebrow mb-2 text-[0.64rem]">Step 1</p>
                  <h2 className="text-xl font-semibold text-white">填写最小种子信息</h2>
                </div>
              </div>

              <div className="mt-4 grid gap-4">
                <input
                  aria-label="资源名称"
                  className="form-input"
                  placeholder="资源名称，例如 RAGFlow"
                  value={seed.name}
                  onChange={(event) => setSeed((current) => ({ ...current, name: event.target.value }))}
                />

                <div className="grid gap-4 sm:grid-cols-2">
                  <select
                    aria-label="来源类型"
                    className="form-select"
                    value={seed.source_type}
                    onChange={(event) =>
                      setSeed((current) => ({
                        ...current,
                        source_type: event.target.value as SourceType,
                      }))
                    }
                  >
                    {sourceTypes.map((item) => (
                      <option key={item} value={item}>
                        {item}
                      </option>
                    ))}
                  </select>

                  <input
                    aria-label="来源地址"
                    className="form-input"
                    placeholder="来源地址，例如 https://github.com/infiniflow/ragflow"
                    value={seed.source_url}
                    onChange={(event) =>
                      setSeed((current) => ({ ...current, source_url: event.target.value }))
                    }
                  />
                </div>

                <textarea
                  aria-label="补充说明"
                  className="form-textarea min-h-[140px]"
                  placeholder="补充说明，可选。例如：我想把它作为企业知识库和 RAG 工作流候选。"
                  value={seed.notes}
                  onChange={(event) => setSeed((current) => ({ ...current, notes: event.target.value }))}
                />

                <button
                  type="button"
                  className="primary-button w-full"
                  onClick={handleGeneratePrompt}
                  disabled={isPending}
                >
                  生成提示模板
                </button>
              </div>
            </section>

            <section className="glass-panel rounded-[28px] p-5">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <p className="eyebrow mb-2 text-[0.64rem]">Step 2</p>
                  <h2 className="text-xl font-semibold text-white">复制这份 AI 导入模板</h2>
                </div>
                <button
                  type="button"
                  className="ghost-button min-h-0 px-4 py-2 text-sm"
                  onClick={handleCopyTemplate}
                >
                  复制模板
                </button>
              </div>

              <p className="mt-3 text-sm leading-7 text-white/64">
                模板内容来自仓库内的 `Doc/Prompt.md`，并会自动替换 `name`、`source_type`、`source_url`、
                `notes`。
              </p>

              <pre className="mt-4 max-h-[420px] overflow-auto rounded-[24px] border border-white/8 bg-black/20 p-4 text-xs leading-6 text-white/72">
                <code>{generatedPrompt || "填写上面的种子信息后，点击“生成提示模板”，这里会出现可直接复制给 LLM 的完整 Prompt。"}</code>
              </pre>
            </section>
          </div>
        ) : (
          <div className="mt-6 space-y-4">
            <div className="glass-panel rounded-[28px] p-4 text-sm leading-7 text-white/68">
              从个人库页导出的 ZIP 可以在这里恢复。流程会先做冲突预览，再执行合并导入或覆盖导入。
            </div>
            <div className="glass-panel rounded-[28px] p-4">
              <p className="eyebrow mb-2 text-[0.64rem]">Import Mode</p>
              <div className="grid gap-3 sm:grid-cols-2">
                <button
                  type="button"
                  className={libraryImportMode === "merge" ? "primary-button w-full" : "ghost-button w-full"}
                  onClick={() => setLibraryImportMode("merge")}
                >
                  合并导入
                </button>
                <button
                  type="button"
                  className={libraryImportMode === "overwrite" ? "primary-button w-full" : "ghost-button w-full"}
                  onClick={() => setLibraryImportMode("overwrite")}
                >
                  覆盖导入
                </button>
              </div>
              <p className="mt-3 text-sm leading-7 text-white/62">
                {libraryImportMode === "overwrite"
                  ? "覆盖导入会覆盖当前用户已存在的个人条目内容，包括个人状态、备注、评分和私有标签。"
                  : "合并导入会保留当前用户已存在的个人条目，只补入缺失的资源和个人条目。"}
              </p>
            </div>
            <input
              aria-label="ZIP 导入包"
              className="form-input py-3"
              type="file"
              accept=".zip,application/zip"
              onChange={(event) => setLibraryFile(event.target.files?.[0] ?? null)}
            />
            <div className="grid gap-3 sm:grid-cols-2">
              <button
                type="button"
                className="ghost-button w-full"
                disabled={isPending}
                onClick={handlePreviewLibraryImport}
              >
                {isPending ? "正在预览..." : "生成导入预览"}
              </button>
              <button
                type="button"
                className="primary-button w-full"
                disabled={isPending}
                onClick={handleCommitLibraryImport}
              >
                {isPending ? "正在导入..." : "执行合并导入"}
              </button>
            </div>

            {libraryPreview?.items?.length ? (
              <div className="max-h-72 space-y-2 overflow-y-auto rounded-[24px] border border-white/8 bg-black/15 p-4">
                {libraryPreview.items.slice(0, 8).map((item) => (
                  <div key={item.resource_key} className="cut-corner-panel rounded-[22px] p-3 text-sm text-white/72">
                    <p className="font-medium text-white">{item.name}</p>
                    <p className="mt-1 text-xs text-white/55">{item.resource_key}</p>
                    <p className="mt-2 text-xs text-white/60">
                      {item.duplicate_resource_id
                        ? `复用资源 ${item.duplicate_resource_id}`
                        : "将创建新资源"}
                      {item.duplicate_personal_entry ? "，个人条目已存在" : ""}
                    </p>
                  </div>
                ))}
              </div>
            ) : null}
          </div>
        )}
      </section>

      <section className="animated-entry surface-panel p-6" data-delay="2">
        <p className="eyebrow mb-3 text-[0.68rem]">JSON Intake</p>
        <h2 className="text-3xl font-semibold text-white">粘贴 LLM 返回的 JSON</h2>
        <p className="mt-3 max-w-2xl text-sm leading-7 text-white/64">
          平台会先执行 schema 校验、标签归一化、元数据补全准备和重复检测。确认无误后，再正式写入资源库。
        </p>

        {!hasAuthSession ? (
          <div className="mt-4 rounded-[22px] border border-white/10 bg-white/[0.04] p-4 text-sm leading-7 text-white/72">
            当前可以先做 JSON 校验与预览，但正式入库需要登录后的浏览器会话。
            <span className="ml-2 inline-flex">
              <Link href="/auth" className="ghost-button min-h-0 px-4 py-2 text-sm">
                前往登录
              </Link>
            </span>
          </div>
        ) : null}

        <div className="mt-5 space-y-4">
          <textarea
            aria-label="JSON 导入内容"
            className="form-textarea min-h-[520px] font-mono text-sm leading-7"
            placeholder='将 LLM 返回的完整 JSON 粘贴到这里，例如 { "name": "RAGFlow", ... }'
            value={jsonText}
            onChange={(event) => setJsonText(event.target.value)}
          />

          <div className="grid gap-3 sm:grid-cols-2">
            <button type="button" className="ghost-button w-full" disabled={isPending} onClick={handleValidate}>
              {isPending ? "正在校验..." : "先校验并预览"}
            </button>
            <button
              type="button"
              className="primary-button w-full"
              disabled={isPending || commitBlockedByDuplicate || !hasAuthSession}
              onClick={handleCommit}
            >
              {isPending ? "正在入库..." : commitBlockedByDuplicate ? "发现重复，暂不入库" : "确认入库"}
            </button>
          </div>
        </div>

        {preview ? (
          <div className="status-note mt-6 text-sm leading-7">
            <p>规范化名称：{preview.normalized_name}</p>
            <p>规范化地址：{preview.normalized_source_url}</p>
            <p>重复检测：{preview.duplicate_detected ? "已发现重复项" : "未发现重复项"}</p>
            {preview.duplicate_detected && preview.duplicate_resource_id ? (
              <div className="mt-4 rounded-[22px] border border-white/10 bg-white/[0.03] p-4">
                <p className="eyebrow mb-2 text-[0.62rem]">Duplicate Match</p>
                <p className="text-sm leading-7 text-white/72">
                  当前导入内容会命中已有资源，系统已阻止直接入库，避免生成重复条目。
                </p>
                <p className="mt-2 text-sm text-white/58">已有资源 ID：{preview.duplicate_resource_id}</p>
                <div className="mt-4 flex flex-wrap gap-3">
                  <Link href={`/resources/${preview.duplicate_resource_id}`} className="ghost-button min-h-0 px-4 py-2 text-sm">
                    查看已有资源
                  </Link>
                  <Link href="/resources" className="ghost-button min-h-0 px-4 py-2 text-sm">
                    返回资源库继续检索
                  </Link>
                </div>
              </div>
            ) : null}
          </div>
        ) : null}

            {libraryPreview ? (
          <div className="status-note mt-6 text-sm leading-7">
            <p>资源数：{libraryPreview.resource_count}</p>
            <p>新资源：{libraryPreview.new_resource_count}</p>
            <p>复用已有资源：{libraryPreview.reused_resource_count}</p>
            <p>新建个人条目：{libraryPreview.new_personal_entry_count}</p>
            <p>已存在个人条目：{libraryPreview.existing_personal_entry_count}</p>
            <p>将覆盖的个人条目：{libraryPreview.overwritten_personal_entry_count}</p>
          </div>
        ) : null}

        {libraryResult ? (
          <div className="status-note mt-6 text-sm leading-7">
            <p>导入资源：{libraryResult.imported_resource_count}</p>
            <p>复用资源：{libraryResult.reused_resource_count}</p>
            <p>新建个人条目：{libraryResult.created_personal_entry_count}</p>
            <p>已存在个人条目：{libraryResult.existing_personal_entry_count}</p>
            <p>已覆盖个人条目：{libraryResult.overwritten_personal_entry_count}</p>
          </div>
        ) : null}

        {createdResourceId ? (
          <Link href={`/resources/${createdResourceId}`} className="primary-button mt-6">
            打开刚刚导入的资源
          </Link>
        ) : null}

        {message ? <p className="status-note mt-4 text-sm">{message}</p> : null}
        {error ? <p className="status-note is-error mt-4 text-sm">{error}</p> : null}
      </section>
    </div>
  );
}
