import { Skeleton } from "@/components/ui";

export default function ExploreLoading() {
  return (
    <main className="wide" style={{ paddingTop: 88 }} role="status" aria-label="Loading">
      <div className="cards">
        {Array.from({ length: 8 }, (_, i) => (
          <div key={i} className="stack gap-8">
            <Skeleton h={180} />
            <Skeleton h={16} w="70%" />
            <Skeleton h={12} w="50%" />
          </div>
        ))}
      </div>
    </main>
  );
}
