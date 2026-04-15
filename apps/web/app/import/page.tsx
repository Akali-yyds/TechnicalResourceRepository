import path from "node:path";
import { readFile } from "node:fs/promises";
import { ImportWorkspace } from "@/components/import-workspace";

export const dynamic = "force-dynamic";

async function readPromptTemplate(): Promise<string> {
  const promptPath = path.resolve(process.cwd(), "..", "..", "Doc", "Prompt.md");
  return readFile(promptPath, "utf8");
}

type PageProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export default async function ImportPage({ searchParams }: PageProps) {
  const promptTemplate = await readPromptTemplate();
  const resolvedSearchParams = await searchParams;
  const entryMode =
    resolvedSearchParams.entry === "admin-public" ? "admin-public" : "default";

  return <ImportWorkspace promptTemplate={promptTemplate} entryMode={entryMode} />;
}
