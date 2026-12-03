# لقمة \| DESIGN.md

> Shared frontend design specification --- v1.0 هذا الملف مرجع ملزم لكلا مطوري الواجهة. جميع النصوص الظاهرة للمستخدم بالعربية الفصحى البسيطة، بينما أسماء الملفات والكود بالإنجليزية.

## 1. Product & art direction

لقمة منصة تربط المطاعم التي لديها فائض غذائي صالح للاستهلاك بالجمعيات المؤهلة لاستلامه. الهوية تجمع الموثوقية المؤسسية والدفء الإنساني: Warm Editorial Design. استخدم التكوينات التحريرية الواسعة والعناوين الجريئة والرسوم العضوية، مع واجهات تشغيلية هادئة ومنظمة. لا تستخدم صوراً تستدر الشفقة أو تكشف هوية المستفيدين دون إذن. لا تصف الطعام بأنه بقايا أطباق. العبارة المقترحة: «لكل لقمة فرصة أخرى»؛ ليست شعاراً معتمداً نهائياً.

## 2. Technology and non-negotiable rules

- React + Vite + TypeScript, React Router, Tailwind CSS, shadcn/ui, Lucide React, Motion.
- Arabic only, RTL, Light Mode only. Set `<html lang="ar" dir="rtl">` and `color-scheme: light`.
- Every page has its own route; no single-page imitation using anchors for distinct pages.
- One BrowserRouter and one AuthProvider. Layouts own navigation; pages must never render Navbar, Footer, Sidebar or DashboardHeader.
- Reuse shared components and tokens; no per-page themes, inline arbitrary colors, gradients, glassmorphism, heavy shadows or excessive pill shapes.
- API access through services; do not hardcode production metrics or expose secrets. Mock data must be clearly labeled and replaceable.

## 3. Design tokens

The five brand colors are taken directly from the supplied palette. Additional functional colors are proposed for accessibility and semantic states.

Token Hex Use

---

slate #3D4B58 Main text, primary buttons, headings
olive #8EA05D Illustrations, decorative blocks
sun #FED566 Highlights, hope, impact
cream #F7EFDB Main background
teal #518E9B Secondary illustration accents
surface #FFFCF5 Cards, forms, dashboard panels
muted #59636B Secondary text
border #D8D1BF Decorative separators
control-border #858779 Input outlines
olive-dark #4B6034 Accessible green text
teal-dark #315F69 Accessible links/info
danger #A13D35 Error text
warning #78540E Warning text

```css
:root {
  color-scheme: light;
  --brand-slate: #3d4b58;
  --brand-olive: #8ea05d;
  --brand-sun: #fed566;
  --brand-cream: #f7efdb;
  --brand-teal: #518e9b;
  --background: #f7efdb;
  --foreground: #3d4b58;
  --card: #fffcf5;
  --muted-foreground: #59636b;
  --border: #d8d1bf;
  --input: #858779;
  --primary: #3d4b58;
  --primary-foreground: #fffcf5;
  --secondary: #fed566;
  --secondary-foreground: #3d4b58;
  --ring: #315f69;
  --destructive: #a13d35;
  --radius: 10px;
  --font-arabic: 'IBM Plex Sans Arabic', sans-serif;
  --header-height: 72px;
}
html {
  scroll-padding-top: calc(var(--header-height) + 16px);
}
body {
  margin: 0;
  font-family: var(--font-arabic);
  background: var(--background);
  color: var(--foreground);
}
@media (max-width: 767px) {
  :root {
    --header-height: 64px;
  }
}
```

Map these tokens to the installed Tailwind/shadcn version in the shared stylesheet. Cream dominates public pages; use slate for actions and text, olive for natural imagery, yellow for emphasis and teal sparingly. Suggested visual balance: 60% cream/surface, 20% slate, 10% olive, 5% yellow, 5% teal (not a rigid quota). Do not use white text on olive, yellow or teal without verified contrast. Target WCAG AA: 4.5:1 normal text, 3:1 large text and meaningful control boundaries. Use slate text on yellow and cream; dark variants for green/teal text.

## 4. Typography

IBM Plex Sans Arabic throughout; load weights 400, 500, 600, 700 once, preferably self-hosted if assets are available. No letter spacing on Arabic text. Use natural Arabic line heights and avoid forced justification.

Style Desktop Mobile Weight Line height

---

Hero H1 64px 38px 700 1.25
Page H1 48px 32px 700 1.35
H2 36px 26px 700 1.4
H3 24px 20px 600 1.45
Body 16px 16px 400 1.8
Lead 20px 18px 400 1.7
Label 14px 14px 500 1.6
Caption 13px 13px 400 1.6
Impact metric 64px 42px 700 1.2

Use one H1 per page, semantic heading hierarchy, tabular numerals for metrics. Format dates/numbers consistently using Arabic locale; keep IDs, phone numbers and emails in isolated LTR spans where needed.

## 5. Layout, spacing and responsive design

- 4px base spacing: 4, 8, 12, 16, 24, 32, 48, 64, 80, 96px.
- Content max width 1200px; dashboard content may reach 1440px. Horizontal gutters 16px mobile, 24px tablet, 40px desktop.
- Public section vertical spacing 80--96px desktop, 48--64px mobile. Dashboard sections 24--32px.
- Radius: controls 8px, cards 12px, dialogs 12px. Thin 1px borders, no decorative shadows. Circular avatars and compact status badges are exceptions.
- Breakpoints: base \<640px; sm 640px; md 768px; lg 1024px; xl 1280px. Mobile first.
- Food grid: 1 column base, 2 from sm, 3 from lg. Hero: stacked mobile (text first), two columns from lg (text right, illustration left). No fixed content heights that clip Arabic text.
- Use logical CSS properties (`margin-inline`, `padding-inline`, `inset-inline-start`, `text-align: start`). Sidebar on right. Mirror directional arrows, not universal icons.
- No horizontal page overflow. Wide data tables use mobile cards or a labeled local scroll region. Touch targets at least 44px. Images responsive with aspect ratio and object-fit.

## 6. Layout architecture and routing

```text
App / BrowserRouter / AuthProvider
├── PublicLayout: Navbar + main/Outlet + Footer
├── AuthLayout: brand link + main/Outlet
└── ProtectedRoute / DashboardLayout: Sidebar + DashboardHeader + main/Outlet
    ├── RoleGuard(restaurant)
    └── RoleGuard(charity)
```

PublicLayout is never nested around DashboardLayout or AuthLayout. ProtectedRoute and RoleGuard render Outlet when allowed. A shared profile route sits under authenticated DashboardLayout. Auth state has loading/guest/authenticated states; wait for session restoration before redirecting. Server must enforce roles and verification independently.

### Navbar

Full viewport width, cream opaque background, 1px bottom border, inner max-width container. Sticky `top-0 z-50`, height 72px desktop/64px mobile. Place directly inside PublicLayout above main; no overflow/transform ancestor that breaks sticky. Do not render separate desktop and mobile Navbar instances: one component with responsive contents. Logo right, links center, auth/action left. Links: الرئيسية، الطعام المتاح، أثرنا، من نحن. Guest CTA «انضم إلينا» and «تسجيل الدخول»; authenticated users see «لوحة التحكم». Mobile hamburger opens accessible RTL menu; closes on navigation, Escape and selection. Active links via NavLink. Route changes scroll to top except intentional restoration. Footer only in PublicLayout. Dashboard header is sticky within its intended scroll container, sidebar becomes drawer below lg. Never show public Navbar inside dashboard.

### Route registry

Route Arabic page Layout Owner

---

/ الرئيسية Public FE1
/about من نحن Public FE1
/impact أثرنا Public FE1
/food الطعام المتاح Public FE2
/food/:id تفاصيل التبرع Public FE2
/join انضم إلينا Public FE2
/volunteer تطوع معنا Public FE2
/login تسجيل الدخول Auth FE2
/register إنشاء حساب Auth FE2
/restaurant/dashboard لوحة المطعم Dashboard FE1
/restaurant/donations تبرعاتي Dashboard FE1
/restaurant/donations/new إضافة تبرع Dashboard FE1
/restaurant/donations/:id تفاصيل التبرع Dashboard FE1
/restaurant/donations/:id/edit تعديل التبرع Dashboard FE1
/charity/dashboard لوحة الجمعية Dashboard FE2
/charity/reservations حجوزاتي Dashboard FE2
/charity/reservations/:id تفاصيل الحجز Dashboard FE2
/profile الملف الشخصي Dashboard FE2
\* الصفحة غير موجودة standalone FE1

## 7. Shared components

- Button: primary slate/cream, hover darker slate; secondary outlined slate; accent yellow/slate; destructive outlined or solid danger with accessible text. Heights 44/48/52px; clear focus ring, loading and disabled states. No icon-only action without accessible label.
- Card: surface, 1px border, 12px radius, 16--24px padding. Avoid nested card clutter.
- FoodCard: real food photo 4:3, title, restaurant, category, quantity + unit, area, pickup deadline, status and «عرض التفاصيل». Same component on Home and /food. No precise private pickup address in public listing. Fallback illustration if image missing.
- RestaurantCard: logo/name, confirmed donated meals, area; no fake rankings. Count only confirmed handovers.
- Input/Select/Textarea: visible label above, required marker, helper/error text below, 44px minimum height. Do not rely on placeholder. Validate on client and server.
- StatusBadge: text plus optional icon, never color alone. Available «متاح» olive-dark on pale green; Reserved «محجوز» teal-dark on pale teal; Collected «تم الاستلام» olive-dark on pale green; Cancelled «ملغى» danger on pale red; Expired «انتهت المهلة» muted on neutral. Pending verification «قيد التحقق» warning on pale yellow. Map actual backend enums in one file.
- Dialog: centered desktop, accessible mobile sizing; focus trap, Escape, restore focus. Confirm cancellation and handover; do not confirm destructive actions silently.
- LoadingState: skeleton matching layout, reduced-motion friendly. EmptyState: concise explanation and relevant CTA. ErrorState: Arabic error and retry. Toast: feedback after confirmed server response; never sole source of critical errors.
- Accordion: FAQ with keyboard controls and aria-expanded. Icon system: Lucide, 20--24px, consistent stroke.

## 8. Public pages

### Home

1.  Hero: text right, large editorial illustration left. Suggested headline «لكل لقمة فرصة أخرى». CTA «تبرع بالطعام» routes to restaurant registration or donation form according to auth; secondary «استعرض الطعام» routes to /food.
2.  Impact summary: actual confirmed meals, active restaurants and charities; link /impact.
3.  How it works: تبرع، احجز، استلم. Three clear steps.
4.  Top contributing restaurants: up to 3, ranked by confirmed meal count in a stated period. Do not incentivize producing excess food.
5.  Available food preview: up to 3 FoodCards, «عرض جميع التبرعات» to /food.
6.  FAQ: eligibility, safety, pickup and cancellation.
7.  Volunteer CTA: «كن جزءاً من الأثر» to /volunteer.
8.  Shared Footer. \### About Story, problem, mission, values, safety principles, team and join CTA. Editorial typography, restrained illustration, no fabricated partner logos or claims. \### Food / Food details Search, filters by category/area/quantity, responsive card grid. Details include preparation/storage information, allergens if known, pickup window, quantity/unit and status. Unknown allergens must not be labeled allergen-free. Only verified eligible charity can reserve; guests prompted to login with safe return path. Handle expired/unavailable/409 conflicts and refresh data. No booking success before API confirms. \### Join / Volunteer Join page: restaurant, charity and volunteer choices. Volunteer form is an interest request only, not a logistics account. Ask minimal contact information and availability; provide consent and submission feedback. Do not promise transport services not implemented. \### Auth Simple centered form on cream, no duplicate public navigation. Role selection on register, Arabic labels/errors, password visibility toggle, pending verification state, preserve session on refresh. No public role switching after authentication unless backend explicitly supports it.

## 9. Impact page --- signature experience

Visual reference: spring picnic editorial illustration; broad landscape, tiny human figures, organic silhouettes, hand-painted gouache/paper texture, olive grass, warm yellow sunlight, muted teal sky and cream negative space. Inspired by the reference mood, not a literal copy. No stock corporate vector people, 3D renders or pity-based imagery.

Layout: large title and period label, animated confirmed-meal counter, panoramic scene, explanatory comparison, supporting metrics, trend chart, CTA. Scene is driven by confirmed meal counts for the selected period (default today, clearly labeled). Illustrations may use layered SVG/PNG/WebP assets. Keep text outside raster images. Suggested thresholds (illustrative, adjustable):

---

               Confirmed meals Scene                        Copy

---

                             0 Quiet empty garden table     كل لقمة تبدأ بخطوة

                          1--9 Small family table           كمية تكفي لتقديم وجبات لعدد من الأشخاص

                        10--49 Several shared tables        ما يكفي لتقديم {count} وجبة

                       50--299 Community garden gathering   ما يكفي لتقديم {count} وجبة في لقاء مجتمعي

                          300+ Wide community landscape     ما يكفي لتقديم وجبة لـ{count} شخصاً

---

These are illustrative comparisons, not proof of distribution or unique beneficiaries. Only use person equivalence for actual single-serving meals; never convert kilograms or bread pieces to meals without a documented method. Never claim a camp was fed without verified distribution records. Show collected meals, kilograms and partner counts separately. Missing data is not zero. Demo numbers must be labeled «بيانات تجريبية».

Animation starts automatically once data and scene are ready on page entry, not on scroll. Suggested sequence: background fade 300ms; counter 900ms; people/table layers stagger 60--100ms; caption fade. Total about 1.5--2s; play once per entry, no endless looping. If data changes, update scene/counter smoothly without replaying the entire page. Reduced motion shows final scene and final count immediately. Keep mobile crop safe or use a dedicated mobile composition. Use static scene fallback if assets/time unavailable. No animation should block interaction or hide meaningful data.

## 10. Dashboard design

Same font and palette, calmer surface-heavy design. Right sidebar \~248px desktop, mobile drawer; header contains page title/account controls. Use functional cards and tables, not editorial hero art. Clear page heading, primary action, summary metrics, main content. Restaurant: add/edit donation, list, details, handover confirmation. Charity: dashboard, browse via /food, reservations, cancellation and receipt confirmation. Profile shared. Forms include food name/type, quantity and unit, preparation/storage details, pickup window, allergens/unknown state, location and optional photo according to API contract. State transitions and permissions are server-authoritative. Count impact only after confirmed collection. No admin or full volunteer dashboard in current MVP.

## 11. Motion, imagery and copy

- Other pages: subtle opacity/translate 8--12px entrance, 150--250ms interaction, 250--400ms page content entrance. Avoid animating entire layouts or sticky header; no scroll hijacking, parallax or continuous decoration.
- Honor `prefers-reduced-motion` for CSS and Motion; no flashing. Keep keyboard focus visible during transitions.
- Real food photos for listings; consistent crop, accurate depiction, optimized WebP where possible. Hero and impact use bespoke editorial illustrations. Decorative images alt=""; meaningful images Arabic alt text. Lazy-load below-fold images; reserve image dimensions to avoid layout shift.
- Voice: simple humane Modern Standard Arabic. Examples: «أضف تبرعاً»، «احجز التبرع»، «تأكيد الاستلام»، «لم يتم العثور على تبرعات متاحة»، «تعذر تحميل البيانات. حاول مجدداً». Avoid English UI labels, exaggerated promises and stigmatizing terms.

## 12. Ownership and implementation

```text
src/
  app/             # App, router (FE1 owns router)
  layouts/         # PublicLayout FE1; Auth/DashboardLayout FE2
  components/ui/   # agreed shared primitives
  components/shared/ # FoodCard, StatusBadge, states (FE2)
  components/public/ # Navbar, Footer (FE1)
  components/dashboard/ # Sidebar, Header (FE2)
  features/home/ about/ impact/ restaurant/ # FE1
  features/auth/ food/ charity/ join/ volunteer/ profile/ # FE2
  services/        # shared API client, domain services
  types/           # agreed backend contracts
  context/         # AuthContext (FE2)
  assets/          # illustrations, images, fonts
  styles/          # globals.css and tokens (FE1)
```

One setup commit to develop before branching. FE1: feature/frontend-public-restaurant; FE2: feature/frontend-auth-charity. Agree on types, API contract, auth strategy, component props and routes before branching. Router owner creates placeholders for both sets of pages and replaces them with agreed exports during integration. FE2 delivers FoodCard and DashboardLayout early; FE1 consumes them, never duplicates. One commit per coherent task, PR to develop, test before main. Coordinate any shared-file changes with owner. Prioritize end-to-end donation/reservation/collection before secondary pages and elaborate animation.

## 13. Acceptance checklist

- [ ] Every route is independent and deep links refresh after deployment (configure SPA fallback to index.html, excluding API paths).
- [ ] Exactly one public Navbar on public pages, none on dashboard/auth; one dashboard header on dashboard pages.
- [ ] Sticky header remains visible while scrolling; mobile menu closes on navigation; no overlap or clipped content.
- [ ] Arabic RTL everywhere, including dialogs, dropdowns, charts and validation messages.
- [ ] Test 360, 390, 768, 1024 and 1440px; no horizontal page overflow; keyboard navigation and visible focus.
- [ ] Shared tokens and font applied; no dark mode, no decorative shadows; contrast verified on actual rendered components.
- [ ] Loading, empty, error, expired, pending verification and unauthorized states tested.
- [ ] Login survives refresh; correct role redirects; backend enforces permissions and prevents double booking.
- [ ] Donation appears in listing; reservation and handover update server state; impact changes only after confirmed collection.
- [ ] Impact auto-animation and reduced-motion fallback work; all figures clearly distinguish demo vs real data.
- [ ] No broken links, console errors, duplicated components or untranslated UI; npm run build succeeds.

## 14. Open decisions

Logo artwork, final slogan, actual illustration assets, backend endpoints/enums, verification workflow, precise metric definitions and deployment host are not yet confirmed. The supplementary tokens, responsive sizes, scene thresholds and timings in this document are proposed implementation defaults, not validated business or safety rules. Confirm them together; do not invent backend functionality or food-safety guarantees.
