import type { Metadata } from "next";
import { AppShell } from "@/components/app/app-shell";
import { OwnerClient } from "@/components/owner/owner-client";

export const metadata: Metadata = {
  title: "Owner desk",
  robots: { index: false, follow: false },
};

export default async function OwnerPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const rawTab = Array.isArray(params.tab) ? params.tab[0] : params.tab;
  return (
    <AppShell>
      <OwnerClient key={rawTab ?? "branches"} initialTab={rawTab ?? null} />
    </AppShell>
  );
}
