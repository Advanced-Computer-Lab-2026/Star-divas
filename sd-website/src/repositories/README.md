# Database access

- **Belongs here:** Mongoose queries such as findById, findByEmail, findMany, create, update, and delete.
- **Keep out:** HTTP responses, React logic, or full business workflows.
- **Layer interactions:** Called by services; uses models and lib connection helpers. Concentrate raw Mongoose database access here.
- **Example filenames (not implemented):** `user.repository.ts`, `course.repository.ts`.

