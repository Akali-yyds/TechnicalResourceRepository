const facetMap: Record<string, string> = {
  scenario: "场景",
  technical: "技术",
  language: "语言",
  framework: "框架",
  dependency: "依赖",
  form: "形态",
  resource: "资源",
  platform: "平台",
  personal_status: "个人状态",
};

const personalStatusMap: Record<string, string> = {
  inbox: "待处理",
  researching: "调研中",
  tested: "已试用",
  adopted: "已采用",
  discarded: "已放弃",
};

export function formatDateTime(value: string): string {
  try {
    return new Intl.DateTimeFormat("zh-CN", {
      year: "numeric",
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    }).format(new Date(value));
  } catch {
    return value;
  }
}

export function formatFacetLabel(facet: string): string {
  return facetMap[facet] ?? facet;
}

export function formatPersonalStatusLabel(status: string): string {
  return personalStatusMap[status] ?? status;
}

export function readCookie(name: string): string | null {
  if (typeof document === "undefined") {
    return null;
  }

  const match = document.cookie.match(`(?:^|; )${name.replace(/[$()*+.?[\\\]^{|}]/g, "\\$&")}=([^;]*)`);
  return match ? decodeURIComponent(match[1]) : null;
}

export function trimLines(value: string): string {
  return value
    .split("\n")
    .map((line) => line.trimEnd())
    .join("\n")
    .trim();
}
