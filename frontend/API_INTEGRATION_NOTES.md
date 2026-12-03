# Frontend API integration notes

`CLAUDE.md` is authoritative for application architecture and business rules. The root `API_CONTRACT.md` is the backend review dated in the current working tree, marked as pending approval; it is not a complete endpoint contract. `docs/api.md` currently documents only health endpoints. No mock response is used after an API request fails.

## Confirmed corrections applied

- Sessions use the shared API client with `credentials: "include"`; tokens are never stored in browser storage.
- `POST /api/auth/logout` accepts `204 No Content`.
- Public registration roles are `RESTAURANT`, `BAKERY`, and `CHARITY`; `ADMIN` is response-only. Organization states include `PENDING`, `APPROVED`, `REJECTED`, and `SUSPENDED`.
- The authenticated user response stores the organization phone under `organization.phone`; an admin may have `organization: null`.
- Registration uses the revised 8–128 password limit, normalized Syrian phone forms, and nullable neighborhood/building details.
- Food categories are `PREPARED_MEALS`, `BREAD`, `PASTRIES`, `DESSERTS`, and `OTHER`.
- Reservation states are `RESERVED`, `PICKED_UP`, `COMPLETED`, `CANCELLED`, and `EXPIRED`. Only confirmed `receivedQuantity` on `COMPLETED` reservations contributes to collected-meal totals.
- UI actions keep restaurant handover separate from charity receipt confirmation. The charity receipt form appears only in `PICKED_UP` state.
- List requests use `pageSize=20` and do not exceed the documented maximum of 50.

## Provisional integration assumptions

These details are used by the isolated API services but need backend/team confirmation before a real integration is considered complete:

- Donation list/detail paths and baseline response fields follow the earlier proposed `/api/donations` contract. The review does not restate those endpoint schemas.
- Food response field names `unit`, `servings`, `ingredients`, `allergens`, `preparedAt`, and `storageConditions` are provisional because the review requires these concepts but does not specify their exact JSON names or nullability. `pickupStartAt` is treated as optional.
- Governorate codes and the 14-item label list follow the review's suggestion, which is not marked approved. District remains free text as requested by that review.
- The charity receipt action uses `PATCH /api/reservations/:id/receive` with `{ receivedQuantity }`. The review specifies this action and body but does not specify the path or response timestamps.
- Profile updates use the earlier proposed `PATCH /api/profile` shape. The review leaves re-approval policy open; the UI keeps approval status read-only and warns that changing organization name may restart review.
- Volunteer submission uses the earlier proposed `POST /api/volunteers` because the feature was explicitly requested for this frontend task. The backend review says the endpoint is outside its approved scope, so real submission depends on team-lead/backend approval.
- Public donation browsing and its visibility rules still need the decision identified in the review. Current pages assume public listing/detail reads; reservations remain approved-charity-only.
- Food quantity filtering is applied to the current server page because the reviewed query contract does not define a quantity-filter parameter.

## Backend readiness and mock mode

The Express router currently mounts only `/api/health`; auth, donation, reservation, charity dashboard, profile, and volunteer endpoints are not implemented in this repository. Mock mode is the default and displays a persistent Arabic demo-data notice. Set `NEXT_PUBLIC_API_MODE=api` to use the shared API client. Selecting API mode never silently falls back to mocks.

Mock users, reservations, and changes live only in module memory; refreshing the browser resets the mock session and state. Mock mode is for UI integration review, not session-security verification. Real cookie restoration requires the backend endpoints and matching cookie/CORS configuration.
