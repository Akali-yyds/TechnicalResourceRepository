"use client";

import { useEffect, useState, useTransition } from "react";
import { ApiRequestError, getCurrentUser, login, logout, register } from "@/lib/api";
import type { UserResponse } from "@/lib/contracts";

type Mode = "login" | "register";

const initialRegister = {
  email: "",
  display_name: "",
  password: "",
};

const initialLogin = {
  email: "",
  password: "",
};

function formatAuthError(caughtError: unknown, fallback: string): string {
  if (caughtError instanceof ApiRequestError) {
    return caughtError.message;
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
    setError("");
    setMessage("");

    startTransition(async () => {
      try {
        const session = await login(loginForm);
        setCurrentUser(session.user);
        setMessage("登录成功，当前浏览器会话已建立。");
      } catch (caughtError) {
        setError(formatAuthError(caughtError, "登录失败，请稍后再试。"));
      }
    });
  };

  const handleRegister = () => {
    setError("");
    setMessage("");

    startTransition(async () => {
      try {
        const session = await register(registerForm);
        setCurrentUser(session.user);
        setMessage("注册成功，已经自动为你登录。");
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
    <div className="grid gap-6 lg:grid-cols-[1.05fr_0.95fr]">
      <section className="animated-entry glass-panel rounded-[32px] p-8" data-delay="1">
        <p className="eyebrow mb-3 text-[0.7rem]">Auth Workspace</p>
        <h1 className="text-4xl font-semibold text-white">登录与会话控制</h1>
        <p className="mt-4 max-w-2xl text-sm leading-8 text-white/68">
          当前前端已经直接接入真实 FastAPI 认证接口，使用
          `JWT + HttpOnly Cookie + SameSite + CSRF` 的后端会话方案。
        </p>

        <div className="mt-8 grid gap-4 md:grid-cols-3">
          {[
            "登录与注册都直接命中真实 API。",
            "Cookie 会话由浏览器自动维护。",
            "后续资源编辑和个人库操作都可以复用同一会话。",
          ].map((item) => (
            <div key={item} className="surface-panel rounded-[24px] p-4 text-sm leading-7 text-white/72">
              {item}
            </div>
          ))}
        </div>
      </section>

      <section className="animated-entry surface-panel rounded-[32px] p-6" data-delay="2">
        {currentUser ? (
          <div className="space-y-5">
            <div>
              <p className="eyebrow mb-2 text-[0.68rem]">Current Session</p>
              <h2 className="text-2xl font-semibold text-white">{currentUser.display_name}</h2>
              <p className="mt-2 text-sm text-white/65">{currentUser.email}</p>
            </div>

            <div className="rounded-[24px] border border-emerald-300/18 bg-emerald-300/8 p-4 text-sm leading-7 text-emerald-50/90">
              当前状态已登录。现在可以去“我的资源”页面继续验证个人库闭环。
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
                  aria-label="显示名称"
                  className="form-input"
                  placeholder="显示名称"
                  value={registerForm.display_name}
                  onChange={(event) =>
                    setRegisterForm((current) => ({ ...current, display_name: event.target.value }))
                  }
                />
                <input
                  aria-label="注册密码"
                  className="form-input"
                  type="password"
                  placeholder="密码"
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
