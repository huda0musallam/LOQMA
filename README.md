# LOQMA

**LOQMA** is an Arabic-first food donation coordination platform designed to connect restaurants and bakeries with charitable organizations. Donors can publish surplus food, charities can reserve available quantities and arrange pickup, and the platform records completed donations.

> LOQMA coordinates food donations and pickup. It does not independently inspect food or certify food safety.

## Project Status

**Status:** Initial development / MVP  
**Initial target market:** Syria  
**Primary interface language:** Arabic (RTL)

This repository is being developed using an existing full-stack starter. Features, setup commands, and implementation details should be updated as they are verified in the repository.

## Problem

Restaurants and bakeries may have surplus food that is still suitable for donation, while charitable organizations need a practical way to discover and collect available donations. LOQMA aims to make this process more organized by connecting donors and charities through food listings, quantity reservations, pickup coordination, and receipt records.

## Goals

- Help restaurants and bakeries publish surplus food.
- Help charities discover available donations.
- Support partial reservations of a listing's available quantity.
- Coordinate pickup deadlines and handover.
- Record the quantity actually received.
- Provide administrators with organization review and moderation tools.
- Offer a clear, accessible Arabic RTL experience.

## Users and Organization Types

| User / Organization | Main capabilities                                                                  |
| ------------------- | ---------------------------------------------------------------------------------- |
| Restaurant          | Creates food listings, manages quantities, and confirms handover.                  |
| Bakery              | Publishes surplus food using the donor workflow.                                   |
| Charity             | Browses listings, reserves quantities, collects food, and confirms receipt.        |
| Admin               | Reviews organization submissions, monitors platform activity, and handles reports. |

The MVP does not include individual donors, hotels, wedding halls, catering companies, payments, driver tracking, AI recommendations, or in-app chat unless the product scope is explicitly revised.

## Core Features

### Donor features

- Account registration and sign-in.
- Organization information submission.
- Food listing creation and management.
- Real food photo upload.
- Food category, quantity, servings, and pickup deadline.
- Ingredients and known allergen information.
- Preparation and storage details when known.
- Reservation and remaining-quantity visibility.
- Handover confirmation.

### Charity features

- Account registration and sign-in.
- Organization information submission.
- Browse and search available food listings.
- Filter by location and available quantity.
- View food, donor, pickup, ingredient, and allergen details.
- Reserve a specific quantity.
- View active and previous reservations.
- Confirm the actual quantity received.

### Admin features

- Review organization submissions.
- Approve or reject submissions and record decisions.
- Monitor food listings and reservations.
- Review reports and complaints.
- Record moderation actions.

## Reservation Flow

The selected MVP reservation approach is **immediate quantity hold**.

1. A charity requests a specific quantity.
2. The system validates availability and holds that quantity immediately.
3. The restaurant confirms handover when the food is collected.
4. The charity confirms the actual quantity received.
5. A permitted cancellation before handover releases the held quantity.
6. A reservation that passes its pickup deadline without handover expires according to the implemented expiry policy.

Partial reservations are supported. More than one charity may reserve portions of the same listing while quantity remains available. The backend must use a transaction and concurrency-safe logic to prevent over-reservation.

Reserved quantity, handed-over quantity, and actually received quantity must remain distinct. Only confirmed received quantities count toward impact metrics.

## Food Information and Responsibility

Donors should provide accurate information about:

- Food category and quantity.
- Preparation time, when known.
- Pickup deadline.
- Storage conditions, when known.
- Ingredients and known allergens.
- A real photo of the food.

Unknown information must not be invented. The donor is responsible for the accuracy of submitted food information. The charity is responsible for checking the donation at pickup according to its procedures. LOQMA does not independently inspect or certify food safety.

## Technology Stack

The approved project stack is:

| Layer                    | Technology                            |
| ------------------------ | ------------------------------------- |
| Frontend                 | Next.js App Router, React, TypeScript |
| Backend                  | Node.js, Express 5, TypeScript        |
| Database                 | Neon PostgreSQL                       |
| ORM                      | Prisma                                |
| Validation               | Zod                                   |
| Testing                  | Vitest                                |
| Code quality             | ESLint, Prettier                      |
| Planned frontend hosting | Vercel                                |
| Planned API hosting      | Render                                |

The actual repository structure and installed package versions are authoritative. Do not assume a script or command exists until it has been checked in the relevant `package.json`.

## Key Technical Decisions

### Authentication

The selected MVP approach is a server-managed session using an `HttpOnly` cookie. The raw session token must not be stored in the database; store a secure hash and support session expiration and revocation. Credentialed CORS, cookie configuration, and CSRF protection must be implemented deliberately.

### Food image storage

The selected MVP approach is to store image bytes in PostgreSQL, using a dedicated image record or equivalent structure. Accept JPEG, PNG, and WebP only, with a maximum upload size of 2 MB. Verify file content rather than trusting the filename or client MIME type. Do not use API-server local disk as persistent storage.

### Location

The MVP initially targets Syria. Address entry should support governorate, city/district, neighborhood, street or nearest landmark, and optional building details. Postal code and map coordinates are not required.

## Localization and UI

- Arabic is the default interface language.
- The application must support RTL layout throughout.
- Use `lang="ar"` and `dir="rtl"`.
- Keep technical identifiers and API paths in English.
- Build responsive layouts for mobile, tablet, and desktop.
- Provide clear loading, empty, error, and success states.

## Repository Guidance

Before changing the code:

1. Read `CLAUDE.md`.
2. Inspect the existing repository structure and Git status.
3. Check actual package scripts and dependency versions.
4. Inspect existing frontend, backend, Prisma, and test setup.
5. Prepare a plan for significant changes.
6. Modify the existing project in place.

Do not create a second application, duplicate the starter, change the approved stack, deploy, or create paid resources without explicit approval.

## Getting Started

This project uses an existing starter, so exact commands depend on the repository's current structure and package scripts.

### 1. Prerequisites

Install the versions required by the repository:

- Node.js (check `package.json` engines or project configuration).
- The package manager used by the repository (npm, pnpm, or yarn).
- Access to a development PostgreSQL database, if database-backed features are being run.

### 2. Install dependencies

Open a terminal in the repository root and inspect the package manager and workspace configuration first. Then run the appropriate install command for the existing project.

Examples (use only the one matching the repository lockfile):

```bash
npm install
# or
pnpm install
# or
yarn install
```

These commands install the dependencies declared by the project. Do not run all three.

### 3. Configure environment variables

Create the required local `.env` files based on the existing `.env.example` files and application configuration. Do not commit real credentials.

Typical backend database variables may include:

```env
DATABASE_URL=
DIRECT_URL=
```

The exact variables depend on the installed Prisma version and repository configuration. Keep database credentials and private secrets on the backend only. Never expose them through `NEXT_PUBLIC_` variables.

### 4. Run the application

Check the root and app-level `package.json` files for the actual scripts. Use the documented development scripts for the frontend and backend. Do not assume ports or script names without checking the repository.

## Testing and Quality Checks

Use the scripts that actually exist in the repository. Depending on the current setup, checks may include:

- TypeScript type checking.
- ESLint.
- Prettier.
- Vitest unit and integration tests.
- Prisma schema validation and migration checks.
- Frontend and backend production builds.

Important cases to test:

- Authentication and session expiration/revocation.
- Role-based access and resource ownership.
- Invalid image format and images larger than 2 MB.
- Partial reservations and simultaneous reservation attempts.
- Cancellation and expiry behavior.
- Handover versus charity receipt confirmation.
- Actual received quantity and impact calculations.
- Arabic RTL layout and form validation.

Do not report a check as passing unless it has actually been run and verified.

## Documentation

Project documentation may include:

- `CLAUDE.md` — project-specific coding rules and instructions for Claude.
- `README.md` — project overview and developer setup.
- `SDLC.md` — development lifecycle and delivery process.
- `SRS.md` — approved software requirements.
- `SDD.md` or `SYSTEM-DESIGN.md` — system architecture and detailed design.
- `API-CONTRACT.md` — API routes, schemas, and response contracts.

Keep documentation consistent with the actual implementation. Do not create duplicate documents when an equivalent canonical document already exists.

## Contributing and Development Workflow

1. Understand the requirement and acceptance criteria.
2. Inspect the existing implementation.
3. Make focused changes in the existing project.
4. Add or update tests.
5. Run relevant checks.
6. Review the Git diff.
7. Update documentation when behavior or setup changes.

Never commit `.env` files, credentials, `node_modules`, build output, or caches. Do not push or deploy unless explicitly requested.

## License

No license has been selected for this project yet. Add a license only after the project owner decides how the code may be used and distributed.
