import type { ReactNode } from "react";
import { render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { LibraryPanel } from "@/components/library-panel";
import { getCurrentUser, getMyResources, getTags, submitResourceForReview, updatePersonalResourceEntry } from "@/lib/api";
import type { ApiEnvelope, TagResponse, UserResourceSummary, UserResponse } from "@/lib/contracts";

const useSearchParams = vi.fn();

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

vi.mock("next/navigation", () => ({
  useSearchParams: () => useSearchParams(),
}));

vi.mock("@/lib/api", () => ({
  ApiRequestError: class extends Error {},
  getCurrentUser: vi.fn(),
  getMyResources: vi.fn(),
  getTags: vi.fn(),
  submitResourceForReview: vi.fn(),
  updatePersonalResourceEntry: vi.fn(),
}));

describe("LibraryPanel", () => {
  beforeEach(() => {
    document.cookie = "trr_csrf_token=test-token";
    useSearchParams.mockReturnValue(
      new URLSearchParams(
        "q=rag&resource_type=repository&sort=rating&personal_status=tested&platform_tags=docker",
      ),
    );
    vi.mocked(getCurrentUser).mockReset();
    vi.mocked(getMyResources).mockReset();
    vi.mocked(getTags).mockReset();
    vi.mocked(submitResourceForReview).mockReset();
    vi.mocked(updatePersonalResourceEntry).mockReset();
  });

  it("loads the personal library with search, filter, and sort parameters", async () => {
    vi.mocked(getCurrentUser).mockResolvedValue({
      data: {
        id: "user-1",
        email: "member@example.com",
        display_name: "Member",
        role: "member",
      },
      error: null,
      meta: null,
    } as ApiEnvelope<UserResponse>);
    vi.mocked(getMyResources).mockResolvedValue({
      data: [
        {
          resource_id: "resource-1",
          source_kind: "owned",
          personal_status: "tested",
          personal_note: "Good for enterprise RAG.",
          private_tags: ["priority"],
          rating: null,
          saved_at: "2026-04-09T10:00:00+08:00",
          resource: {
            id: "resource-1",
            name: "RAGFlow",
            normalized_name: "ragflow",
            resource_type: "repository",
            source_type: "github",
            source_url: "https://github.com/infiniflow/ragflow",
            summary: "RAG workflow platform",
            public_tags: [],
            public_state: {
              review_status: "rejected",
              is_public: false,
              is_featured: false,
              is_archived: false,
              display_order: 0,
              admin_notes: "请补充更明确的技术简介后再次提交。",
              version_status: "current",
            },
            created_at: "2026-04-09T10:00:00+08:00",
          },
        },
      ],
      error: null,
      meta: null,
    } as unknown as ApiEnvelope<UserResourceSummary[]>);
    vi.mocked(getTags).mockResolvedValue({
      data: [
        {
          id: "tag-1",
          facet: "platform",
          slug: "docker",
          display_name_zh: "Docker",
        },
      ],
      error: null,
      meta: null,
    } as ApiEnvelope<TagResponse[]>);

    render(<LibraryPanel />);

    await waitFor(() => {
      expect(getMyResources).toHaveBeenCalledWith(
        expect.objectContaining({
          q: "rag",
          resource_type: ["repository"],
          sort: "rating",
          personal_status: ["tested"],
          platform_tags: ["docker"],
        }),
      );
    });

    expect(screen.getByText("RAGFlow")).toBeInTheDocument();
    expect(screen.getByText("Member")).toBeInTheDocument();
    expect(screen.getByText("请补充更明确的技术简介后再次提交。")).toBeInTheDocument();
  });
});
