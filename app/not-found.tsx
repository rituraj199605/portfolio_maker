import Link from "next/link";

export default function NotFound() {
  return (
    <main
      style={{
        minHeight: "100vh",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        textAlign: "center",
        padding: "2rem",
      }}
    >
      <h1 style={{ fontSize: 28, margin: 0 }}>Page not found</h1>
      <p style={{ color: "var(--text-2)" }}>We couldn&apos;t find that page.</p>
      <Link href="/">Go home</Link>
    </main>
  );
}
