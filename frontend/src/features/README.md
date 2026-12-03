# features/

Feature-specific frontend code that is used by more than one route, one folder per feature
(for example `features/listings/`): API functions with their Zod schemas, components and hooks
for that feature.

Empty at the foundation stage. Page-only components stay next to their route in
`src/app/<route>/_components/`; code shared by every feature goes in `src/components/` or `src/lib/`.
