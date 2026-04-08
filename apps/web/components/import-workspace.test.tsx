import type { ReactNode } from "react";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ImportWorkspace } from "@/components/import-workspace";
import {
  commitImport,
  commitLibraryImport,
  previewLibraryImport,
  quickImport,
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
  previewLibraryImport: vi.fn(),
  quickImport: vi.fn(),
  validateImport: vi.fn(),
}));

describe("ImportWorkspace", () => {
  beforeEach(() => {
    vi.mocked(commitImport).mockReset();
    vi.mocked(commitLibraryImport).mockReset();
    vi.mocked(previewLibraryImport).mockReset();
    vi.mocked(quickImport).mockReset();
    vi.mocked(validateImport).mockReset();
  });

  it("submits the quick import form", async () => {
    vi.mocked(quickImport).mockResolvedValue({
      id: "resource-1",
      name: "FastAPI",
      normalized_name: "fastapi",
      resource_type: "framework",
      source_type: "github",
      source_url: "https://github.com/fastapi/fastapi",
      normalized_source_url: "https://github.com/fastapi/fastapi",
      summary: "A modern API framework",
      aliases: [],
      official_site_url: "https://fastapi.tiangolo.com",
      technical_overview: "",
      use_cases: "",
      advantages: "",
      limitations: "",
      pricing_model: null,
      platform_support: ["python"],
      metadata_snapshot: {},
      metadata_enriched: false,
      search_document: "FastAPI",
      public_tags: [],
      public_state: null,
      created_at: "2026-04-08T10:00:00Z",
      updated_at: "2026-04-08T10:00:00Z",
      deleted_at: null,
    });

    render(<ImportWorkspace />);

    const user = userEvent.setup();
    await user.type(screen.getByLabelText("资源名称"), "FastAPI");
    await user.type(screen.getByLabelText("来源地址"), "https://github.com/fastapi/fastapi");
    await user.type(screen.getByLabelText("一句话介绍"), "A modern API framework");
    await user.click(screen.getByRole("button", { name: "提交快速导入" }));

    await screen.findByText("快速导入成功，资源已经写入后端。");
    expect(quickImport).toHaveBeenCalledWith(
      expect.objectContaining({
        name: "FastAPI",
        source_url: "https://github.com/fastapi/fastapi",
      }),
    );
  });

  it("previews a library zip import", async () => {
    vi.mocked(previewLibraryImport).mockResolvedValue({
      resource_count: 2,
      personal_entry_count: 2,
      new_resource_count: 1,
      reused_resource_count: 1,
      new_personal_entry_count: 1,
      existing_personal_entry_count: 1,
      items: [
        {
          resource_key: "framework:https://github.com/example/demo",
          name: "Demo",
          duplicate_resource_id: null,
          duplicate_personal_entry: false,
        },
      ],
    });

    render(<ImportWorkspace />);

    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "ZIP 恢复" }));
    const file = new File(["zip-content"], "library.zip", { type: "application/zip" });
    await user.upload(screen.getByLabelText("ZIP 导入包"), file);
    await user.click(screen.getByRole("button", { name: "生成导入预览" }));

    await waitFor(() => {
      expect(previewLibraryImport).toHaveBeenCalledWith(file);
    });
    expect(screen.getByText("导入预览已生成，可以继续执行合并导入。")).toBeInTheDocument();
    expect(screen.getByText("资源数：2")).toBeInTheDocument();
  });
});
