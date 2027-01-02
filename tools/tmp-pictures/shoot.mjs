// Temporary: opens staging's build (3101, "before") and this branch's (3102, "after") and takes the
// same pictures of both. Also lists every painted colour, for a comparison no eye could make.
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync } from 'node:fs';
const { chromium } = createRequire(process.env.PW_DIR + '/')('playwright');
const OUT = process.env.OUT, BRAND = process.env.BRAND;
const flight = 'offerId=off_1&origin=ICN&destination=NRT&departureDate=2027-02-10&currency=USD&totalAmount=214&adults=1';
const hotel = 'hotelId=h1&offerId=o0b&hotelName=Lotte%20Hotel%20Seoul&hotelCity=Seoul&hotelAddress=30%20Eulji-ro&roomName=Superior%20Double&checkIn=2027-02-10&checkOut=2027-02-12&adults=2&rooms=1&totalPrice=330&currency=USD&hotelImage=%2Fimages%2Fdestinations%2Fjeju-island.jpg';
const stay = 'destination=Seoul&countryCode=KR&checkIn=2027-02-10&checkOut=2027-02-12&adults=2&children=0&rooms=1';
const PAGES = [
    ['home', '/'], ['login', '/login'], ['register', '/register'], ['flights', '/flights'], ['hotels', '/search'],
    ['flight-results', '/flights/search?origin=ICN&destination=NRT&depart=2027-02-10&tripType=one-way&adults=1&cabin=economy'],
    ['hotel-results', `/search?${stay}&view=list&lat=37.56&lng=126.98`],
    ['property', `/property/h1?${stay}`, { full: true }],
    ['checkout-flight', `/checkout?${flight}`, { full: true }], ['checkout-hotel', `/checkout?${hotel}`, { full: true }],
    ['account', '/account', { auth: true }], ['trips', '/trips', { auth: true }], ['help', '/help'], ['about', '/about'],
];
for (const y of [700, 1400, 2100, 2800, 3500]) PAGES.push([`property-at-${y}`, `/property/h1?${stay}`, { at: y }]);
const ONLY = ['hotel-results', 'flight-results', 'trips', ...PAGES.map(([n]) => n).filter((n) => n.startsWith('property-at'))];
const VIEWS = [['desktop', 1440, 900], ['phone', 390, 844]];
const paint = () => {
    const out = [];
    const props = ['color', 'backgroundColor', 'backgroundImage', 'borderTopColor', 'borderBottomColor', 'borderLeftColor', 'boxShadow', 'fill', 'stroke', 'outlineColor', 'filter', 'accentColor', 'caretColor'];
    for (const el of document.querySelectorAll('body *')) {
        if (['SCRIPT', 'STYLE', 'NOSCRIPT'].includes(el.tagName)) continue;
        const r = el.getBoundingClientRect();
        for (const pseudo of [null, '::before', '::after']) {
            const s = getComputedStyle(el, pseudo);
            if (pseudo && (s.content === 'none' || s.content === 'normal')) continue;
            out.push([el.tagName + (pseudo ?? ''), String(el.getAttribute('class') ?? '').slice(0, 140), (el.childElementCount ? '' : el.textContent ?? '').trim().slice(0, 30), r.width > 0 && r.height > 0 ? 1 : 0, ...props.map((p) => s[p])]);
        }
    }
    return out;
};
const browser = await chromium.launch({ channel: 'chrome' });
const log = [];
const jobs = [];
for (const theme of ['light', 'dark']) for (const [view, width, height] of VIEWS) for (const [when, port] of [['before', 3101], ['control', 3101], ['after', 3102]]) jobs.push({ theme, view, width, height, when, port });
await Promise.all([0, 1, 2, 3].map(async () => {
    for (let job; (job = jobs.shift());) {
        const { theme, view, width, height, when, port } = job;
        for (const [name, path, opts = {}] of PAGES.filter(([n]) => ONLY.includes(n))) {
            const context = await browser.newContext({ viewport: { width, height }, reducedMotion: 'reduce', timezoneId: 'Asia/Seoul', locale: BRAND === 'AirangGo' ? 'ko-KR' : 'en-US', isMobile: view === 'phone', hasTouch: view === 'phone' });
            await context.addInitScript((t) => localStorage.setItem('theme', t), theme);
            if (opts.auth) await context.addCookies([{ name: 'access_token', value: 'sample', domain: 'localhost', path: '/' }]);
            const page = await context.newPage();
            const key = `${BRAND}-${name}-${theme}-${view}-${when}`;
            page.on('pageerror', (e) => log.push(`${key} pageerror ${e.message.slice(0, 200)}`));
            page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource|CORS|net::/.test(m.text())) log.push(`${key} console ${m.text().slice(0, 200)}`); });
            try {
                await page.goto(`http://localhost:${port}${path}`, { waitUntil: 'load', timeout: 30000 });
                await page.waitForTimeout(5000);
                if (opts.at) { await page.evaluate((y) => scrollTo({ top: y, behavior: 'instant' }), opts.at); await page.waitForTimeout(2000); }
                if (opts.full) { await page.evaluate(async () => { for (let y = 0; y < document.body.scrollHeight; y += 300) { scrollTo({ top: y, behavior: 'instant' }); await new Promise((r) => setTimeout(r, 500)); } scrollTo({ top: 0, behavior: 'instant' }); }); await page.waitForTimeout(1500); }
                mkdirSync(`${OUT}/${when}`, { recursive: true });
                await page.screenshot({ path: `${OUT}/${when}/${name}-${theme}-${view}.png`, fullPage: Boolean(opts.full), animations: 'disabled', caret: 'hide' });
                writeFileSync(`${OUT}/${when}/${name}-${theme}-${view}.json`, JSON.stringify(await page.evaluate(paint)));
                log.push(`${key} ok ${new URL(page.url()).pathname}`);
            } catch (e) { log.push(`${key} FAILED ${String(e).slice(0, 200)}`); }
            await context.close();
        }
    }
}));
await browser.close();
writeFileSync(`${OUT}/log.txt`, log.sort().join('\n'));
console.log(log.filter((l) => !/ ok /.test(l)).join('\n') || 'no page errors');
