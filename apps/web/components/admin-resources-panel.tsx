"use client";

import Link from "next/link";
import { useEffect, useState, useTransition } from "react";
import { ApiRequestError, getCurrentUser } from "@/lib/api";
import type { UserResponse } from "@/lib/contracts";
import { readCookie } from "@/lib/utils";

export function AdminResourcesPanel() {
  const [currentUser, setCurrentUser] = useState<UserResponse | null>(null);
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
      } catch (caughtError) {
        if (!ignore) {
          setError(caughtError instanceof ApiRequestError ? caughtError.message : "管理员状态读取失败。");
        }
      }
    });

    return () => {
      ignore = true;
    };
  }, []);

  if (currentUser?.role !== "admin") {
    return (
      <section className="surface-panel rounded-[28px] p-6">
        <p className="text-sm text-white/68">{error || "该页面仅管理员可访问。"}</p>
      </section>
    );
  }

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <section className="cut-corner-panel rounded-[30px] p-8">
        <p className="eyebrow mb-3 text-[0.68rem]">Admin Resource Ops</p>
        <h1 className="text-4xl font-semibold text-white sm:text-5xl">资源管理入口</h1>
        <p className="mt-4 max-w-3xl text-sm leading-8 text-white/66">
          管理员治理入口单独收在这里，公共资源库页面本身不再暴露特权操作。实际资源维护仍以资源详情页为主。
        </p>
      </section>

      <section className="surface-panel rounded-[28px] p-6">
        <div className="grid gap-3">
          <Link href="/resources" className="ghost-button justify-start">
            前往公共资源库
          </Link>
          <Link href="/review" className="ghost-button justify-start">
            前往审核管理
          </Link>
          <Link href="/import" className="ghost-button justify-start">
            前往导入入口
          </Link>
        </div>
      </section>
    </div>
  );
}
