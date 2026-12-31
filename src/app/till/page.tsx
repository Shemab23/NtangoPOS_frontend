import type { Metadata } from "next";
import { TillScreen } from "@/components/till/till-screen";
import { TillSyncRuntime } from "@/components/till/till-sync-runtime";

export const metadata: Metadata = {
  title: "Till",
  description:
    "Ring up cash and USSD-QR sales. Keeps selling when the internet drops.",
  robots: { index: false, follow: false },
};

/** The till lives at /till (the public marketing home owns "/"). */
export default function TillPage() {
  return (
    <>
      <TillSyncRuntime />
      <TillScreen />
    </>
  );
}
