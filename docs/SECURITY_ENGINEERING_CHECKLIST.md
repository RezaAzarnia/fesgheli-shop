# Security engineering checklist

Copied into each module's pull request. "No" needs a reason and a name. Test cases per topic: [TESTING_AND_ACCEPTANCE_PLAN.md](TESTING_AND_ACCEPTANCE_PLAN.md).

**Access**
- [ ] Every route declares who may call it; ownership is part of the query
- [ ] Tested with: nobody, another customer, staff without the permission, an expired and a revoked session
- [ ] The new tables grant the runtime role only what the code uses

**Input**
- [ ] DTO with allow-listed fields and limits on length, count and range; unknown fields refused
- [ ] No price, discount, status, owner or role accepted from the client
- [ ] No raw SQL built from text; sort and filter names come from a list
- [ ] Files checked by content, size and count; Excel formulas are not executed or exported

**State and money**
- [ ] Forbidden transitions tested; repeated and parallel requests tested on real PostgreSQL
- [ ] Money rules also exist as constraints

**Output**
- [ ] No secret, personal value, SQL or stack in answers or logs, shown by a test
- [ ] Personal answers are `no-store`; text from users is shown as text

- [ ] Refused requests of the new route have a request id and one log line
- [ ] New kinds of secrets and personal values are known to `common/redact.ts`, with a test

**Outside**
- [ ] Fixed hosts, timeout, no redirects; unknown result handled
- [ ] Test adapter refused in production

**Record**
- [ ] Sensitive actions write an audit row in the same transaction
- [ ] A rate limit suits the route, and its behaviour without Redis is chosen
- [ ] `npm audit`, secret scan and lint are clean; new dependencies justified
