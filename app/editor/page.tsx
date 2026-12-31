import { redirect } from "next/navigation";
import { serverClient } from "@/src/lib/supabase/server";
import { siteUrl } from "@/src/lib/supabase/env";
import { EditorApp, type EditorInit } from "@/src/editor/EditorApp";

export const metadata = { title: "Editor · Portfolio Maker" };
export const dynamic = "force-dynamic";

export default async function EditorPage() {
  const supabase = await serverClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login?next=/editor");

  const { data } = await supabase
    .from("portfolios")
    .select("id,source,template,username,version,published_version,updated_at")
    .maybeSingle();

  if (!data) redirect("/start");

  const init: EditorInit = {
    id: data.id,
    uid: user.id,
    source: data.source,
    template: data.template,
    username: data.username,
    version: data.version,
    publishedVersion: data.published_version,
    updatedAt: data.updated_at,
    siteUrl: siteUrl(),
  };

  return <EditorApp init={init} />;
}
