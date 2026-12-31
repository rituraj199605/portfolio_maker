"use client";

import { useId, useState, type InputHTMLAttributes } from "react";
import styles from "./Field.module.css";

interface FieldProps extends InputHTMLAttributes<HTMLInputElement> {
  label: string;
  hint?: string;
  error?: string;
  reveal?: boolean; // show a password show/hide toggle
}

export function Field({ label, hint, error, reveal, type, id, ...rest }: FieldProps) {
  const autoId = useId();
  const fieldId = id ?? autoId;
  const [show, setShow] = useState(false);
  const describedBy = [hint && `${fieldId}-hint`, error && `${fieldId}-err`]
    .filter(Boolean)
    .join(" ");
  const inputType = reveal ? (show ? "text" : "password") : type;

  return (
    <div className={styles.field}>
      <label className={styles.label} htmlFor={fieldId}>
        {label}
      </label>
      <div className={styles.inputWrap}>
        <input
          id={fieldId}
          type={inputType}
          className={`${styles.input} ${error ? styles.invalid : ""}`}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy || undefined}
          {...rest}
        />
        {reveal && (
          <button
            type="button"
            className={styles.reveal}
            onClick={() => setShow((s) => !s)}
            aria-label={show ? "Hide password" : "Show password"}
          >
            {show ? "Hide" : "Show"}
          </button>
        )}
      </div>
      {hint && !error && (
        <p id={`${fieldId}-hint`} className={styles.hint}>
          {hint}
        </p>
      )}
      {error && (
        <p id={`${fieldId}-err`} className={styles.error} aria-live="polite">
          {error}
        </p>
      )}
    </div>
  );
}
