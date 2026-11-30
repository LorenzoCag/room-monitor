import type { Metadata } from "next";
import { LoginForm } from "@/components/login-form";

export const metadata: Metadata = { title: "Sign in · Room Monitor" };

export default function LoginPage() {
  return (
    <main className="flex flex-1 items-center justify-center px-4 py-12">
      <div className="w-full max-w-sm rounded-2xl border border-black/10 bg-white p-6 shadow-sm dark:border-white/10 dark:bg-neutral-900">
        <h1 className="text-2xl font-semibold tracking-tight">Room Monitor</h1>
        <p className="mb-6 mt-1 text-sm text-neutral-500 dark:text-neutral-400">
          Sign in to view your sensor data.
        </p>
        <LoginForm />
      </div>
    </main>
  );
}
