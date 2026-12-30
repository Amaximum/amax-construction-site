/*
 * aMaximum universal location, weather, season and holiday component.
 * One file for every indexable page: the location comes from the page URL (never from the visitor),
 * weather comes from the keyless Environment and Climate Change Canada (ECCC) API.
 */
(function (global) {
  'use strict';

  var TZ = 'America/Toronto';
  var API_URL = 'https://api.weather.gc.ca/collections/citypageweather-realtime/items';
  var CACHE_PREFIX = 'amx-weather-v5:';
  var MOTION_KEY = 'amx-weather-motion';
  var CACHE_FRESH_MS = 20 * 60 * 1000;
  var CACHE_STALE_MAX_MS = 6 * 60 * 60 * 1000;
  var REFRESH_MS = 20 * 60 * 1000;
  var FRAME_MS = 4500;
  var DEFAULT_LOCATION = 'toronto';

  /* ECCC city records used for weather. f is the exact ECCC feature name. */
  var STATIONS = {
    toronto: { f: 'Toronto', lat: 43.65, lon: -79.38 },
    markham: { f: 'Markham', lat: 43.88, lon: -79.26 },
    vaughan: { f: 'Vaughan', lat: 43.85, lon: -79.54 },
    richmondhill: { f: 'Richmond Hill', lat: 43.87, lon: -79.43 },
    newmarket: { f: 'Newmarket (York)', lat: 44.06, lon: -79.46 },
    brampton: { f: 'Brampton', lat: 43.69, lon: -79.76 },
    burlington: { f: 'Burlington', lat: 43.37, lon: -79.81 },
    hamilton: { f: 'Hamilton', lat: 43.26, lon: -79.87 },
    mississauga: { f: 'Mississauga (Peel)', lat: 43.59, lon: -79.66 },
    oakville: { f: 'Oakville', lat: 43.46, lon: -79.69 },
    newtecumseth: { f: 'New Tecumseth', lat: 44.08, lon: -79.77 }
  };

  /*
   * Central Location Registry: URL slug -> [label, latitude, longitude, ECCC station].
   * Coordinates come from OpenStreetMap Nominatim (verified 2026-12-21); the station is the ECCC city
   * record for the same municipality, or the nearest ECCC record where ECCC has no community record.
   */
  var LOCATIONS = {
    'aurora': ['Aurora', 43.9997, -79.4675, 'newmarket'],
    'bayview-glen': ['Bayview Glen', 43.8108, -79.3925, 'markham'],
    'bradford': ['Bradford', 44.1142, -79.5648, 'newmarket'],
    'brampton': ['Brampton', 43.6858, -79.7599, 'brampton'],
    'burlington': ['Burlington', 43.3249, -79.7967, 'burlington'],
    'concord': ['Concord', 43.8004, -79.4994, 'vaughan'],
    'east-gwillimbury': ['East Gwillimbury', 44.0958, -79.4898, 'newmarket'],
    'east-york': ['East York', 43.7, -79.3325, 'toronto'],
    'etobicoke': ['Etobicoke', 43.6436, -79.5656, 'toronto'],
    'forest-hill': ['Forest Hill', 43.6936, -79.4139, 'toronto'],
    'glenville': ['Glenville', 44.0454, -79.523, 'newmarket'],
    'hamilton': ['Hamilton', 43.2561, -79.8729, 'hamilton'],
    'king-city': ['King City', 43.9295, -79.5252, 'vaughan'],
    'king-creek': ['King Creek', 43.8997, -79.6108, 'vaughan'],
    'kleinburg': ['Kleinburg', 43.8442, -79.6289, 'vaughan'],
    'maple': ['Maple', 43.8595, -79.5069, 'vaughan'],
    'markham': ['Markham', 43.8564, -79.3377, 'markham'],
    'mississauga': ['Mississauga', 43.5885, -79.6437, 'mississauga'],
    'newmarket': ['Newmarket', 44.0563, -79.4617, 'newmarket'],
    'nobleton': ['Nobleton', 43.9022, -79.6527, 'vaughan'],
    'north-york': ['North York', 43.7543, -79.4491, 'toronto'],
    'oakville': ['Oakville', 43.4474, -79.6667, 'oakville'],
    'rexdale': ['Rexdale', 43.7214, -79.5655, 'toronto'],
    'richmond-hill': ['Richmond Hill', 43.8801, -79.4393, 'richmondhill'],
    'scarborough': ['Scarborough', 43.773, -79.2576, 'toronto'],
    'schomberg': ['Schomberg', 44.0014, -79.6825, 'newtecumseth'],
    'stouffville': ['Stouffville', 43.9715, -79.2467, 'markham'],
    'thornhill': ['Thornhill', 43.8161, -79.4246, 'vaughan'],
    'thornhill-woods': ['Thornhill Woods', 43.8358, -79.4681, 'vaughan'],
    'toronto': ['Toronto', 43.6535, -79.3839, 'toronto'],
    'toronto-gta': ['Toronto / GTA', 43.6535, -79.3839, 'toronto'],
    'unionville': ['Unionville', 43.8517, -79.3143, 'markham'],
    'vaughan': ['Vaughan', 43.7942, -79.5268, 'vaughan'],
    'whitchurch-stouffville': ['Whitchurch-Stouffville', 43.9715, -79.2467, 'markham'],
    'woodbridge': ['Woodbridge', 43.7849, -79.5924, 'vaughan']
  };

  /* ---------- Location detection (page URL only) ---------- */

  function resolveLocation(pathname) {
    var path = String(pathname || '/').toLowerCase();
    try { path = decodeURIComponent(path); } catch (error) { /* keep the raw path */ }
    path = path.replace(/\.html?$/, '');
    var tokens = path.split(/[\/_-]+/).filter(Boolean);
    var found = [];

    Object.keys(LOCATIONS).forEach(function (slug) {
      var parts = slug.split('-');
      for (var i = 0; i + parts.length <= tokens.length; i += 1) {
        var matches = true;
        for (var j = 0; j < parts.length; j += 1) {
          if (tokens[i + j] !== parts[j]) { matches = false; break; }
        }
        if (matches) found.push({ slug: slug, start: i, end: i + parts.length });
      }
    });

    /* A longer slug wins over a shorter one it contains (north-york, thornhill-woods). */
    found = found.filter(function (item) {
      return !found.some(function (other) {
        return other !== item && other.start <= item.start && other.end >= item.end &&
          (other.end - other.start) > (item.end - item.start);
      });
    });
    found.sort(function (a, b) { return a.start - b.start; });

    var distinct = [];
    found.forEach(function (item) { if (distinct.indexOf(item.slug) === -1) distinct.push(item.slug); });
    var chosen = found.length ? found[found.length - 1].slug : DEFAULT_LOCATION;
    var segments = path.split('/').filter(Boolean);
    var isHub = segments[0] === 'locations' && segments.length === 2 && segments[1] === chosen;

    return {
      slug: chosen,
      name: LOCATIONS[chosen][0],
      station: LOCATIONS[chosen][3],
      kind: found.length ? (isHub ? 'location-hub' : 'location-url') : 'default',
      candidates: distinct
    };
  }

  function detectTopic(pathname) {
    return /(^|[\/_-])christmas([\/_-]|$)/.test(String(pathname || '').toLowerCase()) ? 'christmas-lights' : '';
  }

  /* ---------- Local date, time, season and holidays (America/Toronto, DST-safe via Intl) ---------- */

  function zonedParts(date) {
    var formatter = new Intl.DateTimeFormat('en-US', {
      timeZone: TZ, year: 'numeric', month: 'numeric', day: 'numeric',
      hour: 'numeric', minute: 'numeric', hourCycle: 'h23', weekday: 'short'
    });
    var out = {};
    formatter.formatToParts(date).forEach(function (part) { out[part.type] = part.value; });
    return {
      year: +out.year, month: +out.month, day: +out.day,
      hour: (+out.hour) % 24, minute: +out.minute, weekday: out.weekday
    };
  }

  function dayNumber(year, month, day) { return Math.round(Date.UTC(year, month - 1, day) / 86400000); }

  function easterSunday(year) {
    var a = year % 19, b = Math.floor(year / 100), c = year % 100;
    var d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25);
    var g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30;
    var i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7;
    var m = Math.floor((a + 11 * h + 22 * l) / 451);
    var month = Math.floor((h + l - 7 * m + 114) / 31);
    var day = ((h + l - 7 * m + 114) % 31) + 1;
    return dayNumber(year, month, day);
  }

  function nthWeekday(year, month, weekday, nth) {
    var first = new Date(Date.UTC(year, month - 1, 1)).getUTCDay();
    return dayNumber(year, month, 1 + ((weekday - first + 7) % 7) + (nth - 1) * 7);
  }

  function seasonOf(parts) {
    var m = parts.month, d = parts.day;
    if ((m === 12 && d >= 21) || m <= 2 || (m === 3 && d <= 19)) return 'winter';
    if (m < 6 || (m === 6 && d <= 20) || m === 3 || m === 4 || m === 5) return 'spring';
    if (m < 9 || (m === 9 && d <= 21)) return 'summer';
    return 'autumn';
  }

  var SEASONS = {
    winter: { label: 'Winter', emblem: 'snowflake', accent: '#2f80d1', mascots: ['snowman'], particles: 'snow' },
    spring: { label: 'Spring', emblem: 'sprout', accent: '#2e9b57', mascots: ['sprout', 'sprout'], particles: 'petal' },
    summer: { label: 'Summer', emblem: 'sun', accent: '#f59e0b', mascots: ['umbrella', 'sun'], particles: 'spark' },
    autumn: { label: 'Autumn', emblem: 'leaf', accent: '#d9641e', mascots: ['leaf', 'leaf'], particles: 'leaf' }
  };

  /* Scenes: mascots are original flat illustrations; particles fall across the thank-you card only. */
  var HOLIDAYS = {
    christmas: { label: 'Christmas', emblem: 'tree', accent: '#d32f2f', mascots: ['elf', 'tree'], particles: 'snow', garland: { shape: 'bulb', colors: ['#e53935', '#43a047', '#fdd835', '#1e88e5'], wire: '#2e5d34' } },
    newyear: { label: 'New Year', emblem: 'snowman', accent: '#f0a500', mascots: ['snowman', 'tree'], particles: 'confetti', garland: { shape: 'star', colors: ['#ffd54f', '#cfd8dc', '#ffb300'], wire: '#a98a2a' } },
    valentine: { label: "Valentine's Day", emblem: 'heart', accent: '#e91e63', mascots: ['heart', 'heart'], particles: 'heart', garland: { shape: 'heart', colors: ['#e91e63', '#ff6f91', '#c2185b'], wire: '#a23a5c' } },
    stpatrick: { label: "St. Patrick's Day", emblem: 'shamrock', accent: '#2e7d32', mascots: ['shamrock', 'shamrock'], particles: 'clover', garland: { shape: 'leaf', colors: ['#2e7d32', '#66bb6a', '#ffca28'], wire: '#2e7d32' } },
    easter: { label: 'Easter', emblem: 'egg', accent: '#8e6bd1', mascots: ['egg', 'egg'], particles: 'confetti', garland: { shape: 'egg', colors: ['#f48fb1', '#4fc3f7', '#fff176', '#81c784'], wire: '#8d6e63' } },
    canada: { label: 'Canada Day', emblem: 'maple', accent: '#d52b1e', mascots: ['maple', 'maple'], particles: 'maple', garland: { shape: 'flag', colors: ['#d52b1e', '#ffffff'], wire: '#8a8f98' } },
    thanksgiving: { label: 'Thanksgiving', emblem: 'leaf', accent: '#c75b12', mascots: ['leaf', 'pumpkin'], particles: 'leaf', garland: { shape: 'leaf', colors: ['#fdd835', '#8d6e63', '#ffb300', '#5d4037'], wire: '#6d4c41' } },
    halloween: { label: 'Halloween', emblem: 'pumpkin', accent: '#f57c00', mascots: ['pumpkin', 'pumpkin'], particles: 'bat', garland: { shape: 'flag', colors: ['#7b1fa2', '#76ff03', '#263238'], wire: '#37474f' } },
    remembrance: { label: 'Remembrance Day', emblem: 'poppy', accent: '#b71c1c', mascots: ['poppy'], particles: '', garland: null },
    summer: { label: 'Summer vacation', emblem: 'umbrella', accent: '#0aa5c2', mascots: ['umbrella', 'sun'], particles: 'spark', garland: { shape: 'flag', colors: ['#ffffff', '#ffd54f', '#26c6da', '#ff7043'], wire: '#7a8c99' } }
  };

  function holidayWindows(year, topic) {
    var easter = easterSunday(year);
    var thanksgiving = nthWeekday(year, 10, 1, 2);
    var list = [];
    if (topic === 'christmas-lights') {
      list.push(
        { id: 'christmas', start: dayNumber(year, 11, 1), end: dayNumber(year, 12, 24) },
        { id: 'newyear', start: dayNumber(year + 1, 1, 7), end: dayNumber(year + 1, 1, 10) }
      );
    }
    list.push(
      { id: 'newyear', start: dayNumber(year, 12, 25), end: dayNumber(year + 1, 1, 6) },
      { id: 'valentine', start: dayNumber(year, 2, 7), end: dayNumber(year, 2, 14) },
      { id: 'stpatrick', start: dayNumber(year, 3, 10), end: dayNumber(year, 3, 17) },
      { id: 'easter', start: easter - 9, end: easter + 1 },
      { id: 'canada', start: dayNumber(year, 6, 24), end: dayNumber(year, 7, 1) },
      { id: 'thanksgiving', start: thanksgiving - 6, end: thanksgiving },
      { id: 'halloween', start: dayNumber(year, 10, 17), end: dayNumber(year, 10, 31) },
      { id: 'remembrance', start: dayNumber(year, 11, 4), end: dayNumber(year, 11, 11) },
      { id: 'christmas', start: dayNumber(year, 11, 15), end: dayNumber(year, 12, 24) },
      { id: 'summer', start: dayNumber(year, 7, 2), end: dayNumber(year, 8, 31) }
    );
    return list;
  }

  function getTheme(date, topic) {
    var parts = zonedParts(date);
    var today = dayNumber(parts.year, parts.month, parts.day);
    var season = seasonOf(parts);
    var holidayId = '';

    [parts.year - 1, parts.year].some(function (year) {
      return holidayWindows(year, topic).some(function (window) {
        if (today >= window.start && today <= window.end) { holidayId = window.id; return true; }
        return false;
      });
    });

    var holiday = holidayId ? HOLIDAYS[holidayId] : null;
    var seasonInfo = SEASONS[season];
    return {
      season: season,
      seasonLabel: seasonInfo.label,
      holiday: holidayId,
      holidayLabel: holiday ? holiday.label : '',
      emblem: holiday ? holiday.emblem : seasonInfo.emblem,
      accent: holiday ? holiday.accent : seasonInfo.accent,
      garland: holiday ? holiday.garland : null,
      mascots: (holiday || seasonInfo).mascots,
      particles: (holiday || seasonInfo).particles,
      signature: season + '|' + holidayId
    };
  }

  /* Seasonal ideas link only to existing pages. */
  function getTip(theme) {
    if (theme.holiday === 'christmas') {
      return { text: 'Holiday season idea: ', label: 'Christmas lights installation', href: '/christmas-lights-installation-toronto-gta/' };
    }
    var tips = {
      winter: { text: 'Winter idea: plan an indoor project such as a ', label: 'basement renovation', href: '/basement-renovation/' },
      spring: { text: 'Spring idea: plan outdoor upgrades with a ', label: 'deck builder', href: '/deck-builder/' },
      summer: { text: 'Summer idea: improve your outdoor space with ', label: 'landscaping services', href: '/landscaping-services/' },
      autumn: { text: 'Autumn idea: book seasonal home repairs with ', label: 'handyman services', href: '/handyman-services/' }
    };
    return tips[theme.season];
  }

  /* ---------- Weather parsing ---------- */

  function en(value) {
    if (value === null || value === undefined) return '';
    if (typeof value === 'object') return value.en !== undefined ? String(value.en) : '';
    return String(value);
  }

  function num(value) {
    var text = en(value).trim();
    if (text === '') return null;
    var n = Number(text);
    return isFinite(n) ? n : null;
  }

  function trustedWeatherUrl(value) {
    try {
      var url = new URL(en(value));
      return url.protocol === 'https:' && url.hostname === 'weather.gc.ca' ? url.href : '';
    } catch (error) {
      return '';
    }
  }

  /* ---------- Weather alerts: type, short label and the wording of the small pop-up ---------- */

  var ALERT_LABELS = { warning: 'Warning', watch: 'Watch', advisory: 'Advisory', statement: 'Statement' };
  var ALERT_TEXT = {
    warning: 'Hazardous weather is happening or expected soon. Take precautions and check the official details.',
    watch: 'Conditions are favourable for hazardous weather. Stay alert and be ready to act.',
    advisory: 'Weather may affect travel or outdoor plans. Take care.',
    statement: 'Environment Canada has issued a weather statement. Conditions may affect travel or outdoor plans.'
  };

  function sentenceCase(text) {
    var t = String(text || '').toLowerCase().replace(/\s+/g, ' ').trim();
    return t.charAt(0).toUpperCase() + t.slice(1);
  }

  function alertType(rawType, title) {
    var t = (String(title || '') + ' ' + String(rawType || '')).toLowerCase();
    if (/warning/.test(t)) return 'warning';
    if (/watch/.test(t)) return 'watch';
    if (/advisory/.test(t)) return 'advisory';
    return 'statement';
  }

  function alertCopy(detail) {
    var when = [];
    if (detail.issued) when.push('Issued ' + formatDayTime(new Date(detail.issued)));
    if (detail.expires) when.push('Until ' + formatDayTime(new Date(detail.expires)));
    return {
      title: sentenceCase(detail.title),
      label: ALERT_LABELS[detail.type] || 'Alert',
      text: ALERT_TEXT[detail.type] || ALERT_TEXT.statement,
      when: when.join(' \u00B7 '),
      url: detail.url || ''
    };
  }

  /* ---------- Weather Info: only real observations, the next forecast hours and official alerts ---------- */

  var STRONG_WIND_KPH = 40;
  var VERY_COLD_C = -20;
  var VERY_HOT_C = 35;
  var WATCH_AHEAD_MS = 12 * 3600000;
  var HAZARD_PATTERNS = [
    { id: 'ice', re: /freezing (rain|drizzle)|ice storm|ice accretion/ },
    { id: 'snow', re: /snow|blizzard|flurr|ice pellets|sleet|winter storm|squall/ },
    { id: 'cold', re: /cold|wind chill|frost/ },
    { id: 'wind', re: /wind/ },
    { id: 'heat', re: /heat|humidex/ }
  ];

  function hazardFromText(text) {
    var t = String(text || '').toLowerCase();
    for (var i = 0; i < HAZARD_PATTERNS.length; i++) {
      if (HAZARD_PATTERNS[i].re.test(t)) return HAZARD_PATTERNS[i].id;
    }
    return '';
  }

  /* Official alerts keep their ECCC wording; observed and forecast notes are added only when the data shows them. */
  function weatherWatch(data, alerts, now) {
    var items = [];
    var hazards = [];
    function add(hazard, text, extra) {
      var item = { hazard: hazard, text: text, official: false };
      if (extra) for (var key in extra) item[key] = extra[key];
      items.push(item);
      if (hazard && hazards.indexOf(hazard) === -1) hazards.push(hazard);
    }
    (alerts || []).forEach(function (alert) {
      add(hazardFromText(alert.title), sentenceCase(alert.title), {
        official: true, type: alert.type, until: alert.expires || 0, url: alert.url || ''
      });
    });
    if (!data) return { items: items, hazards: hazards };
    var current = data.current;
    var wanted = now.getTime();
    var condition = current ? String(current.condition || '') : '';
    var nowHazard = hazardFromText(condition);
    if ((nowHazard === 'ice' || nowHazard === 'snow') && hazards.indexOf(nowHazard) === -1) {
      add(nowHazard, 'Now: ' + condition);
    }
    (data.hourly || []).some(function (hour) {
      if (hour.t <= wanted || hour.t > wanted + WATCH_AHEAD_MS) return false;
      var hourHazard = hazardFromText(hour.condition);
      if ((hourHazard === 'ice' || hourHazard === 'snow') && hazards.indexOf(hourHazard) === -1) {
        add(hourHazard, (hourHazard === 'ice' ? 'Freezing rain' : 'Snow') + ' in the next 12 hours');
      }
      return hazards.indexOf('ice') !== -1 && hazards.indexOf('snow') !== -1;
    });
    if (typeof data.wind === 'number' && data.wind >= STRONG_WIND_KPH && hazards.indexOf('wind') === -1) {
      add('wind', 'Strong wind: ' + data.wind + ' km/h');
    }
    if (current) {
      var felt = current.feels !== null ? current.feels : current.temp;
      var prefix = current.feels !== null ? 'feels like ' : '';
      if (felt <= VERY_COLD_C && hazards.indexOf('cold') === -1) add('cold', 'Very cold: ' + prefix + formatTemp(felt));
      if (felt >= VERY_HOT_C && hazards.indexOf('heat') === -1) add('heat', 'Very hot: ' + prefix + formatTemp(felt));
    }
    return { items: items, hazards: hazards };
  }

  var HAZARD_TIPS = {
    ice: { text: 'Ice adds weight to fences, canopies and railings. Check them once it ends. ', label: 'Handyman services', href: '/handyman-services/' },
    snow: { text: 'Keep steps, decks and railings clear and check them for ice. ', label: 'Deck railings', href: '/deck-railings/' },
    wind: { text: 'Secure loose outdoor items and check fences and canopies afterwards. ', label: 'Fence installation', href: '/fence-installation/' },
    cold: { text: 'Keep exposed pipes warm and check basement walls for drafts. ', label: 'Plumbing', href: '/handyman-plumbing-services/' },
    heat: { text: 'Shade and ventilation help keep outdoor spaces and rooms cooler. ', label: 'Canopy & Awnings', href: '/canopy/' }
  };
  var SEASON_MAINTENANCE = {
    winter: { text: 'Winter check: keep steps and decks clear and watch for drafts. ', label: 'Handyman services', href: '/handyman-services/' },
    spring: { text: 'Spring check: look over decks, fences and railings for winter wear. ', label: 'Deck builder', href: '/deck-builder/' },
    summer: { text: 'Summer check: refresh outdoor spaces and look over decks and fences. ', label: 'Landscaping', href: '/landscaping-services/' },
    autumn: { text: 'Autumn check: clear drains, check railings and seal gaps before the cold. ', label: 'Handyman services', href: '/handyman-services/' }
  };

  /* The tip follows the strongest real condition; with none, it is the plain seasonal maintenance note. */
  function maintenanceTip(hazards, theme) {
    for (var i = 0; i < HAZARD_PATTERNS.length; i++) {
      if (hazards && hazards.indexOf(HAZARD_PATTERNS[i].id) !== -1) return HAZARD_TIPS[HAZARD_PATTERNS[i].id];
    }
    return SEASON_MAINTENANCE[theme && theme.season] || SEASON_MAINTENANCE.winter;
  }

  function kindFromText(text) {
    var t = String(text || '').toLowerCase();
    if (/thunder|storm|lightning/.test(t)) return 'thunder';
    if (/snow|flurr|ice pellets|sleet|blizzard|ice crystals|freezing/.test(t)) return 'snow';
    if (/rain|shower|drizzle/.test(t)) return 'rain';
    if (/fog|mist|haze|smoke/.test(t)) return 'fog';
    if (/overcast|mostly cloudy|mainly cloudy|^cloudy|cloudy$/.test(t) && !/partly|mix/.test(t)) return 'cloudy';
    if (/partly|mix|mainly|increasing|decreasing|clearing|periods|few clouds|cloud/.test(t)) return 'partly';
    if (/sunny|clear/.test(t)) return 'clear';
    return 'partly';
  }

  function isNightCode(code) { return typeof code === 'number' && code >= 30 && code <= 39; }

  /* Canadian wind chill and humidex formulas, applied to measured ECCC values. */
  function computeFeelsLike(temp, windKph, dewC) {
    var value = null, type = '';
    if (temp === null) return null;
    if (temp <= 0 && windKph !== null && windKph >= 5) {
      var v = Math.pow(windKph, 0.16);
      value = 13.12 + 0.6215 * temp - 11.37 * v + 0.3965 * temp * v;
      type = 'Wind chill';
    } else if (temp >= 20 && dewC !== null) {
      var e = 6.11 * Math.exp(5417.753 * (1 / 273.16 - 1 / (273.15 + dewC)));
      value = temp + 0.5555 * (e - 10);
      type = 'Humidex';
    }
    if (value === null || Math.abs(Math.round(value) - Math.round(temp)) < 1) return null;
    return { value: value, type: type };
  }

  function parseFeature(feature, now) {
    var props = (feature && feature.properties) || {};
    var cc = props.currentConditions || {};
    var out = { current: null, hourly: [], sunrise: '', sunset: '', alerts: [], alertDetails: [], station: '', observedAt: '', sourceUrl: '' };
    var temp = num(cc.temperature && cc.temperature.value);
    var condition = en(cc.condition);
    var code = num(cc.iconCode && cc.iconCode.value);
    var wind = num(cc.wind && cc.wind.speed && cc.wind.speed.value);
    out.wind = wind !== null && wind >= 0 ? wind : null;
    var dew = num(cc.dewpoint && cc.dewpoint.value);

    out.station = en(cc.station && cc.station.value);
    out.observedAt = en(cc.timestamp);
    out.sourceUrl = trustedWeatherUrl(props.url) || 'https://weather.gc.ca/';

    if (temp !== null) {
      var feels = computeFeelsLike(temp, out.wind, dew);
      out.current = {
        temp: temp,
        condition: condition,
        kind: kindFromText(condition),
        night: isNightCode(code),
        feels: feels ? feels.value : null,
        feelsType: feels ? feels.type : ''
      };
    }

    var hourly = props.hourlyForecastGroup && props.hourlyForecastGroup.hourlyForecasts;
    (Array.isArray(hourly) ? hourly : []).forEach(function (hour) {
      var t = Date.parse(en(hour.timestamp));
      var hourTemp = num(hour.temperature && hour.temperature.value);
      if (!isFinite(t) || hourTemp === null) return;
      var hourCode = num(hour.iconCode && hour.iconCode.value);
      var hourCondition = en(hour.condition);
      out.hourly.push({ t: t, temp: hourTemp, condition: hourCondition, kind: kindFromText(hourCondition), night: isNightCode(hourCode) });
    });

    var rise = props.riseSet || {};
    out.sunrise = en(rise.sunrise);
    out.sunset = en(rise.sunset);

    /* Some ECCC records report a temperature but no sky condition: use the nearest forecast hour and say so. */
    if (out.current && !out.current.condition && out.hourly.length) {
      var reference = (now || new Date()).getTime();
      var nearest = out.hourly.reduce(function (best, hour) {
        return Math.abs(hour.t - reference) < Math.abs(best.t - reference) ? hour : best;
      });
      out.current.condition = nearest.condition;
      out.current.kind = nearest.kind;
      out.current.night = nearest.night;
      out.current.fromForecast = true;
    }

    (Array.isArray(props.warnings) ? props.warnings : []).forEach(function (warning) {
      var text = en(warning && (warning.description || warning.type)).trim();
      if (!text || /ended|no watches or warnings/i.test(text) || out.alerts.indexOf(text) !== -1) return;
      var expires = Date.parse(en(warning.expiryTime));
      if (isFinite(expires) && expires < (now || new Date()).getTime()) return;
      var issued = Date.parse(en(warning.eventIssue));
      out.alerts.push(text);
      out.alertDetails.push({
        title: text,
        type: alertType(en(warning.type), text),
        issued: isFinite(issued) ? issued : 0,
        expires: isFinite(expires) ? expires : 0,
        url: trustedWeatherUrl(warning.url)
      });
    });

    if (!out.current && !out.hourly.length) throw new Error('ECCC record has no usable weather data');
    out.fetchedAt = (now || new Date()).getTime();
    return out;
  }

  /* ---------- Centralised cache and network ---------- */

  var memory = {};
  var pending = {};

  function usableEntry(stored, nowMs) {
    /* A cache entry saved "in the future" (device clock changed) must never be treated as fresh. */
    return !!(stored && isFinite(stored.savedAt) && stored.data && stored.savedAt <= nowMs + 60000);
  }

  function readCache(key) {
    try {
      var stored = JSON.parse(global.localStorage.getItem(CACHE_PREFIX + key) || 'null');
      if (usableEntry(stored, Date.now())) return stored;
    } catch (error) { /* storage unavailable */ }
    return usableEntry(memory[key], Date.now()) ? memory[key] : null;
  }

  function writeCache(key, data) {
    var entry = { savedAt: Date.now(), data: data };
    memory[key] = entry;
    try { global.localStorage.setItem(CACHE_PREFIX + key, JSON.stringify(entry)); } catch (error) { /* ignore */ }
    return entry;
  }

  function loadStation(key) {
    var station = STATIONS[key];
    var cached = readCache(key);
    if (cached && Date.now() - cached.savedAt < CACHE_FRESH_MS) {
      return Promise.resolve({ data: cached.data, savedAt: cached.savedAt, stale: false });
    }
    if (pending[key]) return pending[key];

    var controller = typeof AbortController === 'function' ? new AbortController() : null;
    var timer = setTimeout(function () { if (controller) controller.abort(); }, 9000);
    var query = new URLSearchParams({
      f: 'json', limit: '5',
      bbox: [station.lon - 0.03, station.lat - 0.03, station.lon + 0.03, station.lat + 0.03].map(function (n) { return n.toFixed(3); }).join(',')
    });

    pending[key] = fetch(API_URL + '?' + query.toString(), {
      headers: { Accept: 'application/geo+json' }, referrerPolicy: 'no-referrer', signal: controller ? controller.signal : undefined
    }).then(function (response) {
      if (!response.ok) throw new Error('ECCC API returned HTTP ' + response.status);
      return response.json();
    }).then(function (collection) {
      var features = Array.isArray(collection.features) ? collection.features : [];
      var feature = features.filter(function (item) { return en(item.properties && item.properties.name) === station.f; })[0];
      if (!feature) throw new Error('ECCC record not found: ' + station.f);
      var entry = writeCache(key, parseFeature(feature));
      return { data: entry.data, savedAt: entry.savedAt, stale: false };
    }).catch(function (error) {
      if (cached && Date.now() - cached.savedAt < CACHE_STALE_MAX_MS) {
        return { data: cached.data, savedAt: cached.savedAt, stale: true };
      }
      throw error;
    }).then(function (result) {
      clearTimeout(timer); delete pending[key]; return result;
    }, function (error) {
      clearTimeout(timer); delete pending[key]; throw error;
    });
    return pending[key];
  }

  /* ---------- Formatting ---------- */

  /* Short wording for the small caption, so long ECCC phrases ("A mix of sun and cloud") fit in two lines. */
  function compactCondition(text) {
    return String(text || '')
      .replace(/^A mix of /i, '')
      .replace(/^(Chance of|Periods of) /i, function (match, lead) { return /^chance/i.test(lead) ? 'Chance ' : ''; })
      .replace(/ and /gi, ' & ')
      .replace(/^./, function (first) { return first.toUpperCase(); });
  }

  function formatTemp(value) {
    var rounded = value < 0 ? -Math.round(Math.abs(value)) : Math.round(value);
    return (rounded > 0 ? '+' : '') + rounded + '\u00B0C';
  }

  function pad2(value) { return (value < 10 ? '0' : '') + value; }

  /* 24-hour HH:mm: always five characters, so the compact badge never has to cut it. */
  function formatTime(date) {
    var parts = zonedParts(date);
    return pad2(parts.hour) + ':' + pad2(parts.minute);
  }

  function formatHour(date) {
    return pad2(zonedParts(date).hour) + ':00';
  }

  function formatLongDate(date) {
    return new Intl.DateTimeFormat('en-US', { timeZone: TZ, weekday: 'long', month: 'long', day: 'numeric' }).format(date);
  }

  function formatShortDate(date) {
    return new Intl.DateTimeFormat('en-US', { timeZone: TZ, weekday: 'short', month: 'short', day: 'numeric' }).format(date);
  }

  function formatDayHour(date, now) {
    return zonedParts(date).weekday + ' ' + formatHour(date);
  }

  function formatDayTime(date) {
    return zonedParts(date).weekday + ' ' + formatTime(date);
  }

  /* ---------- Inline SVG artwork (vector, crisp at any density) ---------- */

  var CLOUD = '<circle cx="15" cy="27" r="7"/><circle cx="25" cy="21" r="10"/><circle cx="35" cy="27" r="7"/><rect x="15" y="27" width="20" height="7"/>';

  function sunSvg(cx, cy, scale) {
    return '<g transform="translate(' + cx + ' ' + cy + ') scale(' + scale + ')"><g class="amx-w-rays" stroke="#ffb000" stroke-width="3.2" stroke-linecap="round" fill="none">' +
      '<path d="M0-20v5M0 15v5M-20 0h5M15 0h5M-14.1-14.1l3.5 3.5M10.6 10.6l3.5 3.5M-14.1 14.1l3.5-3.5M10.6-10.6l3.5-3.5"/></g>' +
      '<circle class="amx-w-sundisc" r="9.5" fill="#ffc21a"/></g>';
  }

  function moonSvg(cx, cy, scale) {
    return '<g transform="translate(' + cx + ' ' + cy + ') scale(' + scale + ')"><g class="amx-w-moon"><path d="M7-15A16 16 0 1 0 16 9 13 13 0 0 1 7-15z" fill="#dbe3f1" stroke="#b9c5da" stroke-width="1"/></g>' +
      '<circle class="amx-w-star" cx="14" cy="-12" r="1.8" fill="#f5d76e"/><circle class="amx-w-star amx-w-star-b" cx="19" cy="-3" r="1.4" fill="#f5d76e"/></g>';
  }

  function cloudSvg(x, y, scale, fill) {
    return '<g class="amx-w-cloud" fill="' + fill + '"><g transform="translate(' + x + ' ' + y + ') scale(' + scale + ')">' + CLOUD + '</g></g>';
  }

  function weatherSvg(kind, night) {
    var body = '';
    var light = '#c9d4e2', mid = '#9fb1c6', dark = '#7488a1';
    var celestial = function (cx, cy, scale) { return night ? moonSvg(cx, cy, scale) : sunSvg(cx, cy, scale); };

    if (kind === 'clear') body = celestial(24, 24, 1);
    else if (kind === 'partly') body = celestial(18, 18, 0.7) + cloudSvg(6, 8, 0.9, light);
    else if (kind === 'cloudy') body = cloudSvg(-2, -3, 0.78, mid) + cloudSvg(6, 8, 0.9, light);
    else if (kind === 'rain') {
      body = cloudSvg(3, -1, 0.9, mid) +
        '<g class="amx-w-drops" stroke="#2f80d1" stroke-width="2.8" stroke-linecap="round"><path class="d1" d="M13 39l-1.6 4.6"/><path class="d2" d="M21 39l-1.6 4.6"/><path class="d3" d="M29 39l-1.6 4.6"/><path class="d4" d="M37 39l-1.6 4.6"/></g>';
    } else if (kind === 'snow') {
      body = cloudSvg(3, -1, 0.9, mid) +
        '<g class="amx-w-flakes" fill="#6fa8dc"><circle class="f1" cx="14" cy="41" r="2.2"/><circle class="f2" cx="22" cy="42" r="2.2"/><circle class="f3" cx="30" cy="41" r="2.2"/><circle class="f4" cx="37" cy="42" r="2"/></g>';
    } else if (kind === 'thunder') {
      body = cloudSvg(3, -2, 0.9, dark) + '<path class="amx-w-bolt" d="M26 30l-7 10h5l-2 8 9-12h-5l3-6z" fill="#ffc21a" stroke="#e59e00" stroke-width="1" stroke-linejoin="round"/>';
    } else if (kind === 'fog') {
      body = cloudSvg(5, -3, 0.82, light) +
        '<g class="amx-w-fog" stroke="#8fa0b5" stroke-width="3" stroke-linecap="round"><path class="l1" d="M9 33h30"/><path class="l2" d="M13 39h26"/><path class="l3" d="M9 45h22"/></g>';
    } else if (kind === 'alert') {
      body = '<g class="amx-w-warn"><path d="M24 5L45 41H3z" fill="#ffc21a" stroke="#e59e00" stroke-width="2.4" stroke-linejoin="round"/>' +
        '<path d="M24 17v13" stroke="#7a3d00" stroke-width="3.6" stroke-linecap="round"/><circle cx="24" cy="35" r="2.3" fill="#7a3d00"/></g>';
    } else body = celestial(24, 24, 1);

    return '<svg viewBox="0 0 48 48" width="100%" height="100%" focusable="false" aria-hidden="true">' + body + '</svg>';
  }

  var GLYPHS = {
    tree: '<path d="M12 2.5l2 3.2-.1.2h-3.8L10 5.7z" fill="#ffc21a"/><path d="M12 5l4.6 6h-2.2l3.6 5h-3l3 4.4H6l3-4.4H6l3.6-5H7.4z" fill="#2f9e44"/><rect x="10.6" y="19.8" width="2.8" height="3" fill="#7a4a21"/><circle cx="10" cy="11.5" r="1" fill="#e53935"/><circle cx="14" cy="15.5" r="1" fill="#ffd54f"/>',
    pumpkin: '<path d="M12 6.5c-6 0-9 3.6-9 7.6S6 21 12 21s9-3 9-6.9-3-7.6-9-7.6z" fill="#f57c00"/><path d="M12 6.5c-2.6 1.6-2.6 12.4 0 14.5M12 6.5c2.6 1.6 2.6 12.4 0 14.5" fill="none" stroke="#c75b00" stroke-width="1"/><path d="M11 6.5c0-2.4.6-3.6 2.4-4.4" fill="none" stroke="#3f7d20" stroke-width="2" stroke-linecap="round"/>',
    heart: '<path d="M12 21s-8-5.2-8-11a4.6 4.6 0 0 1 8-3 4.6 4.6 0 0 1 8 3c0 5.8-8 11-8 11z" fill="#e91e63"/>',
    shamrock: '<g fill="#2e9e4f"><circle cx="8.5" cy="9" r="4.2"/><circle cx="15.5" cy="9" r="4.2"/><circle cx="12" cy="14" r="4.2"/></g><path d="M12 14l2.4 8" stroke="#1f6f37" stroke-width="2" stroke-linecap="round"/>',
    egg: '<path d="M12 2.5c4.2 0 7 6.4 7 10.6a7 7 0 0 1-14 0c0-4.2 2.8-10.6 7-10.6z" fill="#8e6bd1"/><path d="M5.2 13l3 2 3-2 3 2 3-2 1.6 1" fill="none" stroke="#ffd54f" stroke-width="1.6"/>',
    maple: '<path d="M12 2l2.4 4.6 3-1.4-.8 5.2 3.4-2.4-1 3.8 2-.4-1.2 3.4-3-.2.8 2.4-4.8-.6.2 6h-1.8l.2-6-4.8.6.8-2.4-3 .2-1.2-3.4 2 .4-1-3.8 3.4 2.4-.8-5.2 3 1.4z" fill="#d52b1e"/>',
    star: '<path d="M12 1.8l2.4 6.2 6.6.4-5.1 4.2 1.7 6.4L12 15.6 6.4 19l1.7-6.4L3 8.4l6.6-.4z" fill="#ffc21a"/>',
    poppy: '<g fill="#d32f2f"><circle cx="12" cy="7.6" r="4.4"/><circle cx="16.4" cy="12" r="4.4"/><circle cx="12" cy="16.4" r="4.4"/><circle cx="7.6" cy="12" r="4.4"/></g><circle cx="12" cy="12" r="2.3" fill="#2b2b2b"/>',
    snowflake: '<g stroke="#4aa3e8" stroke-width="2" stroke-linecap="round" fill="none"><path d="M12 2v20M3.4 7l17.2 10M3.4 17l17.2-10"/><path d="M9.5 3.8L12 6.3l2.5-2.5M9.5 20.2L12 17.7l2.5 2.5"/></g>',
    sprout: '<path d="M12 22v-9" stroke="#2e9b57" stroke-width="2.4" stroke-linecap="round"/><path d="M12 13C12 7 7 5 3.5 5.5 3.5 10 6.5 13 12 13z" fill="#4cc27a"/><path d="M12 11c0-5 4-7 8.5-6.5C20.5 9 17 11 12 11z" fill="#2e9b57"/>',
    sun: '<g stroke="#f59e0b" stroke-width="2.2" stroke-linecap="round"><path d="M12 1.5v3M12 19.5v3M1.5 12h3M19.5 12h3M4.6 4.6l2.1 2.1M17.3 17.3l2.1 2.1M4.6 19.4l2.1-2.1M17.3 6.7l2.1-2.1"/></g><circle cx="12" cy="12" r="5.2" fill="#ffc21a"/>',
    leaf: '<path d="M20.5 3.5C11 3 4.5 7.5 4.5 14.5c0 2 .8 3.6 2 4.8 5.5 1.4 13.6-3.2 14-15.8z" fill="#d9641e"/><path d="M4.5 21.5c2-4.5 5-8 10-11" stroke="#7a3410" stroke-width="1.5" stroke-linecap="round" fill="none"/>'
  };

  /* Original flat illustrations (viewBox 100x120). The green goblin is an original character, not a licensed one. */
  function sunArt() {
    var rays = '';
    for (var k = 0; k < 8; k += 1) {
      var a = k * Math.PI / 4, c = Math.cos(a), s = Math.sin(a);
      rays += '<path d="M' + (50 + 33 * c).toFixed(1) + ' ' + (50 + 33 * s).toFixed(1) + 'L' + (50 + 46 * c).toFixed(1) + ' ' + (50 + 46 * s).toFixed(1) + '"/>';
    }
    return '<g class="amx-m-rays" stroke="#ffb000" stroke-width="6" stroke-linecap="round">' + rays + '</g>' +
      '<circle cx="50" cy="50" r="26" fill="#ffc21a" stroke="#f59e0b" stroke-width="2.5"/>' +
      '<rect x="29" y="41" width="18" height="12" rx="5" fill="#263238"/><rect x="53" y="41" width="18" height="12" rx="5" fill="#263238"/><path d="M47 45h6" stroke="#263238" stroke-width="3"/>' +
      '<path d="M36 62q14 12 28 0" fill="none" stroke="#c75b00" stroke-width="3.5" stroke-linecap="round"/><circle cx="33" cy="60" r="4" fill="#ff8a65" opacity=".6"/><circle cx="67" cy="60" r="4" fill="#ff8a65" opacity=".6"/>';
  }

  var MASCOT_ART = {
    snowman: function () {
      return '<ellipse cx="50" cy="114" rx="34" ry="5" fill="#000" opacity=".15"/>' +
        '<path d="M32 58L9 44M14 47l-7-7M14 47l-8 3M68 58l23-14M86 47l7-7M86 47l8 3" stroke="#6b4423" stroke-width="3.2" stroke-linecap="round" fill="none"/>' +
        '<g fill="#fff" stroke="#c9dcee" stroke-width="2"><circle cx="50" cy="88" r="27"/><circle cx="50" cy="52" r="21"/><circle cx="50" cy="24" r="15"/></g>' +
        '<rect x="37" y="3" width="26" height="14" rx="2" fill="#2b2b3a"/><rect x="31" y="15" width="38" height="5" rx="2" fill="#2b2b3a"/><rect x="37" y="11" width="26" height="4" fill="#d32f2f"/>' +
        '<circle cx="44" cy="23" r="2.2" fill="#222"/><circle cx="56" cy="23" r="2.2" fill="#222"/><path d="M50 27l17 3-17 3z" fill="#ff8a00"/>' +
        '<path d="M41 32q9 8 18 0" fill="none" stroke="#333" stroke-width="2.2" stroke-linecap="round"/><circle cx="38.5" cy="30" r="2.8" fill="#ff9aa2" opacity=".7"/><circle cx="61.5" cy="30" r="2.8" fill="#ff9aa2" opacity=".7"/>' +
        '<path d="M31 42q19 14 38 0l3 9q-22 15-44 0z" fill="#d32f2f"/><path d="M60 50l9 22-8 2-5-20z" fill="#d32f2f"/><path d="M64 58l5 12" stroke="#fff" stroke-width="2"/>' +
        '<circle cx="50" cy="66" r="2.6" fill="#333"/><circle cx="50" cy="80" r="2.6" fill="#333"/><circle cx="50" cy="94" r="2.6" fill="#333"/>';
    },
    tree: function () {
      return '<ellipse cx="50" cy="115" rx="30" ry="4.5" fill="#000" opacity=".15"/>' +
        '<rect x="44" y="98" width="12" height="16" rx="2" fill="#7a4a21"/>' +
        '<path d="M50 14L76 46H64L84 74H68L92 100H8L32 74H16L36 46H24Z" fill="#2f9e44" stroke="#1f7a34" stroke-width="2.5" stroke-linejoin="round"/>' +
        '<path d="M26 58q24 14 48-2M20 84q30 16 60-2" fill="none" stroke="#ffd54f" stroke-width="2.4" stroke-dasharray="1 5" stroke-linecap="round"/>' +
        '<path d="M50 3l3.6 8.6 9.2.8-7 6 2.2 9-8-4.8-8 4.8 2.2-9-7-6 9.2-.8z" fill="#ffc21a" stroke="#e59e00" stroke-width="1.4" stroke-linejoin="round" class="amx-m-lite"/>' +
        '<g class="amx-m-lites"><circle cx="46" cy="44" r="3.6" fill="#e53935"/><circle cx="68" cy="66" r="3.6" fill="#fdd835"/><circle cx="38" cy="76" r="3.6" fill="#1e88e5"/><circle cx="64" cy="88" r="3.6" fill="#e53935"/><circle cx="50" cy="82" r="3.6" fill="#fdd835"/><circle cx="30" cy="94" r="3.6" fill="#fdd835"/><circle cx="72" cy="80" r="3.6" fill="#1e88e5"/></g>' +
        '<circle cx="44" cy="57" r="2.4" fill="#173d1f"/><circle cx="56" cy="57" r="2.4" fill="#173d1f"/><circle cx="38" cy="63" r="3" fill="#ff8a80" opacity=".6"/><circle cx="62" cy="63" r="3" fill="#ff8a80" opacity=".6"/><path d="M43 62.5q7 7.5 14 0" fill="none" stroke="#173d1f" stroke-width="2.2" stroke-linecap="round"/>';
    },
    elf: function () {
      return '<ellipse cx="50" cy="115" rx="32" ry="4.5" fill="#000" opacity=".15"/>' +
        '<path d="M18 118Q20 84 50 82Q80 84 82 118Z" fill="#4aa03a" stroke="#2f7a25" stroke-width="2"/>' +
        '<path d="M22 50L2 34l9 25 14 3zM78 50l20-16-9 25-14 3z" fill="#6cc24a" stroke="#3e8e2a" stroke-width="2" stroke-linejoin="round"/>' +
        '<circle cx="50" cy="56" r="30" fill="#6cc24a" stroke="#3e8e2a" stroke-width="2"/>' +
        '<path d="M21 40Q28 6 58 5 80 5 92 24 82 17 68 20 46 25 27 48Z" fill="#d32f2f" stroke="#a32020" stroke-width="2" stroke-linejoin="round"/>' +
        '<path d="M22 42Q34 29 78 33l1 7Q42 36 26 51z" fill="#fff" stroke="#e0e0e0" stroke-width="1.5"/><circle cx="92" cy="24" r="6" fill="#ffd54f" stroke="#e5a800" stroke-width="1.5"/>' +
        '<ellipse cx="38" cy="57" rx="8" ry="7" fill="#fffbe0" stroke="#33401f" stroke-width="1.5"/><ellipse cx="62" cy="57" rx="8" ry="7" fill="#fffbe0" stroke="#33401f" stroke-width="1.5"/>' +
        '<circle cx="40" cy="56" r="3.4" fill="#1b1b1b"/><circle cx="60" cy="56" r="3.4" fill="#1b1b1b"/><circle cx="41.2" cy="54.8" r="1.1" fill="#fff"/><circle cx="61.2" cy="54.8" r="1.1" fill="#fff"/>' +
        '<path d="M29 46Q38 39 46 46M54 46Q62 39 71 46" fill="none" stroke="#2a3b1f" stroke-width="3" stroke-linecap="round"/>' +
        '<circle cx="27" cy="68" r="5" fill="#ff8a80" opacity=".55"/><circle cx="73" cy="68" r="5" fill="#ff8a80" opacity=".55"/>' +
        '<ellipse cx="50" cy="65" rx="4.2" ry="3.4" fill="#4aa03a"/>' +
        '<path d="M34 72Q50 96 66 72Z" fill="#7a1f1f" stroke="#2a3b1f" stroke-width="2.5" stroke-linejoin="round"/><path d="M37.5 73.6Q50 78 62.5 73.6" fill="none" stroke="#fff" stroke-width="3.2" stroke-linecap="round"/><ellipse cx="50" cy="82" rx="6" ry="2.8" fill="#ef6f7a"/>' +
        '<path d="M8 102Q50 128 92 102" fill="none" stroke="#2e5d34" stroke-width="2"/>' +
        '<g class="amx-m-lites"><circle cx="22" cy="110" r="4" fill="#e53935"/><circle cx="36" cy="117" r="4" fill="#fdd835"/><circle cx="50" cy="119" r="4" fill="#1e88e5"/><circle cx="64" cy="117" r="4" fill="#e53935"/><circle cx="78" cy="110" r="4" fill="#fdd835"/></g>' +
        '<circle cx="9" cy="100" r="6" fill="#6cc24a" stroke="#3e8e2a" stroke-width="2"/><circle cx="91" cy="100" r="6" fill="#6cc24a" stroke="#3e8e2a" stroke-width="2"/>';
    },
    pumpkin: function () {
      return '<ellipse cx="50" cy="115" rx="40" ry="5" fill="#000" opacity=".2"/>' +
        '<path d="M50 30C20 26 4 48 6 74c2 26 24 38 44 36 20 2 42-10 44-36C96 48 80 26 50 30z" fill="#ff9a1f" stroke="#5a2300" stroke-width="3.5" stroke-linejoin="round"/>' +
        '<path d="M50 30C36 40 34 100 50 110M50 30c14 10 16 70 0 80" fill="none" stroke="#c75b00" stroke-width="2.4" opacity=".7"/>' +
        '<path d="M16 62Q22 40 40 36" fill="none" stroke="#ffd08a" stroke-width="3" stroke-linecap="round" opacity=".7"/>' +
        '<path d="M46 31C44 19 50 10 60 8l2 8c-6 2-8 8-6 15z" fill="#3f7d20" stroke="#274d12" stroke-width="2" stroke-linejoin="round"/>' +
        '<g class="amx-m-glow" fill="#2b1200" stroke="#ffd54f" stroke-width="2.4" stroke-linejoin="round"><circle cx="33" cy="62" r="7.5"/><circle cx="67" cy="62" r="7.5"/><path d="M50 69l-4.5 7.5h9z"/><path d="M26 81Q50 108 74 81Q50 91 26 81Z"/></g>';
    },
    umbrella: function () {
      var wedges = '';
      var points = [[6, 52], [18.9, 20.9], [50, 8], [81.1, 20.9], [94, 52]];
      var colors = ['#ff5252', '#ffffff', '#ff5252', '#ffffff'];
      for (var i = 0; i < 4; i += 1) {
        wedges += '<path d="M50 52L' + points[i][0] + ' ' + points[i][1] + 'A44 44 0 0 1 ' + points[i + 1][0] + ' ' + points[i + 1][1] + 'Z" fill="' + colors[i] + '"/>';
      }
      return '<ellipse cx="50" cy="116" rx="42" ry="4" fill="#000" opacity=".12"/>' +
        '<path d="M2 116Q50 92 98 116Z" fill="#f2d49b" stroke="#e0bd7c" stroke-width="2"/>' +
        '<path d="M50 52L46 108" stroke="#8b5a2b" stroke-width="4" stroke-linecap="round"/>' +
        '<g stroke="#d94a4a" stroke-width="1.5" stroke-linejoin="round">' + wedges + '</g><circle cx="50" cy="8" r="3.4" fill="#ffd54f"/>' +
        '<path d="M6 52h88" stroke="#d94a4a" stroke-width="2.5" stroke-linecap="round"/>' +
        '<circle cx="38" cy="34" r="2.6" fill="#5b2a2a"/><circle cx="62" cy="34" r="2.6" fill="#5b2a2a"/><path d="M39 41q11 9 22 0" fill="none" stroke="#5b2a2a" stroke-width="2.6" stroke-linecap="round"/>';
    },
    sun: sunArt
  };

  /* Every cheerful mascot smiles; the poppy stays solemn for Remembrance Day. */
  var SMILE = '<circle cx="41" cy="56" r="2.6" fill="#2b2b2b"/><circle cx="57" cy="56" r="2.6" fill="#2b2b2b"/>' +
    '<circle cx="36" cy="62" r="3" fill="#ff8a80" opacity=".6"/><circle cx="62" cy="62" r="3" fill="#ff8a80" opacity=".6"/>' +
    '<path d="M42 62q7 8 14 0" fill="none" stroke="#2b2b2b" stroke-width="2.4" stroke-linecap="round"/>';

  function mascotSvg(name) {
    var inner = MASCOT_ART[name]
      ? MASCOT_ART[name]()
      : '<g transform="translate(12 22) scale(3.1)">' + (GLYPHS[name] || '') + '</g>' + (name === 'poppy' ? '' : SMILE);
    return '<svg viewBox="0 0 100 120" width="100%" height="100%" focusable="false" aria-hidden="true">' + inner + '</svg>';
  }

  function glyphSvg(name) {
    if (!GLYPHS[name] && MASCOT_ART[name]) return mascotSvg(name);
    return '<svg viewBox="0 0 24 24" width="100%" height="100%" focusable="false" aria-hidden="true">' + (GLYPHS[name] || '') + '</svg>';
  }

  function spriteUri(type, color) {
    var art = {
      snow: '<g stroke="#ffffff" stroke-width="1.8" stroke-linecap="round" fill="none"><path d="M12 2v20M3.3 7l17.4 10M3.3 17L20.7 7"/><path d="M9.5 4L12 6.5 14.5 4M9.5 20L12 17.5 14.5 20M4.5 10.2l3.3.9-.9 3.3M19.5 13.8l-3.3-.9.9-3.3M4.5 13.8l3.3-.9-.9-3.3M19.5 10.2l-3.3.9.9 3.3"/></g><circle cx="12" cy="12" r="1.7" fill="#fff"/>',
      petal: '<path d="M12 3C19 7 19 17 12 21 5 17 5 7 12 3z" fill="#ffb3c7"/>',
      heart: GLYPHS.heart,
      clover: GLYPHS.shamrock,
      maple: GLYPHS.maple,
      leaf: GLYPHS.leaf,
      bat: '<path d="M12 9c-1.2-2.4-3.6-3.6-8-3.6 1.6 2.4 1.6 5.2 0 7.6 2.8-1.2 5.2 0 6.4 3.2L12 14l1.6 2.2c1.2-3.2 3.6-4.4 6.4-3.2-1.6-2.4-1.6-5.2 0-7.6-4.4 0-6.8 1.2-8 3.6z" fill="#1f1830"/>',
      spark: '<path d="M12 1l2.6 8.4L23 12l-8.4 2.6L12 23l-2.6-8.4L1 12l8.4-2.6z" fill="#ffd54f"/>',
      confetti: '<rect x="8" y="3" width="8" height="18" rx="1.5" fill="' + (color || '#ffd54f') + '"/>'
    }[type] || '';
    return 'url("data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24">' + art + '</svg>') + '")';
  }

  /* Garland tile: a 96x40 swag of lights, drawn as an SVG background so it never affects layout. */
  function garlandTile(config, variant) {
    var width = 96;
    var wire = '<path d="M0 1.5Q48 30 96 1.5" fill="none" stroke="' + config.wire + '" stroke-width="1.6"/>';
    var body = variant === 'base' ? wire : '';
    var defs = variant === 'base' ? '' : '<defs><filter id="g" x="-80%" y="-80%" width="260%" height="260%"><feGaussianBlur stdDeviation="2.4"/></filter></defs>';
    var slots = [0.125, 0.375, 0.625, 0.875];

    slots.forEach(function (t, index) {
      if (variant === 'glowA' && index % 2 === 1) return;
      if (variant === 'glowB' && index % 2 === 0) return;
      var x = width * t;
      var y = (1 - t) * (1 - t) * 1.5 + 2 * t * (1 - t) * 30 + t * t * 1.5;
      var color = config.colors[index % config.colors.length];
      var shape;
      if (variant !== 'base') {
        shape = '<circle cx="' + x + '" cy="' + (y + 9) + '" r="6.4" fill="' + color + '" filter="url(#g)"/>';
      } else if (config.shape === 'star') {
        shape = '<path transform="translate(' + x + ' ' + (y + 8) + ')" d="M0-6L1.76-2.43 5.71-1.85 2.85.93 3.53 4.85 0 3-3.53 4.85-2.85.93-5.71-1.85-1.76-2.43Z" fill="' + color + '"/>';
      } else if (config.shape === 'heart') {
        shape = '<path transform="translate(' + x + ' ' + (y + 3) + ')" d="M0 12C-7 7-6 0-3 0-1.5 0 0 1 0 2.5 0 1 1.5 0 3 0 6 0 7 7 0 12Z" fill="' + color + '"/>';
      } else if (config.shape === 'flag') {
        shape = '<path transform="translate(' + x + ' ' + (y + 1) + ')" d="M-5.5 0h11L0 12z" fill="' + color + '" stroke="' + (color === '#ffffff' ? '#c9ced6' : 'none') + '" stroke-width="0.8"/>';
      } else if (config.shape === 'leaf') {
        shape = '<path transform="translate(' + x + ' ' + (y + 1) + ')" d="M0 0C5 3 5 10 0 13 -5 10 -5 3 0 0z" fill="' + color + '"/>';
      } else if (config.shape === 'egg') {
        shape = '<ellipse cx="' + x + '" cy="' + (y + 7) + '" rx="3.6" ry="4.8" fill="' + color + '"/><path d="M' + (x - 3.4) + ' ' + (y + 7) + 'h6.8" stroke="#ffffff" stroke-width="1" opacity=".7"/>';
      } else {
        shape = '<rect x="' + (x - 1.5) + '" y="' + y + '" width="3" height="3" rx=".6" fill="#2f3b44"/><path d="M' + x + ' ' + (y + 2.5) + 'c-4.2 1.5-4.2 8.5 0 10 4.2-1.5 4.2-8.5 0-10z" fill="' + color + '"/>';
      }
      body += shape;
    });

    var svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 40" width="96" height="40">' + defs + body + '</svg>';
    return 'url("data:image/svg+xml,' + encodeURIComponent(svg) + '")';
  }

  /* ---------- Component state and DOM ---------- */

  var STATE = null;

  function el(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function storedMotionOff() {
    try { return global.localStorage.getItem(MOTION_KEY) === 'off'; } catch (error) { return false; }
  }

  function applyMotion(off) {
    document.documentElement.setAttribute('data-amx-motion', off ? 'off' : 'on');
    try { global.localStorage.setItem(MOTION_KEY, off ? 'off' : 'on'); } catch (error) { /* ignore */ }
    if (STATE) {
      STATE.motionButton.textContent = (off ? 'Resume ' : 'Pause ') + (STATE.decorOnly ? 'decorations' : 'weather animations');
      STATE.motionButton.setAttribute('aria-pressed', String(off));
    }
  }

  function reducedMotion() {
    return !!(global.matchMedia && global.matchMedia('(prefers-reduced-motion: reduce)').matches);
  }

  function motionAllowed() {
    return !reducedMotion() && document.documentElement.getAttribute('data-amx-motion') !== 'off';
  }

  function findLogo() {
    return document.querySelector('.topbar .logo');
  }

  function buildWidget(location, theme) {
    var slot = el('div', 'amx-w-slot');
    var box = el('div', 'amx-w');
    var controls = el('div', 'amx-w-controls');
    var button = el('button', 'amx-w-btn');
    var badge = el('span', 'amx-w-badge');
    var ring = el('span', 'amx-w-ring');
    var orbiter = el('span', 'amx-w-orbiter');
    var icon = el('span', 'amx-w-icon');
    var emblem = el('span', 'amx-w-emblem');
    var text = el('span', 'amx-w-text');
    var main = el('strong', 'amx-w-main', '--');
    var cap = el('span', 'amx-w-cap', 'Loading');

    box.setAttribute('role', 'group');
    box.setAttribute('aria-label', 'Local weather for ' + location.name);
    button.type = 'button';
    button.setAttribute('aria-label', '-- Loading weather for ' + location.name);
    badge.setAttribute('aria-hidden', 'true');
    orbiter.appendChild(icon);
    badge.appendChild(ring);
    badge.appendChild(orbiter);
    badge.appendChild(emblem);
    text.appendChild(main);
    text.appendChild(cap);
    button.appendChild(badge);
    button.appendChild(text);
    var settings = buildWeatherSettings();
    controls.appendChild(button);
    controls.appendChild(settings.toggle);
    box.appendChild(controls);

    /* Small pop-up for an active weather alert; it stays hidden otherwise. */
    var pop = el('div', 'amx-w-pop');
    var popTitle = el('strong', 'amx-w-pop-title');
    var popLabel = el('span', 'amx-w-pop-label');
    var popText = el('p', 'amx-w-pop-text');
    var popWhen = el('p', 'amx-w-pop-when');
    var popClose = el('button', 'amx-w-pop-close', '\u00D7');
    pop.hidden = true;
    pop.setAttribute('role', 'status');
    pop.setAttribute('aria-live', 'polite');
    popClose.type = 'button';
    popClose.setAttribute('aria-label', 'Close weather alert');
    [popClose, popLabel, popTitle, popText, popWhen].forEach(function (node) { pop.appendChild(node); });
    box.appendChild(pop);
    box.appendChild(settings.panel);
    slot.appendChild(box);

    var logo = findLogo();
    if (logo && logo.parentNode) {
      logo.parentNode.insertBefore(slot, logo.nextSibling);
      logo.parentNode.classList.add('amx-has-weather');
    } else {
      var hero = document.querySelector('.page-hero') || document.querySelector('main') || document.body;
      slot.classList.add('amx-w-slot--standalone');
      hero.insertBefore(slot, hero.firstChild);
    }
    return { slot: slot, box: box, button: button, icon: icon, emblem: emblem, main: main, cap: cap, settings: settings,
      pop: pop, popTitle: popTitle, popLabel: popLabel, popText: popText, popWhen: popWhen, popClose: popClose };
  }

  var LICENCE_URL = 'https://eccc-msc.github.io/open-data/en/licence/';

  function buildWeatherSettings() {
    var panel = el('div', 'amx-w-settings');
    var heading = el('strong', 'amx-w-settings-heading', 'Weather Info');
    var toggle = el('button', 'amx-w-settings-toggle');
    var info = el('div', 'amx-w-info');
    var watch = el('ul', 'amx-w-watch');
    var tip = el('p', 'amx-w-tip');
    var foot = el('div', 'amx-w-foot');
    var source = el('span', 'amx-w-source', 'Data Source: Environment and Climate Change Canada \u00B7 ');
    var licence = el('a', '', 'Licence');
    /* Kept for keyboard and screen-reader users: it is shown only while it has keyboard focus. */
    var motion = el('button', 'amx-w-motion', 'Pause weather animations');
    var close = el('button', 'amx-w-settings-close', 'Close');

    panel.id = 'amx-w-settings';
    panel.hidden = true;
    heading.id = 'amx-w-settings-heading';
    panel.setAttribute('role', 'region');
    panel.setAttribute('aria-labelledby', heading.id);
    toggle.type = 'button';
    toggle.title = heading.textContent;
    toggle.setAttribute('aria-label', toggle.title);
    toggle.setAttribute('aria-controls', panel.id);
    toggle.setAttribute('aria-expanded', 'false');
    source.setAttribute('data-weather-source', '');
    licence.href = LICENCE_URL;
    licence.target = '_blank';
    licence.rel = 'noopener noreferrer';
    source.appendChild(licence);
    info.id = 'amx-w-info';
    info.setAttribute('role', 'status');
    watch.hidden = true;
    watch.setAttribute('aria-label', 'Weather alerts and conditions');
    heading.tabIndex = -1;
    heading.setAttribute('aria-describedby', info.id);
    motion.type = 'button';
    motion.setAttribute('aria-pressed', 'false');
    close.type = 'button';
    foot.appendChild(close);
    foot.appendChild(source);
    [heading, info, watch, tip, motion, foot].forEach(function (node) { panel.appendChild(node); });
    return { panel: panel, toggle: toggle, heading: heading, info: info, watch: watch, tip: tip, motion: motion, close: close, shown: '' };
  }

  function activeAlerts(now) {
    if (!STATE.data || !Array.isArray(STATE.data.alertDetails) || STATE.stale || now - STATE.savedAt >= CACHE_FRESH_MS) return [];
    return STATE.data.alertDetails.filter(function (item) {
      return (!item.expires || item.expires > now) && (!item.issued || item.issued <= now);
    });
  }

  function linkNode(label, href, external) {
    var link = el('a', '', label);
    link.href = href;
    if (external) { link.target = '_blank'; link.rel = 'noopener noreferrer'; }
    return link;
  }

  /* Rebuilt only when its content changes, so a link keeps keyboard focus while the badge rotates. */
  function renderWatch(settings, watchInfo, tip, signature) {
    if (settings.shown === signature) return;
    settings.shown = signature;
    settings.watch.textContent = '';
    watchInfo.items.forEach(function (item) {
      var row = el('li', item.official ? 'amx-w-watch-alert' : '');
      row.setAttribute('data-hazard', item.hazard || 'other');
      if (item.official) row.appendChild(el('strong', '', (ALERT_LABELS[item.type] || 'Alert') + ': '));
      row.appendChild(document.createTextNode(item.text));
      if (item.official && item.until) row.appendChild(document.createTextNode(' \u00B7 Until ' + formatDayTime(new Date(item.until))));
      if (item.official && item.url) {
        row.appendChild(document.createTextNode(' \u00B7 '));
        row.appendChild(linkNode('Details', item.url, true));
      }
      settings.watch.appendChild(row);
    });
    settings.watch.hidden = !watchInfo.items.length;
    settings.tip.textContent = '';
    settings.tip.appendChild(document.createTextNode(tip.text));
    settings.tip.appendChild(linkNode(tip.label, tip.href, false));
  }

  function updateWeatherInfo() {
    var settings = STATE.ui.settings;
    if (settings.panel.hidden) return;
    var now = Date.now();
    var data = STATE.data;
    var lines = [STATE.location.name];
    var fresh = !!data && !STATE.stale && now - STATE.savedAt < CACHE_FRESH_MS;
    if (!data || now - STATE.savedAt >= CACHE_STALE_MAX_MS) {
      lines.push(!data && !STATE.failed ? 'Loading weather...' : 'Weather unavailable.');
    } else {
      var current = data.current;
      if (!fresh) lines.push('Saved data, alerts unavailable.');
      if (current) {
        lines.push('Temperature: ' + formatTemp(current.temp) + (current.feels !== null ? ' (feels like ' + formatTemp(current.feels) + ')' : ''));
      }
      if (typeof data.wind === 'number') lines.push('Wind: ' + data.wind + ' km/h');
      if (!current && data.wind == null) lines.push('Current conditions unavailable.');
    }
    var text = lines.join('\n');
    if (settings.info.textContent !== text) settings.info.textContent = text;

    var watchInfo = weatherWatch(fresh ? data : null, activeAlerts(now), new Date(now));
    var tip = maintenanceTip(watchInfo.hazards, STATE.theme);
    renderWatch(settings, watchInfo, tip, JSON.stringify([watchInfo.items, tip.href]));
  }

  function initWeatherSettings(ui) {
    var settings = ui.settings;
    function dismiss(restoreFocus) {
      settings.panel.hidden = true;
      settings.toggle.setAttribute('aria-expanded', 'false');
      document.removeEventListener('click', onOutside);
      document.removeEventListener('focusin', onOutside);
      document.removeEventListener('keydown', onKey);
      if (restoreFocus) settings.toggle.focus({ preventScroll: true });
    }
    function onOutside(event) {
      if (event.target !== settings.toggle && !settings.panel.contains(event.target)) dismiss(false);
    }
    function onKey(event) {
      if (event.key === 'Escape') dismiss(true);
    }
    settings.toggle.addEventListener('click', function () {
      if (!settings.panel.hidden) { dismiss(true); return; }
      settings.panel.hidden = false;
      hideAlertPopup(false);
      updateWeatherInfo();
      settings.toggle.setAttribute('aria-expanded', 'true');
      positionWeatherPanel(ui.slot, settings.panel);
      settings.heading.focus({ preventScroll: true });
      document.addEventListener('click', onOutside);
      document.addEventListener('focusin', onOutside);
      document.addEventListener('keydown', onKey);
    });
    settings.close.addEventListener('click', function () { dismiss(true); });
    settings.motion.addEventListener('click', function () {
      applyMotion(document.documentElement.getAttribute('data-amx-motion') !== 'off');
      schedule();
    });
  }

  function findHeroHost() {
    var heading = document.querySelector('h1');
    return heading ? heading.closest('.page-hero, .blog-hero, .island.hero') : null;
  }

  function fitGarland() {
    var garland = STATE && STATE.garland;
    if (!garland) return;
    var host = garland.parentNode;
    var heading = host.querySelector('h1');
    var space = heading ? heading.getBoundingClientRect().top - host.getBoundingClientRect().top : 0;
    var size = space >= 50 ? 'm' : space >= 38 ? 's' : space >= 30 ? 'xs' : space >= 20 ? 'xxs' : '';
    garland.className = 'amx-garland amx-decor' + (size ? ' amx-garland--' + size : ' amx-garland--hidden');
    STATE.garlandH = { m: 40, s: 30, xs: 23, xxs: 16 }[size] || 0;
  }

  /* Rectangles of real text lines and controls inside the hero, so mascots never cover content. */
  function contentBoxes(host) {
    var boxes = [];
    var walker = document.createTreeWalker(host, NodeFilter.SHOW_TEXT, null);
    while (walker.nextNode()) {
      var node = walker.currentNode;
      if (!node.nodeValue.trim() || (node.parentNode.closest && node.parentNode.closest('.amx-decor'))) continue;
      var range = document.createRange();
      range.selectNodeContents(node);
      Array.prototype.forEach.call(range.getClientRects(), function (rect) { boxes.push(rect); });
    }
    Array.prototype.forEach.call(host.querySelectorAll('a, button, img, input, select, textarea'), function (control) {
      if (!control.closest('.amx-decor')) boxes.push(control.getBoundingClientRect());
    });
    return boxes;
  }

  function collides(rect, boxes, margin) {
    return boxes.some(function (box) {
      return rect.left < box.right + margin && rect.right > box.left - margin &&
        rect.top < box.bottom + margin && rect.bottom > box.top - margin;
    });
  }

  function setStrip(decor, on, size) {
    if (on) {
      if (!decor.strip) {
        decor.strip = el('div', 'amx-decor-strip amx-decor');
        decor.strip.setAttribute('aria-hidden', 'true');
        decor.host.appendChild(decor.strip);
        decor.nodes.push(decor.strip);
      }
      decor.mascots.forEach(function (node) {
        decor.strip.appendChild(node);
        node.classList.add('amx-mascot--static');
        node.removeAttribute('data-corner');
        node.style.cssText = 'display:block;width:' + size.toFixed(1) + 'px;height:' + (size * 1.2).toFixed(1) + 'px';
      });
    } else if (decor.strip) {
      decor.mascots.forEach(function (node) {
        decor.host.appendChild(node);
        node.classList.remove('amx-mascot--static');
      });
      if (decor.strip.parentNode) decor.strip.parentNode.removeChild(decor.strip);
      decor.nodes = decor.nodes.filter(function (node) { return node !== decor.strip; });
      decor.strip = null;
    }
  }

  function placeMascots() {
    var decor = STATE && STATE.decor;
    if (!decor || !decor.mascots.length) return;
    setStrip(decor, false);
    var host = decor.host;
    var box = host.getBoundingClientRect();
    var texts = contentBoxes(host);
    var top = (STATE.garlandH || 0) + 8;
    var pad = 10;
    var rich = STATE.level === 'rich';
    var largest = rich ? Math.min(200, box.width * 0.26, (box.height - top - 8) / 1.2) : Math.min(88, (box.height - top - 8) / 1.2);
    var placed = [];
    var used = {};

    decor.mascots.forEach(function (node, index) {
      var order = index === 0 ? ['br', 'tr', 'bl', 'tl'] : ['bl', 'tl', 'br', 'tr'];
      var cap = index === 0 ? largest : largest * 0.82;
      var best = null;
      node.style.display = 'none';
      order.forEach(function (corner) {
        if (used[corner]) return;
        for (var size = cap; size >= (rich ? 48 : 32); size -= 6) {
          var w = size, h = size * 1.2;
          var left = corner.charAt(1) === 'l' ? pad : box.width - w - pad;
          var y = corner.charAt(0) === 't' ? top : box.height - h;
          var rect = { left: box.left + left, right: box.left + left + w, top: box.top + y, bottom: box.top + y + h };
          if (y < top - 0.5 || collides(rect, texts, 10) || collides(rect, placed, 6)) continue;
          if (!best || size > best.size + 0.5) best = { corner: corner, size: size, left: left, y: y, rect: rect };
          break;
        }
      });
      if (best) {
        node.setAttribute('data-corner', best.corner);
        node.style.cssText = 'display:block;left:' + best.left.toFixed(1) + 'px;top:' + best.y.toFixed(1) + 'px;width:' + best.size.toFixed(1) + 'px;height:' + (best.size * 1.2).toFixed(1) + 'px';
        placed.push(best.rect);
        used[best.corner] = true;
      }
    });

    /* Narrow thank-you card: there is no free corner, so the mascots stand in a row under the buttons. */
    if (rich && placed.length < decor.mascots.length && box.width < 700) {
      setStrip(decor, true, Math.min(92, (box.width - 56) / 2));
      box = host.getBoundingClientRect();
    }

    if (decor.particles) decor.particles.style.setProperty('--amx-fall', (box.height + 50) + 'px');
  }

  function layoutDecor() {
    fitGarland();
    placeMascots();
  }

  function clearDecor() {
    if (!STATE) return;
    if (STATE.unbind) { STATE.unbind(); STATE.unbind = null; }
    if (STATE.garland && STATE.garland.parentNode) STATE.garland.parentNode.removeChild(STATE.garland);
    if (STATE.decor) STATE.decor.nodes.forEach(function (node) { if (node.parentNode) node.parentNode.removeChild(node); });
    STATE.garland = null;
    STATE.decor = null;
  }

  function buildParticles(theme, count) {
    var wrap = el('div', 'amx-particles amx-decor');
    var type = theme.particles;
    var confetti = ['#ffd54f', '#ff8a65', '#4fc3f7', '#81c784', '#f48fb1', '#ffffff'];
    wrap.setAttribute('aria-hidden', 'true');
    for (var i = 0; i < count; i += 1) {
      var p = el('span', 'amx-p');
      var color = confetti[i % confetti.length];
      p.style.setProperty('--img', spriteUri(type, color));
      p.style.setProperty('--x', (3 + (i * 97 / count) + ((i * 37) % 7)).toFixed(1) + '%');
      p.style.setProperty('--sz', (type === 'confetti' ? 7 + (i % 3) * 2 : type === 'bat' ? 16 + (i % 3) * 5 : type === 'snow' ? 13 + (i % 4) * 4 : 11 + (i % 4) * 3) + 'px');
      p.style.setProperty('--dur', (7 + (i * 5) % 6) + 's');
      p.style.setProperty('--delay', '-' + ((i * 1.7) % 9).toFixed(1) + 's');
      p.style.setProperty('--dx', ((i % 2 ? 1 : -1) * (14 + (i * 11) % 26)) + 'px');
      wrap.appendChild(p);
    }
    return wrap;
  }

  var GREETINGS = {
    elf: 'Happy holidays!', tree: 'Merry & bright!', snowman: 'Stay cozy!', pumpkin: 'Happy Halloween!',
    sun: 'Sunny days!', umbrella: 'Summer vibes!', heart: 'Happy Valentine\u2019s!', shamrock: 'Lucky you!',
    egg: 'Happy Easter!', maple: 'Happy Canada Day!', leaf: 'Enjoy the season!', sprout: 'Spring is here!'
  };
  /* Anything interactive, a form, the menu or the consent bar: a click there never throws confetti. */
  var CONTROLS = 'a, button, input, select, textarea, label, summary, option, form, fieldset, nav, [role="banner"], iframe, video, audio, ' +
    '[role="button"], [role="link"], [role="menu"], [role="menuitem"], [role="dialog"], [role="tab"], [role="switch"], ' +
    '[contenteditable], [tabindex]:not([tabindex="-1"]), [onclick], [aria-expanded], [aria-haspopup], ' +
    '#amx-consent, .amx-cs, .amx-w-slot, .amx-mascot, .topbar, .site-header, .menu, .mobile-menu, .nav-quote, .btn, [class*="elfsight"]';
  var BURST_PIECES = 18;
  var BURST_MAX_NODES = 90;
  var BURST_LIFETIME_MS = 1400;

  function burstAt(decor, x, y, theme) {
    if (!motionAllowed() || !theme.particles) return;
    var layer = decor.burst;
    if (!layer) {
      layer = el('div', 'amx-burst amx-decor');
      layer.setAttribute('aria-hidden', 'true');
      document.body.appendChild(layer);
      decor.burst = layer;
      decor.nodes.push(layer);
    }
    if (layer.childNodes.length > BURST_MAX_NODES) return;
    var colors = ['#ffd54f', '#ff8a65', '#4fc3f7', '#81c784', '#f48fb1', '#ffffff'];
    for (var i = 0; i < BURST_PIECES; i += 1) {
      var piece = el('span', 'amx-b');
      var angle = (i / BURST_PIECES) * Math.PI * 2 + Math.random() * 0.35;
      var reach = (i % 2 ? 70 : 40) + Math.random() * 70;
      piece.style.setProperty('--img', spriteUri(theme.particles, colors[i % colors.length]));
      piece.style.setProperty('--bx', x.toFixed(1) + 'px');
      piece.style.setProperty('--by', y.toFixed(1) + 'px');
      piece.style.setProperty('--sz', (14 + (i % 4) * 4) + 'px');
      piece.style.setProperty('--dx', (Math.cos(angle) * reach).toFixed(1) + 'px');
      piece.style.setProperty('--dy', (Math.sin(angle) * reach + 34).toFixed(1) + 'px');
      piece.style.setProperty('--rot', ((i % 2 ? 1 : -1) * (140 + i * 28)) + 'deg');
      layer.appendChild(piece);
      (function (node) { setTimeout(function () { if (node.parentNode) node.parentNode.removeChild(node); }, BURST_LIFETIME_MS); })(piece);
    }
  }

  function greet(node, name) {
    var text = GREETINGS[name];
    if (!text) return;
    var old = node.querySelector('.amx-bubble');
    if (old) old.parentNode.removeChild(old);
    var bubble = el('span', 'amx-bubble', text);
    node.appendChild(bubble);
    setTimeout(function () { if (bubble.parentNode) bubble.parentNode.removeChild(bubble); }, 2600);
  }

  function hop(node) {
    node.classList.remove('is-hop');
    void node.offsetWidth;
    node.classList.add('is-hop');
    setTimeout(function () { node.classList.remove('is-hop'); }, 800);
  }

  /* Pointer play: mascots lean toward the cursor, hop and speak when tapped, and a tap on a free area of the page throws a confetti burst. */
  function bindInteractions(host, decor, theme) {
    var frame = 0;
    var pointer = null;
    var listeners = [];
    function on(target, type, handler, options) {
      target.addEventListener(type, handler, options);
      listeners.push(function () { target.removeEventListener(type, handler, options); });
    }
    function lean() {
      frame = 0;
      if (!pointer || !motionAllowed()) return;
      decor.mascots.forEach(function (node) {
        var rect = node.getBoundingClientRect();
        var dx = (pointer.x - (rect.left + rect.width / 2)) / Math.max(host.clientWidth, 1);
        node.style.setProperty('--amx-tilt', (Math.max(-1, Math.min(1, dx * 2.2)) * 9).toFixed(1));
      });
    }
    on(host, 'pointermove', function (event) {
      if (event.pointerType === 'touch') return;
      pointer = { x: event.clientX, y: event.clientY };
      if (!frame) frame = global.requestAnimationFrame(lean);
    }, { passive: true });
    on(host, 'pointerleave', function () {
      pointer = null;
      decor.mascots.forEach(function (node) { node.style.setProperty('--amx-tilt', '0'); });
    }, { passive: true });
    decor.mascots.forEach(function (node, index) {
      var name = decor.names[index];
      on(node, 'pointerenter', function (event) { if (event.pointerType !== 'touch' && motionAllowed()) hop(node); });
      on(node, 'click', function (event) {
        event.stopPropagation();
        if (motionAllowed()) hop(node);
        greet(node, name);
        var rect = node.getBoundingClientRect();
        burstAt(decor, rect.left + rect.width / 2, rect.top + rect.height * 0.35, theme);
      });
    });
    /* Any free area of the page: the layer is fixed and ignores the pointer, so nothing underneath is blocked. */
    on(document, 'click', function (event) {
      var target = event.target;
      if (event.defaultPrevented || !target || target.nodeType !== 1) return;
      if (target.closest && target.closest(CONTROLS)) return;
      if (global.getComputedStyle(target).cursor === 'pointer') return;
      var selection = global.getSelection && global.getSelection();
      if (selection && String(selection).length) return;
      burstAt(decor, event.clientX, event.clientY, theme);
    });
    return function () {
      if (frame) global.cancelAnimationFrame(frame);
      listeners.forEach(function (off) { off(); });
    };
  }

  /* Garland, and on every hero also falling particles and mascots (more on form and thank-you pages). */
  function renderHeroDecor() {
    clearDecor();
    var theme = STATE.theme;
    var host = findHeroHost();
    if (!host) return;
    var nodes = [];
    var level = STATE.level || '';

    if (theme.garland) {
      var garland = el('div', 'amx-garland amx-decor');
      var glowB = el('span', 'amx-garland-glow');
      garland.setAttribute('aria-hidden', 'true');
      garland.setAttribute('data-holiday', theme.holiday);
      garland.style.setProperty('--amx-g-base', garlandTile(theme.garland, 'base'));
      garland.style.setProperty('--amx-g-a', garlandTile(theme.garland, 'glowA'));
      garland.style.setProperty('--amx-g-b', garlandTile(theme.garland, 'glowB'));
      garland.appendChild(glowB);
      host.insertBefore(garland, host.firstChild);
      STATE.garland = garland;
      nodes.push(garland);
    }
    if (global.getComputedStyle(host).position === 'static') host.classList.add('amx-garland-host');

    if (level) {
      var names = (theme.mascots || []).slice(0, level === 'rich' ? 2 : 1);
      var mascots = names.map(function (name) {
        var node = el('div', 'amx-mascot amx-decor amx-mascot--' + name);
        node.setAttribute('aria-hidden', 'true');
        node.innerHTML = mascotSvg(name);
        host.appendChild(node);
        nodes.push(node);
        return node;
      });
      var particles = null;
      if (theme.particles) {
        var count = level === 'rich' ? 16 : level === 'form' ? 8 : 7;
        particles = buildParticles(theme, global.innerWidth < 600 ? Math.ceil(count * 0.6) : count);
        host.appendChild(particles);
        nodes.push(particles);
      }
      STATE.decor = { host: host, mascots: mascots, names: names, particles: particles, nodes: nodes };
      STATE.unbind = bindInteractions(host, STATE.decor, theme);
    }
    layoutDecor();
  }

  function renderDecor() {
    var theme = STATE.theme;
    var node = STATE.ui;
    node.box.setAttribute('data-season', theme.season);
    node.box.setAttribute('data-holiday', theme.holiday || 'none');
    node.slot.style.setProperty('--amx-w-accent', theme.accent);
    node.emblem.innerHTML = glyphSvg(theme.emblem);
    document.documentElement.setAttribute('data-amx-season', theme.season);
    document.documentElement.setAttribute('data-amx-holiday', theme.holiday || 'none');
    renderHeroDecor();
  }

  /* ---------- Frames: what the badge shows in turn ---------- */

  function buildFrames(now, location, data, theme, loading) {
    var frames = [];
    var current = data && data.current;
    var hourly = data ? data.hourly : [];
    var base = current ? { kind: current.kind, night: current.night } : null;
    var parts = zonedParts(now);
    var longDate = formatLongDate(now);

    if (current) {
      var basis = current.fromForecast ? 'Forecast conditions' : 'Current conditions';
      frames.push({ key: 'place', icon: base, main: formatTemp(current.temp), cap: location.name,
        label: location.name + ': ' + formatTemp(current.temp) + ', ' + (current.condition ? (current.fromForecast ? 'forecast ' : '') + current.condition : 'conditions unavailable') });
      if (current.condition) {
        frames.push({ key: 'conditions', icon: base, main: formatTemp(current.temp), cap: compactCondition(current.condition),
          label: basis + ' in ' + location.name + ': ' + current.condition + ', ' + formatTemp(current.temp) });
      }
    }

    frames.push({ key: 'clock', icon: base, main: formatTime(now), cap: formatShortDate(now),
      label: 'Local time in ' + location.name + ': ' + longDate + ', ' + formatTime(now) + ' Eastern Time' });

    if (current && current.feels !== null) {
      frames.push({ key: 'feels', icon: base, main: formatTemp(current.feels), cap: 'Feels like',
        label: 'Feels like ' + formatTemp(current.feels) + ' (' + current.feelsType.toLowerCase() + ')' });
    }

    /* One day in three steps: the next morning (08:00), afternoon (14:00) and evening (20:00), in time order. */
    var steps = [];
    [{ key: 'morning', name: 'morning', hour: 8 }, { key: 'day', name: 'afternoon', hour: 14 }, { key: 'evening', name: 'evening', hour: 20 }].forEach(function (part) {
      var best = null;
      hourly.forEach(function (hour) {
        if (hour.t < now.getTime() - 30 * 60000 || zonedParts(new Date(hour.t)).hour !== part.hour) return;
        if (!best || hour.t < best.t) best = hour;
      });
      if (best) steps.push({ part: part, hour: best });
    });
    steps.sort(function (a, b) { return a.hour.t - b.hour.t; }).forEach(function (step) {
      var date = new Date(step.hour.t);
      var weekday = zonedParts(date).weekday;
      frames.push({ key: step.part.key, icon: { kind: step.hour.kind, night: step.hour.night }, main: formatTemp(step.hour.temp), cap: weekday + ' ' + step.part.name,
        label: weekday + ' ' + step.part.name + ' (' + formatTime(date) + '): ' + formatTemp(step.hour.temp) + (step.hour.condition ? ', ' + step.hour.condition : '') });
    });

    if (data) {
      var rise = Date.parse(data.sunrise), set = Date.parse(data.sunset), next = null;
      if (isFinite(rise) && rise > now.getTime()) next = { t: rise, name: 'Sunrise' };
      if (isFinite(set) && set > now.getTime() && (!next || set < next.t)) next = { t: set, name: 'Sunset' };
      if (next) {
        frames.push({ key: 'sun', icon: { kind: 'clear', night: next.name === 'Sunrise' }, main: formatTime(new Date(next.t)), cap: next.name,
          label: next.name + ' at ' + formatTime(new Date(next.t)) });
      }
      if (data.alertDetails && data.alertDetails.length) {
        var detail = data.alertDetails[0];
        var alertFrame = { key: 'alert', icon: { kind: 'alert', night: false }, main: 'Alert', cap: ALERT_LABELS[detail.type] || 'Alert', tone: 'alert', alert: detail,
          label: 'Weather alert: ' + data.alerts.join('; ') + ' (' + (ALERT_LABELS[detail.type] || 'alert').toLowerCase() + ')' };
        /* An active alert comes right after the first frame, so it is seen early in every cycle. */
        frames.splice(frames.length ? 1 : 0, 0, alertFrame);
      }
    }

    if (!current) {
      frames.unshift({ key: 'unavailable', icon: null, main: '--', cap: loading ? 'Loading' : 'No weather', tone: 'muted',
        label: loading ? 'Loading weather for ' + location.name : 'Weather for ' + location.name + ' is temporarily unavailable' });
    }
    return frames;
  }

  /* ---------- Alert pop-up: appears when the badge reaches the alert frame ---------- */

  var POP_SHOW_MS = 1000;
  var POP_GAP_MS = 30000;

  function positionWeatherPanel(slot, panel) {
    var slotRect = slot.getBoundingClientRect();
    var left = Math.max(8, Math.min(slotRect.left, global.innerWidth - panel.offsetWidth - 8));
    panel.style.setProperty('--amx-pop-x', (left - slotRect.left).toFixed(1) + 'px');
  }

  function positionPop() {
    positionWeatherPanel(STATE.ui.slot, STATE.ui.pop);
  }

  function onPopKey(event) {
    if (event.key === 'Escape' && STATE && STATE.ui && !STATE.ui.pop.hidden) hideAlertPopup(true);
  }

  function hideAlertPopup(dismissed) {
    var ui = STATE.ui;
    var restoreFocus = ui.pop.contains(document.activeElement);
    clearTimeout(STATE.popTimer);
    STATE.popTimer = 0;
    ui.pop.hidden = true;
    ui.pop.classList.remove('amx-w-pop--in');
    if (dismissed && STATE.popSignature) STATE.popDismissed[STATE.popSignature] = true;
    document.removeEventListener('keydown', onPopKey);
    if (restoreFocus) ui.button.focus({ preventScroll: true });
  }

  function armPopTimer() {
    clearTimeout(STATE.popTimer);
    STATE.popTimer = setTimeout(function () { hideAlertPopup(false); }, POP_SHOW_MS);
  }

  function showAlertPopup(detail, force) {
    var ui = STATE.ui;
    var signature = detail.title + '|' + detail.type + '|' + detail.issued;
    var now = Date.now();
    if (!force && (STATE.popDismissed[signature] || now - STATE.popAt < POP_GAP_MS)) return;
    var copy = alertCopy(detail);
    ui.popLabel.textContent = copy.label;
    ui.popTitle.textContent = copy.title;
    ui.popText.textContent = copy.text;
    ui.popWhen.textContent = copy.when;
    ui.popWhen.hidden = !copy.when;
    STATE.popSignature = signature;
    STATE.popAt = now;
    ui.pop.hidden = false;
    ui.pop.classList.remove('amx-w-pop--in');
    void ui.pop.offsetWidth;
    ui.pop.classList.add('amx-w-pop--in');
    positionPop();
    armPopTimer();
    document.addEventListener('keydown', onPopKey);
  }

  function renderFrame(animate) {
    var ui = STATE.ui;
    var frame = STATE.frames[STATE.index % STATE.frames.length];
    var signature = frame.icon ? frame.icon.kind + (frame.icon.night ? '-n' : '-d') : 'none';
    if (signature !== STATE.iconSignature) {
      ui.icon.innerHTML = frame.icon ? weatherSvg(frame.icon.kind, frame.icon.night) : glyphSvg(STATE.theme.emblem);
      ui.box.setAttribute('data-kind', frame.icon ? frame.icon.kind : 'none');
      STATE.iconSignature = signature;
    }
    ui.main.textContent = frame.main;
    ui.cap.textContent = frame.cap;
    ui.cap.setAttribute('data-long', frame.cap.length > 14 ? 'true' : 'false');
    ui.box.setAttribute('data-tone', frame.tone || 'normal');
    var activeAlert = activeAlerts(Date.now())[0];
    updateWeatherInfo();
    if (activeAlert) ui.box.setAttribute('data-alert', activeAlert.type); else { ui.box.removeAttribute('data-alert'); if (!ui.pop.hidden) hideAlertPopup(false); }
    ui.button.setAttribute('aria-label', frame.main + ' ' + frame.cap + '. ' + frame.label + (STATE.frames.length > 1 ? '. Press to show the next detail.' : ''));
    ui.button.title = frame.label;
    if (animate && motionAllowed()) {
      ui.button.classList.remove('amx-w-swap');
      void ui.button.offsetWidth;
      ui.button.classList.add('amx-w-swap');
    }
    if (animate && frame.alert && frame.alert === activeAlert && ui.settings.panel.hidden) showAlertPopup(frame.alert, STATE.manualStep);
    STATE.manualStep = false;
  }

  function refreshFrames(keepKey) {
    var now = new Date();
    var previous = STATE.frames[STATE.index % STATE.frames.length];
    var alerts = activeAlerts(now.getTime());
    var data = STATE.data && Object.assign({}, STATE.data, {
      alertDetails: alerts, alerts: alerts.map(function (alert) { return alert.title; })
    });
    STATE.frames = buildFrames(now, STATE.location, data, STATE.theme, !STATE.data && !STATE.failed);
    var key = keepKey && previous ? previous.key : '';
    var at = -1;
    STATE.frames.forEach(function (frame, index) { if (frame.key === key) at = index; });
    STATE.index = at >= 0 ? at : 0;
  }

  function schedule() {
    clearInterval(STATE.cycleTimer);
    STATE.cycleTimer = null;
    if (!motionAllowed() || document.hidden || STATE.hold || STATE.frames.length < 2) return;
    STATE.cycleTimer = setInterval(function () {
      STATE.index = (STATE.index + 1) % STATE.frames.length;
      renderFrame(true);
    }, FRAME_MS);
  }

  function tick() {
    if (!STATE) return;
    var theme = getTheme(new Date(), STATE.topic);
    if (theme.signature !== STATE.theme.signature) {
      STATE.theme = theme;
      STATE.iconSignature = '';
      renderDecor();
    }
    refreshFrames(true);
    renderFrame(false);
  }

  function applyData(result) {
    STATE.data = result.data;
    STATE.savedAt = result.savedAt;
    STATE.stale = result.stale;
    STATE.failed = false;
    refreshFrames(false);
    renderFrame(true);
    schedule();
  }

  function refreshWeather() {
    return loadStation(STATE.location.station).then(applyData).catch(function (error) {
      STATE.failed = !STATE.data;
      if (global.console && global.console.warn) global.console.warn('AMX weather unavailable.', error);
      if (!STATE.data) { refreshFrames(false); renderFrame(false); }
    });
  }

  function buildMotionFooter() {
    var wrap = el('div', 'amx-w-footer');
    var button = el('button', 'amx-w-motion', 'Pause decorations');
    button.type = 'button';
    button.setAttribute('aria-pressed', 'false');
    wrap.appendChild(button);
    var host = document.querySelector('.site-footer') || document.querySelector('footer');
    if (!host) { host = el('footer', 'site-footer'); document.body.appendChild(host); }
    host.appendChild(wrap);
    return { wrap: wrap, button: button };
  }

  function watchLayout() {
    var relayout = function () {
      if (STATE.resizeFrame) return;
      STATE.resizeFrame = global.requestAnimationFrame(function () { STATE.resizeFrame = 0; layoutDecor(); });
    };
    global.addEventListener('resize', relayout, { passive: true });
    global.addEventListener('load', function () { relayout(); setTimeout(relayout, 600); });
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(relayout);
  }

  /* Forms and the thank-you page (noindex): decorations only, no weather, no network requests. */
  function initDecorOnly() {
    var path = String(global.location.pathname || '').toLowerCase();
    var theme = getTheme(new Date(), '');
    var footer = buildMotionFooter();

    STATE = {
      decorOnly: true, level: /thank-you/.test(path) ? 'rich' : 'form', theme: theme, topic: '', ui: null,
      footer: footer, motionButton: footer.button, garland: null, decor: null, garlandH: 0
    };
    applyMotion(storedMotionOff());
    document.documentElement.setAttribute('data-amx-season', theme.season);
    document.documentElement.setAttribute('data-amx-holiday', theme.holiday || 'none');
    renderHeroDecor();

    footer.button.addEventListener('click', function () {
      var off = document.documentElement.getAttribute('data-amx-motion') !== 'off';
      applyMotion(off);
    });
    watchLayout();
    setInterval(function () {
      var next = getTheme(new Date(), '');
      if (next.signature !== STATE.theme.signature) {
        STATE.theme = next;
        document.documentElement.setAttribute('data-amx-season', next.season);
        document.documentElement.setAttribute('data-amx-holiday', next.holiday || 'none');
        renderHeroDecor();
      }
    }, 10 * 60 * 1000);
  }

  function init() {
    if (STATE || !global.document) return;
    if (document.querySelector('.amx-w')) return;
    var robots = document.querySelector('meta[name="robots"]');
    if (robots && /\bnoindex\b/i.test(robots.getAttribute('content') || '')) { initDecorOnly(); return; }

    var location = resolveLocation(global.location.pathname);
    var topic = detectTopic(global.location.pathname);
    var theme = getTheme(new Date(), topic);
    var ui = buildWidget(location, theme);

    STATE = {
      location: location, topic: topic, theme: theme, ui: ui, motionButton: ui.settings.motion, level: 'hero',
      data: null, savedAt: 0, stale: false, failed: false, frames: [], index: 0, iconSignature: '',
      garland: null, cycleTimer: null, hold: false,
      popTimer: 0, popAt: 0, popDismissed: {}, popSignature: '', manualStep: false
    };

    applyMotion(storedMotionOff());
    renderDecor();
    refreshFrames(false);
    renderFrame(false);
    initWeatherSettings(ui);

    ui.button.addEventListener('click', function () {
      STATE.index = (STATE.index + 1) % STATE.frames.length;
      STATE.manualStep = true;
      renderFrame(true);
      schedule();
    });
    ui.popClose.addEventListener('click', function () { hideAlertPopup(true); });
    global.addEventListener('resize', function () {
      if (!ui.pop.hidden) positionPop();
      if (!ui.settings.panel.hidden) positionWeatherPanel(ui.slot, ui.settings.panel);
    }, { passive: true });
    ['mouseenter', 'focusin'].forEach(function (name) {
      ui.box.addEventListener(name, function () { STATE.hold = true; schedule(); });
    });
    ['mouseleave', 'focusout'].forEach(function (name) {
      ui.box.addEventListener(name, function () { STATE.hold = false; schedule(); });
    });
    if (global.matchMedia) {
      var query = global.matchMedia('(prefers-reduced-motion: reduce)');
      if (query.addEventListener) query.addEventListener('change', schedule);
    }
    document.addEventListener('visibilitychange', function () {
      schedule();
      if (!document.hidden && STATE.savedAt && Date.now() - STATE.savedAt > REFRESH_MS) refreshWeather();
      tick();
    });
    global.addEventListener('resize', function () {
      if (STATE.resizeFrame) return;
      STATE.resizeFrame = global.requestAnimationFrame(function () { STATE.resizeFrame = 0; layoutDecor(); });
    }, { passive: true });
    global.addEventListener('load', function () { layoutDecor(); setTimeout(layoutDecor, 600); });

    var delay = 60000 - (Date.now() % 60000) + 50;
    setTimeout(function () { tick(); setInterval(tick, 60000); }, delay);
    setInterval(refreshWeather, REFRESH_MS);
    refreshWeather();
  }

  var api = {
    LOCATIONS: LOCATIONS, STATIONS: STATIONS, resolveLocation: resolveLocation, detectTopic: detectTopic,
    zonedParts: zonedParts, getTheme: getTheme, getTip: getTip, computeFeelsLike: computeFeelsLike,
    parseFeature: parseFeature, kindFromText: kindFromText, formatTemp: formatTemp, formatTime: formatTime, compactCondition: compactCondition, alertCopy: alertCopy, alertType: alertType, buildFrames: buildFrames,
    weatherSvg: weatherSvg, glyphSvg: glyphSvg, mascotSvg: mascotSvg, MASCOT_ART: MASCOT_ART, garlandTile: garlandTile,
    HOLIDAYS: HOLIDAYS, SEASONS: SEASONS, usableEntry: usableEntry,
    weatherWatch: weatherWatch, maintenanceTip: maintenanceTip, HAZARD_TIPS: HAZARD_TIPS, SEASON_MAINTENANCE: SEASON_MAINTENANCE
  };

  if (typeof module === 'object' && module && module.exports) module.exports = api;

  if (typeof document !== 'undefined' && document.documentElement) {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
    else init();
  }
})(typeof window !== 'undefined' ? window : globalThis);
