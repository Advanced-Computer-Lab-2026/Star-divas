# Route Handlers

- **Belongs here:** HTTP endpoints: receive requests, parse data, validate input, call services, and return HTTP responses.
- **Keep out:** Raw Mongoose queries or full business workflows.
- **Layer interactions:** Calls validators and services; maps service results/errors to HTTP responses.
- **Example filenames (not implemented):** `users/route.ts`.

