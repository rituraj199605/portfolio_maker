// Dev-only editor harness: mounts the editor with the sample document in memory
// (no auth, no DB) so click-to-edit / pop-out can be exercised by Playwright.
// Returns 404 in production builds.
import { notFound } from "next/navigation";
import { SAMPLE } from "@/src/core/sample/sample";
import { setTemplateInSource } from "@/src/editor/preview/build";
import { EditorApp, type EditorInit } from "@/src/editor/EditorApp";

export const dynamic = "force-dynamic";

export default function DevEditorPage() {
  // Off by default in production; tests opt in with PM_ENABLE_HARNESS=1.
  if (process.env.NODE_ENV === "production" && process.env.PM_ENABLE_HARNESS !== "1") notFound();

  const init: EditorInit = {
    id: "local",
    uid: "dev-harness",
    source: setTemplateInSource(SAMPLE, "minimal"),
    template: "minimal",
    username: null,
    version: 1,
    publishedVersion: null,
    updatedAt: new Date(0).toISOString(),
    siteUrl: "http://localhost:3100",
    local: true,
    sourcePath: "/dev/editor/source",
  };
  return <EditorApp init={init} />;
}
