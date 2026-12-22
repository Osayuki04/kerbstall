import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { View } from "react-native";
import { Heart } from "lucide-react-native";
import { BusinessRow } from "@/components/cards";
import { Async, Empty, Header, ListSkeleton, Screen, Segmented } from "@/components/ui";
import { api, unwrap } from "@/lib/api";
import { useSession } from "@/stores/session";

/** C23 Saved and following: places you hearted, and businesses whose drops and news you follow. */
export default function Saved() {
  const me = useSession((s) => s.me);
  const [tab, setTab] = useState<"saved" | "following">("saved");
  const q = useQuery({
    queryKey: ["saved"],
    queryFn: () => unwrap(api.GET("/v1/me/saved", { params: { query: me?.homeLat != null ? { lat: me.homeLat, lng: me.homeLng } : {} } })),
  });
  return (
    <Screen refreshing={q.isRefetching} onRefresh={() => q.refetch()}>
      <Header title="Saved and following" />
      <Segmented options={[{ key: "saved", label: "Saved" }, { key: "following", label: "Following" }]} value={tab} onChange={setTab} />
      <Async q={q} skeleton={<ListSkeleton rows={4} />}>
        {(d) => {
          const list = d[tab] ?? [];
          if (!list.length)
            return (
              <Empty
                icon={Heart}
                title={tab === "saved" ? "Nothing saved yet" : "Not following anyone yet"}
                body={tab === "saved" ? "Tap the heart on a business to keep it here." : "Follow a cook or baker to hear about their next drop."}
              />
            );
          return <View style={{ gap: 10 }}>{list.map((b) => <BusinessRow key={b.id} b={b} />)}</View>;
        }}
      </Async>
    </Screen>
  );
}
