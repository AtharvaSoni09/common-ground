# Common Ground

Live site: [common-ground-weld.vercel.app](https://common-ground-weld.vercel.app/)  
Source: [GitHub repository](https://github.com/AtharvaSoni09/common-ground)

## Implemented

- Recent House final passage records, member votes, bill summaries, and full text links come from Congress.gov. The key stays on the server.
- The CRS summary is shortened to three sentences. If Congress.gov has no CRS summary, the page shows a clearly labeled note based on the official bill title and latest action.
- Vote comparison stays hidden until a visitor votes on that bill. The representative's name opens a record view limited to bills that visitor has voted on.
- Democratic and Republican Yes/No percentages use only members who voted Yes or No as the denominator. Present and not voting counts are shown separately.
- City/state/ZIP starts district lookup; a street address is requested if needed for an exact match and is not stored.
- Anonymous website votes are stored in that browser only.
- `sitemap.xml` and `robots.txt` are published at the site root.

## Still to build

- Senate roll calls and official upcoming floor schedules.
- Supabase ballot persistence and aggregate counts.
- Email notifications and a more frequent vote-day refresh cadence.

Sources: [Congress.gov API documentation](https://api.congress.gov/), [bill summaries and text documentation](https://github.com/LibraryOfCongress/api.congress.gov/blob/main/Documentation/BillEndpoint.md), [Census Geocoder documentation](https://geocoding.geo.census.gov/geocoder/Geocoding_Services_API.html).
