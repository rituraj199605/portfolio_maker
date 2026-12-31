import { Suspense } from "react";
import { AuthForm } from "../AuthForm";

export const metadata = { title: "Create account · Portfolio Maker" };

export default function SignupPage() {
  return (
    <Suspense>
      <AuthForm mode="signup" />
    </Suspense>
  );
}
