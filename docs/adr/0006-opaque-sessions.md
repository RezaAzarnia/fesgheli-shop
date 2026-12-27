# 0006: Opaque sessions, no JWT or refresh tokens
Accepted for Phase 2, 2026-12-26.

**Decision.** A random token in an HttpOnly cookie, its hash in PostgreSQL, checked on every request.
**Why.** Sign-out, suspension and role changes must work at once. JWTs stay valid until they expire, or need a revocation list, which is this design with more parts. One token also removes refresh-token rotation.
**Cost.** One indexed lookup per signed-in request.
**Reconsider** for a mobile app or outside API clients.
