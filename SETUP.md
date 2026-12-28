# Common Ground

The app now has a Vercel serverless proxy for recent House roll call records and a Census-backed district lookup endpoint. Congress.gov keys remain server-side. The browser receives official vote data from `/api/house-votes`; district lookup is `/api/district`.

## Current scope

- Live feed: recent House final passage roll calls from the Congress.gov API. The filter excludes adjournment, tabling, recommit, and cloture questions. Vote records carry a Congress.gov source link when available.
- Location: city/state/ZIP starts the flow. If the location cannot identify one district precisely, the form asks for a street address and submits it to the Census Geocoder; the address is not stored.
- Website votes remain in local storage on the device. Supabase tables are ready, but public ballot write/aggregation and representative-vote comparisons are not wired yet.
- Senate votes, upcoming schedules, notifications, and scheduled refresh/ingest still need their own verified adapters.

## Environment

Vercel project `common-ground` has `CONGRESS_API_KEY`, `SUPABASE_URL`, and `SUPABASE_PUBLISHABLE_KEY` encrypted for development, preview, and production. Never expose the Congress.gov key in HTML or browser code.

## Sources

- [Congress.gov API](https://api.congress.gov/): bill, member, and House vote APIs.
- [Census Geocoder API](https://geocoding.geo.census.gov/geocoder/Geocoding_Services_API.html): address and congressional geography lookup.
- Database schema: `supabase/migrations/20261228013412_initial_civic_vote_schema.sql`.
