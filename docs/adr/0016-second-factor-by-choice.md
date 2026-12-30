# 0016: The second factor of staff is a choice
Decided on 2026-12-30 by the owner (D-45). Changes the obligatory second factor of Phase 2.

**Context.** One or two people run this shop. An authenticator app at every sign-in keeps them from their own work, and a lost phone keeps them out. The panel can change prices and, later, orders and money.
**Decision.**
1. **E-mail and password open the panel.** The session is made in that step. The rules for the password (12 characters, no common ones), the delays after failures, the short sessions and the audit trail stay as they are.
2. **Sensitive work asks for the password again** if the last proof is older than ten minutes: staff, roles, settings, exports, refunds, applying an Excel file.
3. **Whoever wants a second factor turns it on** in "my account". It counts from its first right code. Where it is on, the account decides: sign-in and sensitive work ask for the code, and the password alone is refused. Turning it off needs a code in the same request.
4. **Enrolments made while it was obligatory are switched off once**, by the migration; their secrets and codes are deleted. Accounts, passwords, roles and history stay.
5. **A lost password** is replaced by a link that works once: a colleague gets it from an owner, the owner makes it with a command on the shop's own computer or server. There is no public page for the first account and none for "forgot password", because both would be a way in for strangers, and the shop sends no e-mail.

**Other ways.** Obligatory with a "remember this device" for a month: still a phone on the first day and after each loss. A code by SMS or e-mail: neither is connected, and the SMS budget is an open risk (D-24).
**Cost.** Accepted by the owner: whoever learns the password is in ([THREAT_MODEL.md](../THREAT_MODEL.md), T-10). Before the panel stands on the internet, turning it on for the owner's account is recommended.
