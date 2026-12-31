import type { Metadata } from "next";
import { PayClient } from "@/components/pay/pay-client";

export const metadata: Metadata = {
  title: "USSD-QR payment",
};

export default async function PayPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <PayClient intentId={id} />;
}
