import { Suspense } from "react";
import { AuthForm } from "../AuthForm";

export const metadata = { title: "Sign in · Portfolio Maker" };

export default function LoginPage() {
  return (
    <Suspense>
      <AuthForm mode="login" />
    </Suspense>
  );
}
