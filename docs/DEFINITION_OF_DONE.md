# Definition of done

A successful build is not "done". A module is done when all of these are true and the evidence is linked.

1. **Design**: its lifecycle sheet is written ([ENGINEERING_STANDARDS.md](ENGINEERING_STANDARDS.md), section 2); costly choices have an ADR.
2. **States**: valid and invalid transitions are listed and tested.
3. **Security**: the [checklist](SECURITY_ENGINEERING_CHECKLIST.md) is complete.
4. **Failure**: dependency down, timeout and stop half-way are handled and tested.
5. **Concurrency**: parallel and repeated requests are tested on real PostgreSQL and a Redis-compatible server; CI repeats it on Redis.
6. **Tests**: happy, negative, boundary, permission, duplicate, failure and regression cases have run. Skipped tests are named. A mock alone proves nothing about a database, Redis or a provider.
7. **Operations**: events are logged and can be found by request id; cleanup and retention exist.
8. **Documents**: API contract, schema and the [compliance matrix](ENGINEERING_COMPLIANCE_MATRIX.md) are updated.
9. **Evidence**: commands and real results are in the phase report.

| Status | Meaning |
|---|---|
| Planned | Designed or listed. No code |
| Implemented | Code exists |
| Tested | Automatic tests passed on the development PC |
| Verified | Also passed in an independent environment: CI, staging or the real provider |

A status is never raised without its evidence. Nothing is **Verified** while CI has not run.
