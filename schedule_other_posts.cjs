const puppeteer = require('puppeteer-core');
const fs = require('fs');
const os = require('os');
const path = require('path');

async function getElementShadow(page, selector) {
  const handle = await page.evaluateHandle((sel) => {
    function findEl(root) {
      if (!root) return null;
      const el = root.querySelector(sel);
      if (el) return el;
      const walker = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT, null, false);
      let node;
      while (node = walker.nextNode()) {
        if (node.shadowRoot) {
          const found = findEl(node.shadowRoot);
          if (found) return found;
        }
      }
      return null;
    }
    return findEl(document.body);
  }, selector);
  return handle.asElement();
}

async function waitForSelectorShadow(page, selector, timeout = 15000) {
  const startTime = Date.now();
  while (Date.now() - startTime < timeout) {
    const el = await getElementShadow(page, selector);
    if (el) {
      await el.dispose();
      return true;
    }
    await new Promise(r => setTimeout(r, 500));
  }
  throw new Error(`Timeout waiting for shadow selector: ${selector}`);
}

async function clickNativelyShadow(page, finderFn) {
  try {
    const handle = await page.evaluateHandle((finder) => {
      const fn = new Function('return ' + finder)();
      function findInShadow(root) {
        if (!root) return null;
        const res = fn(root);
        if (res) return res;
        const walker = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT, null, false);
        let node;
        while (node = walker.nextNode()) {
          if (node.shadowRoot) {
            const found = findInShadow(node.shadowRoot);
            if (found) return found;
          }
        }
        return null;
      }
      return findInShadow(document.body);
    }, finderFn.toString());

    const el = handle.asElement();
    if (el) {
      await page.evaluate(e => e.focus(), el);
      await el.click();
      await page.evaluate(e => e.click(), el);
      await el.dispose();
      return true;
    }
    return false;
  } catch (err) {
    console.error("clickNativelyShadow error:", err);
    return false;
  }
}

async function fillFieldShadow(page, selector, value) {
  const el = await getElementShadow(page, selector);
  if (!el) throw new Error(`Could not find element to fill: ${selector}`);
  
  await page.evaluate((input) => {
    input.focus();
    input.select();
  }, el);
  
  await new Promise(r => setTimeout(r, 500));
  await page.keyboard.press('Backspace');
  
  await new Promise(r => setTimeout(r, 500));
  await page.keyboard.type(value);
  await page.keyboard.press('Enter');
  await new Promise(r => setTimeout(r, 200));
  await page.keyboard.press('Escape');
  await new Promise(r => setTimeout(r, 200));
  await page.keyboard.press('Tab');
  await el.dispose();
  await new Promise(r => setTimeout(r, 1000));
}

async function fillTimeComboboxShadow(page, selector, value) {
  const el = await getElementShadow(page, selector);
  if (!el) throw new Error(`Could not find combobox element to fill: ${selector}`);
  
  await page.evaluate((input) => {
    input.focus();
    input.select();
  }, el);
  
  await new Promise(r => setTimeout(r, 500));
  await page.keyboard.press('Backspace');
  
  await new Promise(r => setTimeout(r, 500));
  await page.keyboard.type(value);
  console.log(`Typed ${value} into time combobox, waiting for suggestions...`);
  await new Promise(r => setTimeout(r, 1500));
  
  await page.keyboard.press('ArrowDown');
  await new Promise(r => setTimeout(r, 500));
  await page.keyboard.press('Enter');
  await el.dispose();
  await new Promise(r => setTimeout(r, 1000));
}

(async () => {
    const posts = [
    {
      id: 1,
      date: '07/15/2026',
      time: '9:15 AM',
      caption: `There's an AI email tool that actually sounds like you.

Most automated email drafts feel dry, robotic, and completely obvious. They save time but end up hurting your professional relationships because people immediately realize they are reading machine-generated text.

Superhuman's new auto-draft feature takes a different approach. Instead of writing a generic template, it analyzes your personal writing history, email tone, and past correspondence to generate a custom draft before you even open the message.

In testing, the draft replies matched the user's conversational style so closely that they required almost no manual editing. You simply open the draft, verify the content, and hit send.

The tool is built directly into Superhuman's premium service. For managers and professionals spending two hours a day on routine email follow-ups, it shifts the daily workflow from writing to quick editing.

It is a paid service, but for high-volume professionals, the time saved easily outweighs the monthly cost.

How many hours a week does your team spend drafting routine follow-ups that could be handled by a smart email assistant?

Tool featured: Superhuman Auto-Draft
Source: TechCrunch AI
Archetype: Tool Spotlight | Emotion: WOW
Why this works: Focuses on immediate, high-payoff email auto-drafting for busy professionals.
Word count: 180 words`
    },
    {
      id: 3,
      date: '07/15/2026',
      time: '12:15 PM',
      caption: `New York just halted all new data centers, and it exposes the massive physical cost of the AI boom.

While everyone talks about AI software, the technology runs on massive physical server farms that eat electricity and water at an unsustainable rate.

New York state officials halted new approvals because the building boom threatens to raise utility bills for local residents and strain water supplies used to cool the hot machines.

A single data center can consume as much electricity as a small city. When states halt construction, they are choosing local grid stability over rapid tech expansion.

For professionals, this means the future of AI is not just about writing better code, it is about energy availability. We are running out of power to run the models.

The major caveat is that building green energy infrastructure takes years. Until we build new power grids, AI scaling will hit a hard physical ceiling, which might keep model prices high.

Should local communities have the right to veto data centers even if it slows down national tech development?

Story/announcement: New York halts data center construction
Source: TechCrunch AI
Archetype: Plain English Breakdown | Emotion: OHHH
Why this works: Connects the abstract software boom to real-world power grid stability.
Word count: 180 words`
    },
    {
      id: 4,
      date: '07/15/2026',
      time: '3:15 PM',
      caption: `Clem Delangue says the real AI race is moving away from tech giants to open source models.

Most companies start by paying tech giants for access to their systems, but Hugging Face's chief executive says enterprises are rapidly shifting to free, open-source models that they run on their own servers.

This shift is flying under the radar because headlines focus on massive funding rounds for private tech labs.

Running open models gives you complete ownership of your data, zero subscription fees, and no risk of your provider changing the rules overnight.

At FounderWing, we are seeing more teams transition to open architectures to secure their customer data and slash operating costs.

If you run a business, setting up an open-source model on your own servers this week gives you a permanent cost advantage that competitors using paid services cannot match.

Has your team started exploring open models, or are you still relying entirely on paid models from tech giants?

Tool featured: Hugging Face Open-Source Models
Source: TechCrunch AI
Archetype: Unfair Advantage | Emotion: WOW
Why this works: Shows how running open-source models gives businesses a massive cost and data security edge.
Word count: 165 words`
    },
    {
      id: 5,
      date: '07/15/2026',
      time: '6:15 PM',
      caption: `Adam Mosseri says companies will soon manage AI query budgets the same way they manage payroll.

Most companies currently let employees use AI tools without limits, but the Instagram head predicts that engineers and knowledge workers will soon face caps on how much they spend on AI queries.

AI is no longer a free experiment. Running complex requests on advanced models costs money, and when a team of 100 people queries the system all day, the bill adds up fast.

This changes what makes an employee valuable. The talent is no longer just getting the AI to write code, it is getting the result using the fewest requests possible.

You will be measured on your query efficiency. The professionals who can design low-cost workflows will be promoted over those who spam expensive systems.

Start auditing your query usage today. Switch to smaller, free models for simple formatting tasks and save the expensive systems only for complex logic.

How does your company track the cost of the AI tools your team uses daily?

Profession/sector affected: Knowledge Workers / Engineers
Source: TechCrunch AI
Archetype: Career/Income | Emotion: WTF→OHHH
Why this works: Reconstructs a major workplace shift where cost-efficient query usage is the new career differentiator.
Word count: 180 words`
    },
    {
      id: 6,
      date: '07/15/2026',
      time: '9:15 PM',
      caption: `Satya Nadella just issued a warning that proprietary AI models are acting like Trojan horses for businesses.

When tech giants offer to host your company's proprietary data inside their closed models, they aren't just selling you a tool. They are building a permanent lock-in.

Once your customer database, sales records, and internal workflows are embedded in their proprietary systems, switching to a competitor becomes impossible.

The hot take is that building your company's core operations on closed-source software is a major strategic risk. You are handing the keys to your business to a handful of tech giants.

At FounderWing, we help builders design modular, open systems so they aren't held hostage by a single model provider.

True operational independence means owning your model infrastructure, not renting it month-to-month.

Is your business actively taking steps to avoid vendor lock-in with major AI providers?

Take: Proprietary models act like Trojan horses designed to build permanent vendor lock-in.
Source: TechCrunch AI
Archetype: Hot Take | Emotion: WTF
Why this works: Challenges the consensus strategy of relying entirely on closed model tech giants.
Word count: 155 words`
    },
    {
      id: 7,
      date: '07/16/2026',
      time: '12:15 AM',
      caption: `Steal this 2-step audit before your company caps your AI budget.

With Meta predicting capped AI budgets for employees, query efficiency is the new career skill.

1. The 80/20 Rule: Use free, open models for formatting and basic editing. Save premium models only for complex logic and reasoning tasks.

2. Context Capping: Never upload a 100-page document if you only need answers from a single chapter. Large files eat your budget 10x faster.

Make this shift this week to prove you can manage AI resources before your company forces a cap.

Save this.

Which of these two limits would save your team the most AI spend?

What's being shared: AI Token Budget Audit
Source: TechCrunch AI
Archetype: Steal This | Emotion: YAY
Why this works: Delivers high-altitude query efficiency advice that readers can apply instantly.
Word count: 110 words`
    }
  ];

  try {
    console.log("Locating active devtools port...");
        const tmpDir = os.tmpdir();
    const dirs = fs.readdirSync(tmpDir).filter(name => name.startsWith('agent-browser-chrome-'));
    let port = '9222';
    if (dirs.length === 0) {
      console.log('No agent-browser-chrome directories found in tmp. Falling back to default debugging port 9222...');
    } else {
      const latestDir = dirs.map(name => {
        const fullPath = path.join(tmpDir, name);
        return { path: fullPath, mtime: fs.statSync(fullPath).mtimeMs };
      }).sort((a, b) => b.mtime - a.mtime)[0].path;
      const portFile = path.join(latestDir, 'DevToolsActivePort');
      const content = fs.readFileSync(portFile, 'utf8');
      port = content.split('
')[0].trim();
    }
    console.log(`Connecting to browser on port ${port}...`);
    const browser = await puppeteer.connect({ browserURL: `http://127.0.0.1:${port}` });
    const pages = await browser.pages();
    const page = pages.find(p => p.url().includes('linkedin.com/feed'));
    if (!page) {
      console.error("LinkedIn feed page not found!");
      process.exit(1);
    }
    await page.bringToFront();
    await page.setViewport({ width: 1280, height: 1200 });

    for (const post of posts) {
      console.log(`\n==========================================`);
      console.log(`Scheduling Post ${post.id}: Date=${post.date}, Time=${post.time}`);
      console.log(`==========================================`);
      const prefix = path.join(__dirname, 'slack_downloads', `post_other_${post.id}`);

      // ALWAYS navigate/reload to feed home page to guarantee a clean slate and close all modals
      console.log("Navigating to feed home page...");
      try {
        await page.goto('https://www.linkedin.com/feed/', { waitUntil: 'domcontentloaded', timeout: 15000 });
      } catch (err) {
        console.log("Navigation timeout/error, continuing:", err.message);
      }
      await new Promise(r => setTimeout(r, 3000));

      // Close open composer
      console.log("Checking and closing any open composers first...");
      await page.evaluate(() => {
        function findDismissBtn(root) {
          if (!root) return null;
          const btn = Array.from(root.querySelectorAll('button')).find(
            b => {
              const label = b.getAttribute('aria-label') || '';
              const txt = b.innerText || '';
              const cls = b.className || '';
              return label.includes('Dismiss') || 
                     txt.includes('Dismiss') ||
                     label.toLowerCase() === 'close' ||
                     cls.includes('close-button');
            }
          );
          if (btn) return btn;
          const walker = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT, null, false);
          let node;
          while (node = walker.nextNode()) {
            if (node.shadowRoot) {
              const found = findDismissBtn(node.shadowRoot);
              if (found) return found;
            }
          }
          return null;
        }
        const dismissBtn = findDismissBtn(document.body);
        if (dismissBtn) dismissBtn.click();
      });
      await new Promise(r => setTimeout(r, 2000));

      console.log("Clicking 'Start a post'...");
      const clickStartPost = await clickNativelyShadow(page, (root) => {
        return Array.from(root.querySelectorAll('*')).find(
          el => (el.tagName === 'BUTTON' || el.getAttribute('role') === 'button' || el.getAttribute('aria-label') === 'Start a post') &&
                el.innerText && el.innerText.trim().includes('Start a post')
        );
      });
      if (!clickStartPost) throw new Error("Could not find 'Start a post' button");

      const editorSelector = '.ql-editor, [contenteditable="true"]';
      await waitForSelectorShadow(page, editorSelector, 15000);
      await new Promise(r => setTimeout(r, 1000));

      const editorEl = await getElementShadow(page, editorSelector);
      if (!editorEl) throw new Error("Editor not found");

      console.log("Focusing and clearing editor...");
      await page.evaluate((el) => {
        el.focus();
        document.execCommand('selectAll', false, null);
        document.execCommand('delete', false, null);
      }, editorEl);
      await new Promise(r => setTimeout(r, 1000));

      console.log("Typing caption...");
      await page.keyboard.type(post.caption);
      await new Promise(r => setTimeout(r, 2000));
      await editorEl.dispose();

      // Verify caption
      const editorText = await page.evaluate(() => {
        function findText(root) {
          const el = root.querySelector('.ql-editor');
          if (el) return el.innerText.trim();
          const walker = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT, null, false);
          let node;
          while (node = walker.nextNode()) {
            if (node.shadowRoot) {
              const txt = findText(node.shadowRoot);
              if (txt) return txt;
            }
          }
          return null;
        }
        return findText(document.body);
      });
      console.log("Caption text in editor (length):", editorText ? editorText.length : 0);
      if (!editorText || editorText.length < 5) {
        throw new Error("Validation Failed: Post caption in editor is blank or too short!");
      }

      await page.screenshot({ path: `${prefix}_draft.png` });

      console.log("Opening Schedule Settings...");
      const clickedScheduleIcon = await clickNativelyShadow(page, (root) => {
        const modal = root.querySelector('.share-box, .artdeco-modal, [role="dialog"]');
        const container = modal || root;
        const buttons = Array.from(container.querySelectorAll('button'));
        const postBtn = buttons.find(b => b.innerText && b.innerText.trim() === 'Post');
        if (postBtn && postBtn.previousElementSibling) {
          return postBtn.previousElementSibling;
        }
        return buttons.find(b => {
          const label = b.getAttribute('aria-label') || '';
          return label.includes('Schedule');
        });
      });
      if (!clickedScheduleIcon) throw new Error("Could not find Schedule icon");
      await new Promise(r => setTimeout(r, 3000));

      console.log(`Setting date/time values...`);
      await fillFieldShadow(page, 'input[placeholder*="Date"], input[aria-label*="date"], input[id*="date"]', post.date);
      await fillTimeComboboxShadow(page, 'input[placeholder*="Time"], input[aria-label*="time"], input[id*="time"], input[role="combobox"]', post.time);

      await page.screenshot({ path: `${prefix}_schedule_settings.png` });

      console.log("Saving schedule settings (clicking Next)...");
      const clickedNext = await clickNativelyShadow(page, (root) => {
        return Array.from(root.querySelectorAll('button')).find(
          b => b.innerText && b.innerText.trim() === 'Next'
        );
      });
      if (!clickedNext) throw new Error("Could not click Next in schedule modal");
      await new Promise(r => setTimeout(r, 3000));

      await page.screenshot({ path: `${prefix}_final_draft.png` });

      console.log("Clicking final 'Schedule' button...");
      const clickedScheduleFinal = await clickNativelyShadow(page, (root) => {
        return Array.from(root.querySelectorAll('button')).find(
          b => b.innerText && b.innerText.trim() === 'Schedule'
        );
      });
      if (!clickedScheduleFinal) throw new Error("Could not find final 'Schedule' button");
      
      console.log("Waiting 6s for scheduling process to complete...");
      await new Promise(r => setTimeout(r, 6000));

      // Verify closed
      const isClosed = await page.evaluate(() => {
        function findEl(root, sel) {
          if (!root) return null;
          const el = root.querySelector(sel);
          if (el) return el;
          const walker = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT, null, false);
          let node;
          while (node = walker.nextNode()) {
            if (node.shadowRoot) {
              const found = findEl(node.shadowRoot, sel);
              if (found) return found;
            }
          }
          return null;
        }
        return !findEl(document.body, '.ql-editor');
      });
      if (!isClosed) throw new Error("composer editor did not close. Scheduling might have failed!");
      
      console.log(`✓ Successfully scheduled Post ${post.id}!`);
    }

    console.log("\n✓ ALL OTHER TEXT POSTS HAVE BEEN SCHEDULED SUCCESSFULLY!");
    process.exit(0);

  } catch (err) {
    console.error("Automator Exception:", err);
    process.exit(1);
  }
})();
