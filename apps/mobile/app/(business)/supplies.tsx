import { useState } from "react";
import { TabTitle } from "@/components/biz";
import { Supplies } from "@/components/Supplies";
import { Header, Screen } from "@/components/ui";

/** B33 Supplies, reached from a low-stock notification. The same list sits under Stock. */
export default function SuppliesScreen() {
  const [adding, setAdding] = useState(false);
  return (
    <Screen>
      <Header />
      <TabTitle title="Supplies" onAdd={() => setAdding(true)} addLabel="Add a supply" />
      <Supplies adding={adding} onAdded={() => setAdding(false)} />
    </Screen>
  );
}
