import { router } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { useEffect } from "react";
import { errorText } from "@/components/biz";
import { useSitePreview } from "@/components/SiteDesign";
import { Button, ErrorView, Header, Loading, Screen } from "@/components/ui";

/** B19 Site preview: opens the draft on the real site through a private 30-minute link, then comes back. */
export default function SitePreview() {
  const preview = useSitePreview();
  const open = () => preview.mutate(undefined, { onSuccess: async (p) => { if (p.url) await WebBrowser.openBrowserAsync(p.url); router.back(); } });
  useEffect(open, []); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <Screen>
      <Header title="Preview" />
      {preview.isError ? <><ErrorView message={errorText(preview.error)} retry={open} /><Button kind="secondary" title="Back" onPress={() => router.back()} /></> : <Loading label="Opening your preview" />}
    </Screen>
  );
}
