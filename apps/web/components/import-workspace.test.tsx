import type { ReactNode } from "react";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ImportWorkspace } from "@/components/import-workspace";
import {
  commitImport,
  commitLibraryImport,
  getCurrentUser,
  previewLibraryImport,
  validateImport,
} from "@/lib/api";

vi.mock("next/link", () => ({
  default: ({
    children,
    href,
    ...props
  }: {
    children: ReactNode;
    href: string;
  }) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}));

vi.mock("@/lib/api", () => ({
  ApiRequestError: class extends Error {},
  commitImport: vi.fn(),
  commitLibraryImport: vi.fn(),
  getCurrentUser: vi.fn(),
  previewLibraryImport: vi.fn(),
  validateImport: vi.fn(),
}));

const promptTemplate = `资源名称：{{name}}
来源类型：{{source_type}}
资源链接：{{source_url}}
补充说明：{{notes}}`;

describe("ImportWorkspace", () => {
  beforeEach(() => {
    vi.mocked(commitImport).mockReset();
    vi.mocked(commitLibraryImport).mockReset();
    vi.mocked(getCurrentUser).mockReset();
    vi.mocked(previewLibraryImport).mockReset();
    vi.mocked(validateImport).mockReset();
    document.cookie = "trr_csrf_token=;";
  });

  it("generates a prompt from seed information", async () => {
    render(<ImportWorkspace promptTemplate={promptTemplate} />);

    const user = userEvent.setup();
    await user.type(screen.getByLabelText("资源名称"), "RAGFlow");
    await user.type(screen.getByLabelText("来源地址"), "https://github.com/infiniflow/ragflow");
    await user.type(screen.getByLabelText("补充说明"), "用于企业知识库和 RAG 工作流选型。");
    await user.click(screen.getByRole("button", { name: "生成提示模板" }));

    expect(screen.getByText("提示模板已生成。复制这一份内容发给 LLM 即可。")).toBeInTheDocument();
    expect(screen.getByText(/资源名称：RAGFlow/)).toBeInTheDocument();
    expect(screen.getByText(/来源类型：github/)).toBeInTheDocument();
    expect(screen.getByText(/资源链接：https:\/\/github.com\/infiniflow\/ragflow/)).toBeInTheDocument();
  });

  it("validates a pasted json payload", async () => {
    vi.mocked(validateImport).mockResolvedValue({
      preview: {
        resource_type: "repository",
        normalized_name: "ragflow",
        normalized_source_url: "https://github.com/infiniflow/ragflow",
        duplicate_detected: false,
        duplicate_resource_id: null,
      },
    });

    render(<ImportWorkspace promptTemplate={promptTemplate} />);

    const user = userEvent.setup();
    const textarea = screen.getByLabelText("JSON 导入内容");
    const payload = JSON.stringify({
      name: "RAGFlow",
      normalized_name: "ragflow",
      aliases: [],
      resource_type: "repository",
      source_type: "github",
      source_url: "https://github.com/infiniflow/ragflow",
      official_site_url: "",
      summary: "",
      technical_overview: "",
      use_cases: "",
      advantages: "",
      limitations: "",
      pricing_model: "open_source",
      platform_support: [],
      metadata_snapshot: {},
      metadata_enriched: false,
      public_tags: [],
      public_state: null,
    });
    await user.click(textarea);
    await user.clear(textarea);
    await user.paste(payload);
    await user.click(screen.getByRole("button", { name: "先校验并预览" }));

    await waitFor(() => {
      expect(validateImport).toHaveBeenCalled();
    });
    expect(screen.getByText("JSON 结构校验通过，可以继续预览确认后入库。")).toBeInTheDocument();
    expect(screen.getByText("规范化名称：ragflow")).toBeInTheDocument();
  });

  it("shows duplicate guidance when validation finds an existing resource", async () => {
    vi.mocked(validateImport).mockResolvedValue({
      preview: {
        resource_type: "repository",
        normalized_name: "ragflow",
        normalized_source_url: "https://github.com/infiniflow/ragflow",
        duplicate_detected: true,
        duplicate_resource_id: "resource-1",
      },
    });

    render(<ImportWorkspace promptTemplate={promptTemplate} />);

    const user = userEvent.setup();
    const textarea = screen.getByRole("textbox", { name: /JSON 导入内容/i });
    const payload = JSON.stringify({
      name: "RAGFlow",
      normalized_name: "ragflow",
      aliases: [],
      resource_type: "repository",
      source_type: "github",
      source_url: "https://github.com/infiniflow/ragflow",
      official_site_url: "",
      summary: "",
      technical_overview: "",
      use_cases: "",
      advantages: "",
      limitations: "",
      pricing_model: "open_source",
      platform_support: [],
      metadata_snapshot: {},
      metadata_enriched: false,
      public_tags: [],
      public_state: null,
    });
    await user.click(textarea);
    await user.clear(textarea);
    await user.paste(payload);
    await user.click(screen.getByRole("button", { name: "先校验并预览" }));

    await waitFor(() => {
      expect(validateImport).toHaveBeenCalled();
    });
    expect(screen.getByText("已有资源 ID：resource-1")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "查看已有资源" })).toHaveAttribute(
      "href",
      "/resources/resource-1",
    );
    expect(screen.getByRole("button", { name: "发现重复，暂不入库" })).toBeDisabled();
  });

  it("previews a library zip import", async () => {
    document.cookie = "trr_csrf_token=test-token";
    vi.mocked(getCurrentUser).mockResolvedValue({
      data: {
        id: "user-1",
        email: "tester@example.com",
        immutable_handle: "tester-user",
        display_name: "Tester",
        avatar_url: null,
        role: "member",
        created_at: "2026-04-17T00:00:00Z",
        updated_at: "2026-04-17T00:00:00Z",
      },
      error: null,
      meta: null,
    });
    vi.mocked(previewLibraryImport).mockResolvedValue({
      resource_count: 2,
      personal_entry_count: 2,
      new_resource_count: 1,
      reused_resource_count: 1,
      new_personal_entry_count: 1,
      existing_personal_entry_count: 1,
      overwritten_personal_entry_count: 0,
      items: [
        {
          resource_key: "repository:https://github.com/example/demo",
          name: "Demo",
          duplicate_resource_id: null,
          duplicate_personal_entry: false,
        },
      ],
    });

    render(<ImportWorkspace promptTemplate={promptTemplate} />);

    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "ZIP 恢复" }));
    const file = new File(["zip-content"], "library.zip", { type: "application/zip" });
    await user.upload(screen.getByLabelText("ZIP 导入包"), file);
    await user.click(screen.getByRole("button", { name: "生成导入预览" }));

    await waitFor(() => {
      expect(previewLibraryImport).toHaveBeenCalledWith(file, "merge");
    });
    expect(screen.getByText("ZIP 导入预览已生成，可以继续执行合并导入。")).toBeInTheDocument();
    expect(screen.getByText("资源数：2")).toBeInTheDocument();
  });

  it("supports overwrite mode for library zip import", async () => {
    document.cookie = "trr_csrf_token=test-token";
    vi.mocked(getCurrentUser).mockResolvedValue({
      data: {
        id: "user-1",
        email: "tester@example.com",
        immutable_handle: "tester-user",
        display_name: "Tester",
        avatar_url: null,
        role: "member",
        created_at: "2026-04-17T00:00:00Z",
        updated_at: "2026-04-17T00:00:00Z",
      },
      error: null,
      meta: null,
    });
    vi.mocked(previewLibraryImport).mockResolvedValue({
      resource_count: 1,
      personal_entry_count: 1,
      new_resource_count: 0,
      reused_resource_count: 1,
      new_personal_entry_count: 0,
      existing_personal_entry_count: 0,
      overwritten_personal_entry_count: 1,
      items: [
        {
          resource_key: "repository:https://github.com/example/demo",
          name: "Demo",
          duplicate_resource_id: "resource-1",
          duplicate_personal_entry: true,
        },
      ],
    });

    render(<ImportWorkspace promptTemplate={promptTemplate} />);

    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "ZIP 恢复" }));
    await user.click(screen.getByRole("button", { name: "覆盖导入" }));
    const file = new File(["zip-content"], "library.zip", { type: "application/zip" });
    await user.upload(screen.getByLabelText("ZIP 导入包"), file);
    await user.click(screen.getByRole("button", { name: "生成导入预览" }));

    await waitFor(() => {
      expect(previewLibraryImport).toHaveBeenCalledWith(file, "overwrite");
    });
    expect(screen.getByText("将覆盖的个人条目：1")).toBeInTheDocument();
  });
});
