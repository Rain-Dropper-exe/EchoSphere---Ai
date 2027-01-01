// Shared error response contract used by both the server and the React client.
// Defining this once in @echosphere/shared guarantees every API error uses the exact
// same { error: { code, message } } shape everywhere in the app.

// Zod is a TypeScript-first schema validation library. We define a schema once
// and get both runtime validation (checking real JSON) and a static TS type.
import { z } from 'zod';

// z.object(...) describes an object shape whose fields are validated at runtime.
export const ErrorResponseSchema = z.object({
  error: z.object({
    // Short machine-readable identifier such as "NOT_FOUND" or "INTERNAL_ERROR".
    code: z.string(),
    // Human-readable explanation suitable for logs or UI error banners.
    message: z.string(),
  }),
});

// z.infer<typeof Schema> derives a TypeScript type directly from the Zod schema
// so our runtime validator and compile-time types can never drift apart.
export type ErrorResponse = z.infer<typeof ErrorResponseSchema>;
