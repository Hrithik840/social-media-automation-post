import os
import re
import urllib.request
import ssl

def ensure_valid_images():
    assets_dir = "./carousel-routine/temp/carousel-branded/assets"
    os.makedirs(assets_dir, exist_ok=True)
    
    fallbacks = {
        "hero-ui.png": "https://images.unsplash.com/photo-1460925895917-afdab827c52f?auto=format&fit=crop&w=1080&q=80",
        "interface.png": "https://images.unsplash.com/photo-1551288049-bebda4e38f71?auto=format&fit=crop&w=1080&q=80"
    }
    
    ctx = ssl.create_default_context()
    ctx.check_hostname = False
    ctx.verify_mode = ssl.CERT_NONE
    
    for filename, url in fallbacks.items():
        file_path = os.path.join(assets_dir, filename)
        is_valid = False
        
        if os.path.exists(file_path):
            size = os.path.getsize(file_path)
            if size > 10000:
                try:
                    with open(file_path, "r", encoding="utf-8", errors="ignore") as f:
                        header = f.read(100)
                        if not ("<html" in header.lower() or "<!doctype" in header.lower()):
                            is_valid = True
                except Exception:
                    is_valid = True
                    
        if not is_valid:
            print(f"Asset '{filename}' is missing or invalid. Downloading fallback...")
            try:
                req = urllib.request.Request(
                    url, 
                    headers={"User-Agent": "Mozilla/5.0"}
                )
                with urllib.request.urlopen(req, context=ctx) as response:
                    with open(file_path, "wb") as f:
                        f.write(response.read())
                print(f"Successfully downloaded fallback for '{filename}'.")
            except Exception as e:
                print(f"Error downloading fallback for {filename}: {e}")

# Run asset verification first
ensure_valid_images()

skill_path = os.path.join(os.path.dirname(__file__), "skills", "branded-carousel", "SKILL.md")
with open(skill_path, "r", encoding="utf-8") as f:
    content = f.read()

# Extract templates
t1 = re.search(r"TEMPLATE 1.*?```html(.*?)```", content, re.DOTALL).group(1)
t2 = re.search(r"TEMPLATE 2 & 4.*?```html(.*?)```", content, re.DOTALL).group(1)
t3 = re.search(r"TEMPLATE 3 & 5.*?```html(.*?)```", content, re.DOTALL).group(1)
t6 = re.search(r"TEMPLATE 6.*?```html(.*?)```", content, re.DOTALL).group(1)
t7 = re.search(r"TEMPLATE 7.*?```html(.*?)```", content, re.DOTALL).group(1)

out_dir = "./carousel-routine/temp/carousel-branded"
os.makedirs(out_dir, exist_ok=True)

color = "#5E6AD2" # Premium Linear Purple

data = {
    "1": (t1, {
        "{{BRAND_COLOR}}": color,
        "{{HEADER_LABEL}}": "THE AI BRIEF",
        "{{HOOK_PART_1}}": "8 Massive AI Shifts",
        "{{HOOK_PART_2}}": "You Cannot Ignore",
        "{{HOOK_EMPHASIS}}": "in 2026",
        "{{SUBTITLE}}": "We compiled the news, tools, business shifts, and model changes rewriting careers and work this week. Swipe to read."
    }),
    "2": (t2, {
        "{{BRAND_COLOR}}": color,
        "{{PILL_LABEL}}": "01 / TRENDING AI",
        "{{SLIDE_NUM}}": "02",
        "{{EYEBROW}}": "TRENDING AI",
        "{{HEADLINE_PART_1}}": "Mistral is raising a new",
        "{{HEADLINE_PART_2}}": "funding round at a",
        "{{HEADLINE_EMPHASIS}}": "twenty billion valuation",
        "{{SUBHEAD}}": "Nearly double its Series C valuation from last year.",
        "{{BODY_TEXT}}": "European model developers are scaling fast to challenge US tech dominance, shifting from seed to multi-billion player in three years."
    }),
    "3": (t3, {
        "{{BRAND_COLOR}}": color,
        "{{HEADER_LABEL}}": "02 / NEWS AI",
        "{{SLIDE_NUM}}": "03",
        "{{HUGE_STAT}}": "1st",
        "{{CIRCLE_WORD_1}}": "STATE",
        "{{CIRCLE_WORD_2}}": "HALT",
        "{{HEADLINE_PART_1}}": "New York halts new data",
        "{{HEADLINE_PART_2}}": "center approvals over",
        "{{HEADLINE_EMPHASIS}}": "energy concerns",
        "{{BODY_TEXT}}": "AI runs on physical grids. When states choose local grid stability over rapid expansion, it forces a hard limit on AI scaling."
    }),
    "4": (t6, {
        "{{BRAND_COLOR}}": color,
        "{{HEADER_LABEL}}": "03 / NEW AI",
        "{{SLIDE_NUM}}": "04",
        "{{HUGE_STAT}}": "$12B",
        "{{HEADLINE_PART_1}}": "Jeff Bezos backs physical",
        "{{HEADLINE_PART_2}}": "robot automation with a",
        "{{HEADLINE_EMPHASIS}}": "massive round",
        "{{SUBHEAD}}": "Prometheus is building general engineers.",
        "{{BODY_TEXT}}": "Instead of doing one task like picking boxes, these robots troubleshoot, repair, and engineer physical systems like human mechanics."
    }),
    "5": (t2, {
        "{{BRAND_COLOR}}": color,
        "{{PILL_LABEL}}": "04 / AI BUSINESS",
        "{{SLIDE_NUM}}": "05",
        "{{EYEBROW}}": "AI BUSINESS",
        "{{HEADLINE_PART_1}}": "Enterprises are shifting from",
        "{{HEADLINE_PART_2}}": "closed systems to",
        "{{HEADLINE_EMPHASIS}}": "free open source models",
        "{{SUBHEAD}}": "Hugging Face reports record on-premises deployments.",
        "{{BODY_TEXT}}": "Running open models gives you complete data ownership, zero vendor lock-in, and permanent operational cost advantages."
    }),
    "6": (t3, {
        "{{BRAND_COLOR}}": color,
        "{{HEADER_LABEL}}": "05 / NEW AI TOOL",
        "{{SLIDE_NUM}}": "06",
        "{{HUGE_STAT}}": "2h",
        "{{CIRCLE_WORD_1}}": "TIME",
        "{{CIRCLE_WORD_2}}": "SAVED",
        "{{HEADLINE_PART_1}}": "Superhuman auto-draft actually",
        "{{HEADLINE_PART_2}}": "writes email drafts that",
        "{{HEADLINE_EMPHASIS}}": "sound like you",
        "{{BODY_TEXT}}": "It analyzes your writing history and tone to generate custom replies, shifting email work from writing to quick editing."
    }),
    "7": (t6, {
        "{{BRAND_COLOR}}": color,
        "{{HEADER_LABEL}}": "06 / AI SAAS BUSINESS",
        "{{SLIDE_NUM}}": "07",
        "{{HUGE_STAT}}": "1/2¢",
        "{{HEADLINE_PART_1}}": "Make money running local",
        "{{HEADLINE_PART_2}}": "video campaigns at a",
        "{{HEADLINE_EMPHASIS}}": "fraction of a cent",
        "{{SUBHEAD}}": "Distilled video models remove high software costs.",
        "{{BODY_TEXT}}": "Micro-agencies are using pay-as-you-go distilled models to create localized ads for small shops, keeping profit margins near ninety percent."
    }),
    "8": (t2, {
        "{{BRAND_COLOR}}": color,
        "{{PILL_LABEL}}": "07 / FREE AI TOOL",
        "{{SLIDE_NUM}}": "08",
        "{{EYEBROW}}": "FREE AI TOOL",
        "{{HEADLINE_PART_1}}": "Reflection AI signs compute",
        "{{HEADLINE_PART_2}}": "deal to power free",
        "{{HEADLINE_EMPHASIS}}": "model alternatives",
        "{{SUBHEAD}}": "A billion-dollar deal for computer server capacity.",
        "{{BODY_TEXT}}": "They are scaling free, open alternatives to private models, giving builders massive leverage without subscription costs."
    }),
    "9": (t3, {
        "{{BRAND_COLOR}}": color,
        "{{HEADER_LABEL}}": "08 / VIRAL AI TOOL",
        "{{SLIDE_NUM}}": "09",
        "{{HUGE_STAT}}": "100M",
        "{{CIRCLE_WORD_1}}": "USERS",
        "{{CIRCLE_WORD_2}}": "ACTIVE",
        "{{HEADLINE_PART_1}}": "Spotify rolls out natural",
        "{{HEADLINE_PART_2}}": "chat to search music",
        "{{HEADLINE_EMPHASIS}}": "and podcasts",
        "{{BODY_TEXT}}": "Instead of searching tags, users chat with an AI assistant in natural language, making Spotify the first major app to make search conversational."
    }),
    "10": (t7, {
        "{{BRAND_COLOR}}": color,
        "{{HEADLINE_PART_1}}": "Position yourself for the",
        "{{HEADLINE_PART_2}}": "inevitable",
        "{{HEADLINE_EMPHASIS}}": "AI shift",
        "{{SUBHEAD}}": "The professionals who get ahead are those who understand energy limits, leverage open models, and design high-leverage workflows."
    })
}

for slide_num, (template, replacements) in data.items():
    html = template
    for k, v in replacements.items():
        html = html.replace(k, v)
    
    # Correct possible template circular bugs
    if slide_num in ["3", "6", "9"]:
        html = html.replace("{{CIRCLE_WORD_2}}", replacements.get("{{CIRCLE_WORD_2}}"))
        
    num_str = f"0{slide_num}" if int(slide_num) < 10 else str(slide_num)
    with open(f"{out_dir}/slide-{num_str}.html", "w", encoding="utf-8") as f:
        f.write(html)

print("Generated 10 HTML slides successfully in temp/carousel-branded.")
