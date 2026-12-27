# Old map server

A small proxy to the Neshan map service, from before the backend existed. **It is not the backend**: that is `apps/api`.

The shop does not call this server. In development `front/vite.config.ts` does the same work and reads `NESHAN_SERVICE_API_KEY` from `back/.env.local`.
The folder goes when the map module of the API works, in Phase 4 (D-21 in [the roadmap](../docs/DEVELOPMENT_ROADMAP.md)).
