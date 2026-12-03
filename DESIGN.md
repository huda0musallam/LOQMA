# LOQMA Design System

> مرجع الواجهة المعتمد: Modern Levantine Editorial Design. النصوص المرئية بالعربية، والكود والملفات بالإنجليزية. يحافظ التنفيذ على بنية Next.js App Router الحالية.

## Product and visual direction

LOQMA coordinates food donations from restaurants and bakeries to eligible charities. The visual identity should feel warm, editorial, contemporary, and rooted in the Levant through restrained architectural, olive, grain, and bread references. Use generous space, real food imagery where available, and watercolor or gouache artwork supplied with the project. Never use pity-based imagery, expose beneficiaries without consent, describe food as plate leftovers, invent partners or achievements, or claim LOQMA inspects or certifies food safety.

## Technology and architecture

- Frontend: Next.js App Router, React, TypeScript, Tailwind CSS v4, CSS Modules for existing editorial pages, and shared CSS tokens.
- Backend: separate Express API; browser requests go through `frontend/src/lib/api/client.ts`.
- Keep Server Components by default. Add `"use client"` only for browser APIs, state, or event handlers.
- Do not use Vite, React Router, Next.js route handlers as API replacements, or another app architecture.
- Keep database and business rules in the backend. Do not invent endpoints or represent unavailable data as real.
- Check the installed package and its local Next.js docs before using framework APIs or adding dependencies.

## Brand palette and tokens

Use this six-color palette as the source of truth. Do not use pure white, pure black, gradients, glass effects, heavy shadows, or unrelated page-specific colors. Functional tints may be derived from these colors when needed for accessible status states.

| Token    | Hex       | Use                                 |
| -------- | --------- | ----------------------------------- |
| Ivory    | `#F8F8ED` | Main public background              |
| Olive    | `#B8BB61` | Natural accents and illustration    |
| Ochre    | `#AF712D` | Restrained brand emphasis           |
| Gold     | `#EBA92E` | Highlights and impact accents       |
| Charcoal | `#31302C` | Text, outlines, and primary actions |
| Sand     | `#F3CCA2` | Secondary warm surfaces             |

Define colors centrally in `frontend/src/styles/tokens.css` and map semantic roles through Tailwind v4 `@theme inline` in `global.css`. Keep compatibility aliases there only where needed by existing CSS Modules. Verify text contrast against the actual surface; do not use gold, sand, or olive as small text unless AA contrast is met.

## Typography

- IBM Plex Sans Arabic for body text, controls, and forms when a local licensed font file is available; otherwise use a system Arabic fallback. Never invent font asset paths.
- OmnesArabic is for large headings only and only when a licensed local font exists.
- Do not apply letter spacing to Arabic text.
- Use one `h1` per page, semantic heading order, natural Arabic line height, and tabular numerals for metrics.
- Use an LTR isolation span for IDs, phone numbers, and email addresses where required.

## Layout and responsive behavior

- Public content max width: 1200px. Dashboard content max width: 1440px.
- Gutters: 16px mobile, 24px tablet, 40px desktop.
- Public section spacing: 80–96px desktop and 48–64px mobile. Dashboard spacing: 24–32px.
- Breakpoints: 640px, 768px, 1024px, and 1280px; build mobile first.
- Control radius: 8px. Card and dialog radius: 12px. Use thin borders and no decorative heavy shadows.
- Use logical CSS properties for RTL. Keep Arabic text uncut and avoid horizontal page overflow.
- Touch targets are at least 44px. Images keep their aspect ratio and use appropriate `object-fit`.

## Routing and layouts

The root layout sets `<html lang="ar" dir="rtl">`. Route groups provide layout boundaries without changing public URLs:

| Route                                        | Page                      | Layout               | Owner |
| -------------------------------------------- | ------------------------- | -------------------- | ----- |
| `/`                                          | Home                      | Public               | FE1   |
| `/about`                                     | About                     | Public               | FE1   |
| `/impact`                                    | Impact                    | Public               | FE1   |
| `/food`, `/food/[id]`                        | Food browsing and details | Public               | FE2   |
| `/join`, `/volunteer`, `/login`, `/register` | Join and authentication   | Their agreed layouts | FE2   |
| `/restaurant`                                | Restaurant dashboard      | Restaurant           | FE1   |
| `/restaurant/donations`                      | Donations list            | Restaurant           | FE1   |
| `/restaurant/donations/new`                  | Add donation              | Restaurant           | FE1   |
| `/restaurant/donations/[id]`                 | Donation details          | Restaurant           | FE1   |
| `/restaurant/donations/[id]/edit`            | Edit donation             | Restaurant           | FE1   |
| `/charity/*`, `/profile`                     | Charity and profile pages | Dashboard            | FE2   |

The shared Public layout owns one Navbar, main content landmark, and one Footer. Restaurant pages must not gain a duplicate public header or footer. Do not add a second router or place layout navigation inside individual pages.

## Navbar and Footer

- Navbar is full width, sticky, opaque ivory, with a thin border and a centered 1200px inner container. Height is 72px desktop and 64px mobile.
- On desktop show one logo, centered links for الرئيسية، الطعام المتاح، أثرنا، من نحن, plus available sign-in and join actions.
- On mobile use one accessible menu button, close it on navigation and Escape, and expose `aria-expanded` and `aria-controls`.
- Mark the current route with `aria-current="page"`; keep visible keyboard focus.
- Use the supplied LOQMA logo asset in the Navbar and Footer where appropriate.
- Footer is shared only by Public layout; include brand summary, implemented page links, safety responsibility note, and copyright. Do not invent contact details.

## Public pages

### Home

Use an editorial hero with text on the right, supplied or project-native illustration on the left, a clear donation CTA, and food browsing CTA. Follow it with a concise platform introduction, the three steps (عرض، حجز، استلام), an impact summary using the reusable impact component, up to three real featured restaurants or food listings only if supported by API data, FAQ, volunteer CTA, and the shared Footer. Hide data-driven sections or show an honest unavailable/empty state when their API data is missing. Never use mock metrics as real results.

### About

Explain the story, problem, mission, vision, values, and food-safety responsibilities without fabricated history, partners, or achievements. Do not show the removed buttons «تعرّف على لقمة»، «الانضمام»، or «كيف نحتسب الأثر؟», and do not add replacement buttons merely to fill space.

### Impact

This is an immersive editorial scene, not a dashboard. Its content has exactly three visible elements: a large confirmed-meal count (or an honest unavailable state), one panoramic landscape with one symbolic architecture layer, and one Arabic sentence. Do not add cards, charts, headings, descriptions, CTAs, or lists inside the page content.

Use a configurable `IMPACT_LEVELS` constant in one module:

| Confirmed meals today | Scene                |
| --------------------: | -------------------- |
|                     0 | Empty landscape      |
|                  1–49 | House                |
|                50–249 | Residential building |
|              250–2499 | Village              |
|                 2500+ | City                 |

These are symbolic scale cues, not claims about actual people, buildings, villages, or cities served. Use only confirmed received quantity and the backend's day boundary. Never convert weight or pieces to meals without a documented method. Missing data is not zero.

The API contract currently exposes only health endpoints; it does not provide impact totals. Until an approved endpoint exists, the component must show unavailable data, not a fabricated number or zero scene. Do not add an endpoint in the frontend.

`DailyImpactAnimation` is reusable on Home and Impact. It accepts an explicit meal value or loading/error/unavailable state; supports responsive layouts, missing assets, and reduced motion; and runs its entrance and count-up once on intersection. With reduced motion or no observer support, show the final state immediately. No continuous loops, particles, bounce, or camera effects.

### Impact asset inventory

Original files are preserved in the root `images/` directory. Derived delivery assets may be copied/converted into `frontend/public/assets/` without deleting the sources. Current supplied artwork maps as follows:

| Target                  | Supplied source                       |
| ----------------------- | ------------------------------------- |
| `impact/landscape.webp` | Watercolor landscape JPEG             |
| `impact/house.webp`     | Traditional house JPEG                |
| `impact/building.webp`  | Apartment building JPEG               |
| `impact/village.webp`   | Transparent low-rise architecture PNG |
| `impact/city.webp`      | Transparent townscape PNG             |
| `logo.png`              | LOQMA wordmark PNG                    |

No lit architecture variants were supplied (`house-lit.webp`, `building-lit.webp`, `village-lit.webp`, `city-lit.webp`). Do not invent these assets; use an in-place CSS crossfade/tint derived from the existing image and document the missing source variants. Keep each source's intrinsic ratio and transparency.

## Restaurant pages

Keep dashboards calm, operational, and readable. Provide page heading, honest API state, quick navigation, listing status and actions only when supported. Donation list, add, details, and edit screens must align to the actual backend contract and centralized API client. Do not present a nonfunctional form or invented endpoint as working. Preserve entered values on supported edits, show loading/empty/error/success states, and explain unavailable API functionality plainly.

Current backend contract contains no auth or donation routes. Restaurant screens may present structured unavailable states and navigation, but must not fake listings, accept information that is silently discarded, or imply that a submission succeeded.

## Images and assets

- Use supplied files; do not add stock or generated replacement imagery without approval.
- Preserve original assets. Use `next/image` for raster page images and provide meaningful Arabic alt text, intrinsic dimensions, responsive `sizes`, and lazy loading below the fold.
- Treat decorative scene layers as decorative (`alt=""`). Preserve transparent PNG alpha.
- Check local paths and dimensions. Never leave broken image sources.

## Accessibility, states, and motion

- Arabic RTL throughout; semantic landmarks and headings, visible focus, keyboard operation, and adequate contrast.
- Provide honest loading, empty, error, success, and unavailable states. Missing data is never rendered as zero.
- Respect `prefers-reduced-motion`. Prefer CSS transitions for local feedback and IntersectionObserver/Web Animations for a one-time reveal. Do not add a motion dependency when CSS or the platform suffices.
- Animate opacity and transform only; never hide content when JS or animation support is missing.
- Keep motion short and interruptible. No scroll hijacking, autoplay carousels, or decorative continuous movement.

## FE1 / FE2 / Backend ownership

FE1 owns Public layout, Navbar, Footer, Home, About, Impact, restaurant routes, global styles, and design tokens. FE2 owns authentication, food browsing/details, charity, reservations, join, volunteer, profile, and its shared components. Backend owns API contracts and business logic.

Do not change FE2 or backend-owned files as part of FE1 work. Inspect shared-file effects before changing them, keep edits narrow, and coordinate when a shared API or component contract must change. Preserve existing routes, security, and behavior.

## Definition of done

- Public content remains Arabic-first, RTL, responsive, and keyboard accessible.
- No invented API, production metric, partner, safety certification, or success state.
- Impact thresholds are centralized; confirmed receipt is distinct from listing/reservation/handover.
- Supplied image paths, dimensions, transparency, and missing assets are accounted for.
- Run the actual package scripts relevant to the changes and report exact outcomes. Inspect `git status` and the diff; do not commit or push unless the user has explicitly requested it.
