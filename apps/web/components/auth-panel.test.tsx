import type { ReactNode } from "react";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AuthPanel } from "@/components/auth-panel";
import { getCurrentUser, login, logout, register } from "@/lib/api";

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
  ApiRequestError: class extends Error {
    details?: unknown;

    constructor(message: string, options?: { details?: unknown }) {
      super(message);
      this.details = options?.details;
    }
  },
  getCurrentUser: vi.fn(),
  login: vi.fn(),
  logout: vi.fn(),
  register: vi.fn(),
}));

describe("AuthPanel", () => {
  beforeEach(() => {
    vi.mocked(getCurrentUser).mockRejectedValue(new Error("no session"));
    vi.mocked(login).mockReset();
    vi.mocked(logout).mockReset();
    vi.mocked(register).mockReset();
  });

  it("logs in and renders the current session", async () => {
    vi.mocked(login).mockResolvedValue({
      csrf_token: "csrf-token",
      user: {
        id: "user-1",
        email: "user@example.com",
        display_name: "Demo User",
        role: "member",
        created_at: "2026-04-08T10:00:00Z",
        updated_at: "2026-04-08T10:00:00Z",
      },
    });

    render(<AuthPanel />);

    const user = userEvent.setup();
    await user.type(screen.getByLabelText("登录邮箱"), "user@example.com");
    await user.type(screen.getByLabelText("登录密码"), "secret-password");
    await user.click(screen.getAllByRole("button", { name: "登录" })[1]);

    await screen.findByText("登录成功，当前浏览器会话已经建立。");
    expect(screen.getByText("Demo User")).toBeInTheDocument();
    expect(login).toHaveBeenCalledWith({
      email: "user@example.com",
      password: "secret-password",
    });
  });

  it("switches to register mode and submits registration", async () => {
    vi.mocked(register).mockResolvedValue({
      csrf_token: "csrf-token",
      user: {
        id: "user-2",
        email: "new@example.com",
        display_name: "New User",
        role: "member",
        created_at: "2026-04-08T10:00:00Z",
        updated_at: "2026-04-08T10:00:00Z",
      },
    });

    render(<AuthPanel />);

    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "注册" }));
    await user.type(screen.getByLabelText("注册邮箱"), "new@example.com");
    await user.type(screen.getByLabelText("显示名称"), "New User");
    await user.type(screen.getByLabelText("注册密码"), "secret-password");
    await user.click(screen.getByRole("button", { name: "注册并登录" }));

    await waitFor(() => {
      expect(register).toHaveBeenCalledWith({
        email: "new@example.com",
        display_name: "New User",
        password: "secret-password",
      });
    });
    expect(screen.getByText("注册成功，已经自动为你登录。")).toBeInTheDocument();
  });

  it("blocks invalid registration before sending the request", async () => {
    render(<AuthPanel />);

    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "注册" }));
    await user.type(screen.getByLabelText("注册邮箱"), "new@example.com");
    await user.type(screen.getByLabelText("显示名称"), "New User");
    await user.type(screen.getByLabelText("注册密码"), "short");
    await user.click(screen.getByRole("button", { name: "注册并登录" }));

    expect(register).not.toHaveBeenCalled();
    expect(screen.getByText("密码长度至少需要 8 位。")).toBeInTheDocument();
  });
});
