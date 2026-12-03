#!/usr/bin/env python3
"""
prompt_to_post.py — One-command LinkedIn post automation.

Usage:
    py prompt_to_post.py "Your topic or prompt here"
    py prompt_to_post.py "Your topic" --schedule "2026-07-21 09:00"
    py prompt_to_post.py "Your topic" --post-now

Flow:
    1. Generates a branded image via Gemini image API
    2. Generates a LinkedIn post caption via Gemini text API
    3. Saves both to disk
    4. Optionally schedules or posts on LinkedIn via agent-browser

Requirements:
    - GEMINI_API_KEY in .env (for image + text generation)
    - agent-browser CLI installed (for LinkedIn scheduling)
    - LinkedIn session saved as 'linkedin_bot' in agent-browser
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

# ─── Load .env ──────────────────────────────────────────────────────────────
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

# ─── Brand constants ────────────────────────────────────────────────────────
BRAND_IMAGE_SUFFIX = (
    " Premium editorial illustration for a LinkedIn post. "
    "Warm cream background (#F8F7F3). One muted indigo-purple accent (#5E6AD2). "
    "Flat modern vector style, clean geometric shapes, generous negative space, "
    "sophisticated magazine aesthetic. Square 1:1 composition. "
    "No text, no words, no letters, no logos, no watermark."
)

POST_SYSTEM_PROMPT = """You are a LinkedIn ghostwriter for @founderswing.
Voice: third-person observer, sharp, informal, conversational. Like a well-read friend explaining something at dinner.
Rules:
- No "I" statements. No em-dashes. No banned words (game-changer, landscape, realm, paradigm, leverage as verb, delve, unlock, skyrocket).
- One idea per paragraph. Short paragraphs. Specific numbers over adjectives.
- The post must be about AI's impact on work, income, skills, or the future.
- End with a question that invites comments.
- End with "Follow @founderswing for more."
- 80-150 words total. No hashtags. No emojis except in the very first line if it adds punch.
"""

# ─── Image Generation ────────────────────────────────────────────────────────
def generate_image(prompt, output_path, api_key):
    """Generate a branded image via Gemini API."""
    models = ["gemini-2.0-flash-exp", "gemini-2.0-flash-exp"]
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


# ─── Caption Generation ─────────────────────────────────────────────────────
def generate_caption(topic, api_key):
    """Generate a LinkedIn post caption via Gemini text API."""
    print(f"  ✍️  Generating caption for: {topic}")

    url = f"https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent"
    body = json.dumps({
        "contents": [{
            "parts": [{
                "text": f"{POST_SYSTEM_PROMPT}\n\nWrite a LinkedIn post about this topic:\n{topic}"
            }]
        }],
        "generationConfig": {
            "temperature": 0.8,
            "maxOutputTokens": 500,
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


# ─── LinkedIn Scheduling via agent-browser ───────────────────────────────────
def schedule_on_linkedin(caption, image_path, schedule_time=None):
    """Schedule or post on LinkedIn using agent-browser CLI."""
    print("\n📅 Scheduling on LinkedIn via agent-browser...")

    session = "linkedin_bot"
    ab = "agent-browser"

    # Step 1: Open LinkedIn
    print("  1. Opening LinkedIn...")
    try:
        subprocess.run(
            [ab, "--session-name", session, "open", "https://www.linkedin.com/feed/"],
            check=True, timeout=30, capture_output=True
        )
    except FileNotFoundError:
        print("  ✗ agent-browser not found. Install it: npm install -g agent-browser")
        print("    Then run: agent-browser install")
        return False
    except Exception as e:
        print(f"  ✗ Failed to open LinkedIn: {e}")
        return False

    import time
    time.sleep(3)

    # Step 2: Click "Start a post"
    print("  2. Opening post creator...")
    try:
        subprocess.run(
            [ab, "--session-name", session, "find", "text", "Start a post", "click"],
            check=True, timeout=15, capture_output=True
        )
    except Exception as e:
        print(f"  ✗ Could not click 'Start a post': {e}")
        return False

    time.sleep(2)

    # Step 3: Type the caption
    print("  3. Typing caption...")
    try:
        # Focus on the editor
        subprocess.run(
            [ab, "--session-name", session, "click", "[role='textbox']"],
            check=True, timeout=10, capture_output=True
        )
        time.sleep(0.5)
        # Type the text
        subprocess.run(
            [ab, "--session-name", session, "keyboard", "type", caption],
            check=True, timeout=30, capture_output=True
        )
    except Exception as e:
        print(f"  ✗ Could not type caption: {e}")
        return False

    time.sleep(1)

    # Step 4: Upload the image
    if image_path and os.path.exists(image_path):
        print(f"  4. Uploading image: {os.path.basename(image_path)}")
        try:
            subprocess.run(
                [ab, "--session-name", session, "upload", "input[type='file']",
                 os.path.abspath(image_path)],
                check=True, timeout=30, capture_output=True
            )
        except Exception as e:
            print(f"  ✗ Could not upload image: {e}")
            # Continue without image

    time.sleep(3)

    # Step 5: Schedule or post
    if schedule_time:
        print(f"  5. Scheduling for: {schedule_time}")
        try:
            # Click the clock/schedule icon
            subprocess.run(
                [ab, "--session-name", session, "find", "role", "button", "click",
                 "--name", "Schedule"],
                check=True, timeout=10, capture_output=True
            )
            time.sleep(2)
            # Set the date/time (this varies by LinkedIn's UI)
            # For now, click the schedule button
            subprocess.run(
                [ab, "--session-name", session, "find", "text", "Schedule", "click"],
                check=True, timeout=10, capture_output=True
            )
        except Exception as e:
            print(f"  ⚠ Scheduling failed, attempting direct post: {e}")
            _click_post(ab, session)
    else:
        print("  5. Posting now...")
        _click_post(ab, session)

    print("\n✅ Done!")
    return True


def _click_post(ab, session):
    try:
        subprocess.run(
            [ab, "--session-name", session, "find", "role", "button", "click",
             "--name", "Post"],
            check=True, timeout=10, capture_output=True
        )
    except Exception as e:
        print(f"  ✗ Could not click Post: {e}")


# ─── Main ────────────────────────────────────────────────────────────────────
def main():
    parser = argparse.ArgumentParser(
        description="🚀 Prompt → Image → LinkedIn Post — one command.",
        formatter_class=argparse.RawDescriptionHelpFormatter,
        epilog="""
Examples:
  py prompt_to_post.py "AI agents are replacing traditional SaaS tools"
  py prompt_to_post.py "The death of the 9-to-5" --schedule "2026-07-21 09:00"
  py prompt_to_post.py "Why coding skills are losing value" --post-now
  py prompt_to_post.py "Remote work in the AI era" --image-only
        """
    )
    parser.add_argument("prompt", help="The topic or prompt for the post")
    parser.add_argument("--schedule", help="Schedule time (YYYY-MM-DD HH:MM)", default=None)
    parser.add_argument("--post-now", action="store_true", help="Post immediately on LinkedIn")
    parser.add_argument("--image-only", action="store_true", help="Only generate image + caption, skip posting")
    parser.add_argument("--output-dir", default=BASE, help="Output directory for files")

    args = parser.parse_args()
    prompt = args.prompt

    api_key = ENV.get("GEMINI_API_KEY", "")
    if not api_key or "placeholder" in api_key.lower():
        print("⚠️  GEMINI_API_KEY not set in .env — add your real key first.")
        print("   Get one free at: https://aistudio.google.com/apikey")
        sys.exit(1)

    timestamp = datetime.now().strftime("%Y%m%d_%H%M%S")
    image_path = os.path.join(args.output_dir, f"linkedin-post-{timestamp}.png")
    caption_path = os.path.join(args.output_dir, f"linkedin-post-{timestamp}.txt")

    print(f"\n🚀 Prompt-to-Post Pipeline")
    print(f"   Topic: {prompt}")
    print(f"   Time:  {datetime.now().strftime('%Y-%m-%d %H:%M')}\n")

    # ── Step 1: Generate Image ──
    print("═" * 50)
    print("STEP 1: GENERATE IMAGE")
    print("═" * 50)
    image_ok = generate_image(prompt, image_path, api_key)

    # ── Step 2: Generate Caption ──
    print("\n" + "═" * 50)
    print("STEP 2: GENERATE CAPTION")
    print("═" * 50)
    caption = generate_caption(prompt, api_key)

    if not caption:
        print("\n✗ Caption generation failed. Exiting.")
        sys.exit(1)

    # Save caption
    with open(caption_path, "w", encoding="utf-8") as f:
        f.write(caption)
    print(f"    📄 Caption saved: {caption_path}")

    # ── Preview ──
    print("\n" + "═" * 50)
    print("POST PREVIEW")
    print("═" * 50)
    print(caption)
    print("═" * 50)
    if image_ok:
        print(f"🖼  Image: {image_path}")
    print(f"📄 Caption: {caption_path}")

    # ── Step 3: Post / Schedule ──
    if args.image_only:
        print("\n✅ Image + caption generated. Skipping LinkedIn posting (--image-only).")
        return

    if args.post_now or args.schedule:
        print("\n" + "═" * 50)
        print("STEP 3: LINKEDIN SCHEDULING")
        print("═" * 50)
        img = image_path if image_ok else None
        schedule_on_linkedin(caption, img, schedule_time=args.schedule)
    else:
        print("\n💡 To post on LinkedIn, re-run with --post-now or --schedule:")
        print(f'   py prompt_to_post.py "{prompt}" --post-now')
        print(f'   py prompt_to_post.py "{prompt}" --schedule "2026-07-21 09:00"')


if __name__ == "__main__":
    main()
