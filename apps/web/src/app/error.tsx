"use client";

import { ErrorState } from "@/components/ui";

export default function GlobalError({ reset }: { error: Error; reset: () => void }) {
  return (
    <main className="page on-bg">
      <div style={{ marginTop: 80 }}>
        <ErrorState message="This page did not load. Check your connection and try again." retry={reset} />
      </div>
    </main>
  );
}
