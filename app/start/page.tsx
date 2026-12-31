import { redirect } from "next/navigation";
import { serverClient } from "@/src/lib/supabase/server";
import { StartGallery } from "./StartGallery";
import styles from "./start.module.css";

export const metadata = { title: "Pick a template · Portfolio Maker" };
export const dynamic = "force-dynamic";

export default async function StartPage() {
  const supabase = await serverClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login?next=/start");

  const { data } = await supabase.from("portfolios").select("id").maybeSingle();
  if (data) redirect("/editor");

  return (
    <div className={styles.page}>
      <div className={styles.topbar}>
        <span className={styles.email}>{user.email}</span>
      </div>
      <div className={styles.head}>
        <h1>Pick a starting point</h1>
        <p>Everything is filled with sample content. You can switch templates any time.</p>
      </div>
      <StartGallery />
    </div>
  );
}
