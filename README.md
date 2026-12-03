# Social Media Automation — Daily LinkedIn Posts Pipeline

Complete automation system for generating, designing, delivering, and scheduling LinkedIn content. It supports both **one-prompt single-post automation** (`auto_post.py`) and a **full 5-phase daily content pipeline** (16 posts/day across Reddit trends, AI news, and analytics-driven performance posts) complete with branded carousel PDFs, 1080×1080 infographic PNGs, Slack delivery, and automated LinkedIn scheduling.

---

## Table of Contents

- [Quick Overview: Two Ways to Use This Project](#quick-overview-two-ways-to-use-this-project)
- [Prerequisites & Installation](#prerequisites--installation)
- [Environment Configuration (`.env`)](#environment-configuration-env)
- [Usage Guide](#usage-guide)
  - [Option 1: One-Prompt Post Automation (`auto_post.py`)](#option-1-one-prompt-post-automation-auto_postpy)
  - [Option 2: Alternative One-Command Automation (`prompt_to_post.py`)](#option-2-alternative-one-command-automation-prompt_to_postpy)
  - [Option 3: Full 5-Phase Daily Pipeline](#option-3-full-5-phase-daily-pipeline)
  - [Option 4: Interactive LinkedIn Login & Batch Scheduling](#option-4-interactive-linkedin-login--batch-scheduling)
- [Folder Structure](#folder-structure)
- [Complete File Reference](#complete-file-reference)
- [Post Schedule & Deduplication Rules](#post-schedule--deduplication-rules)
- [Sample Outputs](#sample-outputs)
- [Troubleshooting](#troubleshooting)

---

## Quick Overview: Two Ways to Use This Project

1. **Fast Single-Post Mode (`auto_post.py` / `prompt_to_post.py`)**
   Give the script a single topic prompt. It checks `post_history.json` to avoid repeating hooks/topics, generates a LinkedIn post caption + a branded 1:1 editorial illustration via the Gemini API, saves them locally, and schedules the post directly on LinkedIn via Puppeteer.

2. **Full Daily Pipeline Mode (16 posts/day)**
   ```text
   ┌──────────────────────────────────────────────────────────────┐
   │ PHASE 1: DATA FETCHING                                       │
   │  • Reddit trends (Apify / JSON fallback / RSS / Puppeteer)   │
   │  • AI News feeds (RSS newsletters & blogs)                   │
   ├──────────────────────────────────────────────────────────────┤
   │ PHASE 2: CONTENT GENERATION (LLM + Content Doctrine)         │
   │  • 4 Reddit-based posts (Carousel, Infographic, Collab, Poll)│
   │  • 7 AI News posts (7 distinct archetypes)                   │
   │  • 5 Performance posts (modeled on analytics report)         │
   ├──────────────────────────────────────────────────────────────┤
   │ PHASE 3: VISUAL ASSET CREATION                               │
   │  • Branded 7-slide Carousel HTML → PNGs → PDF                │
   │  • 1080×1080 Infographic HTML → PNG screenshot               │
   ├──────────────────────────────────────────────────────────────┤
   │ PHASE 4: SLACK DELIVERY                                      │
   │  • Post texts, Carousel PDF, and Infographic PNG to Slack    │
   ├──────────────────────────────────────────────────────────────┤
   │ PHASE 5: LINKEDIN SCHEDULING                                 │
   │  • Browser automation schedules posts across 3 days (4/day)  │
   └──────────────────────────────────────────────────────────────┘
   ```

---

## Prerequisites & Installation

### Software Requirements
- **Python 3.10+**
- **Node.js ≥ 18** (for Puppeteer browser automation and HTML-to-PNG/PDF rendering)
- **Google Chrome / Chromium** (used by Puppeteer for rendering and LinkedIn scheduling)
- **agent-browser CLI** *(optional, used by `prompt_to_post.py` if scheduling via `agent-browser`)*

### 1. Clone the Repository
```bash
git clone https://github.com/Hrithik840/social-media-automation-user-needs.git
cd social-media-automation-user-needs
```

### 2. Install Node.js Dependencies
Install dependencies in both the root directory and `carousel-routine/`:
```bash
npm install
cd carousel-routine
npm install
cd ..
```

---

## Environment Configuration (`.env`)

Copy `.env.example` to `.env` and fill in the API keys you need (`.env` is gitignored so your secrets stay local):

```bash
cp .env.example .env
```

| Variable | Required For | Description |
|----------|--------------|-------------|
| `GEMINI_API_KEY` | `auto_post.py`, `prompt_to_post.py`, `generate_all_content_gemini.py`, `aigen_image.py` | Google Gemini API key for post text and image generation |
| `OPENROUTER_API_KEY` | `generate_posts_via_openrouter.py` | OpenRouter API key for LLM post generation |
| `ANTHROPIC_TOKEN` | `generate_posts_via_anthropic.py` | Anthropic API token (alternative LLM provider) |
| `APIFY_API_KEY` | `fetch_reddit_apify.py` | Apify key for reliable Reddit scraping |
| `SCRAPINGDOG_API_KEY` | Optional research scripts | ScrapingDog API key |
| `SLACK_BOT_TOKEN` | `send_to_slack.py`, `slack_deliver.py`, `send_slack_message.py` | Slack Bot token for delivering posts & assets |

---

## Usage Guide

### Option 1: One-Prompt Post Automation (`auto_post.py`)

`auto_post.py` generates a unique caption and branded square image from one prompt, checks `post_history.json` to avoid duplicate topics, and schedules it on LinkedIn via `schedule_single_post.cjs`.

```bash
# Generate + schedule with default next slot
python auto_post.py "AI agents are replacing entire marketing teams"

# Generate + schedule for a specific date and time
python auto_post.py "AI agents replacing marketing" --date "07/22/2026" --time "9:00 AM"

# Generate caption and image only (skip LinkedIn scheduling)
python auto_post.py "AI agents replacing marketing" --generate-only
```

### Option 2: Alternative One-Command Automation (`prompt_to_post.py`)

`prompt_to_post.py` uses Gemini for image + caption generation and can schedule or publish using `agent-browser` (requires a saved `linkedin_bot` session):

```bash
python prompt_to_post.py "Your topic or prompt here"
python prompt_to_post.py "Your topic" --schedule "2026-07-21 09:00"
python prompt_to_post.py "Your topic" --post-now
```

### Option 3: Full 5-Phase Daily Pipeline

#### Phase 1 — Fetch Data
Run the Reddit fetcher (start with Apify, or use the free fallbacks if you don't have an Apify key) and the AI news RSS fetcher:
```bash
# Primary Reddit fetch (requires APIFY_API_KEY)
python fetch_reddit_apify.py

# Free fallbacks if Apify is unavailable or rate-limited
python fetch_reddit_fallback.py
python fetch_reddit_rss.py

# Fetch AI news from RSS sources
python fetch_ai_news_rss.py
```
Outputs are saved to `reddit_data.json` and `ai_news_data.json`.

#### Phase 2 — Generate Content
Generate posts using your preferred LLM provider:
```bash
python generate_posts_via_openrouter.py
# or
python generate_posts_via_anthropic.py
# or
python generate_all_content_gemini.py
```
Combine, format, and clean banned words:
```bash
python write_today_data.py
python correct_posts.py
```

#### Phase 3 — Build Visual Assets
**Carousel (7 slides → PNG → PDF):**
```bash
python generate_carousel_today.py
node build_carousel_today.cjs
cd carousel-routine
node screenshot_all.js
node compile_pdf.js
cd ..
```

**Infographic (HTML → 1080×1080 PNG):**
```bash
python generate_infographic_today.py
node cap_infographic_today.cjs
```

#### Phase 4 — Deliver to Slack
```bash
python send_to_slack.py
```

#### Phase 5 — Schedule on LinkedIn
```bash
node schedule_all_posts.cjs
```

### Option 4: Interactive LinkedIn Login & Batch Scheduling

If you don't have an active LinkedIn browser session yet, use `run_pipeline_interactive.js`. It opens a visible Chromium window to LinkedIn's login page, waits until you sign in and reach the feed, and then automatically runs `schedule_all_posts.cjs`:

```bash
node run_pipeline_interactive.js
```

---

## Folder Structure

| Folder | Contents |
|--------|----------|
| `daily-linkedin-posts/` | Master orchestration skill (`SKILL.md`) describing the end-to-end daily workflow |
| `commands/` | Prompt/command rules (`linkedin-content.md`) for Reddit post structure and banned words |
| `skills/` | Modular AI instructions: `branded-carousel/`, `illustration-formats/`, `linkedin-ai-news-engine/`, `linkedin-performance-engine/` |
| `carousel-routine/` | Node/Puppeteer rendering workspace (`brand-kit.html`, `render.js`, `render-pdf.js`, `compile_pdf.js`, `screenshot_all.js`) |
| `sample-outputs/` | Example completed run (text posts, carousel HTML/PDF, and infographic PNG) |
| `slack_downloads/` | Downloaded/archived visual assets and scheduling verification screenshots |

---

## Complete File Reference

### Strategy & Skill Instructions
- `content-doctrine.md` — Core positioning, audience framing, and topic filter governing all content streams.
- `founderswing_linkedin_content_report.md` — LinkedIn analytics report used by the performance engine to model high-performing post patterns.
- `daily-linkedin-posts/SKILL.md` — Master pipeline specification.
- `commands/linkedin-content.md` — Writing rules, formatting, and banned-word guardrails.
- `skills/linkedin-ai-news-engine/SKILL.md` — 7-archetype AI news generation rules.
- `skills/linkedin-performance-engine/SKILL.md` — Analytics-driven post generation rules.
- `skills/branded-carousel/SKILL.md` & `FORMATS.md` — Carousel design system and 6 slide templates.
- `skills/illustration-formats/SKILL.md` — 5 infographic layout formats.

### Data Fetching
- `fetch_reddit_apify.py` — Primary Reddit scraper via Apify.
- `fetch_reddit_fallback.py` — Direct Reddit JSON fallback.
- `fetch_reddit_rss.py` & `parse_downloaded_rss.py` — RSS-based fallback.
- `fetch_reddit_puppeteer.cjs` / `.js` / `_core.cjs` — Browser-based Reddit scraper.
- `fetch_ai_news_rss.py` — AI newsletter & blog RSS fetcher.

### Content Generation & Post-Processing
- `auto_post.py` — Single-prompt post + image generator with `post_history.json` deduplication.
- `prompt_to_post.py` — Single-prompt post + image generator using `agent-browser`.
- `generate_posts_via_openrouter.py` / `generate_posts_via_anthropic.py` / `generate_all_content_gemini.py` — Batch post generators.
- `generate_ai_news.py` & `generate_ai_news_part2.py` — AI news post generators.
- `write_today_data.py` — Aggregates generated posts into daily output files.
- `correct_posts.py` — Cleans formatting and strips banned words.

### Visual Assets (Carousels & Infographics)
- `generate_branded_carousel.py`, `generate_carousel_today.py`, `generate_carousel_run.py`, `generate_brief_carousel.py`, `generate_fable_carousel.py` — Carousel copy/slide generators.
- `build_carousel_today.cjs`, `build_carousel_core.cjs`, `build_brief_carousel.cjs`, `build_fable_carousel.cjs` — HTML slide builders.
- `carousel-routine/render.js`, `render-pdf.js`, `compile_pdf.js`, `screenshot_all.js` — Puppeteer screenshot & PDF compilers.
- `generate_infographic_today.py`, `linkedin-infographic-template.html`, `cap_infographic_today.cjs` — Infographic HTML generator and 1080×1080 PNG renderer.
- `aigen_image.py` — Standalone AI image generator.

### Slack Delivery
- `send_to_slack.py` / `slack_deliver.py` — Uploads post texts, carousel PDFs, and infographic PNGs to Slack.
- `send_slack_message.py` — Sends plain text notifications to Slack.
- `check_slack_for_posts.py` — Checks Slack for previously delivered posts.

### LinkedIn Scheduling & Management
- `run_pipeline_interactive.js` — Opens Chromium for manual LinkedIn login, then triggers `schedule_all_posts.cjs`.
- `schedule_all_posts.cjs` — Schedules the full batch of posts on LinkedIn.
- `schedule_four_posts.cjs` / `schedule_other_posts.cjs` / `schedule_single_post.cjs` — Partial or single-post schedulers.
- `verify_scheduled_posts.cjs` & `get_scheduled_contents.cjs` — Inspect and verify scheduled posts.
- `edit_scheduled_posts.cjs` & `delete_all_scheduled.cjs` — Edit or clear scheduled LinkedIn posts.

### State & Deduplication Logs
- `post_history.json` — Tracks topics and hooks used by `auto_post.py`.
- `carousel-hook-log.json` — Tracks carousel hook styles for rotation.
- `infographic-run-log.json` — Tracks infographic topics to prevent 30-day repeats.
- `performance-run-log.json` — Tracks performance post subjects across runs.
- `reddit_data.json` & `ai_news_data.json` — Latest fetched source data.

---

## Post Schedule & Deduplication Rules

Default batch cadence distributes 11 scheduled posts across 3 days (4 posts/day at 9:00 AM, 12:00 PM, 3:00 PM, and 6:00 PM IST):

| Day | Time (IST) | Format | Source |
|-----|------------|--------|--------|
| Day 1 | 9:00 AM | Carousel (PDF) | Reddit |
| Day 1 | 12:00 PM | Infographic (PNG) | Reddit + Data |
| Day 1 | 3:00 PM | Collaborative Article | Reddit |
| Day 1 | 6:00 PM | Poll | Reddit |
| Day 2 | 9:00 AM – 6:00 PM | 4 AI News Archetypes | AI News |
| Day 3 | 9:00 AM – 3:00 PM | 3 AI News Archetypes | AI News |

> **Note:** The 5 performance posts are delivered to Slack for manual review/posting rather than auto-scheduled.

---

## Sample Outputs

Check the `sample-outputs/` directory to see an example of the generated text posts, carousel HTML, compiled carousel PDF, and infographic PNG.

---

## Troubleshooting

- **Missing API keys:** Ensure `.env` exists in the project root and contains the key required by the script you are running (for example, `GEMINI_API_KEY` for `auto_post.py`).
- **Puppeteer / Chrome errors:** Run `npm install` in both the root folder and `carousel-routine/`, and make sure Google Chrome / Chromium is installed.
- **LinkedIn login / session expired:** Run `node run_pipeline_interactive.js` to sign in interactively in a visible browser window before scheduling.
- **Reddit rate limits (403/429):** Fall back from `fetch_reddit_apify.py` to `fetch_reddit_fallback.py` or `fetch_reddit_rss.py`.
