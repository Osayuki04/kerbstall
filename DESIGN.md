# Kerbstall design system

Black and white. The interface is ink on paper; colour comes only from people's photos, a business's own site colour,
and red when something has gone wrong. It should feel like a well-made printed menu or appointment card: precise,
quiet, confident. Product context lives in [PRODUCT.md](PRODUCT.md).

The tokens live in one package, `packages/design` (`@plug/design`):

- `src/index.ts` exports `colors`, `fontFamily`, `type`, `radius`, `space`, `size`, `motion`, `brandPalette` and
  friends, for the Expo app.
- `src/tokens.css` mirrors them as CSS variables, for the web app. `apps/web/src/app/globals.css` imports it and holds
  the shared classes; `apps/web/src/components/ui.tsx` and `apps/mobile/src/components/ui.tsx` hold the components.

Change a value in both files of the package, never in an app.

## Colour

| Token | Value | Use |
| --- | --- | --- |
| `bg` / `white` | `#FFFFFF` | Page |
| `surface` | `#F4F4F3` | Quiet fills: empty states, inputs at rest, skeletons |
| `surface2` | `#EAEAE8` | Pressed quiet fills, skeleton shimmer |
| `ink` | `#0B0B0B` | Text, primary buttons, the rule above figures |
| `ink2` | `#4F4F4D` | Secondary text |
| `ink3` | `#6B6B69` | Captions, inactive tabs (4.5:1 on white) |
| `line` | `#E4E4E2` | Hairlines between rows |
| `lineStrong` | `#CFCFCC` | Borders of controls |
| `inverse` / `inverse2` | `#0B0B0B` / `#1C1C1B` | The dashboard sidebar, the ticket bar |
| `danger` / `dangerTint` | `#B42318` / `#FCEDEB` | Errors only |
| `warning` / `warningTint` | `#7A4A00` / `#FBF2E1` | Things that need attention soon |

There is no brand green, no gradient and no tinted card. A business site may set its own colour from `brandPalette`
(Black, Forest, Clay, Ocean, Plum, Ochre); it is used on that site only.

## Type

Geist, in four weights (400, 500, 600, 700). Web loads it with `next/font`; mobile with `@expo-google-fonts/geist`;
generated images use the vendored `.woff` files in `apps/web/assets/fonts`.

| Step | Size / line | Use |
| --- | --- | --- |
| hero | 40 / 44, -1.4 tracking | Home greeting, business name on its page |
| display | 30 / 34 | Page titles |
| title | 22 / 28 | Section titles |
| heading | 17 / 22 | Card and row titles |
| body | 15 / 22 | Text |
| small | 13 / 18 | Meta lines |
| caption | 12 / 16 | Labels on figures and tickets |

Numbers that line up (times, prices, counts) use tabular numerals: `.num` on web, the `num` prop on `T` in mobile.

## Shape and depth

Radii: 6 small, 10 for buttons and inputs, 14 for cards and photos, pills for chips, badges and search. No shadows on
surfaces; structure comes from hairlines and from the ink rule. Only overlays (menus, sheets) carry `--shadow-overlay`.
Icons are Lucide at a 1.6 stroke, 22 px in the app; a focused tab icon goes to 2.1.

## Components

- **Button**: `primary` (ink fill, white text), `secondary` (white with a strong border), `quiet` (surface fill),
  `ghost`, `danger`. 50 px tall, 38 px small. Web: `.btn` plus `.btn-quiet`, `.btn-ghost`, `.btn-inverse`.
- **Ticket**: the black bar at the bottom of booking and checkout. A label and a total on the left, one white button
  on the right. It holds the price the customer is about to pay, so it is always visible. Web `Ticket`, mobile
  `Ticket` in `Screen`'s `footer`.
- **Figures**: a row of numbers under a black rule, divided by hairlines (`.figures` / `.stat` on web, `Stat` in
  mobile). Never a row of boxed cards.
- **List**: rows divided by hairlines, no box around them.
- **Chip**: a pill with a strong border; black with white text when on.
- **Badge**: small pills: `positive` (ink), `neutral` (surface), `outline`, `solid`, `warn`, `danger`.
- **Empty**: an icon in a hairline circle, a heading, one line and at most one action.
- **Photo card**: the photo leads, 4:5 on tiles, 14 px corners; the text sits underneath, or over a scrim when the
  photo is the whole card.

## Motion

150 ms for colour and press feedback, 250 ms for things that move, one ease curve (`--ease`). Buttons press down 1 px.
Everything respects reduced motion. iOS gives a light haptic on primary presses.

## Rules

1. One black thing per view is the action. If two things are black, one of them is wrong.
2. Photos carry the colour. Don't add colour around them.
3. Prices and times are set in tabular numerals and never wrap.
4. Use hairlines and spacing for grouping before reaching for a card.
5. Red means an error. Nothing else is red.

References that shaped the layouts (all on Mobbin, iOS and web): ClassPass home, Thumbtack provider profile, Zocdoc
booking flow, Bonsai and Fresha dashboards.
