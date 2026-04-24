"use client";

import { useSearchParams } from "next/navigation";
import { useState, useTransition } from "react";
import { ApiRequestError, registerAdmin } from "@/lib/api";

export function AdminRegisterPanel() {
  const searchParams = useSearchParams();
  const [form, setForm] = useState({
    invite_token: searchParams.get("token") ?? "",
    email: searchParams.get("email") ?? "",
    immutable_handle: "",
    display_name: "",
    password: "",
  });
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [isPending, startTransition] = useTransition();

  const handleRegister = () => {
    setMessage("");
    setError("");

    startTransition(async () => {
      try {
        const session = await registerAdmin(form);
        setMessage(`管理员注册成功，已自动登录为 ${session.user.display_name}。`);
      } catch (caughtError) {
        setError(
          caughtError instanceof ApiRequestError
            ? caughtError.message
            : "管理员注册失败，请检查邀请链接后重试。",
        );
      }
    });
  };

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_0.9fr]">
      <section className="cut-corner-panel rounded-[30px] p-8">
        <p className="eyebrow mb-3 text-[0.68rem]">Admin Onboarding</p>
        <h1 className="text-4xl font-semibold text-white sm:text-5xl">独立管理员注册入口</h1>
        <p className="mt-4 max-w-3xl text-sm leading-8 text-white/66">
          这个入口只用于被邀请的管理员。使用后台生成的邀请链接后，填写唯一名称、昵称和密码即可开通管理员账号。
        </p>
      </section>

      <section className="surface-panel rounded-[28px] p-6">
        <div className="grid gap-4">
          <input
            className="form-input"
            placeholder="邀请 token"
            value={form.invite_token}
            onChange={(event) => setForm((current) => ({ ...current, invite_token: event.target.value }))}
          />
          <input
            className="form-input"
            placeholder="管理员邮箱"
            value={form.email}
            onChange={(event) => setForm((current) => ({ ...current, email: event.target.value }))}
          />
          <input
            className="form-input"
            placeholder="唯一名称（公开显示）"
            value={form.immutable_handle}
            onChange={(event) => setForm((current) => ({ ...current, immutable_handle: event.target.value }))}
          />
          <input
            className="form-input"
            placeholder="昵称"
            value={form.display_name}
            onChange={(event) => setForm((current) => ({ ...current, display_name: event.target.value }))}
          />
          <input
            className="form-input"
            type="password"
            placeholder="密码，至少 8 位"
            value={form.password}
            onChange={(event) => setForm((current) => ({ ...current, password: event.target.value }))}
          />
          <button
            type="button"
            className="primary-button"
            disabled={
              isPending ||
              !form.invite_token ||
              !form.email ||
              !form.immutable_handle ||
              !form.display_name ||
              !form.password
            }
            onClick={handleRegister}
          >
            {isPending ? "正在开通..." : "开通管理员账号"}
          </button>
        </div>

        {message ? <p className="status-note mt-4 text-sm">{message}</p> : null}
        {error ? <p className="status-note is-error mt-4 text-sm">{error}</p> : null}
      </section>
    </div>
  );
}
