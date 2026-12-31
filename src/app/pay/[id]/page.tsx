import type { Metadata } from "next";
import { PayClient } from "@/components/pay/pay-client";
import { TillSyncRuntime } from "@/components/till/till-sync-runtime";

export const metadata: Metadata = {
  title: "USSD-QR payment",
};

export default async function PayPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return (
    <>
      <TillSyncRuntime />
      <PayClient intentId={id} />
    </>
  );
}
