// Dev-only pop-out source harness (pairs with /dev/editor). No auth/DB.
import { notFound } from "next/navigation";
import { SourceEditor } from "@/src/editor/SourceEditor";
import type { EditorInit } from "@/src/editor/EditorApp";

export const dynamic = "force-dynamic";

export default function DevSourcePage() {
  if (process.env.NODE_ENV === "production" && process.env.PM_ENABLE_HARNESS !== "1") notFound();

  const init: EditorInit = {
    id: "local",
    uid: "dev-harness",
    source: "---\ntemplate: minimal\nname: Alex Morgan\n---\n\nIntro.\n",
    template: "minimal",
    username: null,
    version: 1,
    publishedVersion: null,
    updatedAt: new Date(0).toISOString(),
    siteUrl: "http://localhost:3100",
    local: true,
  };
  return <SourceEditor init={init} />;
}
