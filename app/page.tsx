import { redirect } from "next/navigation";
import { LinkButton } from "@/src/ui/Button";
import { TEMPLATE_META, TEMPLATE_ORDER } from "@/src/templates/meta";
import { serverClient } from "@/src/lib/supabase/server";
import styles from "./page.module.css";

export default async function LandingPage() {
  try {
    const supabase = await serverClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (user) redirect("/editor");
  } catch {
    // Supabase env missing / offline: still render the landing.
  }

  return (
    <div className={styles.page}>
      <nav className={styles.nav}>
        <span className={styles.brand}>Portfolio Maker</span>
        <div className={styles.navActions}>
          <LinkButton href="/login" variant="ghost">
            Sign in
          </LinkButton>
          <LinkButton href="/signup" variant="primary">
            Get started
          </LinkButton>
        </div>
      </nav>

      <header className={styles.hero}>
        <h1>A portfolio from plain text.</h1>
        <p>
          Write in Markdown, see it rendered live, and publish to your own address. Pick a
          template to start — switch any time without losing a word.
        </p>
        <div className={styles.ctaRow}>
          <LinkButton href="/signup" variant="primary">
            Get started — it&apos;s free
          </LinkButton>
          <LinkButton href="/login" variant="secondary">
            Sign in
          </LinkButton>
        </div>
      </header>

      <section className={styles.grid} aria-label="Templates">
        {TEMPLATE_ORDER.map((id) => {
          const t = TEMPLATE_META[id];
          return (
            <article key={id} className={styles.card}>
              <div className={styles.thumb}>
                <iframe
                  className={styles.thumbFrame}
                  src={id === "sketchbook" ? `/templates/${id}?open=1` : `/templates/${id}`}
                  title={`${t.name} preview`}
                  aria-hidden="true"
                  tabIndex={-1}
                  loading="lazy"
                  // @ts-expect-error inert is valid HTML
                  inert=""
                  sandbox="allow-scripts"
                  scrolling="no"
                />
              </div>
              <h2>{t.name}</h2>
              <p>{t.description}</p>
              <span className={styles.tag}>{t.bestFor}</span>
            </article>
          );
        })}
      </section>
    </div>
  );
}
