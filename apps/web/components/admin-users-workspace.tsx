"use client";

import { useEffect, useState, useTransition } from "react";
import {
  ApiRequestError,
  createAdminInvite,
  getAdminInvites,
  getAdminUsers,
  getCurrentUser,
  updateAdminUserRole,
} from "@/lib/api";
import type { AdminInviteResponse, AdminUserSummary, UserResponse } from "@/lib/contracts";
import { formatDateTime, readCookie } from "@/lib/utils";

export function AdminUsersWorkspace() {
  const [currentUser, setCurrentUser] = useState<UserResponse | null>(null);
  const [users, setUsers] = useState<AdminUserSummary[]>([]);
  const [invites, setInvites] = useState<AdminInviteResponse[]>([]);
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteDays, setInviteDays] = useState(7);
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
        const meResponse = await getCurrentUser();
        const me = meResponse.data ?? null;

        if (!me) {
          if (!ignore) {
            setCurrentUser(null);
          }
          return;
        }

        if (me.role !== "admin") {
          if (!ignore) {
            setCurrentUser(me);
            setUsers([]);
            setInvites([]);
            setError("当前账号不是管理员，无法访问用户治理后台。");
          }
          return;
        }

        const [usersResponse, invitesResponse] = await Promise.all([
          getAdminUsers(),
          getAdminInvites(),
        ]);

        if (!ignore) {
          setCurrentUser(me);
          setUsers(usersResponse.data ?? []);
          setInvites(invitesResponse.data ?? []);
          setError("");
        }
      } catch (caughtError) {
        if (!ignore) {
          setCurrentUser(null);
          setUsers([]);
          setInvites([]);
          setError(
            caughtError instanceof ApiRequestError
              ? caughtError.message
              : "管理员工作台暂时不可用。",
          );
        }
      }
    });

    return () => {
      ignore = true;
    };
  }, []);

  const isAdmin = currentUser?.role === "admin";

  const handleCreateInvite = () => {
    setMessage("");
    setError("");

    startTransition(async () => {
      try {
        const invite = await createAdminInvite({
          email: inviteEmail,
          expires_in_days: inviteDays,
        });
        setInvites((current) => [invite, ...current]);
        setInviteEmail("");
        setMessage("管理员邀请已创建，可以直接复制注册链接。");
      } catch (caughtError) {
        setError(caughtError instanceof ApiRequestError ? caughtError.message : "创建邀请失败，请稍后再试。");
      }
    });
  };

  const handleRoleChange = (userId: string, role: "member" | "admin") => {
    setMessage("");
    setError("");

    startTransition(async () => {
      try {
        const updated = await updateAdminUserRole(userId, { role });
        setUsers((current) => current.map((item) => (item.id === userId ? { ...item, ...updated } : item)));
        setMessage("用户角色已更新。");
      } catch (caughtError) {
        setError(caughtError instanceof ApiRequestError ? caughtError.message : "更新角色失败，请稍后再试。");
      }
    });
  };

  if (!readCookie("trr_csrf_token")) {
    return (
      <section className="surface-panel rounded-[28px] p-8">
        <p className="eyebrow mb-3 text-[0.68rem]">Admin Access</p>
        <h1 className="text-3xl font-semibold text-white">管理员工作台需要登录</h1>
        <p className="mt-3 text-sm leading-7 text-white/64">请先登录管理员账号，再管理邀请和用户角色。</p>
      </section>
    );
  }

  if (currentUser && !isAdmin) {
    return (
      <section className="surface-panel rounded-[28px] p-8">
        <p className="eyebrow mb-3 text-[0.68rem]">Admin Access</p>
        <h1 className="text-3xl font-semibold text-white">当前账号没有管理员权限</h1>
        <p className="mt-3 text-sm leading-7 text-white/64">这里只对管理员开放，用于邀请新管理员和调整用户角色。</p>
      </section>
    );
  }

  return (
    <div className="space-y-6">
      <section className="cut-corner-panel rounded-[30px] p-8">
        <p className="eyebrow mb-3 text-[0.68rem]">Admin Users</p>
        <h1 className="text-4xl font-semibold text-white sm:text-5xl">管理员邀请与用户治理</h1>
        <p className="mt-4 max-w-3xl text-sm leading-8 text-white/66">
          这一页用于创建管理员邀请链接、查看邀请使用情况，以及直接把现有账号升为管理员或降回普通成员。
        </p>
      </section>

      {message ? <p className="status-note text-sm">{message}</p> : null}
      {error ? <p className="status-note is-error text-sm">{error}</p> : null}

      <section className="grid gap-6 xl:grid-cols-[0.9fr_1.1fr]">
        <div className="surface-panel rounded-[28px] p-6">
          <p className="eyebrow mb-3 text-[0.64rem]">Create Invite</p>
          <div className="grid gap-3">
            <input
              className="form-input"
              placeholder="管理员邮箱"
              value={inviteEmail}
              onChange={(event) => setInviteEmail(event.target.value)}
            />
            <input
              className="form-input"
              type="number"
              min={1}
              max={30}
              value={inviteDays}
              onChange={(event) => setInviteDays(Number(event.target.value || 7))}
            />
            <button
              type="button"
              className="primary-button"
              disabled={isPending || !inviteEmail.trim()}
              onClick={handleCreateInvite}
            >
              创建管理员邀请
            </button>
          </div>

          <div className="mt-6 space-y-3">
            {invites.length ? (
              invites.map((invite) => (
                <article key={invite.id} className="glass-panel rounded-[20px] p-4">
                  <p className="text-sm font-medium text-white/84">{invite.email}</p>
                  <p className="mt-2 break-all text-xs leading-6 text-white/58">{invite.invite_url}</p>
                  <p className="mt-2 text-xs text-white/42">
                    创建于 {formatDateTime(invite.created_at)}，到期于 {formatDateTime(invite.expires_at)}
                    {invite.used_at ? `，已于 ${formatDateTime(invite.used_at)} 使用` : "，尚未使用"}
                  </p>
                </article>
              ))
            ) : (
              <p className="text-sm leading-7 text-white/58">当前还没有管理员邀请记录。</p>
            )}
          </div>
        </div>

        <div className="surface-panel rounded-[28px] p-6">
          <p className="eyebrow mb-3 text-[0.64rem]">Users</p>
          <div className="space-y-4">
            {users.map((user) => (
              <article key={user.id} className="glass-panel rounded-[22px] p-4">
                <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                  <div>
                    <p className="text-base font-semibold text-white">{user.display_name}</p>
                    <p className="mt-1 text-sm text-white/56">{user.email}</p>
                    <p className="mt-2 text-xs text-white/42">
                      当前角色：{user.role} · 创建于 {formatDateTime(user.created_at)} · 发出邀请 {user.admin_invite_count} 次
                    </p>
                  </div>

                  <div className="flex flex-wrap gap-3">
                    <button
                      type="button"
                      className={`ghost-button min-h-0 px-4 py-2 text-sm ${user.role === "member" ? "border-white/20 bg-white/6" : ""}`}
                      disabled={isPending || user.role === "member"}
                      onClick={() => handleRoleChange(user.id, "member")}
                    >
                      设为成员
                    </button>
                    <button
                      type="button"
                      className={`primary-button min-h-0 px-4 py-2 text-sm ${user.role === "admin" ? "opacity-80" : ""}`}
                      disabled={isPending || user.role === "admin"}
                      onClick={() => handleRoleChange(user.id, "admin")}
                    >
                      设为管理员
                    </button>
                  </div>
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
