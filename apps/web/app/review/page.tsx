import Link from "next/link";

export const dynamic = "force-dynamic";

const reviewLanes = [
  {
    title: "待审核队列",
    description: "后续会接入公共资源提交、重复检测和审核状态流转。",
    items: ["新提交资源", "待人工复核标签", "待确认重复项"],
  },
  {
    title: "审核动作",
    description: "这里会承接通过、驳回、合并和补充备注等治理动作。",
    items: ["审核通过", "驳回并补充原因", "合并到既有条目"],
  },
  {
    title: "治理沉淀",
    description: "公共资源层后续会在这里积累精选资源、推荐资源和标签维护动作。",
    items: ["管理员备注", "标签别名维护", "精选配置"],
  },
];

export default function ReviewPage() {
  return (
    <div className="space-y-6">
      <section className="animated-entry cut-corner-panel rounded-[30px] p-8" data-delay="1">
        <p className="eyebrow mb-3 text-[0.7rem]">Hidden Moderation Skeleton</p>
        <h1 className="max-w-4xl text-4xl font-semibold text-white sm:text-5xl">
          公共审核页骨架已经预留，但当前仍保持隐藏开发状态。
        </h1>
        <p className="mt-5 max-w-3xl text-sm leading-8 text-white/68">
          这个页面先不出现在主导航里，目的是为后续公共库治理预留结构，不阻塞当前阶段的个人库和资源发现主线。
        </p>
        <div className="mt-6 flex flex-wrap gap-3">
          <Link href="/resources" className="ghost-button">
            返回资源库
          </Link>
          <Link href="/tags" className="ghost-button">
            去标签管理页
          </Link>
        </div>
      </section>

      <section className="grid gap-4 xl:grid-cols-3">
        {reviewLanes.map((lane, index) => (
          <article
            key={lane.title}
            className="animated-entry surface-panel rounded-[28px] p-5"
            data-delay={String((index % 3) + 2)}
          >
            <p className="eyebrow mb-3 text-[0.62rem]">Review Lane</p>
            <h2 className="text-2xl font-semibold text-white">{lane.title}</h2>
            <p className="mt-3 text-sm leading-7 text-white/66">{lane.description}</p>
            <div className="mt-5 space-y-3">
              {lane.items.map((item) => (
                <div key={item} className="glass-panel rounded-[22px] p-4 text-sm text-white/72">
                  {item}
                </div>
              ))}
            </div>
          </article>
        ))}
      </section>
    </div>
  );
}
