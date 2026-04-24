import type { ReactNode } from "react";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { LibraryPanel } from "@/components/library-panel";
import {
  getCurrentUser,
  getMyResources,
  getTags,
  submitResourceForReview,
} from "@/lib/api";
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
  useRouter: () => ({
    push: vi.fn(),
  }),
}));

vi.mock("@/lib/api", () => ({
  ApiRequestError: class extends Error {},
  getCurrentUser: vi.fn(),
  getMyResources: vi.fn(),
  getTags: vi.fn(),
  submitResourceForReview: vi.fn(),
}));

function buildLibraryEntry(
  sourceKind: "owned" | "public_reference" = "owned",
  reviewStatus: "draft" | "pending" | "rejected" | "approved" = "rejected",
) {
  return {
    resource_id: "resource-1",
    source_kind: sourceKind,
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
      normalized_source_url: "https://github.com/infiniflow/ragflow",
      summary: "RAG workflow platform",
      uploader_handle: "new-user",
      aliases: [],
      official_site_url: null,
      technical_overview: "",
      use_cases: "",
      advantages: "",
      limitations: "",
      pricing_model: null,
      platform_support: [],
      metadata_snapshot: {},
      metadata_enriched: false,
      search_document: "RAGFlow",
      public_tags: [],
      public_state: {
        review_status: reviewStatus,
        is_public: false,
        is_featured: false,
        is_archived: false,
        display_order: 0,
        admin_notes: "请补充更明确的技术简介后再次提交。",
        version_status: "current",
      },
      created_at: "2026-04-09T10:00:00+08:00",
      updated_at: "2026-04-09T10:00:00+08:00",
      deleted_at: null,
    },
  } as unknown as UserResourceSummary;
}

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
  });

  it("loads the personal library with search, filter, and sort parameters", async () => {
    vi.mocked(getCurrentUser).mockResolvedValue({
      data: {
        id: "user-1",
        email: "member@example.com",
        immutable_handle: "member-user",
        display_name: "Member",
        avatar_url: null,
        role: "member",
      },
      error: null,
      meta: null,
    } as ApiEnvelope<UserResponse>);
    vi.mocked(getMyResources).mockResolvedValue({
      data: [buildLibraryEntry("owned", "rejected")],
      error: null,
      meta: null,
    } as ApiEnvelope<UserResourceSummary[]>);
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
    expect(screen.getByText(/请补充更明确的技术简介后再次提交。/)).toBeInTheDocument();
    expect(screen.getByText(/上传人 \/ new-user/)).toBeInTheDocument();
  });

  it("submits an owned personal resource to the public review queue", async () => {
    vi.mocked(getCurrentUser).mockResolvedValue({
      data: {
        id: "user-1",
        email: "member@example.com",
        immutable_handle: "member-user",
        display_name: "Member",
        avatar_url: null,
        role: "member",
      },
      error: null,
      meta: null,
    } as ApiEnvelope<UserResponse>);
    vi.mocked(getMyResources).mockResolvedValue({
      data: [buildLibraryEntry("owned", "draft")],
      error: null,
      meta: null,
    } as ApiEnvelope<UserResourceSummary[]>);
    vi.mocked(getTags).mockResolvedValue({
      data: [],
      error: null,
      meta: null,
    } as ApiEnvelope<TagResponse[]>);
    vi.mocked(submitResourceForReview).mockResolvedValue({
      ...buildLibraryEntry("owned", "pending").resource,
      public_state: {
        review_status: "pending",
        is_public: false,
        is_featured: false,
        is_archived: false,
        display_order: 0,
        admin_notes: "",
        version_status: "current",
      },
    } as never);

    render(<LibraryPanel />);

    const articleHeading = await screen.findByText("RAGFlow");
    const article = articleHeading.closest("article");
    expect(article).not.toBeNull();

    const user = userEvent.setup();
    await user.click(within(article as HTMLElement).getByRole("button", { name: "提交发布" }));

    await waitFor(() => {
      expect(submitResourceForReview).toHaveBeenCalledWith("resource-1");
    });
  });

  it("does not render publish action for public references", async () => {
    vi.mocked(getCurrentUser).mockResolvedValue({
      data: {
        id: "user-1",
        email: "member@example.com",
        immutable_handle: "member-user",
        display_name: "Member",
        avatar_url: null,
        role: "member",
      },
      error: null,
      meta: null,
    } as ApiEnvelope<UserResponse>);
    vi.mocked(getMyResources).mockResolvedValue({
      data: [buildLibraryEntry("public_reference", "approved")],
      error: null,
      meta: null,
    } as ApiEnvelope<UserResourceSummary[]>);
    vi.mocked(getTags).mockResolvedValue({
      data: [],
      error: null,
      meta: null,
    } as ApiEnvelope<TagResponse[]>);

    render(<LibraryPanel />);

    const articleHeading = await screen.findByText("RAGFlow");
    const article = articleHeading.closest("article");
    expect(article).not.toBeNull();
    expect(within(article as HTMLElement).queryByRole("button", { name: "提交发布" })).toBeNull();
  });
});
