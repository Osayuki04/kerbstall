import type { Metadata } from "next";
import { Suspense } from "react";
import { SiteHeader } from "@/components/SiteHeader";
import { MyAccount } from "@/components/account/MyAccount";
import "../explore.css";

export const metadata: Metadata = { title: "Your bookings and orders", robots: { index: false } };

export default function MePage() {
  return (
    <>
      <SiteHeader />
      <Suspense>
        <MyAccount />
      </Suspense>
    </>
  );
}
