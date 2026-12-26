# Admin UI design system

Reference implementation: `prototypes/admin-dashboard/`. Contrast values below were computed, not estimated.

## 1. Principles

1. **Work first, numbers second.** The top of the dashboard is the order queue, from waiting for payment to in transit, with the age of the oldest order. It answers "what do I do now".
2. **Dense but calm.** 13 px body, 34 px controls, hairlines instead of shadows.
3. **Terracotta means action or selection.** It is not decoration.
4. **Status is colour plus dot plus word.** Never colour alone.

## 2. Tokens

| Token | Value | Use |
|---|---|---|
| `bg` / `surface` / `sunken` | `#FAF8F5` / `#FFFFFF` / `#F5F1EC` | Page, cards, inputs and table headers |
| `line` / `line-soft` | `#E8E1D9` / `#F0EBE4` | Borders, inner rules |
| `ink` / `ink-2` / `muted` | `#2E2521` / `#5D514A` / `#786B63` | Text levels |
| `brand` / `brand-deep` / `brand-tint` | `#9B513D` / `#7F3D2B` / `#FBF2EE` | Primary, hover, selected |
| `sage` / tint | `#2F6B50` / `#E9F2ED` | Good |
| `amber` / tint | `#85560A` / `#FBF1DC` | Attention, unsaved |
| `red` / tint | `#A92A20` / `#FBEBE9` | Error, late |

| Text pair | Contrast |
|---|---|
| ink on bg | 14.1 |
| muted on bg / on sunken | 4.9 / 4.6 |
| white on brand | 5.8 |
| brand-deep on brand-tint | 7.3 |
| sage, amber, red on their tints | 5.5, 5.6, 6.0 |

All meet the 4.5 minimum for normal text. `muted` has little margin: do not lighten it or place it on darker tints.

Type: Vazirmatn. 18/700 page title, 14/700 card title, 13/400 body, 12 secondary, 11 minimum. Figures: 22 for queue counts, 19 for KPIs.
Do not use `tabular-nums`: this Vazirmatn build spreads Persian digits apart. Align number columns by layout instead.

Spacing: 4, 8, 12, 14, 16, 20. Radius: 8 cards, 6 controls, 5 badges. Shadow: only on things that float.

## 3. Layout

- Right navigation 232 px, collapses to 58 px icons, becomes an overlay below 860 px. 22 entries in five groups plus the dashboard.
- Top bar 56 px: menu, global search (Ctrl+K), create, notifications, user.
- Content up to 1,360 px. Two columns collapse to one at 1,100 px.
- Drawers open from the left (the end side in RTL) at 460 px.

## 4. Components

| Component | Rules |
|---|---|
| Table | Sticky header on long lists, server sort and pages, column menu, selection bar. On phones, low-priority columns hide |
| Tabs | For statuses, each with a count |
| Badge | wait, paid, work, ship, done, bad |
| Modal | Confirmation or one to three fields. Names the record and the effect; Escape cancels |
| Switch | On or off that applies to a draft, such as a homepage section. Never for a destructive action |
| Release tag | Marks a screen planned for release 1.1 or 2, only in the prototype |
| Global search | Finds orders, products and modules, including other words staff use, such as کوپن |
| Drawer | Focus moves in, is trapped, returns on close; Escape closes |
| Unsaved bar | Appears with the number of changes; changed cells turn amber |
| Form | Label above field, error under the field in words, Persian and Latin digits accepted |
| Toast | Confirms a finished action. Errors that need action stay on the page |
| States | Loading skeleton of the same shape; empty state says what to do first; error state gives a retry and a request id |

## 5. Charts

- One accent line for the current period, one grey dashed line for the previous. No second axis.
- Time runs left to right with Persian labels. Hover shows exact values, and a table view is one click away.
- Rankings are bars of one colour in a list. No pie charts, no gauges.

## 6. Accessibility

WCAG 2.2 AA is the target: full keyboard use, visible focus, `aria-sort`, `aria-current`, live regions, reduced motion. Automated axe checks plus a manual pass with a screen reader in Phase 7.
Dark mode for the admin is not planned for launch.
