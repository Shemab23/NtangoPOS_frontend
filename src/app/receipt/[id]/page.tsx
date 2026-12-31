import type { Metadata } from "next";
import { ReceiptClient } from "@/components/receipt/receipt-client";
import { TillSyncRuntime } from "@/components/till/till-sync-runtime";

export const metadata: Metadata = {
  title: "Receipt",
};

export default async function ReceiptPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return (
    <>
      <TillSyncRuntime />
      <ReceiptClient saleId={id} />
    </>
  );
}
