/**
 * schedule_single_post.cjs — Reusable Puppeteer LinkedIn scheduler.
 *
 * Schedules a single text+image post on LinkedIn by connecting to
 * an existing Chrome instance (via DevToolsActivePort).
 *
 * Usage:
 *   node schedule_single_post.cjs --caption "path/to/caption.txt" --date "07/22/2026" --time "9:00 AM"
 *   node schedule_single_post.cjs --caption "path/to/caption.txt" --image "path/to/image.png" --date "07/22/2026" --time "9:00 AM"
 */

const puppeteer = require('puppeteer-core');
const fs = require('fs');
const path = require('path');
const os = require('os');

// ─── Parse CLI args ─────────────────────────────────────────────────────────
function parseArgs() {
  const args = process.argv.slice(2);
  const parsed = {};
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--caption' && args[i + 1]) parsed.caption = args[++i];
    else if (args[i] === '--image' && args[i + 1]) parsed.image = args[++i];
    else if (args[i] === '--date' && args[i + 1]) parsed.date = args[++i];
    else if (args[i] === '--time' && args[i + 1]) parsed.time = args[++i];
  }
  if (!parsed.caption) {
    console.error('Usage: node schedule_single_post.cjs --caption <file> --date <MM/DD/YYYY> --time <H:MM AM/PM> [--image <file>]');
    process.exit(1);
  }
  if (!parsed.date || !parsed.time) {
    console.error('Error: --date and --time are required.');
    process.exit(1);
  }
  return parsed;
}

// ─── Shadow DOM helpers (proven pattern from schedule_post3.cjs) ─────────────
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
    // Remove messaging overlay that can block clicks
    await page.evaluate(() => {
      document.querySelectorAll('.msg-overlay-container, [class*="msg-overlay"], #msg-overlay').forEach(el => el.remove());
    });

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
      const tagAndClass = await page.evaluate(e => {
        return `${e.tagName} class="${e.className}" text="${e.innerText ? e.innerText.trim().substring(0, 30) : ''}"`;
      }, el);
      console.log(`  clickNativelyShadow: Found <${tagAndClass}>`);

      try {
        await page.evaluate(e => {
          e.focus();
          e.scrollIntoView({ block: 'center', inline: 'center' });
        }, el);
        await new Promise(r => setTimeout(r, 300));
      } catch (scrollErr) { /* ignore scroll errors */ }

      await el.click();
      await page.evaluate(e => e.click(), el);
      await el.dispose();
      return true;
    }
    return false;
  } catch (err) {
    console.error('  clickNativelyShadow error:', err.message);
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
  console.log(`  Typed ${value} into time combobox, waiting for suggestions...`);
  await new Promise(r => setTimeout(r, 1500));

  await page.keyboard.press('ArrowDown');
  await new Promise(r => setTimeout(r, 500));
  await page.keyboard.press('Enter');
  await el.dispose();
  await new Promise(r => setTimeout(r, 1000));
}

// ─── Find Chrome DevTools port ──────────────────────────────────────────────
function findChromePort() {
  const tmpDir = os.tmpdir();
  const dirs = fs.readdirSync(tmpDir).filter(name => name.startsWith('agent-browser-chrome-'));

  // Try DevToolsActivePort file first
  if (dirs.length > 0) {
    const latestDir = dirs.map(name => {
      const fullPath = path.join(tmpDir, name);
      return { path: fullPath, mtime: fs.statSync(fullPath).mtimeMs };
    }).sort((a, b) => b.mtime - a.mtime)[0].path;

    const portFile = path.join(latestDir, 'DevToolsActivePort');
    if (fs.existsSync(portFile)) {
      const content = fs.readFileSync(portFile, 'utf8');
      return content.split('\n')[0].trim();
    }
    console.log(`   DevToolsActivePort not found in ${latestDir}, falling back to port 9222`);
  } else {
    console.log('   No agent-browser-chrome directories found, falling back to port 9222');
  }

  // Fallback: use well-known debug port (Chrome 150+ may not write DevToolsActivePort)
  return '9222';
}

// ─── Main scheduling flow ───────────────────────────────────────────────────
(async () => {
  const args = parseArgs();

  // Read caption text
  const captionFile = path.resolve(args.caption);
  if (!fs.existsSync(captionFile)) {
    console.error(`Caption file not found: ${captionFile}`);
    process.exit(1);
  }
  const caption = fs.readFileSync(captionFile, 'utf8').trim();
  console.log(`Caption loaded (${caption.length} chars, ${caption.split(/\s+/).length} words)`);

  // Check image
  let imagePath = null;
  if (args.image) {
    imagePath = path.resolve(args.image);
    if (!fs.existsSync(imagePath)) {
      console.warn(`Warning: Image file not found: ${imagePath}. Proceeding without image.`);
      imagePath = null;
    }
  }

  const schedDate = args.date;
  const schedTime = args.time;
  const screenshotDir = path.join(__dirname, 'slack_downloads');
  if (!fs.existsSync(screenshotDir)) fs.mkdirSync(screenshotDir, { recursive: true });
  const prefix = path.join(screenshotDir, `auto_post_${Date.now()}`);

  try {
    // ── Connect to browser ──
    console.log('\n1. Connecting to Chrome...');
    const port = findChromePort();
    console.log(`   Found DevTools on port ${port}`);
    const browser = await puppeteer.connect({ browserURL: `http://127.0.0.1:${port}` });
    const pages = await browser.pages();
    const page = pages.find(p => p.url().includes('linkedin.com'));
    if (!page) {
      console.error('   ✗ No LinkedIn page found! Open LinkedIn in Chrome first.');
      process.exit(1);
    }
    await page.bringToFront();
    await page.setViewport({ width: 1280, height: 1200 });

    // Navigate to feed if needed
    if (!page.url().includes('linkedin.com/feed')) {
      console.log('   Navigating to LinkedIn feed...');
      try {
        await page.goto('https://www.linkedin.com/feed/', { waitUntil: 'domcontentloaded', timeout: 15000 });
      } catch (err) {
        console.log('   Navigation timeout, continuing:', err.message);
      }
    }
    await new Promise(r => setTimeout(r, 3000));

    // ── Close any open composers ──
    console.log('\n2. Checking for open composers...');
    const closedComposer = await page.evaluate(() => {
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
      const hasEditor = !!findEl(document.body, '.ql-editor');
      if (!hasEditor) return 'no-composer-found';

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
      if (dismissBtn) {
        dismissBtn.click();
        return 'clicked-dismiss';
      }
      return 'composer-found-but-no-dismiss-btn';
    });
    console.log(`   Composer check: ${closedComposer}`);
    if (closedComposer === 'clicked-dismiss') {
      await new Promise(r => setTimeout(r, 2000));
    }

    // ── Click "Start a post" ──
    console.log('\n3. Opening post composer...');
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

    // ── Type the caption ──
    console.log('\n4. Typing caption...');
    const editorEl = await getElementShadow(page, editorSelector);
    if (!editorEl) throw new Error('Editor not found');

    await page.evaluate((el) => {
      el.focus();
      document.execCommand('selectAll', false, null);
      document.execCommand('delete', false, null);
    }, editorEl);

    await new Promise(r => setTimeout(r, 1000));
    await page.keyboard.type(caption);
    await new Promise(r => setTimeout(r, 2000));
    await editorEl.dispose();

    // Verify caption populated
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
    console.log(`   Caption in editor: ${editorText ? editorText.length : 0} chars`);
    if (!editorText || editorText.length < 5) {
      throw new Error('Validation Failed: Post caption in editor is blank or too short!');
    }

    // ── Upload image (if provided) ──
    if (imagePath) {
      console.log(`\n5. Uploading image: ${path.basename(imagePath)}`);

      // Click the image/media button in the composer
      const clickedMedia = await clickNativelyShadow(page, (root) => {
        const modal = root.querySelector('.share-box, .artdeco-modal, [role="dialog"]');
        const container = modal || root;
        return Array.from(container.querySelectorAll('button')).find(
          b => {
            const label = b.getAttribute('aria-label') || '';
            return label.toLowerCase().includes('add a photo') ||
                   label.toLowerCase().includes('add media') ||
                   label.toLowerCase().includes('photo');
          }
        );
      });

      if (clickedMedia) {
        await new Promise(r => setTimeout(r, 2000));
      }

      // Find file input and upload
      const fileInputFound = await page.evaluate((imgPath) => {
        function findInput(root) {
          if (!root) return null;
          const input = root.querySelector('input[type="file"]');
          if (input) return input;
          const walker = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT, null, false);
          let node;
          while (node = walker.nextNode()) {
            if (node.shadowRoot) {
              const found = findInput(node.shadowRoot);
              if (found) return found;
            }
          }
          return null;
        }
        return !!findInput(document.body);
      });

      if (fileInputFound) {
        const fileInput = await getElementShadow(page, 'input[type="file"]');
        if (fileInput) {
          await fileInput.uploadFile(imagePath);
          await fileInput.dispose();
          console.log('   ✓ Image uploaded');
          await new Promise(r => setTimeout(r, 4000)); // Wait for upload processing
        }
      } else {
        console.log('   ⚠ File input not found. Posting without image.');
      }
    } else {
      console.log('\n5. No image provided, skipping upload.');
    }

    await page.screenshot({ path: `${prefix}_draft.png` });
    console.log(`   Screenshot: ${prefix}_draft.png`);

    // ── Open schedule settings ──
    console.log('\n6. Opening schedule settings...');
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
    if (!clickedScheduleIcon) throw new Error('Could not find Schedule icon');
    await new Promise(r => setTimeout(r, 3000));

    // ── Set date and time ──
    console.log(`\n7. Setting schedule: ${schedDate} at ${schedTime}`);
    await fillFieldShadow(page, 'input[placeholder*="Date"], input[aria-label*="date"], input[id*="date"]', schedDate);
    await fillTimeComboboxShadow(page, 'input[placeholder*="Time"], input[aria-label*="time"], input[id*="time"], input[role="combobox"]', schedTime);

    await page.screenshot({ path: `${prefix}_schedule.png` });
    console.log(`   Screenshot: ${prefix}_schedule.png`);

    // ── Click Next ──
    console.log('\n8. Clicking Next...');
    const clickedNext = await clickNativelyShadow(page, (root) => {
      return Array.from(root.querySelectorAll('button')).find(
        b => b.innerText && b.innerText.trim() === 'Next'
      );
    });
    if (!clickedNext) throw new Error('Could not click Next in schedule modal');
    await new Promise(r => setTimeout(r, 3000));

    await page.screenshot({ path: `${prefix}_final.png` });
    console.log(`   Screenshot: ${prefix}_final.png`);

    // ── Click Schedule ──
    console.log('\n9. Clicking Schedule...');
    const clickedScheduleFinal = await clickNativelyShadow(page, (root) => {
      return Array.from(root.querySelectorAll('button')).find(
        b => b.innerText && b.innerText.trim() === 'Schedule'
      );
    });
    if (!clickedScheduleFinal) throw new Error("Could not find final 'Schedule' button");

    console.log('   Waiting for scheduling to complete...');
    await new Promise(r => setTimeout(r, 6000));

    // ── Verify success ──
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
    if (!isClosed) throw new Error('Composer did not close. Scheduling might have failed!');

    console.log(`\n✅ Successfully scheduled post for ${schedDate} at ${schedTime}!`);
    process.exit(0);

  } catch (err) {
    console.error('\n✗ Scheduling Failed:', err.message);
    try {
      const port = findChromePort();
      const browser = await puppeteer.connect({ browserURL: `http://127.0.0.1:${port}` });
      const pages = await browser.pages();
      const page = pages.find(p => p.url().includes('linkedin.com'));
      if (page) {
        await page.screenshot({ path: `${prefix}_error.png` });
        console.log(`   Error screenshot: ${prefix}_error.png`);
      }
    } catch (e) {
      console.error('   Could not capture error screenshot:', e.message);
    }
    process.exit(1);
  }
})();
