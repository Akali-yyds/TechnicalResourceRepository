import type { ReactNode } from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { SessionNav } from "@/components/session-nav";
import { getCurrentUser, logout } from "@/lib/api";
import { readCookie } from "@/lib/utils";

const refresh = vi.fn();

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
  useRouter: () => ({
    refresh,
  }),
}));

vi.mock("@/lib/api", () => ({
  ApiRequestError: class extends Error {},
  getCurrentUser: vi.fn(),
  logout: vi.fn(),
}));

vi.mock("@/lib/utils", () => ({
  readCookie: vi.fn(),
}));

describe("SessionNav", () => {
  beforeEach(() => {
    refresh.mockReset();
    vi.mocked(logout).mockReset();
    vi.mocked(readCookie).mockReturnValue("csrf-token");
  });

  it("shows the current user role and hover menu entries", async () => {
    vi.mocked(getCurrentUser).mockResolvedValue({
      data: {
        id: "user-1",
        email: "admin@example.com",
        immutable_handle: "admin-user",
        display_name: "Admin User",
        avatar_url: null,
        role: "admin",
        created_at: "2026-04-08T10:00:00Z",
        updated_at: "2026-04-08T10:00:00Z",
      },
      error: null,
      meta: null,
    });

    render(<SessionNav />);

    const trigger = await screen.findByRole("button", { name: /Admin User/i });
    expect(screen.getByText("Admin Account")).toBeInTheDocument();
    expect(screen.getByText("管理员")).toBeInTheDocument();

    fireEvent.mouseEnter(trigger.parentElement as HTMLElement);

    expect(await screen.findByText("编辑资料")).toBeInTheDocument();
    expect(screen.getByText("资源管理")).toBeInTheDocument();
    expect(screen.getByText("审核管理")).toBeInTheDocument();
    expect(screen.getByText("唯一名称：admin-user")).toBeInTheDocument();
  });
});
