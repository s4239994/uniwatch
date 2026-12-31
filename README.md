# Uniwatch

Search 24,904 universities in 218 countries. For the universities it tracks, course fees, entry scores and deadlines come straight from the official course page, and every course shows when it was last checked.

I read the docs so you don't have to: this one reads the universities' pages, twice when it matters.

## What it does

- **Every university:** a searchable list built from the open [Hipo university-domains-list](https://github.com/Hipo/university-domains-list) (official websites) and [Wikidata](https://www.wikidata.org/), Wikipedia's database (founding year, students, city, Wikipedia link). The list is rebuilt monthly.
- **Course details:** read from official pages. Currently RMIT (60 bachelor degrees), ANU and the University of Auckland. Each university gets an exact parser, or is read by [OpenCode](https://opencode.ai) (open source) with its free models. OpenCode only runs when a page changes, so either way the checks cost $0.
- **Worldwide import, step by step:** each day the discovery job visits the next 300 universities, biggest first. It reads their sitemaps and menus, following robots.txt, and queues pages that look like degree pages. Each hour the updater imports a batch, reading each page in the cheapest way available:
  - the university's exact parser, where one exists
  - the page's own structured data (schema.org JSON-LD)
  - OpenCode free models

  Every page is read twice. Pages that aren't about one degree, or have too few facts, are rejected. Fees, scores, subjects and deadlines are kept only where both reads agree, and AI-read courses tell students to confirm details on the official page.
- **Automatic updates with rules:**
  - unchanged pages cost nothing
  - small edits publish automatically
  - fees, entry requirements, subjects and deadlines are read twice and sanity-checked, or sent to a human
  - failing pages keep their old data and are retried 3 times over a week
  - closed courses suggest alternatives
- **History and undo:** every change keeps its old value, new value, date and source, with one-click undo.
- **Student roadmaps:** save a course as a roadmap. If the course changes, you see what changed and can switch to the updated roadmap.
- **Admin page:** the review queue, failed checks and monthly cost, with automatic checks stopping at a monthly limit.

See [docs/plan.md](docs/plan.md) for the schedule, hosting and costs.

## Run it

```bash
npm install
npm run dev            # http://localhost:5173  (press G for the grid overlay)
npm test               # rule tests on real RMIT, ANU and Auckland pages with fake edits
npm run build
```

Data scripts:

```bash
npm run data:universities   # rebuild the global list (only if a source has a new release; --force to rebuild anyway)
npm run data:courses        # re-crawl course pages politely (robots.txt, 5 s per site)
npx tsx scripts/test-run.ts # regenerate the admin page's test-run data
npx tsx scripts/checks.ts   # screenshots and visual checks (needs `npx vite preview --port 4317`)
```

## How the tests prove the rules

`updater/tests/fixtures` holds real saved pages from the three universities. The tests make **fake edits** to copies of them (a reworded description, a 4% fee rise, a 222% fee jump, a past deadline, a 503 error, a "no longer offered" banner) and check what the engine does with each. The fake edits exist only in the tests and the labelled admin test run, never in published data.

## Hosting

The site works as static files on GitHub Pages. The updater needs the Supabase database (`supabase/migrations`) and the hourly GitHub Action (`.github/workflows/updater.yml`), which stays off until the repository variable `UPDATER_ENABLED` is `true`.

## Licence

MIT. University data: Hipo list (MIT) and Wikidata (CC0). Course details belong to the universities and link back to their official pages.
