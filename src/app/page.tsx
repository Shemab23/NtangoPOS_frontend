import type { Metadata } from "next";
import { HomePage } from "@/components/home/home-page";

export const metadata: Metadata = {
  title: "NtangoPOS — Keep selling even when the internet drops",
  description:
    "A fast, offline-first POS for Rwandan shops. Ring up cash and USSD QR sales on any Android tablet or phone, track stock across branches, and print clean receipts.",
  alternates: { canonical: "/" },
};

export default function Page() {
  return <HomePage />;
}
