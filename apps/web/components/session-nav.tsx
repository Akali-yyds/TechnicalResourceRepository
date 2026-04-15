"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { ApiRequestError, getCurrentUser, logout } from "@/lib/api";
import type { UserResponse } from "@/lib/contracts";
import { readCookie } from "@/lib/utils";

function getInitials(displayName: string): string {
  const tokens = displayName
    .split(/\s+/)
    .map((token) => token.trim())
    .filter(Boolean)
    .slice(0, 2);
  return (tokens.join("").slice(0, 2) || "U").toUpperCase();
}

export function SessionNav() {
  const router = useRouter();
  const [currentUser, setCurrentUser] = useState<UserResponse | null>(null);
  const [isOpen, setIsOpen] = useState(false);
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
          setError("");
        }
      } catch (caughtError) {
        if (!ignore) {
          setCurrentUser(null);
          setError(caughtError instanceof ApiRequestError ? caughtError.message : "会话读取失败");
        }
      }
    });

    return () => {
      ignore = true;
    };
  }, []);

  const handleLogout = () => {
    setError("");
    startTransition(async () => {
      try {
        await logout();
        setCurrentUser(null);
        setIsOpen(false);
        router.refresh();
      } catch (caughtError) {
        setError(caughtError instanceof ApiRequestError ? caughtError.message : "退出失败，请稍后再试。");
      }
    });
  };

  if (!currentUser) {
    return (
      <div className="flex items-center gap-2">
        <Link href="/auth" className="ghost-button min-h-0 px-5 py-2 text-sm">
          登录
        </Link>
        {error ? <span className="hidden text-xs text-white/45 xl:inline">{error}</span> : null}
      </div>
    );
  }

  return (
    <div className="relative">
      <button
        type="button"
        className="ghost-button min-h-0 gap-3 px-3 py-2 text-sm"
        onClick={() => setIsOpen((current) => !current)}
      >
        <span className="surface-panel flex h-9 w-9 items-center justify-center rounded-full text-xs font-semibold text-white">
          {getInitials(currentUser.display_name)}
        </span>
        <span className="max-w-[10rem] truncate">{currentUser.display_name}</span>
      </button>

      {isOpen ? (
        <div className="surface-panel absolute right-0 top-[calc(100%+0.75rem)] z-50 min-w-[250px] rounded-[24px] p-3">
          <div className="border-b border-white/8 px-3 pb-3">
            <p className="text-sm font-semibold text-white">{currentUser.display_name}</p>
            <p className="mt-1 text-xs text-white/55">{currentUser.email}</p>
          </div>
          <div className="mt-2 grid gap-2">
            <Link href="/library" className="ghost-button min-h-0 justify-start px-4 py-2 text-sm" onClick={() => setIsOpen(false)}>
              进入个人库
            </Link>
            {currentUser.role === "admin" ? (
              <>
                <Link href="/review" className="ghost-button min-h-0 justify-start px-4 py-2 text-sm" onClick={() => setIsOpen(false)}>
                  审核队列
                </Link>
                <Link href="/admin/users" className="ghost-button min-h-0 justify-start px-4 py-2 text-sm" onClick={() => setIsOpen(false)}>
                  用户治理
                </Link>
              </>
            ) : null}
            <Link href="/import" className="ghost-button min-h-0 justify-start px-4 py-2 text-sm" onClick={() => setIsOpen(false)}>
              继续导入
            </Link>
            <button
              type="button"
              className="ghost-button min-h-0 justify-start px-4 py-2 text-sm"
              disabled={isPending}
              onClick={handleLogout}
            >
              退出登录
            </button>
          </div>
          {error ? <p className="mt-3 px-3 text-xs text-red-300">{error}</p> : null}
        </div>
      ) : null}
    </div>
  );
}
