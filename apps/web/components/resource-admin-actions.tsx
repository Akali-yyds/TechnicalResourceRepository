"use client";

import Link from "next/link";
import { useEffect, useState, useTransition } from "react";
import { ApiRequestError, getCurrentUser } from "@/lib/api";
import type { UserResponse } from "@/lib/contracts";
import { readCookie } from "@/lib/utils";

export function ResourceAdminActions() {
  const [currentUser, setCurrentUser] = useState<UserResponse | null>(null);
  const [error, setError] = useState("");
  const [, startTransition] = useTransition();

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
          setError(caughtError instanceof ApiRequestError ? caughtError.message : "管理员状态读取失败");
        }
      }
    });

    return () => {
      ignore = true;
    };
  }, []);

  if (currentUser?.role !== "admin") {
    return error ? <span className="text-xs text-white/42">{error}</span> : null;
  }

  return (
    <>
      <Link href="/import?entry=admin-public" className="ghost-button min-h-0 px-4 py-2 text-sm">
        管理员导入公共资源
      </Link>
      <Link href="/review" className="ghost-button min-h-0 px-4 py-2 text-sm">
        进入审核队列
      </Link>
    </>
  );
}
