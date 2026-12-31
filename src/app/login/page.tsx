import type { Metadata } from "next";
import { Suspense } from "react";
import {
  LoginScreen,
  LoginScreen_Loading,
} from "@/components/login/login-screen";

export const metadata: Metadata = {
  title: "Log in",
  description: "Sign in to NtangoPOS as the owner or start to work as staff with your PIN.",
  robots: { index: false, follow: false },
};

export default function LoginPage() {
  return (
    <Suspense fallback={<LoginScreen_Loading />}>
      <LoginScreen />
    </Suspense>
  );
}
