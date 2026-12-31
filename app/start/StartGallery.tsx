"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { browserClient } from "@/src/lib/supabase/browser";
import { SAMPLE } from "@/src/core/sample/sample";
import { setTemplateInSource } from "@/src/editor/preview/build";
import { TEMPLATE_META, TEMPLATE_ORDER } from "@/src/templates/meta";
import { Button } from "@/src/ui/Button";
import styles from "./start.module.css";

const IMPLEMENTED = new Set(["minimal", "bento", "editorial", "sketchbook"]);

export function StartGallery() {
  const router = useRouter();
  const [busyId, setBusyId] = useState<string | null>(null);

  async function use(templateId: string) {
    if (busyId) return;
    setBusyId(templateId);
    const supabase = browserClient();
    const source = setTemplateInSource(SAMPLE, templateId);
    const { error } = await supabase.from("portfolios").insert({ source, template: templateId });
    // Unique violation = portfolio already exists (double click / second tab).
    if (error && error.code !== "23505") {
      setBusyId(null);
      alert("Couldn't create your portfolio. Please try again.");
      return;
    }
    router.replace("/editor");
    router.refresh();
  }

  return (
    <div className={styles.grid}>
      {TEMPLATE_ORDER.map((id) => {
        const t = TEMPLATE_META[id];
        const ready = IMPLEMENTED.has(id);
        return (
          <article key={id} className={styles.card}>
            <div className={styles.thumb}>
              {ready ? (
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
              ) : (
                <span className={styles.thumbLabel} aria-hidden="true">
                  {t.name}
                </span>
              )}
            </div>
            <h2>{t.name}</h2>
            <p>{t.description}</p>
            <span className={styles.tag}>{t.bestFor}</span>
            <div className={styles.actions}>
              {ready ? (
                <Link className={styles.preview} href={`/templates/${id}`} target="_blank">
                  Preview
                </Link>
              ) : (
                <span className={styles.soon}>More templates soon</span>
              )}
              <Button variant="primary" busy={busyId === id} disabled={!ready} onClick={() => use(id)}>
                Use this template
              </Button>
            </div>
          </article>
        );
      })}
    </div>
  );
}
