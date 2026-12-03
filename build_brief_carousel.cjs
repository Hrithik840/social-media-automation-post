const puppeteer = require('puppeteer-core');
const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

(async () => {
    console.log("Generating HTML slides first...");
    execSync('py generate_brief_carousel.py', { cwd: __dirname });

    const d = "20260716";
    const outDir = path.resolve(__dirname, `./carousel-routine/output/${d}/carousel-branded`);
    fs.mkdirSync(outDir, { recursive: true });

    console.log("Launching Chrome using puppeteer-core in headless mode...");
    const browser = await puppeteer.launch({
        executablePath: "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
        headless: true,
        args: [
          '--no-sandbox',
          '--disable-setuid-sandbox',
          '--disable-gpu',
          '--disable-dev-shm-usage',
          '--use-mock-keychain',
          '--password-store=basic',
          '--disable-extensions',
          '--disable-component-update',
          '--no-default-browser-check'
        ]
    });
    const page = await browser.newPage();
    await page.setViewport({ width: 1080, height: 1080, deviceScaleFactor: 2 });

    // Process all 10 slides
    for (let i = 1; i <= 10; i++) {
        const slideName = i < 10 ? `slide-0${i}` : `slide-${i}`;
        const slidePath = `file://${path.resolve(__dirname, './carousel-routine/temp/carousel-branded/' + slideName + '.html')}`;
        await page.goto(slidePath, { waitUntil: 'networkidle0' });
        const pngPath = `${outDir}/${slideName}.png`;
        await page.screenshot({ path: pngPath });
        console.log(`Generated ${pngPath}`);
    }

    // Compile into PDF
    const pdfHtmlPath = `${outDir}/carousel.html`;
    let pdfHtml = `<html><body style="margin:0;padding:0;">`;
    for (let i = 1; i <= 10; i++) {
        const slideName = i < 10 ? `slide-0${i}` : `slide-${i}`;
        pdfHtml += `<img src="file://${path.resolve(outDir + '/' + slideName + '.png')}" style="width:1080px;height:1080px;display:block;page-break-after:always;">`;
    }
    pdfHtml += `</body></html>`;
    fs.writeFileSync(pdfHtmlPath, pdfHtml);

    await page.goto(`file://${path.resolve(pdfHtmlPath)}`, { waitUntil: 'networkidle0' });
    const pdfPath = `${outDir}/brief-carousel-${d}.pdf`;
    await page.pdf({ 
        path: pdfPath, 
        width: 1080,
        height: 1080,
        printBackground: true 
    });
    console.log(`Generated PDF at ${pdfPath}`);

    // Also copy to slack_downloads so the scheduler can find it
    const destDir = path.resolve(__dirname, './slack_downloads');
    fs.mkdirSync(destDir, { recursive: true });
    const finalPdfPath = path.join(destDir, `brief-carousel-${d}.pdf`);
    fs.copyFileSync(pdfPath, finalPdfPath);
    console.log(`Copied PDF to ${finalPdfPath}`);

    await browser.close();
    console.log("Carousel build complete!");
})();
