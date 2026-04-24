"use client";

import { useEffect, useState, useTransition } from "react";
import { ApiRequestError, getCurrentUser, updateProfile } from "@/lib/api";
import type { UserResponse } from "@/lib/contracts";
import { readCookie } from "@/lib/utils";

export function ProfilePanel() {
  const [currentUser, setCurrentUser] = useState<UserResponse | null>(null);
  const [displayName, setDisplayName] = useState("");
  const [avatarUrl, setAvatarUrl] = useState("");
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
        const user = response.data ?? null;
        if (!ignore) {
          setCurrentUser(user);
          setDisplayName(user?.display_name ?? "");
          setAvatarUrl(user?.avatar_url ?? "");
        }
      } catch (caughtError) {
        if (!ignore) {
          setCurrentUser(null);
          setError(caughtError instanceof ApiRequestError ? caughtError.message : "资料读取失败，请重新登录。");
        }
      }
    });

    return () => {
      ignore = true;
    };
  }, []);

  const handleSave = () => {
    setMessage("");
    setError("");

    startTransition(async () => {
      try {
        const user = await updateProfile({
          display_name: displayName.trim(),
          avatar_url: avatarUrl.trim() || null,
        });
        setCurrentUser(user);
        setDisplayName(user.display_name);
        setAvatarUrl(user.avatar_url ?? "");
        setMessage("资料已更新。");
      } catch (caughtError) {
        setError(caughtError instanceof ApiRequestError ? caughtError.message : "资料保存失败，请稍后再试。");
      }
    });
  };

  if (!currentUser) {
    return (
      <section className="surface-panel rounded-[28px] p-6">
        <p className="text-sm text-white/68">请先登录后再编辑资料。</p>
      </section>
    );
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[0.92fr_1fr]">
      <section className="cut-corner-panel rounded-[30px] p-8">
        <p className="eyebrow mb-3 text-[0.68rem]">Profile</p>
        <h1 className="text-4xl font-semibold text-white sm:text-5xl">编辑用户资料</h1>
        <p className="mt-4 max-w-3xl text-sm leading-8 text-white/66">
          第一版资料编辑只开放昵称与头像地址。唯一名称用于资源“上传人”展示，只读不可修改。
        </p>
      </section>

      <section className="surface-panel rounded-[28px] p-6">
        <div className="grid gap-4">
          <input className="form-input" value={currentUser.email} disabled />
          <input className="form-input" value={currentUser.immutable_handle} disabled />
          <input
            className="form-input"
            placeholder="昵称"
            value={displayName}
            onChange={(event) => setDisplayName(event.target.value)}
          />
          <input
            className="form-input"
            placeholder="头像 URL"
            value={avatarUrl}
            onChange={(event) => setAvatarUrl(event.target.value)}
          />
          <div className="flex items-center gap-4 rounded-[24px] border border-white/8 bg-black/16 p-4">
            {avatarUrl ? (
              <img
                src={avatarUrl}
                alt={`${displayName || currentUser.display_name} avatar`}
                className="h-16 w-16 rounded-full object-cover"
              />
            ) : (
              <div className="surface-panel flex h-16 w-16 items-center justify-center rounded-full text-sm font-semibold text-white">
                {(displayName || currentUser.display_name).slice(0, 2).toUpperCase()}
              </div>
            )}
            <div className="text-sm text-white/68">
              <p className="font-medium text-white">{displayName || currentUser.display_name}</p>
              <p className="mt-1">上传人名称：{currentUser.immutable_handle}</p>
            </div>
          </div>
          <button type="button" className="primary-button" disabled={isPending} onClick={handleSave}>
            {isPending ? "正在保存..." : "保存资料"}
          </button>
        </div>

        {message ? <p className="status-note mt-4 text-sm">{message}</p> : null}
        {error ? <p className="status-note is-error mt-4 text-sm">{error}</p> : null}
      </section>
    </div>
  );
}
