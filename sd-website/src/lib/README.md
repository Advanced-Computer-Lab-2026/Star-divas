# Infrastructure

- **Belongs here:** Shared infrastructure, server integrations, configuration, and the future Mongoose connection helper.
- **Keep out:** Unrelated generic helpers or business workflows.
- **Layer interactions:** Repositories use database connection helpers; services may use server integrations. Keep server infrastructure out of client imports.
- **Example filenames (not implemented):** `db.ts`, `config.ts`.

