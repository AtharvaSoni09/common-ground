# Common Ground — build and launch notes

The `index.html` file is a clickable interface prototype. It demonstrates the vote, comparison, location, and notification flows. **The displayed bills, dates, outcomes, and representative are sample content only**; no votes are sent to Congress, and no live records are loaded. Browser votes stay in local storage on that device.

## Suggested first production stack

- **GitHub**: source control and deployment trigger.
- **Next.js on Vercel**: website, server routes, and scheduled refresh endpoints.
- **Supabase (Postgres)**: canonical bill/vote cache, anonymous ballot counts, and opt-in email addresses. Keep Congress.gov credentials on the server.
- **Resend** (or another email provider): notifications after a user supplies an email. Voting itself should not require signup.

Start with House floor bills and final roll calls; add Senate once its official feed is integrated and verified. Congress.gov's API includes bill metadata, actions, summaries, and a beta House roll-call endpoint. The House Clerk publishes roll-call records too. Senate roll-call records use a separate official Senate source. Treat these as separate ingestion adapters because bill metadata and final chamber votes are different records.

## APIs and district lookup

1. Request a free Congress.gov API key at [api.congress.gov](https://api.congress.gov/). Store it as the Vercel environment variable `CONGRESS_API_KEY`; never put it in browser code or GitHub. Use the v3 bill list/detail/actions/summaries endpoints to discover bills and enrich their descriptions. Read the current limits and endpoint coverage in the [official API documentation](https://api.congress.gov/).
2. Pull House final roll calls from the [House Clerk roll-call records](https://clerk.house.gov/Votes). Reconcile each vote to a bill using the official record and store the source URL, chamber, date, question, result, and each member's vote. Include only final passage votes in the initial product; reject quorum, adjournment, motion, and other procedural questions by an explicit question-type allowlist.
3. Add Senate final passage from the [Senate roll-call records](https://www.senate.gov/legislative/votes.htm). Parse and retain the source record. Verify that automated server requests can retrieve the current official data before relying on it; don't assume Congress.gov's links imply that every Senate vote is mirrored as a convenient JSON endpoint.
4. For district matching, ask for a street address plus city/state and ZIP, then send it from a server route to the [Census Geocoder](https://geocoding.geo.census.gov/geocoder/Geocoding_Services_API.html) with congressional-district geography enabled. A city or ZIP alone can span districts. Return the district and representative to the browser, then discard the submitted address. Offer manual district selection if the geocoder can't resolve a result.

## Data refresh and vote timing

There is no dependable final-vote ETA in bill metadata. Use the chamber's published floor schedule as a tentative source and label it “expected”; update it when the schedule changes. Poll the schedule and vote feeds every few minutes on vote days, and less often overnight. A Vercel Cron route can call a protected `/api/refresh` endpoint. Keep each job idempotent: upsert by chamber + Congress + roll-call number, log source timestamps, and never turn an estimate into a completed vote. When a final vote arrives, move that bill to the top of the queue and trigger opted-in notifications.

A basic flow:

```text
Cron -> /api/refresh -> official APIs -> normalize -> Supabase
Browser -> /api/bills -> queue + source timestamps
Browser -> /api/ballots -> anonymous vote insert
Browser -> /api/district -> Census lookup -> district/rep response
Final vote detected -> comparison view + email notification
```

Suggested tables: `bills` (official identity, title, short neutral summary, chamber, status, schedule estimate, source URL); `roll_calls` (bill ID, chamber, date, final question, result, totals, source URL); `member_votes` (roll call ID, bioguide ID, vote); `district_members` (district, member ID, effective dates); `ballots` (bill ID, anonymous browser/session token, choice, created time); and `subscriptions` (email, district, bill IDs, verification state). Use a unique constraint to prevent repeat ballots from one browser token. Be clear that anonymous voting is not a verified poll and can be manipulated; don't present percentages as representative of the public.

## Hosting steps

1. Create a GitHub repository and commit this prototype. For the production build, convert it to a Next.js app and put server routes under `app/api/`.
2. Import the repository into Vercel. Add `CONGRESS_API_KEY`, `SUPABASE_URL`, `SUPABASE_ANON_KEY`, and `SUPABASE_SERVICE_ROLE_KEY` in Vercel project settings. The service role key belongs only in server functions.
3. Create a Supabase project, apply the schema and row-level security policies, and connect the app. Permit public reads only for published bill data. Accept ballots through a server route with input validation and rate limiting rather than exposing a service key.
4. Add a Vercel Cron schedule for the protected refresh route, deploy, and verify a few known roll calls against their official source pages before switching the UI from sample data to live data.
5. Add email notifications only after an explicit opt-in and email verification. For iPhone later, the Next.js API and data model can remain; build a native SwiftUI client against the same API.

## Product choices to settle during implementation

- Keep the first feed to final passage of bills and resolutions; make the allowed vote question types explicit for each chamber.
- Show the bill title, one short neutral summary, chamber, scheduled/actual time, and source link first. Put vote totals and the member-by-member record behind “See results.”
- Keep address lookup transient. Persist district preference only, and let the user change it.
- Clearly separate official member votes from anonymous user sentiment. A user's website vote is not submitted to Congress.
