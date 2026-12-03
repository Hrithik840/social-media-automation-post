const puppeteer = require('puppeteer-core');
const { execSync } = require('child_process');
const path = require('path');

(async () => {
  try {
    console.log("==========================================================");
    KeepRunning = true;
    
    // Use the Puppeteer from local node_modules
    const projectPuppeteer = require('puppeteer');
    
    console.log("Launching Chromium browser...");
    const browser = await projectPuppeteer.launch({
      headless: false,
      defaultViewport: null,
      args: [
        '--remote-debugging-port=9222',
        '--no-sandbox',
        '--disable-setuid-sandbox'
      ]
    });
    
    console.log("Browser opened successfully!");
    console.log("Opening LinkedIn login page...");
    
    const page = (await browser.pages())[0] || await browser.newPage();
    await page.goto('https://www.linkedin.com/login?session_redirect=https%3A%2F%2Fwww.linkedin.com%2Ffeed%2F');
    
    console.log("\n==========================================================");
    console.log("ACTION REQUIRED FOR USER:");
    console.log("Please find the newly-opened Chromium window and log in to LinkedIn.");
    console.log("The script will automatically detect when you are logged in and start scheduling.");
    console.log("==========================================================\n");
    
    // Poll the page URL to detect successful login
    const checkLoginInterval = setInterval(async () => {
      try {
        const url = page.url();
        const title = await page.title();
        
        if (url.includes('linkedin.com/feed')) {
          clearInterval(checkLoginInterval);
          console.log("🎉 SUCCESS: Login detected! LinkedIn feed is active.");
          console.log("Starting scheduling script...");
          
          try {
            // Run schedule_all_posts.cjs using node
            const scheduleScript = path.resolve(__dirname, 'schedule_all_posts.cjs');
            console.log(`Executing: node ${scheduleScript}`);
            
            // Execute the scheduling script synchronously so we capture output
            execSync(`node "${scheduleScript}"`, { stdio: 'inherit', env: { ...process.env, Path: "C:\\Users\\goluk\\.cache\codex-runtimes\\codex-primary-runtime\\dependencies\\node\\bin;" + process.env.Path } });
            
            console.log("🎉 Scheduling completed successfully!");
          } catch (scheduleErr) {
            console.error("Error during scheduling:", scheduleErr.message);
          } finally {
            console.log("Closing browser...");
            await browser.close();
            process.exit(0);
          }
        }
      } catch (err) {
        // Ignore errors if browser is closing/navigating
      }
    }, 2000);
    
  } catch (err) {
    console.error("Initialization error:", err);
    process.exit(1);
  }
})();
