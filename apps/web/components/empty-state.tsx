export function EmptyState({
  title,
  description,
}: {
  title: string;
  description: string;
}) {
  return (
    <div className="surface-panel rounded-[28px] p-8 text-center">
      <p className="eyebrow mb-3 text-[0.68rem]">暂无内容</p>
      <h2 className="text-2xl font-semibold text-white">{title}</h2>
      <p className="mx-auto mt-3 max-w-xl text-sm leading-7 text-white/65">{description}</p>
    </div>
  );
}
