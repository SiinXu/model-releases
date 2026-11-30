<p align="center">
  <img src="docs/readme/banner.webp" alt="Model Release Calendar — live site hero" width="900">
</p>

# Model Release Calendar

<p align="center">
  <a href="https://models.incidental.site"><img src="https://img.shields.io/badge/live-models.incidental.site-171614?style=flat-square" alt="Live site"></a>
  <a href="#how-updates-work"><img src="https://img.shields.io/badge/updates-hourly_cron-171614?style=flat-square" alt="Hourly cron updates"></a>
  <a href="#languages"><img src="https://img.shields.io/badge/languages-10-171614?style=flat-square" alt="10 languages"></a>
</p>

An unofficial, hour-by-hour ledger of frontier model releases, developer conferences, and related events, maintained by **Incidental AI** (XU SIYIN).

**Live site:** [models.incidental.site](https://models.incidental.site)

## Screenshots

<p align="center">
  <img src="docs/readme/desktop.webp" alt="Desktop homepage in light theme, captured at 1440px" width="680">
  &nbsp;
  <img src="docs/readme/mobile.webp" alt="Mobile homepage in light theme, captured at 390px" width="200">
</p>

<p align="center">
  <img src="docs/readme/desktop-month.webp" alt="Month view on desktop" width="680">
  &nbsp;
  <img src="docs/readme/desktop-dark.webp" alt="Desktop homepage in dark theme" width="680">
</p>

## Features

- **Timeline and month views.** Filter by lab, entry type, and status. Dates use the America/New_York calendar day.
- **Entry types.** Model releases, conferences and events, benchmark rank changes, open-weight drops, deprecations, keynotes, papers, and pricing. Pricing ingest is wired to the sibling API price tracker; the type appears in the filter even when no price events are in the current snapshot.
- **Sourced rumors.** Unverified reports are labeled as such and are only listed when a public source URL exists. A dedicated [rumor tracker](https://models.incidental.site/en/rumors/) collects them in one place.
- **ICS subscriptions.** Full calendar at [`/calendar.ics?lang=`](https://models.incidental.site/calendar.ics?lang=en) (one calendar name and page links per language). Per-lab feeds at `/calendars/{lab}.ics`, with the alias `/calendar/{lab}.ics`. The on-page picker can open a `webcal:` link or copy the URL.
- **RSS and JSON.** [`/feed.xml`](https://models.incidental.site/feed.xml) plus per-lab feeds at `/feeds/{lab}.xml` (alias `/feed/{lab}.xml`). `/feed.json` is served only to same-origin requests and is rate-limited.
- **Paginated API.** `/api/releases` returns at most 20 entries per page, requires a same-origin request, and is limited to 60 requests per IP per minute. A full dump is not served.
- **Compare models.** The [compare page](https://models.incidental.site/en/compare/) shows only fields that are cited on each entry.
- **Year in review.** Dated entries are summarized by type and lab on [`/review/{year}/`](https://models.incidental.site/en/review/2026/), with [`/review/`](https://models.incidental.site/en/review/) redirecting to the latest year.
- **Embeddable widget.** [`/embed/next`](https://models.incidental.site/embed/next?lang=en) is a small, iframe-friendly card for the next upcoming model (or, if none, whatever is happening now, the next conference, or the latest release). A [snippet page](https://models.incidental.site/en/embed/) provides a copyable iframe.
- **Ten languages**, with UI and summaries translated in each one.
- **Anti-scraping.** `robots.txt` disallows GPTBot, CCBot, ClaudeBot, Bytespider, and similar AI crawlers, while allowing Googlebot and Bingbot. `/api`, `/data`, and `/feed.json` are disallowed for generic crawlers. AI-crawler user agents receive 403 on `/api/*`. HTML pages remain readable.
- **Sibling trackers.** Footer and entry pages link to the [usage tracker](https://usage.incidental.site/) and the [API price tracker](https://apiprice.incidental.site/).

## Languages

English, Japanese, Korean, Spanish, French, German, Portuguese, Russian, 简体中文, and 繁體中文.

## Data sources

Every entry stores an original source URL. This project does not host model weights or reprint third-party articles; upstream pages keep their own terms.

**Curated seed** (`data/seed.json`, shipped as the bundled snapshot) covers confirmed releases, conferences, deprecations, keynotes, and papers, with source links to the originating lab, documentation, or conference site. Where a review or leaderboard link is recorded, it currently points to [Artificial Analysis](https://artificialanalysis.ai/) or [LMArena](https://lmarena.ai/).

**Hourly ingest** (`scripts/update.mjs`, shared with the Worker cron via `src/feeds.mjs`) merges new items from public sources, skipping regional rollouts, feature updates, and known false positives:

| Source | What is ingested |
| --- | --- |
| [OpenAI News RSS](https://openai.com/news/rss.xml) | Official posts whose titles look like new model releases |
| [Google AI blog RSS](https://blog.google/innovation-and-ai/rss/) | Same rule, for Google DeepMind / Google models |
| [Meta Newsroom RSS](https://about.fb.com/news/feed/) | Same rule, for Meta models |
| [Hugging Face blog RSS](https://huggingface.co/blog/feed.xml) | Same rule; lab is recorded as “other” unless already covered |
| [Hugging Face Models API](https://huggingface.co/docs/hub/en/api) | New open-weight listings from selected orgs (`meta-llama`, `mistralai`, `Qwen`, `deepseek-ai`, `google`, `openai`, `moonshotai`, `zai-org`, `THUDM`, `MiniMaxAI`, `xai-org`, `microsoft`), with quantized and other noisy uploads filtered out |
| [LMArena leaderboard dataset](https://huggingface.co/datasets/lmarena-ai/leaderboard-dataset) | `#1` changes and new overall top-3 entries when a newer text-overall snapshot date appears |
| [API price tracker](https://apiprice.incidental.site/) | Dated price, promotion, or quota events when that site’s events API publishes them |

If every source fails in a given hour, the previous snapshot is kept and the page is not blanked.

## Tech stack

- [Cloudflare Worker](https://developers.cloudflare.com/workers/) with static assets (`public/`), served on the official hostname [models.incidental.site](https://models.incidental.site) (the `*.workers.dev` URL remains available).
- Worker Cron Trigger `0 * * * *` (hourly, UTC).
- Snapshot storage: a SQLite [Durable Object](https://developers.cloudflare.com/durable-objects/). The Cache API holds a colo-local copy (about 12 minutes). If GitHub Actions can commit, the Worker can also read `data/releases.json` from `raw.githubusercontent.com`. The bundled seed is the last resort.
- Pages hydrate from `/api/releases`, so the on-page “updated X minutes ago” stamp reflects the last successful crawl.

## How updates work

1. Each hour, the Worker `scheduled()` handler runs the same merge as `scripts/update.mjs` (plain `fetch`, no LLM calls).
2. The new snapshot is written to the Durable Object and to the Cache API, and `updatedAt` is stamped.
3. A GitHub Actions workflow (`.github/workflows/update.yml`) can commit `data/releases.json` on the same hourly schedule when Actions are able to run. `.github/workflows/keepalive.yml` is there to keep scheduled workflows from being disabled after 60 days of inactivity. Live updates do not depend on Actions: the Worker cron is sufficient.
4. `getData()` serves the newest valid snapshot among the Durable Object, the Cache API, the GitHub raw file, and the bundled seed.

### Local build

```bash
node scripts/build.mjs
```

Node 20 or newer is required. Deploy is `npx wrangler deploy` after a build; production data continues to refresh from the Worker cron whether or not a new deploy goes out.

To confirm anti-scraping:

```bash
curl -A GPTBot https://models.incidental.site/api/releases?page=1   # 403
curl -A Googlebot -I https://models.incidental.site/en/            # 200
```
