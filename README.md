# Model Release Calendar / 模型发布日历

Unofficial calendar of AI model releases and developer conferences, maintained by **Incidental AI** (XU SIYIN).

**Site:** https://models.incidental.site/

The Worker is also available at https://model-releases.sinxu-xsy.workers.dev/ (canonical, Open Graph, ICS, and sitemap URLs use the custom domain).

## Features

- Timeline and month views of confirmed releases (OpenAI, Anthropic, Google DeepMind, Meta, xAI, Mistral, DeepSeek, Qwen, Moonshot, Zhipu, MiniMax) plus announced conferences
- Every entry has an original source URL
- Rumors are labeled unverified; none are included unless a public source exists
- Subscribe: [`/calendar.ics`](https://models.incidental.site/calendar.ics), per-lab feeds under `/calendars/`, plus [`/feed.xml`](https://models.incidental.site/feed.xml) and [`/feed.json`](https://models.incidental.site/feed.json)
- 10 languages, with UI and summaries translated
- "Night Observatory" visual system: warm obsidian with champagne starlight, moon silver and smoked rose; Unbounded + Manrope + Cormorant Garamond italic (all SIL OFL, self-hosted); a live star-dial hero (rolling 12-month sky with today at the top), generated star-plate art per entry, grain and slow micro-motion that respects prefers-reduced-motion
- Unattended hourly updates (plain Node, no AI API): GitHub Actions `update.yml` commits `data/releases.json` to `main` when Actions can run. The Worker reads that public snapshot from `raw.githubusercontent.com`. If Actions cannot run, the Worker Cron Trigger (`0 * * * *` UTC) runs the same merge and stores the snapshot in a Durable Object, with a Cache API copy and the bundled seed as fallbacks. `keepalive.yml` prevents Actions from being disabled after 60 days.
- Anti-scraping: `robots.txt` disallows GPTBot, CCBot, ClaudeBot, Bytespider, and similar AI crawlers while allowing Googlebot and Bingbot; `/api/releases` is paginated, same-origin, and rate-limited to 60 requests per IP per minute. A full JSON dump is not served.

## Develop

```bash
node scripts/build.mjs
npx wrangler deploy
```

The Worker `scheduled()` handler runs `0 * * * *` UTC (same merge as `scripts/update.mjs`, no LLM calls). Pages, ICS, and RSS read the newest snapshot among the Durable Object, GitHub raw, the edge cache, and the bundled seed. The page then hydrates from `/api/releases` so the “updated X minutes ago” stamp reflects the last successful crawl.

Verify anti-scraping: `curl -A GPTBot https://models.incidental.site/api/releases?page=1` should return 403. `curl -A Googlebot` on an HTML page should return 200.

## Data

Curated seed: `data/seed.json`. Last successful fetch time is stored in `updatedAt` and shown on the page as a relative “updated X minutes ago” stamp.
