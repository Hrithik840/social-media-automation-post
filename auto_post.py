#!/usr/bin/env python3
"""
auto_post.py — One-prompt LinkedIn post automation.

Usage:
    py auto_post.py "AI agents are replacing entire marketing teams"
    py auto_post.py "AI agents replacing marketing" --date "07/22/2026" --time "9:00 AM"
    py auto_post.py "AI agents replacing marketing" --generate-only

Flow:
    1. Load post history (dedup)
    2. Generate unique caption via Gemini (avoids past topics)
    3. Generate detailed branded image via Gemini
    4. Save outputs + update history
    5. Schedule on LinkedIn via Puppeteer (unless --generate-only)
"""

import sys
import os
import json
import base64
import urllib.request
import subprocess
import argparse
import re
from datetime import datetime, timedelta

BASE = os.path.dirname(os.path.abspath(__file__))
HISTORY_FILE = os.path.join(BASE, "post_history.json")

# ─── Load .env ───────────────────────────────────────────────────────────────
def load_env():
    env_path = os.path.join(BASE, ".env")
    env = {}
    if os.path.exists(env_path):
        with open(env_path) as f:
            for line in f:
                line = line.strip()
                if line and not line.startswith("#") and "=" in line:
                    k, v = line.split("=", 1)
                    env[k.strip()] = v.strip()
    return env

ENV = load_env()

# ─── Post History (Deduplication) ────────────────────────────────────────────
def load_history():
    if os.path.exists(HISTORY_FILE):
        try:
            with open(HISTORY_FILE, "r", encoding="utf-8") as f:
                return json.load(f)
        except (json.JSONDecodeError, IOError):
            return []
    return []

def save_history(history):
    with open(HISTORY_FILE, "w", encoding="utf-8") as f:
        json.dump(history, f, indent=2, ensure_ascii=False)

def get_past_topics_summary(history):
    """Build a short summary of previously used topics for the LLM to avoid."""
    if not history:
        return "No previous posts yet."
    lines = []
    for i, entry in enumerate(history[-30:], 1):  # last 30 posts max
        hook = entry.get("hook_line", "")
        topic = entry.get("topic", "")
        lines.append(f"  {i}. Topic: {topic} | Hook: {hook}")
    return "\n".join(lines)

# ─── Brand Constants ─────────────────────────────────────────────────────────
BRAND_IMAGE_SUFFIX = (
    " Premium editorial illustration for a LinkedIn post. "
    "Warm cream background (#F8F7F3). One muted indigo-purple accent (#5E6AD2). "
    "Flat modern vector style, clean geometric shapes, generous negative space, "
    "sophisticated magazine aesthetic. Square 1:1 composition. "
    "No text, no words, no letters, no logos, no watermark."
)

POST_SYSTEM_PROMPT = """You are a LinkedIn ghostwriter for @founderswing.
Voice: third-person observer, sharp, informal, conversational. Like a well-read friend explaining something at dinner.

WRITING RULES:
1. Third-person observer voice, no "I" or "my" or "we" statements. (Except in CTAs: "follow me for daily AI breakdowns", "follow me for more").
2. Exciting but grounded tone. Excitement should feel earned. Use sentence fragments, casual contractions, or conversational pivots.
3. No jargon: no LLM, parameters, tokens, inference, fine-tuning, multimodal, latency, hallucination, RAG, prompt engineering. Explain these concepts simply.
4. No em-dashes anywhere. Use normal commas, semicolons, or periods instead.
5. Do NOT include any headline, title, or header for the posts (like 'Headline: ...' or bold title lines). Start the content of the post directly with its first sentence/hook.
6. Post structure: Hook (1-2 lines) -> Pain point -> Actionable value -> Dream picture -> Engagement question -> CTA.
7. Banned words (NEVER USE ANY): delve, underscore, vibrant, tapestry, interplay, intricate, garner, pivotal, showcase, foster, align with, landscape, key (as adjective), leverages, encompasses, facilitates, utilized, commenced, subsequent to, prior to, in order to, stands as, serves as, is a testament to, plays a vital role, plays a significant role, plays a crucial role, enduring legacy, lasting impact, indelible mark, it's important to note, it's worth noting, no discussion would be complete without, moreover, furthermore, in addition, setting the stage for, marking a shift, evolving landscape, reflects broader trends, game-changer, supercharge, real results, real strategy, real conversations, disruptive, hustle, grind, crush it, synergy, paradigm shift, thought leader, go viral, revolutionary, groundbreaking, unprecedented, cutting-edge, state-of-the-art, next-generation, empower, unlock, journey, ecosystem, world-class, comprehensive, curated, innovative, transformative, passionate, excited to share.
8. Banned LinkedIn patterns:
   - "No X. No Y. Just Z."
   - "It's not just about X. It's about Y."
   - "If you're serious about X, [do this]"
   - "And here's the kicker"
   - "X changed everything"
   - "Enter:"
   - "The best part? [short answer]"
   - Email sign-off language ("To your success")
9. Banned contrast constructions:
   - "This isn't about X, it's about Y"
   - "Not because of X. But because of Y."
   - "Rather than X, do Y"
   - "But rather"
   - "Not just X, but also Y"
   - "Not only X, but Y"
10. Varied sentence lengths. Specific numbers over adjectives. No bullets where flowing prose works better.
11. End with a question that invites comments.
12. End with "Follow @founderswing for more."
13. 80-150 words total. No hashtags. No emojis except in the very first line if it adds punch.

CRITICAL: The post must be about AI's impact on work, income, skills, or the future.
"""

# ─── Image Generation ────────────────────────────────────────────────────────
def generate_image(prompt, output_path, api_key):
    """Generate a branded image via Gemini API with fallback models."""
    models = ["gemini-2.0-flash-exp"]
    full_prompt = prompt + BRAND_IMAGE_SUFFIX

    for model in models:
        print(f"  🎨 Trying image generation with {model}...")
        url = f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent"
        body = json.dumps({
            "contents": [{"parts": [{"text": full_prompt}]}],
            "generationConfig": {"responseModalities": ["TEXT", "IMAGE"]},
        }).encode("utf-8")

        req = urllib.request.Request(
            url, data=body,
            headers={"Content-Type": "application/json", "X-goog-api-key": api_key}
        )
        try:
            resp = json.loads(urllib.request.urlopen(req, timeout=150).read().decode("utf-8"))
        except urllib.error.HTTPError as e:
            print(f"    ✗ {model}: HTTP {e.code} — {e.read().decode('utf-8', 'ignore')[:200]}")
            continue
        except Exception as e:
            print(f"    ✗ {model}: {e}")
            continue

        for cand in resp.get("candidates", []):
            for part in cand.get("content", {}).get("parts", []):
                inline = part.get("inlineData") or part.get("inline_data")
                if inline and inline.get("data"):
                    with open(output_path, "wb") as f:
                        f.write(base64.b64decode(inline["data"]))
                    size = os.path.getsize(output_path)
                    print(f"    ✓ Image saved: {output_path} ({size:,} bytes)")
                    return True

        print(f"    ✗ {model}: no image in response")

    print("  ✗ Image generation failed with all models.")
    return False


# ─── Caption Generation (with dedup) ────────────────────────────────────────
def generate_caption(topic, api_key, past_topics_str):
    """Generate a unique LinkedIn post caption via Gemini text API."""
    print(f"  ✍️  Generating caption for: {topic}")

    dedup_instruction = ""
    if past_topics_str and past_topics_str != "No previous posts yet.":
        dedup_instruction = f"""

IMPORTANT — DO NOT REPEAT THESE PAST TOPICS. Create a completely FRESH angle.
Previously published topics and hooks:
{past_topics_str}

Your post MUST cover a new angle, new data point, or new framing. Do NOT recycle any of the hooks or topics listed above.
"""

    user_prompt = f"""{POST_SYSTEM_PROMPT}
{dedup_instruction}

Write a LinkedIn post about this topic:
{topic}

Return ONLY the post text. No titles, no labels, no markdown formatting."""

    url = "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent"
    body = json.dumps({
        "contents": [{
            "parts": [{"text": user_prompt}]
        }],
        "generationConfig": {
            "temperature": 0.85,
            "maxOutputTokens": 600,
        },
    }).encode("utf-8")

    req = urllib.request.Request(
        url, data=body,
        headers={"Content-Type": "application/json", "X-goog-api-key": api_key}
    )

    try:
        resp = json.loads(urllib.request.urlopen(req, timeout=60).read().decode("utf-8"))
        text = resp["candidates"][0]["content"]["parts"][0]["text"].strip()
        # Clean up any markdown formatting the model might add
        text = re.sub(r'^```.*\n?', '', text, flags=re.MULTILINE)
        text = text.strip('`').strip()
        print(f"    ✓ Caption generated ({len(text.split())} words)")
        return text
    except Exception as e:
        print(f"    ✗ Caption generation failed: {e}")
        return None


# ─── Schedule via Puppeteer ──────────────────────────────────────────────────
def schedule_via_puppeteer(caption_path, image_path, date_str, time_str):
    """Call schedule_single_post.cjs to schedule on LinkedIn."""
    script = os.path.join(BASE, "schedule_single_post.cjs")
    if not os.path.exists(script):
        print("  ✗ schedule_single_post.cjs not found!")
        return False

    cmd = ["node", script, "--caption", caption_path, "--date", date_str, "--time", time_str]
    if image_path and os.path.exists(image_path):
        cmd.extend(["--image", image_path])

    print(f"  📡 Running: {' '.join(cmd)}")
    try:
        result = subprocess.run(cmd, capture_output=True, text=True, timeout=120, cwd=BASE)
        print(result.stdout)
        if result.returncode != 0:
            print(f"  ✗ Scheduler failed (exit {result.returncode})")
            if result.stderr:
                print(f"  STDERR: {result.stderr}")
            return False
        print("  ✓ Scheduling completed!")
        return True
    except subprocess.TimeoutExpired:
        print("  ✗ Scheduler timed out (120s)")
        return False
    except Exception as e:
        print(f"  ✗ Scheduler error: {e}")
        return False


# ─── Main ────────────────────────────────────────────────────────────────────
def main():
    parser = argparse.ArgumentParser(
        description="🚀 One prompt → Image + Caption → Scheduled LinkedIn post.",
        formatter_class=argparse.RawDescriptionHelpFormatter,
        epilog="""
Examples:
  py auto_post.py "AI agents are replacing entire marketing teams"
  py auto_post.py "The death of the 9-to-5" --date "07/22/2026" --time "9:00 AM"
  py auto_post.py "Why coding skills are losing value" --generate-only
        """
    )
    parser.add_argument("prompt", help="The topic or prompt for the post")
    parser.add_argument("--date", help="Schedule date (MM/DD/YYYY)", default=None)
    parser.add_argument("--time", help="Schedule time (e.g. '9:00 AM')", default=None)
    parser.add_argument("--generate-only", action="store_true",
                        help="Only generate image + caption, skip LinkedIn scheduling")
    parser.add_argument("--output-dir", default=BASE, help="Output directory for files")

    args = parser.parse_args()
    prompt = args.prompt

    # ── Validate API key ──
    api_key = ENV.get("GEMINI_API_KEY", "")
    if not api_key or "placeholder" in api_key.lower():
        print("⚠️  GEMINI_API_KEY not set in .env — add your real key first.")
        print("   Get one free at: https://aistudio.google.com/apikey")
        sys.exit(1)

    # ── Resolve schedule date/time ──
    if not args.generate_only:
        if not args.date or not args.time:
            # Default: tomorrow at 9:00 AM
            tomorrow = datetime.now() + timedelta(days=1)
            if not args.date:
                args.date = tomorrow.strftime("%m/%d/%Y")
            if not args.time:
                args.time = "9:00 AM"
            print(f"  📅 No date/time specified. Defaulting to: {args.date} at {args.time}")

    # ── Load history for dedup ──
    history = load_history()
    past_topics = get_past_topics_summary(history)

    timestamp = datetime.now().strftime("%Y%m%d_%H%M%S")
    image_path = os.path.join(args.output_dir, f"linkedin-post-{timestamp}.png")
    caption_path = os.path.join(args.output_dir, f"linkedin-post-{timestamp}.txt")

    print(f"\n{'═' * 55}")
    print(f"  🚀 AUTO POST PIPELINE")
    print(f"  Topic:  {prompt}")
    print(f"  Time:   {datetime.now().strftime('%Y-%m-%d %H:%M')}")
    if not args.generate_only:
        print(f"  Schedule: {args.date} at {args.time}")
    print(f"  History: {len(history)} past posts loaded")
    print(f"{'═' * 55}\n")

    # ═══════════════════════════════════════════════════════
    # STEP 1: Generate Caption
    # ═══════════════════════════════════════════════════════
    print("═" * 50)
    print("STEP 1: GENERATE UNIQUE CAPTION")
    print("═" * 50)
    caption = generate_caption(prompt, api_key, past_topics)

    if not caption:
        print("\n✗ Caption generation failed. Exiting.")
        sys.exit(1)

    # Save caption
    with open(caption_path, "w", encoding="utf-8") as f:
        f.write(caption)
    print(f"    📄 Caption saved: {caption_path}")

    # ═══════════════════════════════════════════════════════
    # STEP 2: Generate Image
    # ═══════════════════════════════════════════════════════
    print("\n" + "═" * 50)
    print("STEP 2: GENERATE BRANDED IMAGE")
    print("═" * 50)
    image_ok = generate_image(prompt, image_path, api_key)

    # ═══════════════════════════════════════════════════════
    # PREVIEW
    # ═══════════════════════════════════════════════════════
    print("\n" + "═" * 50)
    print("POST PREVIEW")
    print("═" * 50)
    print(caption)
    print("═" * 50)
    if image_ok:
        print(f"🖼  Image: {image_path}")
    else:
        print("⚠️  No image generated (post will be text-only)")
    print(f"📄 Caption: {caption_path}")

    # ═══════════════════════════════════════════════════════
    # STEP 3: Update History
    # ═══════════════════════════════════════════════════════
    print("\n" + "═" * 50)
    print("STEP 3: UPDATE POST HISTORY")
    print("═" * 50)
    # Extract first line as hook
    hook_line = caption.split("\n")[0].strip()[:120]
    history_entry = {
        "topic": prompt,
        "hook_line": hook_line,
        "timestamp": datetime.now().isoformat(),
        "image_path": image_path if image_ok else None,
        "caption_path": caption_path,
        "scheduled_date": args.date if not args.generate_only else None,
        "scheduled_time": args.time if not args.generate_only else None,
    }
    history.append(history_entry)
    save_history(history)
    print(f"    ✓ History updated ({len(history)} total posts)")

    # ═══════════════════════════════════════════════════════
    # STEP 4: Schedule on LinkedIn
    # ═══════════════════════════════════════════════════════
    if args.generate_only:
        print("\n✅ Image + caption generated. Skipping LinkedIn scheduling (--generate-only).")
        return

    print("\n" + "═" * 50)
    print("STEP 4: SCHEDULE ON LINKEDIN")
    print("═" * 50)
    img = image_path if image_ok else None
    success = schedule_via_puppeteer(caption_path, img, args.date, args.time)

    if success:
        print(f"\n✅ Done! Post scheduled for {args.date} at {args.time}")
    else:
        print(f"\n⚠️  Scheduling failed. Files are saved locally:")
        print(f"   Caption: {caption_path}")
        if image_ok:
            print(f"   Image:   {image_path}")
        print(f"\n   You can retry scheduling manually:")
        print(f'   node schedule_single_post.cjs --caption "{caption_path}" --image "{image_path}" --date "{args.date}" --time "{args.time}"')


if __name__ == "__main__":
    main()
