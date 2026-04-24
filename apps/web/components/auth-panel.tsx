"use client";

import { useEffect, useState, useTransition } from "react";
import { ApiRequestError, getCurrentUser, login, logout, register } from "@/lib/api";
import type { UserResponse } from "@/lib/contracts";
import { readCookie } from "@/lib/utils";

type Mode = "login" | "register";

type ValidationDetail = {
  loc?: Array<string | number>;
  msg?: string;
};

const initialRegister = {
  email: "",
  immutable_handle: "",
  display_name: "",
  password: "",
};

const initialLogin = {
  email: "",
  password: "",
};

function isEmailLike(value: string): boolean {
  return /\S+@\S+\.\S+/.test(value);
}

function formatValidationDetails(details: unknown): string | null {
  if (!Array.isArray(details) || details.length === 0) {
    return null;
  }

  const firstDetail = details[0] as ValidationDetail;
  const field = String(firstDetail.loc?.[firstDetail.loc.length - 1] ?? "");

  if (field === "display_name") {
    return "昵称不能为空。";
  }

  if (field === "immutable_handle") {
    return "唯一名称至少需要 3 个字符。";
  }

  if (field === "email") {
    return "请输入有效的邮箱地址。";
  }

  if (field === "password") {
    return "密码长度至少需要 8 位。";
  }

  return firstDetail.msg ?? null;
}

function formatAuthError(caughtError: unknown, fallback: string): string {
  if (caughtError instanceof ApiRequestError) {
    return formatValidationDetails(caughtError.details) ?? caughtError.message;
  }

  return fallback;
}

export function AuthPanel() {
  const [mode, setMode] = useState<Mode>("login");
  const [currentUser, setCurrentUser] = useState<UserResponse | null>(null);
  const [loginForm, setLoginForm] = useState(initialLogin);
  const [registerForm, setRegisterForm] = useState(initialRegister);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [isPending, startTransition] = useTransition();

  useEffect(() => {
    let ignore = false;

    if (!readCookie("trr_csrf_token")) {
      return () => {
        ignore = true;
      };
    }

    startTransition(async () => {
      try {
        const response = await getCurrentUser();
        if (!ignore) {
          setCurrentUser(response.data ?? null);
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

  const handleLogin = () => {
    const payload = {
      email: loginForm.email.trim(),
      password: loginForm.password,
    };

    setError("");
    setMessage("");

    if (!payload.email || !payload.password) {
      setError("请先填写邮箱和密码。");
      return;
    }

    if (!isEmailLike(payload.email)) {
      setError("请输入有效的邮箱地址。");
      return;
    }

    if (payload.password.length < 8) {
      setError("密码长度至少需要 8 位。");
      return;
    }

    startTransition(async () => {
      try {
        const session = await login(payload);
        setCurrentUser(session.user);
        setLoginForm(initialLogin);
        setMessage("登录成功，当前浏览器会话已经建立。");
      } catch (caughtError) {
        setError(formatAuthError(caughtError, "登录失败，请稍后再试。"));
      }
    });
  };

  const handleRegister = () => {
    const payload = {
      email: registerForm.email.trim(),
      immutable_handle: registerForm.immutable_handle.trim(),
      display_name: registerForm.display_name.trim(),
      password: registerForm.password,
    };

    setError("");
    setMessage("");

    if (!payload.email || !payload.immutable_handle || !payload.display_name || !payload.password) {
      setError("请完整填写邮箱、唯一名称、昵称和密码。");
      return;
    }

    if (!isEmailLike(payload.email)) {
      setError("请输入有效的邮箱地址。");
      return;
    }

    if (payload.immutable_handle.length < 3) {
      setError("唯一名称至少需要 3 个字符。");
      return;
    }

    if (payload.password.length < 8) {
      setError("密码长度至少需要 8 位。");
      return;
    }

    startTransition(async () => {
      try {
        const session = await register(payload);
        setCurrentUser(session.user);
        setRegisterForm(initialRegister);
        setMessage("注册成功，已自动为你登录。");
      } catch (caughtError) {
        setError(formatAuthError(caughtError, "注册失败，请稍后再试。"));
      }
    });
  };

  const handleLogout = () => {
    setError("");
    setMessage("");

    startTransition(async () => {
      try {
        await logout();
        setCurrentUser(null);
        setMessage("已退出当前会话。");
      } catch (caughtError) {
        setError(formatAuthError(caughtError, "退出失败，请稍后再试。"));
      }
    });
  };

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_0.92fr]">
      <section className="animated-entry cut-corner-panel p-8" data-delay="1">
        <p className="eyebrow mb-3 text-[0.7rem]">Auth Workspace</p>
        <h1 className="max-w-3xl text-4xl font-semibold text-white sm:text-5xl">
          建立你的登录会话，把个人资源层真正接起来。
        </h1>
        <p className="mt-5 max-w-2xl text-sm leading-8 text-white/68">
          当前认证链路已经对接真实 FastAPI 接口，浏览器侧使用 JWT、HttpOnly Cookie、SameSite 和 CSRF 的组合方案。
        </p>
      </section>

      <section className="animated-entry surface-panel p-6" data-delay="2">
        {currentUser ? (
          <div className="space-y-5">
            <div>
              <p className="eyebrow mb-2 text-[0.68rem]">Current Session</p>
              <h2 className="text-3xl font-semibold text-white">{currentUser.display_name}</h2>
              <p className="mt-2 text-sm text-white/65">{currentUser.email}</p>
              <p className="mt-2 text-sm text-white/52">唯一名称：{currentUser.immutable_handle}</p>
            </div>

            <div className="glass-panel rounded-[24px] p-4 text-sm leading-7 text-white/84">
              当前已经登录。现在可以继续去个人库、资源详情页或导入页完成整条链路验证。
            </div>

            <button type="button" className="ghost-button w-full" disabled={isPending} onClick={handleLogout}>
              {isPending ? "正在退出..." : "退出当前会话"}
            </button>
          </div>
        ) : (
          <div className="space-y-5">
            <div className="inline-flex rounded-full border border-white/10 bg-white/5 p-1">
              <button
                type="button"
                className={`rounded-full px-4 py-2 text-sm transition ${
                  mode === "login" ? "bg-white/12 text-white" : "text-white/55"
                }`}
                onClick={() => setMode("login")}
              >
                登录
              </button>
              <button
                type="button"
                className={`rounded-full px-4 py-2 text-sm transition ${
                  mode === "register" ? "bg-white/12 text-white" : "text-white/55"
                }`}
                onClick={() => setMode("register")}
              >
                注册
              </button>
            </div>

            {mode === "login" ? (
              <div className="space-y-4">
                <input
                  aria-label="登录邮箱"
                  className="form-input"
                  placeholder="邮箱"
                  value={loginForm.email}
                  onChange={(event) => setLoginForm((current) => ({ ...current, email: event.target.value }))}
                />
                <input
                  aria-label="登录密码"
                  className="form-input"
                  type="password"
                  placeholder="密码"
                  value={loginForm.password}
                  onChange={(event) => setLoginForm((current) => ({ ...current, password: event.target.value }))}
                />
                <button type="button" className="primary-button w-full" disabled={isPending} onClick={handleLogin}>
                  {isPending ? "正在登录..." : "登录"}
                </button>
              </div>
            ) : (
              <div className="space-y-4">
                <input
                  aria-label="注册邮箱"
                  className="form-input"
                  placeholder="邮箱"
                  value={registerForm.email}
                  onChange={(event) =>
                    setRegisterForm((current) => ({ ...current, email: event.target.value }))
                  }
                />
                <input
                  aria-label="唯一名称"
                  className="form-input"
                  placeholder="唯一名称（不可修改）"
                  value={registerForm.immutable_handle}
                  onChange={(event) =>
                    setRegisterForm((current) => ({ ...current, immutable_handle: event.target.value }))
                  }
                />
                <input
                  aria-label="显示名称"
                  className="form-input"
                  placeholder="昵称"
                  value={registerForm.display_name}
                  onChange={(event) =>
                    setRegisterForm((current) => ({ ...current, display_name: event.target.value }))
                  }
                />
                <input
                  aria-label="注册密码"
                  className="form-input"
                  type="password"
                  placeholder="密码，至少 8 位"
                  value={registerForm.password}
                  onChange={(event) =>
                    setRegisterForm((current) => ({ ...current, password: event.target.value }))
                  }
                />
                <button type="button" className="primary-button w-full" disabled={isPending} onClick={handleRegister}>
                  {isPending ? "正在注册..." : "注册并登录"}
                </button>
              </div>
            )}
          </div>
        )}

        {message ? <p className="status-note mt-4 text-sm">{message}</p> : null}
        {error ? <p className="status-note is-error mt-4 text-sm">{error}</p> : null}
      </section>
    </div>
  );
}
