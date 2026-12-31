# Uniwatch: automatic update plan, hosting and cost

Status: **built and tested locally. Nothing is hosted and nothing costs money yet.** Hosting starts after your OK.

## What runs where

| Job | Where | When |
|---|---|---|
| Website | GitHub Pages (free) | Always on |
| Course checks | GitHub Actions, `updater.yml` (free on a public repo) | Every hour; each run checks only what is due |
| University list refresh | GitHub Actions, `datasets.yml` | Monthly; rebuilds only if Hipo or Wikidata has a new release |
| Database (courses, history, review queue, check log, cost) | Supabase, free tier | Always on |
| Admin sign-in | Supabase email link, only for emails in the `admins` table | |
| Alerts to you | A GitHub issue in the repo, which GitHub emails you | Budget stop, a course failing 3 retries, Monday review reminder |

## Schedule (replaces the old 6-month refresh)

- Popular courses (opened 5+ times in 30 days): **weekly**. Fees, deadlines and entry requirements are read on every check.
- Other saved courses: **monthly**.
- Official datasets and the global university list: **monthly**, only when there is a new release.
- A student opens a course not checked in 30 days: they see the saved version with its date, and a recheck is queued. The next hourly run handles it.
- Failed pages: retried after 1, 2 and 4 days (3 retries over a week), then flagged to you.

## The rules (as built; each one has a test)

1. Page unchanged (content fingerprint identical): only the last-checked date moves. No parsing and no AI.
2. Small change (description, careers, duration, location…): published automatically.
3. Entry requirements, required subjects, fees or deadlines: the official page is read a second time. Published if both reads match and the change is reasonable:
   - fees move between -25% and +35%
   - an entry score moves 10 points or less
   - a deadline is readable, not in the past, and moves 120 days or less
   - requirement text keeps at least 50% of its words

   Otherwise it goes to the review page, and students see "This may have changed, check the official page".
4. Page missing or failing: the old data is kept and marked "couldn't verify", then retried 3 times over a week before it's flagged. A course is never deleted.
5. Closed: only when the official page says so on two reads. The course is marked closed and similar courses are suggested.
6. History: every change stores the old value, new value, date, source and method. Each entry has one-click undo, and the undo itself is recorded.
7. Budget: checks stop when the month's spend reaches the limit, and you get one alert.

Site rules: the crawler obeys robots.txt (Allow, Disallow and Crawl-delay), makes at most one request per 5 seconds per university, and identifies itself as `uniwatch-bot`. It never bypasses bot challenges: Monash and Melbourne block bots, so they are left out.

## Estimated monthly cost

| Item | Now (RMIT, ANU, Auckland; ~230 courses) | Notes |
|---|---|---|
| GitHub Pages and Actions | $0 | Free for public repos |
| Supabase | $0 | Free tier: 500 MB (we use under 50 MB). Free projects pause after a week with no activity, but the hourly job prevents that. Pro is $25/month if you want daily backups. |
| AI reads | $0 | These three universities use exact parsers, so no AI is needed |
| **Total** | **$0/month** | |

AI only costs money when universities without a parser are added. It runs only on pages whose content changed. Each AI read costs about:

- $0.066 on Claude Opus 5.5 (the default)
- $0.0017 on Claude Haiku 5.5 (set the variable `UPDATER_AI_MODEL=claude-haiku-5-5`)

| Courses on AI-read universities | Opus 5.5 / month | Haiku 5.5 / month |
|---|---|---|
| 1,000 | about $21 | about $0.55 |
| 10,000 | about $210 | about $5.50 |

These figures assume about 25% of pages change each month, plus second reads for important changes.

## Your jobs

- Once: approve this plan and choose the monthly limit. The code defaults to $5 until you pick one.
- Once: create a Supabase project, or let me create it (it needs your Supabase login).
- Weekly: open the review page, about 5 minutes. You also get an email when something is waiting.

## Expect

- Changes take up to a week (popular courses) or a month (others) to appear. Every course page shows its last-checked date and a link to the official page.
- Updates run only once the site is online with the database and scheduler, not while it's only on a laptop.
