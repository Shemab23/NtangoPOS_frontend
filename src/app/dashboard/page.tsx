import type { Metadata } from "next";
import { AppShell } from "@/components/app/app-shell";
import {
  DashboardClient,
  type DeniedReason,
} from "@/components/dashboard/dashboard-client";

export const metadata: Metadata = {
  title: "Dashboard",
  robots: { index: false, follow: false },
};

function first(value: string | string[] | undefined): string {
  return Array.isArray(value) ? (value[0] ?? "") : (value ?? "");
}

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const denied: DeniedReason =
    first(params.denied) === "owner" ? "owner" : null;
  return (
    <AppShell>
      <DashboardClient denied={denied} />
    </AppShell>
  );
}
