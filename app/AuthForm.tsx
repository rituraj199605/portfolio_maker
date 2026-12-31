"use client";

import { useState, type FormEvent } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { browserClient } from "@/src/lib/supabase/browser";
import { Button } from "@/src/ui/Button";
import { Field } from "@/src/ui/Field";
import styles from "./auth.module.css";

function safeNext(raw: string | null): string {
  if (raw && raw.startsWith("/") && !raw.startsWith("//")) return raw;
  return "";
}

export function AuthForm({ mode }: { mode: "login" | "signup" }) {
  const router = useRouter();
  const params = useSearchParams();
  const next = safeNext(params.get("next"));

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [emailErr, setEmailErr] = useState<string>();
  const [pwErr, setPwErr] = useState<string>();
  const [formErr, setFormErr] = useState<string>();
  const [notice, setNotice] = useState<string>();
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    setEmailErr(undefined);
    setPwErr(undefined);
    setFormErr(undefined);
    setNotice(undefined);

    const em = email.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(em)) {
      setEmailErr("Enter a valid email address.");
      return;
    }
    if (mode === "signup" && password.length < 8) {
      setPwErr("Use at least 8 characters.");
      return;
    }

    setBusy(true);
    const supabase = browserClient();
    try {
      if (mode === "signup") {
        const { data, error } = await supabase.auth.signUp({ email: em, password });
        if (error) {
          if (/registered|exists/i.test(error.message)) setEmailErr("That email is already registered.");
          else setFormErr(error.message);
          return;
        }
        if (!data.session) {
          // Email confirmation is still on: no session yet.
          setNotice("Check your inbox to confirm your email, then sign in.");
          return;
        }
        router.replace("/start");
        router.refresh();
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email: em, password });
        if (error) {
          setFormErr("Email or password is incorrect");
          return;
        }
        router.replace(next || "/editor");
        router.refresh();
      }
    } catch {
      setFormErr("Something went wrong. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className={styles.wrap}>
      <div className={styles.brand}>Portfolio Maker</div>
      <div className={styles.card}>
        <h1>{mode === "signup" ? "Create your account" : "Welcome back"}</h1>
        <p className={styles.sub}>
          {mode === "signup" ? "Free, no card. One portfolio per account." : "Sign in to keep editing."}
        </p>

        {formErr && (
          <div className={styles.formError} role="alert">
            {formErr}
          </div>
        )}
        {notice && <div className={styles.notice}>{notice}</div>}

        <form onSubmit={onSubmit} noValidate>
          <Field
            label="Email"
            type="email"
            name="email"
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            error={emailErr}
            required
          />
          <Field
            label="Password"
            name="password"
            autoComplete={mode === "signup" ? "new-password" : "current-password"}
            reveal
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            hint={mode === "signup" ? "At least 8 characters." : undefined}
            error={pwErr}
            required
          />
          <Button type="submit" busy={busy} className={styles.submit}>
            {mode === "signup" ? "Create account" : "Sign in"}
          </Button>
        </form>

        <p className={styles.alt}>
          {mode === "signup" ? (
            <>
              Already have an account? <Link href="/login">Sign in</Link>
            </>
          ) : (
            <>
              New here? <Link href="/signup">Create an account</Link>
            </>
          )}
        </p>
      </div>
    </div>
  );
}
