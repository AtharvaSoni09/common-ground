# Common Ground

The live site is at [common-ground-weld.vercel.app](https://common-ground-weld.vercel.app), with source in [GitHub](https://github.com/AtharvaSoni09/common-ground).

## Implemented

- `/api/house-votes` reads House roll calls and member votes from Congress.gov. It fetches detail records to identify final-passage questions and excludes procedural votes such as adjournment, tabling, recommit, and cloture. Results are cached at Vercel for 30 minutes.
- `/api/district` maps a street address to a congressional district with the Census Geocoder, then resolves the current House member through Congress.gov. The UI asks for city/state/ZIP first and asks for a street address if a precise district match is needed. Address data is not stored.
- No account is required. A user's website vote is saved in that browser's local storage.
- House comparison uses the matched member's recorded vote when Congress.gov provides it.

## Still to build

- Senate vote adapter and official upcoming floor schedules.
- Supabase ballot persistence and aggregate counts. The project schema exists, but website votes are not written to Supabase yet.
- Email notifications and a more frequent vote-day refresh cadence.

The Congress.gov API key is kept as an encrypted Vercel environment variable, never sent to the browser. Congress.gov House vote details are documented at [api.congress.gov](https://api.congress.gov/); district lookup uses the [Census Geocoder](https://geocoding.geo.census.gov/geocoder/Geocoding_Services_API.html).
