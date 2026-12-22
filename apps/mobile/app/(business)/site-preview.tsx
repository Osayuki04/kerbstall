import { Redirect } from "expo-router";
import { Loading } from "@/components/ui";
import { useBiz } from "@/lib/biz";

/** B19 Site preview: the public page exactly as clients see it, with booking and messages turned off. */
export default function SitePreview() {
  const { business } = useBiz();
  if (!business?.slug) return <Loading />;
  return <Redirect href={{ pathname: "/(customer)/business/[slug]", params: { slug: business.slug, preview: "1" } }} />;
}
