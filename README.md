# Model Release Calendar / 模型发布日历

Unofficial calendar of AI model releases and developer conferences, maintained by **Incidental AI** (XU SIYIN).

**Preview:** https://model-releases.sinxu-xsy.workers.dev/

This is a preview only. No custom domain is bound.

## Features

- Timeline and month views of confirmed releases (OpenAI, Anthropic, Google DeepMind, Meta, xAI, Mistral, DeepSeek, Qwen, Moonshot, Zhipu, MiniMax) plus announced conferences
- Every entry has an original source URL
- Rumors are labeled unverified; none are included in this seed unless a public source exists
- Subscribe: [`/calendar.ics`](https://model-releases.sinxu-xsy.workers.dev/calendar.ics), per-lab feeds under `/calendars/`, plus [`/feed.xml`](https://model-releases.sinxu-xsy.workers.dev/feed.xml) and [`/feed.json`](https://model-releases.sinxu-xsy.workers.dev/feed.json)
- 10 languages, with UI and summaries translated
- White / ink / calendar red with a Syne + Inter Tight pairing, a textured hero collage, and borderless mixed-size tiles
- Hourly Cloudflare Worker Cron Trigger merges official RSS into Workers KV (falls back to the bundled seed if a fetch fails). GitHub Actions `update.yml` is a secondary path; `keepalive.yml` prevents Actions from being disabled after 60 days.
- Anti-scraping: `robots.txt` disallows GPTBot, CCBot, ClaudeBot, Bytespider, and similar AI crawlers while allowing Googlebot and Bingbot; `/api/releases` is paginated, same-origin, and rate-limited to 60 requests per IP per minute. A full JSON dump is not served.

## Develop

```bash
node scripts/build.mjs
npx wrangler deploy
```

The Worker `scheduled()` handler runs `0 * * * *` UTC (same merge as `scripts/update.mjs`, no LLM calls). Pages, ICS, and RSS read KV (or the bundled seed if KV is empty or a fetch fails). The page then hydrates from `/api/releases` so the “updated X minutes ago” stamp reflects the last successful crawl.

Creating the KV namespace requires a token with Workers KV edit permission. If that namespace is not bound yet, the Worker still runs on the cron and falls back to the bundled seed (and a Cache API snapshot when available).

Verify anti-scraping: `curl -A GPTBot https://model-releases.sinxu-xsy.workers.dev/api/releases?page=1` should return 403. `curl -A Googlebot` on an HTML page should return 200.

## Data

Curated seed: `data/seed.json`. Last successful fetch time is stored in `updatedAt` and shown on the page as a relative “updated X minutes ago” stamp.
