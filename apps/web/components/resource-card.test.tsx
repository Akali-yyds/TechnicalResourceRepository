import type { ReactNode } from "react";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi, beforeEach } from "vitest";
import { ResourceCard } from "@/components/resource-card";
import { saveResourceToLibrary } from "@/lib/api";
import type { ResourceSummary, UserResourceSummary } from "@/lib/contracts";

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
  saveResourceToLibrary: vi.fn(),
}));

const resource = {
  id: "resource-1",
  name: "RAGFlow",
  normalized_name: "ragflow",
  resource_type: "repository",
  source_type: "github",
  source_url: "https://github.com/infiniflow/ragflow",
  summary: "RAG workflow platform",
  public_tags: [],
  public_state: null,
  created_at: "2026-04-09T10:00:00+08:00",
  updated_at: "2026-04-09T10:00:00+08:00",
} as unknown as ResourceSummary;

describe("ResourceCard", () => {
  beforeEach(() => {
    vi.mocked(saveResourceToLibrary).mockReset();
    document.cookie = "trr_csrf_token=;";
  });

  it("adds a public resource to the personal library when the user is authenticated", async () => {
    document.cookie = "trr_csrf_token=test-token";
    vi.mocked(saveResourceToLibrary).mockResolvedValue({
      resource_id: resource.id,
    } as unknown as UserResourceSummary);

    render(<ResourceCard resource={resource} />);

    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "加入个人库" }));

    await waitFor(() => {
      expect(saveResourceToLibrary).toHaveBeenCalledWith("resource-1");
    });
    expect(screen.getByRole("button", { name: "已加入个人库" })).toBeDisabled();
  });
});
