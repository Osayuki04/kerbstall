/**
 * UK postcode to coordinates through postcodes.io (open data, no key), so a delivery address can be checked
 * against the cook's delivery radius. Only the postcode is sent. Returns null outside the UK or when it is unknown.
 */
export async function locatePostcode(postcode: string): Promise<{ lat: number; lng: number; postcode: string } | null> {
  const clean = postcode.trim().toUpperCase();
  if (!/^[A-Z]{1,2}\d[A-Z\d]?\s*\d[A-Z]{2}$/.test(clean)) return null;
  try {
    const res = await fetch(`https://api.postcodes.io/postcodes/${encodeURIComponent(clean)}`);
    if (!res.ok) return null;
    const body = (await res.json()) as { result?: { latitude: number; longitude: number; postcode: string } };
    return body.result ? { lat: body.result.latitude, lng: body.result.longitude, postcode: body.result.postcode } : null;
  } catch {
    return null;
  }
}
