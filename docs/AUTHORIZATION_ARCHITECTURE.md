# Authorization

Built in Phase 2. Code: `apps/api/src/access`. The matrix itself: [PERMISSION_MATRIX.md](PERMISSION_MATRIX.md), generated from the code.

## 1. Deny by default

Each route carries exactly one rule: `@Public()`, `@MaybeCustomer()`, `@CustomerOnly()`, `@AnyStaff()` or `@Staff('permission')`.
At start the API lists its own routes. One without a rule, a staff rule outside `/admin`, or a customer rule inside it stops the start.

The guard checks in this order: allowed origin → session → account status → CSRF token → permission → recent proof of identity. A failure ends the request.

## 2. Model

- **Permissions** are fixed in the code. A new one needs code that checks it, so staff cannot invent any.
- **Roles** are eight, in the database. One person has one role. The owner decides what each role may do.
- **Read each time**: role and permissions come from PostgreSQL on every request. No cache, so no stale right.
- **Owner**: has everything by definition and has no list that could become wrong. `staff.manage` and `roles.manage` can never be given to another role; even a row planted in the database has no effect.
- **Unknown code** in the database: gives nothing, and disappears when the role is next saved.
- **Sensitive permissions** need a proof of identity from the last 10 minutes (the password, or the code where the second factor is on), for reading too, because an export is a read. Only the lists of staff and roles, and the texts of the shop, which every visitor reads anyway, are exempt (`plainRead`).

| Proposed in the request | Decision | Why |
|---|---|---|
| Owner | `owner` | |
| Administrator | `manager` | Runs the shop day to day, without staff, settings, costs or refund approval |
| Product Manager | `catalog` | |
| Inventory Manager, Order Manager | Prices apart, one role `warehouse`; cancelling is with support | The same people pack and count in a shop of this size |
| Customer Support | `support` | |
| Finance Manager | `finance` | |
| Content, Marketing Manager | One role `content` | Same work here. Splitting later needs one row, no code |
| Read-only Auditor | `auditor` | Sees, never changes, no full phone numbers |
| Customer | Not a role | A separate system |

## 3. Ownership

A customer's own things are found by `id` **and** `customer_id` in the same query. Someone else's id and a made-up id give the same 404.
Every new customer resource needs a test with two customers.

## 4. Separation of duties

| Danger | Rule | State |
|---|---|---|
| Giving yourself rights | Nobody changes their own account; only owners change roles | Tested |
| Removing the last owner | The acting owner is locked and checked inside the transaction | Tested with two at once |
| Refund to yourself | Request and approval are two permissions, and two people | Rule fixed, enforced in Phase 4 |
| Price, stock, refund, export | Own permissions; exports, refunds, staff, roles, settings and applying an Excel file also need a proof of identity from the last 10 minutes; a single change of price or stock does not (D-40) | Permissions exist; routes come with their modules |
| Silent change | Every staff change writes an audit row in its transaction | Tested |

## 5. Audit trail

`audit_logs`: what staff did. `security_events`: signs of attack, for customers and staff. Both can only be added to; a trigger refuses change and deletion even for the table owner.

| Wanted | Column |
|---|---|
| Event id, time | `id`, `created_at` |
| Actor, role at that time | `staff_id`, `actor_role` |
| Action, resource | `action`, `entity_type`, `entity_id` |
| Old and new value | `before`, `after` |
| Result, reason | `result` (`SUCCESS`, `DENIED`, `FAILED`), `reason` |
| Correlation, source | `request_id`, `ip`, `user_agent` |

| Event | Where |
|---|---|
| Staff sign-in, sign-out, one device ended, sign-out everywhere, identity confirmed or not | `staff.login`, `staff.logout`, `staff.logout_all`, `staff.reauth` |
| Password change, recovery codes renewed | `staff.password_change`, `staff.recovery_codes_renewed` |
| Invitation, setup, role change, suspension, access reset | `staff.invite`, `staff.setup_finished`, `staff.role_change`, `staff.suspend`, `staff.access_reset` |
| Permissions of a role | `role.permissions_change` |
| Customer blocked, unblocked | `customer.block`, `customer.unblock` |
| Refused by permission | `access.denied` |
| Failed or delayed sign-in, limits, SMS budget at half and full, new device, customer sign-out, reused token, recovery code, invitation link opened, opened elsewhere or failed, owner reset | `security_events` |

Never in it: passwords, codes, tokens, phone numbers, email addresses. A test searches for them.
**Limit:** a database superuser can switch the trigger off. A daily copy on another machine closes that gap: Phase 7.
