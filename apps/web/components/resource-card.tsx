"use client";

import type { CSSProperties } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { ApiRequestError, saveResourceToLibrary } from "@/lib/api";
import type { ResourceSummary } from "@/lib/contracts";
import { formatDateTime, formatFacetLabel, readCookie } from "@/lib/utils";

type ResourceCardProps = {
  resource: ResourceSummary;
  showSummary?: boolean;
  showLibraryAction?: boolean;
  previewMode?: boolean;
  extraChips?: Array<{ label: string; accent?: boolean }>;
  actions?: Array<{
    label: string;
    href?: string;
    onClick?: () => void;
    disabled?: boolean;
  }>;
};

export const RESOURCE_CARD_MEDIA_WIDTH_CLASS = "md:w-[34%]";
export const RESOURCE_CARD_CONTENT_PAD_CLASS = "md:pr-[30%]";

export const RESOURCE_CARD_MEDIA_IMAGE_STYLE: CSSProperties = {
  objectPosition: "right center",
  maskImage:
    "linear-gradient(to right, rgba(0, 0, 0, 0.1) 0%, rgba(0, 0, 0, 0.5) 20%, rgba(0, 0, 0, 1) 100%)",
  WebkitMaskImage:
    "linear-gradient(to right, rgba(0, 0, 0, 0.1) 0%, rgba(0, 0, 0, 0.5) 20%, rgba(0, 0, 0, 1) 100%)",
};

export function ResourceCard({
  resource,
  showSummary = true,
  showLibraryAction = true,
  previewMode = false,
  extraChips = [],
  actions,
}: ResourceCardProps) {
  const router = useRouter();
  const [saved, setSaved] = useState(false);
  const [message, setMessage] = useState("");
  const [canSave, setCanSave] = useState(false);
  const [isPending, startTransition] = useTransition();

  useEffect(() => {
    if (previewMode) {
      setCanSave(false);
      return;
    }

    setCanSave(Boolean(readCookie("trr_csrf_token")));
  }, [previewMode]);

  const handleSave = () => {
    if (previewMode) {
      return;
    }

    if (!canSave) {
      router.push("/auth");
      return;
    }

    setMessage("");

    startTransition(async () => {
      try {
        await saveResourceToLibrary(resource.id);
        setSaved(true);
        setMessage("已加入个人库");
      } catch (caughtError) {
        setMessage(caughtError instanceof ApiRequestError ? caughtError.message : "加入个人库失败，请稍后再试。");
      }
    });
  };

  const resolvedActions = actions ?? [
    {
      label: "查看详情",
      href: `/resources/${resource.id}`,
      disabled: previewMode,
    },
    {
      label: saved ? "已加入个人库" : canSave ? "加入个人库" : "登录后加入",
      onClick: handleSave,
      disabled: previewMode || isPending || saved,
    },
  ];

  return (
    <article className="surface-panel relative overflow-hidden rounded-[28px] p-6 transition duration-200 hover:-translate-y-1">
      {resource.cover_image_url ? (
        <div className={`pointer-events-none absolute inset-y-0 right-0 hidden ${RESOURCE_CARD_MEDIA_WIDTH_CLASS} md:block`}>
          <img
            src={resource.cover_image_url}
            alt={`${resource.name} cover`}
            className="block h-full w-full object-contain object-right"
            style={RESOURCE_CARD_MEDIA_IMAGE_STYLE}
          />
        </div>
      ) : null}

      <div
        className={`relative z-10 mb-4 flex flex-wrap items-center gap-2 pr-0 text-xs text-white/55 ${RESOURCE_CARD_CONTENT_PAD_CLASS}`}
      >
        {extraChips.map((chip) => (
          <span key={`${resource.id}-${chip.label}`} className={`chip ${chip.accent ? "is-accent" : ""}`}>
            {chip.label}
          </span>
        ))}
        <span className="chip is-accent">{resource.resource_type}</span>
        <span className="chip">{resource.source_type}</span>
        <span className="chip">{formatDateTime(resource.created_at)}</span>
        {resource.public_state?.is_featured ? <span className="chip">精选</span> : null}
      </div>

      <div className={`relative z-10 flex min-h-[176px] flex-col ${RESOURCE_CARD_CONTENT_PAD_CLASS}`}>
        <div className="min-w-0">
          <h3 className="text-xl font-semibold text-white">{resource.name}</h3>
          <p className="mt-2 truncate text-sm text-white/46">{resource.source_url}</p>
          {resource.uploader_handle ? (
            <p className="mt-2 text-xs uppercase tracking-[0.22em] text-white/38">
              上传人 / {resource.uploader_handle}
            </p>
          ) : null}

          {showSummary ? (
            <p className="mt-6 line-clamp-3 text-sm leading-7 text-white/72">
              {resource.summary || "这条资源还没有补充摘要，适合继续执行元数据补全或人工整理。"}
            </p>
          ) : null}
        </div>

        <div className="mt-auto pt-6">
          {resource.public_tags?.length ? (
            <div className="flex flex-wrap gap-2">
              {resource.public_tags.slice(0, 4).map((assignment) => (
                <span key={`${resource.id}-${assignment.tag.id}`} className="chip">
                  {formatFacetLabel(assignment.tag.facet)} / {assignment.tag.display_name_zh}
                </span>
              ))}
            </div>
          ) : null}
        </div>

        {message ? <p className="pt-3 text-xs text-white/52">{message}</p> : null}

        <div className="mt-6 flex flex-wrap justify-start gap-2">
          {actions
            ? resolvedActions.map((action) =>
                action.href ? (
                  <Link
                    key={`${resource.id}-${action.label}`}
                    href={action.href}
                    className="ghost-button min-h-0 px-4 py-2 text-sm"
                  >
                    {action.label}
                  </Link>
                ) : (
                  <button
                    key={`${resource.id}-${action.label}`}
                    type="button"
                    className="ghost-button min-h-0 px-4 py-2 text-sm"
                    disabled={action.disabled}
                    onClick={action.onClick}
                  >
                    {action.label}
                  </button>
                ),
              )
            : (
              <>
                <Link
                  href={`/resources/${resource.id}`}
                  className="ghost-button min-h-0 px-4 py-2 text-sm"
                >
                  查看详情
                </Link>
                {showLibraryAction ? (
                  <button
                    type="button"
                    className="ghost-button min-h-0 px-4 py-2 text-sm"
                    disabled={resolvedActions[1]?.disabled}
                    onClick={handleSave}
                  >
                    {resolvedActions[1]?.label}
                  </button>
                ) : null}
              </>
            )}
        </div>
      </div>
    </article>
  );
}
