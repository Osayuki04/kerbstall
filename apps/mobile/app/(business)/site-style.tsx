import { SiteDesign, useSite } from "@/components/SiteDesign";
import { Async, Header, Screen } from "@/components/ui";

/** The site's look: template, ready-made starters, font, colours, corners and buttons. */
export default function SiteStyle() {
  const site = useSite();
  return (
    <Screen>
      <Header title="Style" />
      <Async q={site}>{(s) => <SiteDesign site={s} />}</Async>
    </Screen>
  );
}
