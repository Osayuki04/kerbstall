/**
 * Universities Kerbstall businesses trade around. Explore filters by distance from the campus, so a business
 * shows up under every campus it is near without storing a campus on it.
 */
export type Campus = { key: string; city: string; name: string; lat: number; lng: number; radiusKm: number };

export const CAMPUSES: Campus[] = [
  { key: "birmingham", city: "Birmingham", name: "University of Birmingham", lat: 52.4508, lng: -1.9305, radiusKm: 7 },
  { key: "manchester", city: "Manchester", name: "University of Manchester", lat: 53.4668, lng: -2.2339, radiusKm: 6 },
  { key: "leeds", city: "Leeds", name: "University of Leeds", lat: 53.8067, lng: -1.555, radiusKm: 6 },
  { key: "london", city: "London", name: "London universities", lat: 51.515, lng: -0.09, radiusKm: 10 },
  { key: "nottingham", city: "Nottingham", name: "University of Nottingham", lat: 52.9387, lng: -1.1965, radiusKm: 6 },
  { key: "bristol", city: "Bristol", name: "University of Bristol", lat: 51.4584, lng: -2.603, radiusKm: 6 },
  { key: "warwick", city: "Coventry", name: "University of Warwick", lat: 52.3793, lng: -1.5615, radiusKm: 6 },
];

export const campusByKey = (key?: string) => CAMPUSES.find((c) => c.key === key);
