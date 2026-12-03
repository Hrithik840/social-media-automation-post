const puppeteer = require('puppeteer-core');

(async () => {
  try {
    console.log("Launching regular Chrome with debugging port 9222 and your profile...");
    const browser = await puppeteer.launch({
      executablePath: "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
      headless: false,
      defaultViewport: null,
      userDataDir: "C:\\Users\\goluk\\AppData\\Local\\Google\\Chrome\\User Data",
      args: [
        '--remote-debugging-port=9222',
        '--no-sandbox',
        '--disable-setuid-sandbox'
      ]
    });
    console.log("Chrome launched successfully!");
    console.log("You should see your regular Chrome open with all your tabs and accounts.");
    
    const pages = await browser.pages();
    let hasLinkedin = false;
    for (const p of pages) {
      if (p.url().includes('linkedin.com')) {
        hasLinkedin = true;
        await p.bringToFront();
      }
    }
    
    if (!hasLinkedin) {
      console.log("Opening LinkedIn feed in a new tab...");
      const page = await browser.newPage();
      await page.goto('https://www.linkedin.com/feed/');
    }
    
    console.log("Keep this runner process open. Press Ctrl+C to terminate Chrome when done.");
    await new Promise(() => {});
  } catch (err) {
    console.error("Error launching Chrome:", err);
    process.exit(1);
  }
})();
