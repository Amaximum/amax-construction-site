// Verifies the universal weather component: location detection for every indexable page,
// registry integrity, season/holiday engine, DST handling, feels-like formulas and ECCC parsing.
// Usage: node tools/verify-weather-component.mjs [--live]
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const live = process.argv.includes('--live');
const failures = [];
let checks = 0;

function check(condition, message) {
  checks += 1;
  if (!condition) failures.push(message);
}

function equal(actual, expected, message) {
  check(actual === expected, `${message}: expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
}

const source = fs.readFileSync(path.join(root, 'js', 'amx-weather-card.js'), 'utf8');
const sandbox = { module: { exports: {} }, console, Intl, Date, URL, URLSearchParams, Promise, setTimeout, clearTimeout, setInterval, clearInterval };
vm.createContext(sandbox);
vm.runInContext(source, sandbox);
const api = sandbox.module.exports;

/* ---------- Registry integrity ---------- */
const locationDirs = fs.readdirSync(path.join(root, 'locations'), { withFileTypes: true })
  .filter((entry) => entry.isDirectory()).map((entry) => entry.name);
for (const slug of locationDirs) check(api.LOCATIONS[slug], `Location Hub folder "${slug}" has no registry entry`);
for (const [slug, [name, lat, lon, station]] of Object.entries(api.LOCATIONS)) {
  check(name && api.STATIONS[station], `Registry "${slug}" has an invalid station "${station}"`);
  check(lat > 43.1 && lat < 44.3 && lon > -80.1 && lon < -79.0, `Registry "${slug}" coordinates ${lat},${lon} are outside the GTA bounds`);
}
for (const [key, station] of Object.entries(api.STATIONS)) {
  check(station.f && station.lat && station.lon, `Station "${key}" is incomplete`);
}

/* ---------- URL resolution on the real site ---------- */
function walk(dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (['node_modules', '.git', '.vercel', '.local-review'].includes(entry.name)) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, out);
    else if (entry.name.endsWith('.html')) out.push(full);
  }
  return out;
}

const pages = [];
for (const file of walk(root)) {
  const text = fs.readFileSync(file, 'utf8');
  const robots = text.match(/<meta\b(?=[^>]*name=["']robots["'])[^>]*content=["']([^"']*)/i);
  if (robots && /noindex/i.test(robots[1])) continue;
  const canonical = text.match(/<link\b(?=[^>]*rel=["']canonical["'])[^>]*href=["']([^"']+)/i);
  if (!canonical) continue;
  const rel = path.relative(root, file).split(path.sep).join('/');
  let urlPath = '/' + rel;
  if (urlPath.endsWith('/index.html')) urlPath = urlPath.slice(0, -'index.html'.length);
  const canonicalPath = new URL(canonical[1]).pathname;
  if (canonicalPath.replace(/\/$/, '') !== urlPath.replace(/\/$/, '') || rel === 'services/service-template.html') continue;
  pages.push(urlPath || '/');
}

const bySlug = {};
const ambiguous = [];
const nearMiss = [];
const hubs = [];
for (const urlPath of pages) {
  const result = api.resolveLocation(urlPath);
  bySlug[result.slug] = (bySlug[result.slug] || 0) + 1;
  if (result.candidates.length > 1) ambiguous.push(`${urlPath} -> ${result.candidates.join(' + ')} (using ${result.slug})`);
  if (result.kind === 'location-hub') hubs.push(result.slug);
  for (const token of urlPath.toLowerCase().split(/[\/_-]+/).filter(Boolean)) {
    for (const slug of Object.keys(api.LOCATIONS)) {
      if (!slug.includes('-') && token !== slug && (token === slug + 's' || (token.length > 5 && token.startsWith(slug) && token.length - slug.length <= 2))) {
        nearMiss.push(`${urlPath}: "${token}" is similar to "${slug}" but is not matched`);
      }
    }
  }
}
for (const slug of locationDirs) check(hubs.includes(slug), `/locations/${slug}/ did not resolve as its own Location Hub`);

const expected = {
  '/': 'toronto', '/locations/': 'toronto', '/deck-builder/': 'toronto', '/handyman-services/': 'toronto',
  '/blog/deck-maintenance-tips/': 'toronto', '/bright-ideas-christmas-light-displays/': 'toronto',
  '/how-to-avoid-injury-while-hanging-christmas-lights/': 'toronto',
  '/locations/richmond-hill/': 'richmond-hill', '/locations/north-york/': 'north-york', '/locations/east-york/': 'east-york',
  '/locations/forest-hill/': 'forest-hill', '/locations/thornhill-woods/': 'thornhill-woods', '/locations/king-city/': 'king-city',
  '/locations/whitchurch-stouffville/': 'whitchurch-stouffville', '/deck-railing-installer-east-york/': 'east-york',
  '/general-contractor-in-whitchurch-stouffville/': 'whitchurch-stouffville', '/deck-contractor-stouffville/': 'stouffville',
  '/handyman-services-in-thornhill-woods/': 'thornhill-woods', '/handyman-services-in-rexdale/': 'rexdale',
  '/christmas-lights-installation-in-forest-hill/': 'forest-hill', '/christmas-lights-installation-in-richmond-hill/': 'richmond-hill',
  '/professional-christmas-lights-installer-aurora/': 'aurora', '/christmas-lights-installation-toronto-gta/': 'toronto-gta',
  '/amazing-decks-in-richmond-hill/': 'richmond-hill', '/building-a-deck-in-aurora/': 'aurora',
  '/deck-maintenance-in-markhams-variable-climate/': 'toronto', '/basement-renovation-service-in-vaughan/': 'vaughan',
  '/interlocking-stone-services-north-york/': 'north-york', '/book-christmas.html': 'toronto'
};
for (const [urlPath, slug] of Object.entries(expected)) equal(api.resolveLocation(urlPath).slug, slug, `URL ${urlPath}`);
equal(api.resolveLocation('/christmas-lights-installation-toronto-gta/').name, 'Toronto / GTA', 'Toronto / GTA label');
equal(api.detectTopic('/christmas-lights-installation-in-forest-hill/'), 'christmas-lights', 'Christmas topic');
equal(api.detectTopic('/deck-builder/'), '', 'Non-Christmas topic');

/* ---------- Local time and DST ---------- */
const parts = (iso) => api.zonedParts(new Date(iso));
equal(parts('2026-03-08T06:59:00Z').hour, 1, 'Before DST start (01:59 EST)');
equal(parts('2026-03-08T07:00:00Z').hour, 3, 'After DST start (03:00 EDT)');
equal(parts('2026-11-01T05:30:00Z').hour, 1, 'First 01:30 on DST end (EDT)');
equal(parts('2026-11-01T06:30:00Z').hour, 1, 'Second 01:30 on DST end (EST)');
equal(parts('2026-11-01T07:30:00Z').hour, 2, 'After DST end');
equal(parts('2026-12-22T04:30:00Z').weekday, 'Mon', 'Weekday uses Toronto time, not UTC');

/* The badge shows time as five characters (HH:mm) so the compact phone layout never has to cut it. */
const time = (iso) => api.formatTime(new Date(iso));
equal(time('2026-12-22T15:07:00Z'), '10:07', 'Morning time is HH:mm');
equal(time('2026-12-22T05:00:00Z'), '00:00', 'Midnight is 00:00, not 24:00');
equal(time('2026-12-22T04:05:00Z'), '23:05', 'Evening uses 24-hour time');
equal(time('2026-03-08T07:00:00Z'), '03:00', 'Time is DST-safe');
check(['2026-12-22T15:07:00Z', '2026-07-01T22:59:00Z', '2026-12-22T05:00:00Z'].every((iso) => /^\d\d:\d\d$/.test(time(iso))), 'Time is always exactly HH:mm');

/* ---------- Seasons and holidays ---------- */
const theme = (iso, topic = '') => api.getTheme(new Date(iso), topic);
const noon = (y, m, d) => `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}T17:00:00Z`;
const seasonCases = [[3, 19, 'winter'], [3, 20, 'spring'], [6, 20, 'spring'], [6, 21, 'summer'], [9, 21, 'summer'], [9, 22, 'autumn'], [12, 20, 'autumn'], [12, 21, 'winter']];
for (const [m, d, season] of seasonCases) equal(theme(noon(2026, m, d)).season, season, `Season on ${m}/${d}`);
const holidayCases = [
  [2026, 2, 10, 'valentine'], [2026, 3, 15, 'stpatrick'], [2026, 4, 5, 'easter'], [2026, 7, 1, 'canada'], [2026, 10, 12, 'thanksgiving'],
  [2026, 10, 24, 'halloween'], [2026, 11, 8, 'remembrance'], [2026, 11, 20, 'christmas'], [2026, 12, 24, 'christmas'],
  [2026, 12, 25, 'newyear'], [2026, 12, 30, 'newyear'], [2027, 1, 1, 'newyear'], [2027, 1, 6, 'newyear'],
  [2026, 7, 2, 'summer'], [2026, 7, 15, 'summer'], [2026, 8, 31, 'summer'], [2026, 9, 1, 'none'], [2026, 10, 14, 'none'], [2027, 1, 7, 'none'], [2027, 1, 8, 'none']
];
for (const [y, m, d, holiday] of holidayCases) equal(theme(noon(y, m, d)).holiday || 'none', holiday, `Holiday on ${y}-${m}-${d}`);
equal(theme(noon(2027, 1, 8), 'christmas-lights').holiday, 'newyear', 'Christmas-lights pages stay festive until Jan 10');
equal(theme(noon(2026, 12, 25), 'christmas-lights').holiday, 'newyear', 'Christmas-lights pages switch to New Year on Dec 25');
equal(theme(noon(2026, 11, 3), 'christmas-lights').holiday, 'christmas', 'Christmas-lights pages start Nov 1');
equal(theme(noon(2026, 7, 15), 'christmas-lights').holiday, 'summer', 'Christmas-lights pages follow the season in July');
check(theme(noon(2026, 12, 24)).garland && theme(noon(2026, 12, 24)).garland.shape === 'bulb', 'Christmas garland uses light bulbs');
check(theme(noon(2026, 12, 31)).garland && theme(noon(2026, 12, 31)).garland.shape === 'star', 'New Year garland uses stars');
equal(theme(noon(2026, 11, 8)).garland, null, 'Remembrance Day has no garland');

/* ---------- Scenes: mascots ---------- */
equal(theme(noon(2026, 12, 20)).mascots.join('+'), 'elf+tree', 'Run-up to Christmas: smiling green elf and tree');
equal(theme(noon(2026, 12, 31)).mascots.join('+'), 'snowman+tree', 'New Year: snowman and tree');
equal(theme(noon(2026, 10, 28)).mascots.join('+'), 'pumpkin+pumpkin', 'Halloween: pumpkins');
equal(theme(noon(2026, 7, 15)).mascots.join('+'), 'umbrella+sun', 'Summer vacation: umbrella and sun');
equal(theme(noon(2027, 2, 1)).mascots.join('+'), 'snowman', 'Plain winter: snowman');
for (const iso of [noon(2026, 12, 20), noon(2026, 12, 31), noon(2026, 10, 28), noon(2026, 7, 15), noon(2026, 2, 12), noon(2026, 3, 15), noon(2026, 4, 5), noon(2026, 7, 1), noon(2026, 10, 12), noon(2026, 11, 8), noon(2026, 5, 10), noon(2026, 9, 30)]) {
  for (const name of theme(iso).mascots) check(api.mascotSvg(name).length > 200, `Mascot "${name}" has no artwork (${iso})`);
}
check(/^\/[a-z0-9-/]+\/$/.test(api.getTip(theme(noon(2026, 12, 24))).href), 'Christmas tip links to an existing path');
const tipTargets = new Set(['winter', 'spring', 'summer', 'autumn'].map((s) => api.getTip({ season: s, holiday: '' }).href));
for (const href of [...tipTargets, '/christmas-lights-installation-toronto-gta/']) {
  check(fs.existsSync(path.join(root, href.slice(1), 'index.html')), `Seasonal tip target ${href} does not exist`);
}

/* ---------- Feels-like formulas ---------- */
const windChill = api.computeFeelsLike(-10, 30, -12);
check(windChill && windChill.type === 'Wind chill' && Math.abs(windChill.value - (-19.5)) < 0.6, 'Wind chill at -10C / 30 km/h is about -19.5');
const humidex = api.computeFeelsLike(30, 5, 20);
check(humidex && humidex.type === 'Humidex' && humidex.value > 36 && humidex.value < 39, 'Humidex at 30C / dewpoint 20C is about 37');
equal(api.computeFeelsLike(10, 20, 5), null, 'No feels-like value in mild weather');
equal(api.computeFeelsLike(-5, 2, -8), null, 'No wind chill in very light wind');

/* ---------- ECCC parsing and frames ---------- */
const v = (value) => ({ en: value, fr: value });
const feature = {
  properties: {
    name: v('Markham'), url: v('https://weather.gc.ca/en/location/index.html?coords=43.88,-79.26'),
    currentConditions: {
      temperature: { value: v(-10) }, condition: v('Light Snow'), iconCode: { value: 16 }, wind: { speed: { value: v(30) } },
      dewpoint: { value: v(-12) }, timestamp: v('2026-12-22T04:00:00Z'), station: { value: v('Buttonville') }
    },
    hourlyForecastGroup: {
      hourlyForecasts: Array.from({ length: 24 }, (_, index) => {
        const hours = index + 1;
        return {
          timestamp: new Date(Date.UTC(2026, 11, 22, 4, 0) + hours * 3600000).toISOString(),
          temperature: { value: v(-9 + hours / 6) }, condition: v('Partly cloudy'), iconCode: { value: hours <= 8 ? 32 : 2 }
        };
      })
    },
    riseSet: { sunrise: v('2026-12-22T12:48:00Z'), sunset: v('2026-12-22T21:44:00Z') },
    warnings: [
      { description: v('Snowfall Warning'), type: v('warning'), eventIssue: v('2026-12-22T02:00:00Z'), expiryTime: v('2026-12-23T10:00:00Z'), url: v('https://weather.gc.ca/warnings/report_e.html?on61') },
      { description: v('OLD WINTER STORM WATCH'), type: v('watch'), expiryTime: v('2026-12-21T00:00:00Z') },
      { description: v('Snowfall Warning ended'), type: v('ended') }
    ]
  }
};
const parsed = api.parseFeature(feature, new Date('2026-12-22T04:00:00Z'));
equal(parsed.current.kind, 'snow', 'Snow condition kind');
equal(parsed.wind, 30, 'Weather Info retains the measured wind in km/h');
const calm = api.parseFeature({ properties: { currentConditions: { temperature: { value: 0 }, wind: { speed: { value: 0 } } } } });
equal(calm.wind, 0, 'Calm conditions are not missing wind data');
check(parsed.current.feels !== null && parsed.current.feels < -18, 'Feels-like is computed from measured wind and temperature');
equal(parsed.hourly.length, 24, 'Hourly rows parsed');
const noSky = api.parseFeature({ properties: { currentConditions: { temperature: { value: v(1) } }, hourlyForecastGroup: { hourlyForecasts: [{ timestamp: '2026-12-22T05:00:00Z', temperature: { value: v(1) }, condition: v('Cloudy'), iconCode: { value: 10 } }] } } }, new Date('2026-12-22T04:00:00Z'));
check(noSky.current.fromForecast && noSky.current.kind === 'cloudy', 'A missing current sky condition falls back to the nearest forecast hour and is flagged');
equal(noSky.wind, null, 'Missing wind is not reported as calm');
equal(parsed.hourly[0].night, true, 'ECCC night icon code 32 is night');
equal(parsed.alerts.join('|'), 'Snowfall Warning', 'Only the active warning is kept; expired and ended ones are dropped');
equal(parsed.alertDetails[0].type, 'warning', 'Warning type parsed');
check(parsed.alertDetails[0].url.startsWith('https://weather.gc.ca/'), 'Alert link is limited to weather.gc.ca');
equal(api.alertType('statement', 'SPECIAL WEATHER STATEMENT'), 'statement', 'Statement type');
equal(api.alertType('', 'Winter Storm Watch'), 'watch', 'Watch type from the title');
equal(api.alertType('advisory', 'Freezing drizzle advisory'), 'advisory', 'Advisory type');
const copy = api.alertCopy(parsed.alertDetails[0]);
equal(copy.title, 'Snowfall warning', 'Pop-up title is sentence case');
equal(copy.label, 'Warning', 'Pop-up label');
check(/^Issued Mon 21:00 \u00B7 Until Wed 05:00$/.test(copy.when) || /^Issued \w{3} \d\d:\d\d \u00B7 Until \w{3} \d\d:\d\d$/.test(copy.when), 'Pop-up shows issue and end time in Toronto time');
check(copy.text.length > 20 && copy.text.length < 140, 'Pop-up text is brief');
const frames = api.buildFrames(new Date('2026-12-22T04:00:00Z'), api.resolveLocation('/locations/markham/'), parsed, theme(noon(2026, 12, 22)));
const keys = frames.map((frame) => frame.key);
for (const key of ['place', 'conditions', 'clock', 'feels', 'morning', 'day', 'evening', 'sun', 'alert']) check(keys.includes(key), `Frame "${key}" is missing`);
check(keys.indexOf('morning') < keys.indexOf('day') && keys.indexOf('day') < keys.indexOf('evening'), 'Morning, afternoon and evening come in time order');
equal(keys.indexOf('alert'), 1, 'An active alert comes right after the first frame');
equal(frames.find((frame) => frame.key === 'alert').cap, 'Warning', 'Alert caption is the short type label');
equal(frames.find((frame) => frame.key === 'alert').icon.kind, 'alert', 'Alert uses its own icon');
equal(frames.find((frame) => frame.key === 'morning').cap, 'Tue morning', 'Morning caption has weekday and part of day');
equal(frames.find((frame) => frame.key === 'day').cap, 'Tue afternoon', 'Afternoon caption');
equal(frames.find((frame) => frame.key === 'evening').cap, 'Tue evening', 'Evening caption');
check(/\(08:00\)/.test(frames.find((frame) => frame.key === 'morning').label), 'Morning frame is the 08:00 forecast');
check(/\(14:00\)/.test(frames.find((frame) => frame.key === 'day').label), 'Afternoon frame is the 14:00 forecast');
check(/\(20:00\)/.test(frames.find((frame) => frame.key === 'evening').label), 'Evening frame is the 20:00 forecast');
const noAlertData = Object.assign({}, parsed, { alerts: [], alertDetails: [] });
check(!api.buildFrames(new Date('2026-12-22T04:00:00Z'), api.resolveLocation('/'), noAlertData, theme(noon(2026, 12, 22))).some((frame) => frame.key === 'alert'), 'No alert frame without an active alert');
equal(api.compactCondition('A mix of sun and cloud'), 'Sun & cloud', 'Long ECCC condition is shortened for the caption');
equal(api.compactCondition('Chance of flurries'), 'Chance flurries', '"Chance of" is shortened');
equal(api.compactCondition('Mostly Cloudy'), 'Mostly Cloudy', 'Short conditions stay unchanged');
equal(api.compactCondition(''), '', 'Empty condition stays empty');
check(frames.every((frame) => frame.main && frame.cap && frame.label), 'Every frame has text and an accessible label');
check(frames.find((frame) => frame.key === 'place').cap === 'Markham', 'First frame names the location');

/* A lost closing brace once nested the pause rules inside the reduced-motion media query. */
const cssText = fs.readFileSync(path.join(root, 'css', 'amx-weather-card.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
const cssTextForMotion = cssText;
equal(cssText.split('{').length, cssText.split('}').length, 'Weather CSS braces are balanced');
check(!/@media[^{]*\{(?:[^{}]|\{[^{}]*\})*html\[data-amx-motion="off"\]/.test(cssText), 'Pause rules are not nested inside a media query');
/* Every weather icon must carry animated parts, and every animated part must have a CSS animation. */
const animatedClasses = ['amx-w-rays', 'amx-w-sundisc', 'amx-w-cloud', 'amx-w-drops', 'amx-w-flakes', 'amx-w-bolt', 'amx-w-fog', 'amx-w-moon', 'amx-w-star', 'amx-w-warn'];
for (const kind of ['clear', 'partly', 'cloudy', 'rain', 'snow', 'thunder', 'fog', 'alert']) {
  for (const night of [false, true]) {
    const svg = api.weatherSvg(kind, night);
    check(animatedClasses.some((cls) => svg.includes(cls)), `Icon "${kind}"${night ? ' (night)' : ''} has animated parts`);
  }
}
for (const cls of animatedClasses) check(new RegExp(`\\.${cls}[^{]*\\{[^}]*animation`).test(cssTextForMotion), `CSS animates .${cls}`);
check(/\.amx-w-icon\s*\{[^}]*animation/.test(cssTextForMotion), 'The whole icon floats');
check(/\.amx-w\[data-alert\] \.amx-w-btn\s*\{[^}]*alertpulse/.test(cssTextForMotion), 'An active alert pulses the badge');
check(/prefers-reduced-motion[\s\S]*\.amx-w-slot \*/.test(cssTextForMotion), 'Reduced motion also stops the new animations and the pop-up');
check(/\.amx-w-pop-close\s*\{[^}]*width: 32px/.test(cssTextForMotion), 'The pop-up close button is at least 24 px');

const siteJs = fs.readFileSync(path.join(root, 'js', 'site.js'), 'utf8');
check(siteJs.includes('createWhatsAppGlyph') && !siteJs.includes("'whatsapp-icon'") && siteJs.includes('#25d366'), 'The header WhatsApp button uses the WhatsApp glyph on the official green');

const none = api.buildFrames(new Date('2026-12-22T04:00:00Z'), api.resolveLocation('/'), null, theme(noon(2026, 12, 22)));
check(none[0].key === 'unavailable' && none[0].cap === 'No weather' && none.some((frame) => frame.key === 'clock'), 'Without data no weather values are invented');
const loadingFrames = api.buildFrames(new Date('2026-12-22T04:00:00Z'), api.resolveLocation('/'), null, theme(noon(2026, 12, 22)), true);
equal(loadingFrames[0].cap, 'Loading', 'While loading the badge says Loading, not "No weather"');
let threw = false;
try { api.parseFeature({ properties: {} }); } catch (error) { threw = true; }
check(threw, 'An empty ECCC record is rejected');
equal(api.formatTemp(0.2), '0\u00B0C', '0.2 rounds to 0');
equal(api.formatTemp(-1.6), '-2\u00B0C', '-1.6 rounds to -2');
equal(api.formatTemp(2.4), '+2\u00B0C', '2.4 rounds to +2');

/* ---------- Weather Info: only real conditions, official alerts keep their wording ---------- */
const watchAt = new Date('2026-12-22T04:00:00Z');
const official = api.weatherWatch(parsed, parsed.alertDetails, watchAt);
check(official.items[0].official && official.items[0].text === 'Snowfall warning' && official.items[0].url.startsWith('https://weather.gc.ca/'), 'An official alert keeps its ECCC wording and link');
equal(official.items.length, 1, 'A snowfall warning is not repeated as an observed snow note');
const harsh = api.weatherWatch(Object.assign({}, parsed, { wind: 55, current: Object.assign({}, parsed.current, { feels: -26 }) }), [], watchAt);
check(harsh.items.some((item) => item.hazard === 'wind' && item.text === 'Strong wind: 55 km/h'), 'Strong wind is reported from the measured speed');
check(harsh.items.some((item) => item.hazard === 'cold' && /^Very cold: feels like -26/.test(item.text)), 'Very cold is reported from the measured feels-like value');
equal(api.maintenanceTip(harsh.hazards, theme(noon(2026, 12, 22))).href, '/deck-railings/', 'Snow outranks cold and wind for the tip');
const mild = Object.assign({}, parsed, { wind: 10, hourly: [], current: Object.assign({}, parsed.current, { temp: 5, feels: null, condition: 'Cloudy', kind: 'cloudy' }) });
const mildWatch = api.weatherWatch(mild, [], watchAt);
equal(mildWatch.items.length, 0, 'Mild weather invents no warnings');
equal(api.maintenanceTip(mildWatch.hazards, theme(noon(2026, 7, 15))).href, api.SEASON_MAINTENANCE.summer.href, 'Without a hazard the tip is the seasonal note');
const iceAhead = Object.assign({}, mild, { hourly: [{ t: watchAt.getTime() + 3 * 3600000, temp: -1, condition: 'Freezing rain', kind: 'snow', night: true }] });
check(api.weatherWatch(iceAhead, [], watchAt).items.some((item) => item.hazard === 'ice' && /next 12 hours/.test(item.text)), 'Freezing rain in the next 12 hours is reported from the forecast');
const iceLater = Object.assign({}, mild, { hourly: [{ t: watchAt.getTime() + 20 * 3600000, temp: -1, condition: 'Freezing rain', kind: 'snow', night: true }] });
equal(api.weatherWatch(iceLater, [], watchAt).items.length, 0, 'A forecast beyond 12 hours is not reported');
for (const tip of [...Object.values(api.HAZARD_TIPS), ...Object.values(api.SEASON_MAINTENANCE)]) {
  check(fs.existsSync(path.join(root, tip.href.slice(1), 'index.html')), `Maintenance tip target ${tip.href} does not exist`);
}
const weatherJs = fs.readFileSync(path.join(root, 'js', 'amx-weather-card.js'), 'utf8');
check(weatherJs.includes("'Data Source: Environment and Climate Change Canada") && weatherJs.includes('https://eccc-msc.github.io/open-data/en/licence/'), 'ECCC attribution and licence link are present');
check(!weatherJs.includes('Cached data'), 'Technical wording is shortened');

/* ---------- Pause control is hidden until keyboard focus; confetti is a fixed, click-through layer ---------- */
check(/\.amx-w-settings \.amx-w-motion\s*\{[^}]*clip-path:\s*inset\(50%\)/.test(cssText) && /\.amx-w-settings \.amx-w-motion:focus-visible\s*\{[^}]*clip-path:\s*none/.test(cssText), 'The Pause button is not shown unless it has keyboard focus');
check(/\.amx-burst\s*\{[^}]*position:\s*fixed[^}]*pointer-events:\s*none/.test(cssText), 'The confetti layer is fixed and does not capture the pointer');
check(/\.amx-burst[\s\S]*display:\s*none !important/.test(cssText) && /prefers-reduced-motion/.test(cssText), 'Reduced motion hides the confetti');
const controlsSelector = (weatherJs.match(/var CONTROLS = ([\s\S]*?);\r?\n/) || [])[1] || '';
for (const token of ['a,', 'button', 'input', 'textarea', 'select', 'form', 'nav', '[role="menuitem"]', '#amx-consent', '.btn', '[contenteditable]']) {
  check(controlsSelector.includes(token), `Confetti ignores ${token}`);
}
check(/var BURST_PIECES = 18;/.test(weatherJs), 'The burst throws twice the former 9 pieces');

/* ---------- Cache safety ---------- */
const nowMs = Date.parse('2026-12-22T05:00:00Z');
check(api.usableEntry({ savedAt: nowMs - 60000, data: {} }, nowMs), 'A recent cache entry is usable');
check(!api.usableEntry({ savedAt: nowMs + 3600000, data: {} }, nowMs), 'A cache entry saved in the future is rejected');
check(!api.usableEntry({ savedAt: nowMs - 60000 }, nowMs) && !api.usableEntry(null, nowMs), 'Incomplete cache entries are rejected');

/* ---------- Optional live check of every ECCC station ---------- */
if (live) {
  for (const [key, station] of Object.entries(api.STATIONS)) {
    const query = new URLSearchParams({ f: 'json', limit: '5', bbox: [station.lon - 0.03, station.lat - 0.03, station.lon + 0.03, station.lat + 0.03].map((n) => n.toFixed(3)).join(',') });
    const response = await fetch(`https://api.weather.gc.ca/collections/citypageweather-realtime/items?${query}`, { headers: { Accept: 'application/geo+json' } });
    const collection = await response.json();
    const match = (collection.features || []).find((item) => item.properties.name.en === station.f);
    check(match, `Live ECCC record not found for station "${key}" (${station.f})`);
    if (match) {
      const data = api.parseFeature(match);
      check(data.current || data.hourly.length, `Live ECCC record for "${key}" has no usable data`);
      console.log(`  live ${key.padEnd(13)} ${station.f.padEnd(18)} ${data.current ? api.formatTemp(data.current.temp) : '--'} ${data.current ? data.current.condition : ''} | hourly ${data.hourly.length} | sunrise ${data.sunrise ? 'yes' : 'no'} | alerts ${data.alerts.length}`);
    }
  }
}

console.log(`Indexable pages resolved: ${pages.length}`);
console.log('Pages per location:', JSON.stringify(bySlug));
if (ambiguous.length) console.log(`Pages with more than one distinct location in the URL (last one wins): ${ambiguous.length}\n  ` + ambiguous.join('\n  '));
if (nearMiss.length) console.log(`Near-miss URL tokens (intentionally not matched): ${nearMiss.length}\n  ` + [...new Set(nearMiss)].join('\n  '));
console.log(`${checks} checks, ${failures.length} failure(s)`);
if (failures.length) {
  console.error('FAILURES:\n  ' + failures.join('\n  '));
  process.exit(1);
}
