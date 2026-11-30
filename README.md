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
- Swiss International Style: white, black, one red accent, large numerals
- Hourly GitHub Actions updater (plain Node, no AI/LLM calls), plus a 60-day keepalive workflow

## Develop

```bash
node scripts/build.mjs
npx wrangler deploy
```

`scripts/update.mjs` fetches official RSS, Hugging Face, and GitHub Releases, merges into `data/releases.json` without overwriting curated seed entries, then rebuilds. On fetch failure the previous data is kept.

Schedule: hourly (`0 * * * *` UTC). Keepalive: monthly commit so GitHub does not disable Actions after 60 days of inactivity.

## Data

Curated seed: `data/seed.json`. Last successful fetch time is stored in `updatedAt` and shown on the page as a relative “updated X minutes ago” stamp.
