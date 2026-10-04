# Business logic

- **Belongs here:** Business rules, workflows, authorization decisions, calculations, and coordination across repositories.
- **Keep out:** React rendering, HTTP responses, or direct Mongoose queries.
- **Layer interactions:** Called by Route Handlers; calls repositories and appropriate infrastructure helpers.
- **Example filenames (not implemented):** `user.service.ts`, `auth.service.ts`.

