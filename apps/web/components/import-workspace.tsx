"use client";

import Link from "next/link";
import { useMemo, useState, useTransition } from "react";
import {
  ApiRequestError,
  commitImport,
  commitLibraryImport,
  previewLibraryImport,
  quickImport,
  validateImport,
} from "@/lib/api";
import type {
  LibraryImportCommitResponse,
  LibraryImportPreviewResponse,
  QuickImportRequest,
  ResourceImportContract,
  ResourceType,
  SourceType,
} from "@/lib/contracts";
import { trimLines } from "@/lib/utils";

type Tab = "quick" | "json" | "library";

const resourceTypes: ResourceType[] = [
  "repository",
  "framework",
  "website",
  "service",
  "local_project",
  "application",
  "toolkit",
  "model",
  "dataset",
];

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

const promptTemplates = [
  {
    title: "单条资源整理",
    body: `请把下面这条技术资源整理成一个 JSON 对象。
要求：
1. 输出字段遵循 resource-import.schema.json
2. public_tags 至少给出 2 个
3. summary、technical_overview、use_cases 用中文
4. 不要输出 Markdown，只输出 JSON

资源链接：
{{url}}

补充说明：
{{notes}}`,
  },
  {
    title: "从 README 反推标签",
    body: `请阅读下面的 README 摘要，为资源补全导入字段。
重点给出：
- resource_type
- source_type
- summary
- technical_overview
- use_cases
- public_tags

README 摘要：
{{readme_excerpt}}`,
  },
];

const sampleImportPayload: ResourceImportContract = {
  name: "LangChain",
  normalized_name: "langchain",
  aliases: ["langchain framework"],
  resource_type: "framework",
  source_type: "github",
  source_url: "https://github.com/langchain-ai/langchain",
  official_site_url: "https://www.langchain.com",
  summary: "面向 LLM 应用编排的开发框架。",
  technical_overview: "提供链式调用、检索增强、Agent 工作流等基础能力。",
  use_cases: "RAG、Agent、对话工作流、工具调用。",
  advantages: "生态成熟，教程丰富，社区资源多。",
  limitations: "版本迭代较快，需要跟进 breaking changes。",
  pricing_model: "open_source",
  platform_support: ["python", "javascript"],
  metadata_snapshot: {},
  metadata_enriched: false,
  public_tags: [
    {
      facet: "framework",
      slug: "langchain",
      display_name_zh: "LangChain",
      display_name_en: "LangChain",
      aliases: ["lang chain"],
      description: "",
      is_active: true,
    },
    {
      facet: "scenario",
      slug: "rag",
      display_name_zh: "RAG",
      display_name_en: "RAG",
      aliases: [],
      description: "",
      is_active: true,
    },
  ],
  public_state: null,
};

function formatApiError(caughtError: unknown, fallback: string): string {
  if (caughtError instanceof SyntaxError) {
    return "JSON 解析失败，请检查括号、引号和逗号。";
  }

  if (caughtError instanceof ApiRequestError) {
    return caughtError.message;
  }

  return fallback;
}

export function ImportWorkspace() {
  const [tab, setTab] = useState<Tab>("quick");
  const [quickForm, setQuickForm] = useState<QuickImportRequest>({
    name: "",
    resource_type: "repository",
    source_type: "github",
    source_url: "",
    summary: "",
    tags: [],
  });
  const [jsonText, setJsonText] = useState(JSON.stringify(sampleImportPayload, null, 2));
  const [preview, setPreview] = useState<{
    normalized_name: string;
    normalized_source_url: string;
    duplicate_detected: boolean;
    duplicate_resource_id?: string | null;
  } | null>(null);
  const [libraryFile, setLibraryFile] = useState<File | null>(null);
  const [libraryPreview, setLibraryPreview] = useState<LibraryImportPreviewResponse | null>(null);
  const [libraryResult, setLibraryResult] = useState<LibraryImportCommitResponse | null>(null);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [createdResourceId, setCreatedResourceId] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const tagString = useMemo(() => (quickForm.tags ?? []).join(", "), [quickForm.tags]);

  const resetMessages = () => {
    setError("");
    setMessage("");
    setCreatedResourceId(null);
  };

  const parseJsonPayload = (): ResourceImportContract => {
    return JSON.parse(trimLines(jsonText)) as ResourceImportContract;
  };

  const handleCopyTemplate = async (value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setMessage("Prompt 模板已复制到剪贴板。");
      setError("");
    } catch {
      setError("复制失败，请手动复制模板内容。");
    }
  };

  const handleQuickImport = () => {
    resetMessages();
    setLibraryResult(null);

    startTransition(async () => {
      try {
        const resource = await quickImport(quickForm);
        setCreatedResourceId(resource.id);
        setMessage("快速导入成功，资源已经写入后端。");
      } catch (caughtError) {
        setError(formatApiError(caughtError, "快速导入失败，请稍后再试。"));
      }
    });
  };

  const handleValidate = () => {
    resetMessages();
    setLibraryResult(null);

    startTransition(async () => {
      try {
        const result = await validateImport(parseJsonPayload());
        setPreview(result.preview);
        setMessage("JSON 结构校验通过，可以继续提交。");
      } catch (caughtError) {
        setPreview(null);
        setError(formatApiError(caughtError, "校验失败，请检查 JSON 格式。"));
      }
    });
  };

  const handleCommit = () => {
    resetMessages();
    setLibraryResult(null);

    startTransition(async () => {
      try {
        const resource = await commitImport(parseJsonPayload());
        setCreatedResourceId(resource.id);
        setMessage("标准 JSON 已导入成功。");
      } catch (caughtError) {
        setError(formatApiError(caughtError, "提交失败，请稍后再试。"));
      }
    });
  };

  const handlePreviewLibraryImport = () => {
    resetMessages();
    setPreview(null);
    setLibraryResult(null);

    if (!libraryFile) {
      setError("请先选择一个 ZIP 导入包。");
      return;
    }

    startTransition(async () => {
      try {
        const result = await previewLibraryImport(libraryFile);
        setLibraryPreview(result);
        setMessage("导入预览已生成，可以继续执行合并导入。");
      } catch (caughtError) {
        setLibraryPreview(null);
        setError(formatApiError(caughtError, "导入预览失败，请确认 ZIP 包格式正确。"));
      }
    });
  };

  const handleCommitLibraryImport = () => {
    resetMessages();
    setPreview(null);

    if (!libraryFile) {
      setError("请先选择一个 ZIP 导入包。");
      return;
    }

    startTransition(async () => {
      try {
        const result = await commitLibraryImport(libraryFile);
        setLibraryResult(result);
        setMessage("个人库 ZIP 已成功导入。");
      } catch (caughtError) {
        setError(formatApiError(caughtError, "导入失败，请稍后再试。"));
      }
    });
  };

  return (
    <div className="grid gap-6 lg:grid-cols-[0.95fr_1.05fr]">
      <section className="animated-entry glass-panel rounded-[32px] p-8" data-delay="1">
        <p className="eyebrow mb-3 text-[0.7rem]">Import Portal</p>
        <h1 className="text-4xl font-semibold text-white">导入工作台</h1>
        <p className="mt-4 max-w-2xl text-sm leading-8 text-white/68">
          这里已经把三条 P0 导入链路接到一起：快速表单录入、标准 JSON 导入，以及个人库 ZIP
          恢复。
        </p>

        <div className="mt-8 grid gap-4">
          {[
            "快速表单适合先把链接和一句话价值记录下来。",
            "JSON 导入适合结构化录入单条资源，并在提交前做规范化校验。",
            "ZIP 恢复适合迁移个人库，会先给出资源复用和个人条目冲突预览。",
          ].map((item) => (
            <div key={item} className="surface-panel rounded-[24px] p-4 text-sm leading-7 text-white/72">
              {item}
            </div>
          ))}
        </div>

        <section className="mt-6 rounded-[24px] border border-white/8 bg-black/15 p-5">
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="eyebrow mb-2 text-[0.64rem]">Prompt Templates</p>
              <h2 className="text-xl font-semibold text-white">给 AI 整理导入 JSON 的提示模板</h2>
            </div>
            <Link href="/library" className="ghost-button min-h-0 px-4 py-2 text-sm">
              去个人库查看导出
            </Link>
          </div>

          <div className="mt-4 space-y-4">
            {promptTemplates.map((template) => (
              <article key={template.title} className="rounded-[20px] border border-white/8 bg-white/4 p-4">
                <div className="flex items-center justify-between gap-3">
                  <h3 className="text-base font-semibold text-white">{template.title}</h3>
                  <button
                    type="button"
                    className="ghost-button min-h-0 px-4 py-2 text-sm"
                    onClick={() => handleCopyTemplate(template.body)}
                  >
                    复制模板
                  </button>
                </div>
                <pre className="mt-3 overflow-x-auto whitespace-pre-wrap text-xs leading-6 text-white/68">
                  <code>{template.body}</code>
                </pre>
              </article>
            ))}
          </div>
        </section>

        {preview ? (
          <div className="mt-6 rounded-[24px] border border-cyan-300/16 bg-cyan-300/8 p-4 text-sm leading-7 text-cyan-50/90">
            <p>规范化名称：{preview.normalized_name}</p>
            <p>规范化地址：{preview.normalized_source_url}</p>
            <p>重复检测：{preview.duplicate_detected ? "已发现重复项" : "未发现重复项"}</p>
          </div>
        ) : null}

        {libraryPreview ? (
          <div className="mt-6 rounded-[24px] border border-cyan-300/16 bg-cyan-300/8 p-4 text-sm leading-7 text-cyan-50/90">
            <p>资源数：{libraryPreview.resource_count}</p>
            <p>新资源：{libraryPreview.new_resource_count}</p>
            <p>复用已有资源：{libraryPreview.reused_resource_count}</p>
            <p>新建个人条目：{libraryPreview.new_personal_entry_count}</p>
            <p>已存在个人条目：{libraryPreview.existing_personal_entry_count}</p>
          </div>
        ) : null}

        {libraryResult ? (
          <div className="mt-6 rounded-[24px] border border-emerald-300/18 bg-emerald-300/8 p-4 text-sm leading-7 text-emerald-50">
            <p>导入资源：{libraryResult.imported_resource_count}</p>
            <p>复用资源：{libraryResult.reused_resource_count}</p>
            <p>新建个人条目：{libraryResult.created_personal_entry_count}</p>
            <p>已存在个人条目：{libraryResult.existing_personal_entry_count}</p>
          </div>
        ) : null}

        {createdResourceId ? (
          <Link href={`/resources/${createdResourceId}`} className="primary-button mt-6">
            打开刚刚导入的资源
          </Link>
        ) : null}
      </section>

      <section className="animated-entry surface-panel rounded-[32px] p-6" data-delay="2">
        <div className="inline-flex rounded-full border border-white/10 bg-white/5 p-1">
          {[
            ["quick", "快速表单"],
            ["json", "JSON 导入"],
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

        {tab === "quick" ? (
          <div className="mt-5 grid gap-4">
            <input
              aria-label="资源名称"
              className="form-input"
              placeholder="资源名称"
              value={quickForm.name}
              onChange={(event) => setQuickForm((current) => ({ ...current, name: event.target.value }))}
            />
            <div className="grid gap-4 sm:grid-cols-2">
              <select
                aria-label="资源类型"
                className="form-select"
                value={quickForm.resource_type}
                onChange={(event) =>
                  setQuickForm((current) => ({
                    ...current,
                    resource_type: event.target.value as ResourceType,
                  }))
                }
              >
                {resourceTypes.map((item) => (
                  <option key={item} value={item}>
                    {item}
                  </option>
                ))}
              </select>
              <select
                aria-label="来源类型"
                className="form-select"
                value={quickForm.source_type}
                onChange={(event) =>
                  setQuickForm((current) => ({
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
            </div>
            <input
              aria-label="来源地址"
              className="form-input"
              placeholder="来源地址"
              value={quickForm.source_url}
              onChange={(event) =>
                setQuickForm((current) => ({ ...current, source_url: event.target.value }))
              }
            />
            <textarea
              aria-label="一句话介绍"
              className="form-textarea"
              placeholder="一句话介绍"
              value={quickForm.summary}
              onChange={(event) => setQuickForm((current) => ({ ...current, summary: event.target.value }))}
            />
            <input
              aria-label="标签"
              className="form-input"
              placeholder="标签，使用英文逗号分隔"
              value={tagString}
              onChange={(event) =>
                setQuickForm((current) => ({
                  ...current,
                  tags: event.target.value
                    .split(",")
                    .map((item) => item.trim())
                    .filter(Boolean),
                }))
              }
            />
            <button type="button" className="primary-button w-full" disabled={isPending} onClick={handleQuickImport}>
              {isPending ? "正在导入..." : "提交快速导入"}
            </button>
          </div>
        ) : null}

        {tab === "json" ? (
          <div className="mt-5 space-y-4">
            <textarea
              aria-label="JSON 导入内容"
              className="form-textarea min-h-[420px] font-mono text-sm leading-7"
              value={jsonText}
              onChange={(event) => setJsonText(event.target.value)}
            />
            <div className="grid gap-3 sm:grid-cols-2">
              <button type="button" className="ghost-button w-full" disabled={isPending} onClick={handleValidate}>
                {isPending ? "正在校验..." : "先校验 JSON"}
              </button>
              <button type="button" className="primary-button w-full" disabled={isPending} onClick={handleCommit}>
                {isPending ? "正在提交..." : "提交标准导入"}
              </button>
            </div>
          </div>
        ) : null}

        {tab === "library" ? (
          <div className="mt-5 space-y-4">
            <div className="rounded-[24px] border border-white/8 bg-white/4 p-4 text-sm leading-7 text-white/68">
              从个人库页导出的 ZIP 可以在这里恢复。流程会先做冲突预览，再执行合并导入。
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
                  <div key={item.resource_key} className="rounded-[18px] border border-white/8 bg-white/4 p-3 text-sm text-white/72">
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
        ) : null}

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
    </div>
  );
}
