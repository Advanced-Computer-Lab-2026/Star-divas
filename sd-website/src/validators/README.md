# Input validation

- **Belongs here:** Zod schemas for validating application input: request bodies, query parameters, route parameters, form data, and reusable domain validation schemas.
- **Keep out:** Database queries and business rules. Business rules belong in services, not Zod schemas.
- **Layer interactions:** Route Handlers should validate untrusted input with these schemas before passing it to services. Handle validation errors at the API boundary.
- **Example filenames (not implemented):** `user.validator.ts`, `auth.validator.ts`, `appointment.validator.ts`.

