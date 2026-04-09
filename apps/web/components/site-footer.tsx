import Link from "next/link";

export function SiteFooter() {
  return (
    <footer className="mt-16 border-t border-white/8 py-10">
      <div className="mx-auto flex max-w-[1680px] flex-col gap-6 px-4 text-sm text-white/58 sm:px-6 lg:flex-row lg:items-end lg:justify-between xl:px-10">
        <div>
          <p className="eyebrow mb-2 text-[0.62rem]">Repository Workspace</p>
          <p className="max-w-3xl leading-7">
            面向 AI 与软件工程场景的技术资源管理台，覆盖收录、检索、元数据补全、个人沉淀和导出恢复。
          </p>
        </div>
        <div className="flex flex-wrap gap-3">
          <Link href="/" className="chip">
            首页
          </Link>
          <Link href="/resources" className="chip">
            资源库
          </Link>
          <Link href="/import" className="chip">
            导入
          </Link>
          <Link href="/library" className="chip">
            个人库
          </Link>
        </div>
      </div>
    </footer>
  );
}
