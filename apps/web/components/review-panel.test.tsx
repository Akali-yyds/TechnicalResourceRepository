import type { ReactNode } from "react";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ReviewPanel } from "@/components/review-panel";
import {
  getCurrentUser,
  getReviewSubmissionHistory,
  getReviewSubmissions,
  mergeReviewSubmission,
  reviewSubmission,
} from "@/lib/api";
import type { ApiEnvelope, ReviewQueueItem, ResourceResponse, UserResponse } from "@/lib/contracts";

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
  getCurrentUser: vi.fn(),
  getReviewSubmissionHistory: vi.fn(),
  getReviewSubmissions: vi.fn(),
  mergeReviewSubmission: vi.fn(),
  reviewSubmission: vi.fn(),
}));

function buildResource(id: string, name: string, reviewStatus: "pending" | "rejected" | "approved" = "pending") {
  return {
    id,
    name,
    normalized_name: name.toLowerCase(),
    resource_type: "repository",
    source_type: "github",
    source_url: `https://github.com/example/${id}`,
    normalized_source_url: `https://github.com/example/${id}`,
    summary: `${name} summary`,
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
    search_document: name,
    public_tags: [],
    public_state: {
      review_status: reviewStatus,
      is_public: false,
      is_featured: false,
      is_archived: false,
      display_order: 0,
      admin_notes: "",
      version_status: "current",
    },
    created_at: "2026-04-09T10:00:00+08:00",
    updated_at: "2026-04-09T10:00:00+08:00",
    deleted_at: null,
  } as unknown as ResourceResponse;
}

function buildSubmission(overrides?: Partial<ReviewQueueItem>): ReviewQueueItem {
  return {
    resource: buildResource("resource-1", "RAGFlow"),
    submitter_id: "user-1",
    submitter_name: "Member",
    submitter_email: "member@example.com",
    submitted_at: "2026-04-09T11:00:00+08:00",
    source_kind: "owned",
    duplicate_public_resource_id: null,
    duplicate_public_resource_name: null,
    ...overrides,
  };
}

describe("ReviewPanel", () => {
  beforeEach(() => {
    document.cookie = "trr_csrf_token=test-token";
    vi.mocked(getCurrentUser).mockReset();
    vi.mocked(getReviewSubmissionHistory).mockReset();
    vi.mocked(getReviewSubmissions).mockReset();
    vi.mocked(mergeReviewSubmission).mockReset();
    vi.mocked(reviewSubmission).mockReset();
    vi.mocked(getCurrentUser).mockResolvedValue({
      data: {
        id: "admin-1",
        email: "admin@example.com",
        display_name: "Admin",
        role: "admin",
      },
      error: null,
      meta: null,
    } as ApiEnvelope<UserResponse>);
    vi.mocked(getReviewSubmissionHistory).mockResolvedValue({
      data: [],
      error: null,
      meta: null,
    } as ApiEnvelope<[]>);
  });

  it("approves a pending submission from the review queue", async () => {
    vi.mocked(getReviewSubmissions).mockResolvedValue({
      data: [buildSubmission()],
      error: null,
      meta: null,
    } as ApiEnvelope<ReviewQueueItem[]>);
    vi.mocked(reviewSubmission).mockResolvedValue(buildResource("resource-1", "RAGFlow", "approved"));

    render(<ReviewPanel />);

    const articleHeading = await screen.findByText("RAGFlow");
    const article = articleHeading.closest("article");
    expect(article).not.toBeNull();

    const buttons = within(article as HTMLElement).getAllByRole("button");
    const approveButton = buttons[buttons.length - 1];
    const user = userEvent.setup();
    await user.click(approveButton);

    await waitFor(() => {
      expect(reviewSubmission).toHaveBeenCalledWith("resource-1", {
        decision: "approve",
        admin_notes: "",
      });
    });
  });

  it("merges a duplicate submission into an existing public resource", async () => {
    vi.mocked(getReviewSubmissions).mockResolvedValue({
      data: [
        buildSubmission({
          duplicate_public_resource_id: "public-1",
          duplicate_public_resource_name: "RAGFlow Public",
        }),
      ],
      error: null,
      meta: null,
    } as ApiEnvelope<ReviewQueueItem[]>);
    vi.mocked(mergeReviewSubmission).mockResolvedValue(
      buildResource("public-1", "RAGFlow Public", "approved"),
    );

    render(<ReviewPanel />);

    const articleHeading = await screen.findByText("RAGFlow");
    const article = articleHeading.closest("article");
    expect(article).not.toBeNull();

    const buttons = within(article as HTMLElement).getAllByRole("button");
    const mergeButton = buttons[1];
    const user = userEvent.setup();
    await user.click(mergeButton);

    await waitFor(() => {
      expect(mergeReviewSubmission).toHaveBeenCalledWith("resource-1", {
        target_resource_id: "public-1",
        admin_notes: "",
      });
    });
  });
});
