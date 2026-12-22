# Laag product plan

## First release

A responsive, private-by-default group trip workspace with email accounts, invitation links, role permissions, itinerary, shared expenses and repayment tracking, checklists, reservations, group polls, private file storage, and trip comments. PHP is the default currency; each trip can select another currency.

## Next milestones

1. Photo album and trip memories timeline with image limits and private storage.
2. Activity feed and notifications when the crew changes a plan.
3. Calendar export (ICS) and map directions for itinerary items.
4. Expense settlement suggestions and exportable budget summaries.
5. Invite revocation, member transfer, trip archive, and data export controls.
6. Automated end-to-end tests for sign-in, invites, role boundaries, expense splits, file access, and realtime updates.

## Security requirements

- Keep trips private and enforce membership/role checks in Row Level Security.
- Never expose secret/service-role keys in browser code.
- Store hashed invitation tokens only; keep links single-use and expiring.
- Keep files in private Storage and use short-lived signed URLs.
- Verify viewers cannot write and non-members cannot read trip records or files.
