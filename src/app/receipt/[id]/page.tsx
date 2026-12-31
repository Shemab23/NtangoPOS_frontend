import type { Metadata } from "next";
import { ReceiptClient } from "@/components/receipt/receipt-client";

export const metadata: Metadata = {
  title: "Receipt",
};

export default async function ReceiptPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <ReceiptClient saleId={id} />;
}
