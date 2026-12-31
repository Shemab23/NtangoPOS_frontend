import type { Metadata } from "next";
import { TillScreen } from "@/components/till/till-screen";

export const metadata: Metadata = {
  title: "Till",
  description: "Ring up cash and USSD-QR sales. Keeps selling when the internet drops.",
};

/** The till lives at /till (the public marketing home owns "/"). */
export default function TillPage() {
  return <TillScreen />;
}
