import type { Metadata } from "next";
import { LoginForm } from "@/components/portal/LoginForm";
import { BrandMark } from "@/components/site/BrandMark";

export const metadata: Metadata = { title: "Staff sign in", robots: { index: false, follow: false } };

export default async function StaffLogin({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams;
  return (
    <div className="portal grid place-items-center px-4 py-10">
      <div className="glass w-full max-w-md p-8">
        <div className="mb-3 flex items-center gap-3">
          <BrandMark className="size-10 shrink-0 drop-shadow-sm" />
          <h1 className="text-3xl text-p-primary">Staff sign in</h1>
        </div>
        <p className="mb-6 mt-1 text-sm text-p-muted">One sign-in for everyone. You will see the tools for your role.</p>
        <LoginForm next={next ?? "/staff/dashboard"} demo={process.env.NODE_ENV !== "production"} />
      </div>
    </div>
  );
}
