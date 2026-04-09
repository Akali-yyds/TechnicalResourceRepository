import path from "node:path";
import { readFile } from "node:fs/promises";
import { ImportWorkspace } from "@/components/import-workspace";

export const dynamic = "force-dynamic";

async function readPromptTemplate(): Promise<string> {
  const promptPath = path.resolve(process.cwd(), "..", "..", "Doc", "Prompt.md");
  return readFile(promptPath, "utf8");
}

export default async function ImportPage() {
  const promptTemplate = await readPromptTemplate();

  return <ImportWorkspace promptTemplate={promptTemplate} />;
}
