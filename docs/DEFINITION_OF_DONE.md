# Definition of done

A successful build is not "done". A module is done when all of these are true and the evidence is linked.

1. **Design**: its lifecycle sheet is written ([ENGINEERING_STANDARDS.md](ENGINEERING_STANDARDS.md), section 2); costly choices have an ADR.
2. **States**: valid and invalid transitions are listed and tested.
3. **Security**: the [checklist](SECURITY_ENGINEERING_CHECKLIST.md) is complete.
4. **Failure**: dependency down, timeout and stop half-way are handled and tested.
5. **Concurrency**: parallel and repeated requests are tested on real PostgreSQL and a Redis-compatible server; CI repeats it on Redis.
6. **Tests**: happy, negative, boundary, permission, duplicate, failure and regression cases have run. None is skipped in CI, and the suite passed several times in a row. A mock alone proves nothing about a database, Redis or a provider.
7. **Operations**: events are logged and can be found by request id, also for refused requests; no personal value or secret is in the logs, shown by a test; cleanup and retention exist.
8. **Documents**: API contract, schema and the [compliance matrix](ENGINEERING_COMPLIANCE_MATRIX.md) are updated.
9. **Evidence**: commands and real results are in the phase report, with the commit they belong to. The CI logs were read.
10. **Review**: someone who did not write it reviewed it; findings are fixed or accepted by the owner. It reaches `master` through a pull request.

Status words are defined once, in [ENGINEERING_COMPLIANCE_MATRIX.md](ENGINEERING_COMPLIANCE_MATRIX.md). A status is never raised without its evidence, and nothing is Independently Verified before CI has run it.
The rules that hold for every phase: [ENGINEERING_STANDARDS.md](ENGINEERING_STANDARDS.md), section 3.
