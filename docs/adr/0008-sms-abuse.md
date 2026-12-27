# 0008: SMS budget: count what is not confirmed, ask for a puzzle, no outside CAPTCHA
Accepted as the design for D-24, 2026-12-26. The risk that remains needs the owner's own decision before real SMS.

**Context.** Limits per number and per address do not stop an attacker with many of both. A hard daily limit alone turns a cost problem into a lock-out of new customers.

**Decision.**
1. Messages whose code comes back were wanted. Only **unconfirmed** ones count as possible abuse, with a budget of an eighth of the day per hour. The day then ends for new customers only after eight full budgets.
2. Under pressure the browser must solve a SHA-256 puzzle before a message is sent. Normally nobody sees it.
3. Browsers that signed in before have a reserve, limits of their own, and no puzzle.
4. At the hardest step an address with fifteen unconfirmed messages waits, so the rest of the budget goes to others. Many customers share one address, so one IPv4 address alone cannot bring the shop to that step (with a daily limit above 1,200). A number keeps three codes a day for addresses that have not asked yet.
5. Everything is checked and counted in one Redis script.

| Alternative | Why not |
|---|---|
| Google reCAPTCHA, hCaptcha, Turnstile | Sends visitors' data abroad; not dependable from Iran |
| Picture CAPTCHA of our own | Programs read them better than people; bad for accessibility |
| Puzzle that needs much memory (scrypt, Argon2) | Stronger against special hardware, but needs an extra library in the browser. Can replace the hash later: the puzzle has its own endpoint fields |
| Lower limits per address | Many customers of a mobile operator share one address |

**Limit.** The puzzle raises the price; it does not prove a person. An attacker with a strong computer and about ten addresses can use up each hour's budget, and just after the seventh hour the day's. New customers then cannot sign in for about 17 hours, and it can be repeated every day. During the attack, customers behind a shared address with fifteen open messages wait too. Known browsers keep working, and the loss of money is capped at `SMS_DAILY_LIMIT`. The warning is a security event and a log line; until monitoring exists (Phase 7) somebody has to look.
