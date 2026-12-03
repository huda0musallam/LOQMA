# types/

TypeScript types shared across the frontend that do not belong to a single feature or module
(for example global declaration files).

Types of API data are inferred from the Zod schema next to the API function
(`z.infer<typeof schema>`), not written here by hand, so they stay in sync with validation.
