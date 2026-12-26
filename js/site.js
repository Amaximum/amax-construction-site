(function () {
try {
if (document && document.documentElement) {
document.documentElement.classList.add('js');
}
} catch (e) {
}
var SVG_NS = 'http://www.w3.org/2000/svg';
/* WhatsApp glyph (speech bubble with a handset), drawn in the colour of the link so it matches the phone app. */
var WHATSAPP_GLYPH = 'M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413Z';
function createWhatsAppGlyph() {
var svg = document.createElementNS(SVG_NS, 'svg');
var path = document.createElementNS(SVG_NS, 'path');
svg.setAttribute('viewBox', '0 0 24 24');
svg.setAttribute('width', '22');
svg.setAttribute('height', '22');
svg.setAttribute('focusable', 'false');
svg.setAttribute('aria-hidden', 'true');
path.setAttribute('d', WHATSAPP_GLYPH);
path.setAttribute('fill', 'currentColor');
svg.appendChild(path);
return svg;
}
function createMobileTopbarAction(href, className, label) {
var link = document.createElement('a');
var isWhatsApp = className === 'mobile-topbar-action-whatsapp';
link.href = href;
link.className = 'mobile-topbar-action ' + className;
link.setAttribute('aria-label', label);
link.setAttribute('title', label);
if (isWhatsApp) {
link.style.background = '#25d366';
link.appendChild(createWhatsAppGlyph());
return link;
}
var icon = document.createElement('span');
icon.setAttribute('aria-hidden', 'true');
icon.textContent = '\u260E';
link.appendChild(icon);
return link;
}
function ensureMobileHeaderActions() {
var menuBtn = document.getElementById('menuBtn');
if (!menuBtn || !menuBtn.parentNode) return;
var topbarRight = menuBtn.parentNode;
if (topbarRight.querySelector('.mobile-topbar-actions')) return;
var wrap = document.createElement('div');
wrap.className = 'mobile-topbar-actions';
wrap.setAttribute('role', 'group');
wrap.setAttribute('aria-label', 'Quick contact actions');
wrap.appendChild(createMobileTopbarAction('tel:+14165793576', 'mobile-topbar-action-call', 'Call aMaximum Construction'));
wrap.appendChild(
    createMobileTopbarAction('https://wa.me/14165793576', 'mobile-topbar-action-whatsapp', 'Open WhatsApp chat with aMaximum Construction')
);
topbarRight.insertBefore(wrap, menuBtn);
}
function initWeatherCardAssets() {
if (!document.querySelector('.topbar .logo')) return;
if (document.querySelector('script[src*="/js/amx-weather-card.js"]')) return;
function loadScript() {
var script = document.createElement('script');
script.src = '/js/amx-weather-card.js?v=20261226a11y1';
script.defer = true;
document.head.appendChild(script);
}
var stylesheet = document.createElement('link');
stylesheet.rel = 'stylesheet';
stylesheet.href = '/css/amx-weather-card.css?v=20261226a11y1';
stylesheet.onload = loadScript;
document.head.appendChild(stylesheet);
}
function initMobileFooterAccordions() {
var footerColumns = document.querySelectorAll('.site-footer .footer-col:not(.footer-brand)');
if (!footerColumns.length) return;
var mobileQuery = window.matchMedia('(max-width: 560px)');
var accordions = [];
for (var i = 0; i < footerColumns.length; i++) {
var column = footerColumns[i];
var heading = column.querySelector(':scope > h3, :scope > h4');
var list = column.querySelector(':scope > ul');
if (!heading || !list) continue;
var details = document.createElement('details');
var summary = document.createElement('summary');
summary.textContent = heading.textContent;
details.className = 'footer-accordion';
details.appendChild(summary);
details.appendChild(list);
heading.remove();
column.appendChild(details);
accordions.push(details);
}
function syncFooterAccordions() {
for (var i = 0; i < accordions.length; i++) {
accordions[i].open = !mobileQuery.matches;
}
}
syncFooterAccordions();
mobileQuery.addEventListener('change', syncFooterAccordions);
}
function bindMobileMenu() {
var menuBtn = document.getElementById('menuBtn');
var siteNav = document.getElementById('siteNav');
if (!menuBtn || !siteNav) return;
if (menuBtn.dataset && menuBtn.dataset.mobileMenuBound === '1') return;
if (menuBtn.dataset) menuBtn.dataset.mobileMenuBound = '1';
function syncMenuButton() {
var isOpen = siteNav.classList.contains('open');
var label = isOpen ? 'Close menu' : 'Open menu';
menuBtn.setAttribute('aria-expanded', String(isOpen));
menuBtn.setAttribute('aria-label', label);
menuBtn.setAttribute('title', label);
}
menuBtn.setAttribute('aria-controls', siteNav.id);
syncMenuButton();
menuBtn.addEventListener('click', function (event) {
siteNav.classList.toggle('open');
syncMenuButton();
if (event.detail === 0 && siteNav.classList.contains('open')) {
var firstLink = siteNav.querySelector('a[href]');
if (firstLink) firstLink.focus({ preventScroll: true });
}
});
document.addEventListener('keydown', function (event) {
if (event.key !== 'Escape' || !siteNav.classList.contains('open')) return;
closeMenu();
menuBtn.focus({ preventScroll: true });
});
document.addEventListener('focusin', function (event) {
if (siteNav.classList.contains('open') && !isInNavOrButton(event.target)) closeMenu();
});
function closeMenu() {
siteNav.classList.remove('open');
syncMenuButton();
}
function isInNavOrButton(target) {
try {
return !!(target && (siteNav.contains(target) || menuBtn.contains(target)));
} catch (err) {
return false;
}
}
var lastPointerDownInNav = false;
function recordPointerDownTarget(e) {
var t = e && e.target;
lastPointerDownInNav = isInNavOrButton(t);
}
document.addEventListener('touchstart', recordPointerDownTarget, { passive: true });
document.addEventListener('mousedown', recordPointerDownTarget);
window.addEventListener(
'scroll',
function () {
if (!siteNav.classList.contains('open')) return;
if (lastPointerDownInNav) return;
closeMenu();
},
{ passive: true }
);
document.addEventListener('click', function (e) {
if (!siteNav.classList.contains('open')) return;
var t = e && e.target;
if (isInNavOrButton(t)) return;
closeMenu();
});
siteNav.addEventListener('click', function (e) {
if (!siteNav.classList.contains('open')) return;
var el = e && e.target;
while (el && el !== siteNav) {
if (el.tagName && String(el.tagName).toLowerCase() === 'a') {
closeMenu();
break;
}
el = el.parentNode;
}
});
}
function bindDraggableRatingWidget() {
var widget = document.getElementById('rating-widget');
if (!widget) return;
if (widget.getAttribute('data-draggable-bound') === '1') return;
widget.setAttribute('data-draggable-bound', '1');
var storageKey = 'amax_rating_widget_pos_v2';
widget.style.transformOrigin = 'bottom right';
widget.style.transform = 'scale(0.9)';
var handleEl = null;
function ensureHandle() {
if (handleEl && handleEl.parentNode) return handleEl;
var existing = document.getElementById('rating-widget-handle');
if (existing) {
handleEl = existing;
return handleEl;
}
handleEl = document.createElement('div');
handleEl.id = 'rating-widget-handle';
handleEl.setAttribute('aria-hidden', 'true');
handleEl.style.position = 'fixed';
handleEl.style.height = '22px';
handleEl.style.cursor = 'move';
handleEl.style.touchAction = 'none';
handleEl.style.background = 'transparent';
handleEl.style.zIndex = '2147483647';
document.body.appendChild(handleEl);
return handleEl;
}
function syncHandle() {
var h = ensureHandle();
if (!h) return;
var r = widget.getBoundingClientRect();
h.style.left = r.left + 'px';
h.style.top = r.top + 'px';
h.style.width = r.width + 'px';
}
function clamp(val, min, max) {
if (val < min) return min;
if (val > max) return max;
return val;
}
function getPoint(e) {
if (e && e.touches && e.touches.length) {
return { x: e.touches[0].clientX, y: e.touches[0].clientY };
}
if (e && e.changedTouches && e.changedTouches.length) {
return { x: e.changedTouches[0].clientX, y: e.changedTouches[0].clientY };
}
return { x: (e && e.clientX) || 0, y: (e && e.clientY) || 0 };
}
function setPosition(left, top) {
var rect = widget.getBoundingClientRect();
var margin = 0;
var maxLeft = Math.max(margin, window.innerWidth - rect.width - margin);
var maxTop = Math.max(margin, window.innerHeight - rect.height - margin);
var nextLeft = clamp(left, margin, maxLeft);
var nextTop = clamp(top, margin, maxTop);
widget.style.right = 'auto';
widget.style.bottom = 'auto';
widget.style.left = nextLeft + 'px';
widget.style.top = nextTop + 'px';
syncHandle();
return { left: nextLeft, top: nextTop };
}
function savePosition(pos) {
try {
window.localStorage.setItem(storageKey, JSON.stringify(pos));
} catch (e) {
}
}
function loadPosition() {
try {
var raw = window.localStorage.getItem(storageKey);
if (!raw) return null;
var obj = JSON.parse(raw);
if (!obj || typeof obj.left !== 'number' || typeof obj.top !== 'number') return null;
return obj;
} catch (e) {
return null;
}
}
(function initPosition() {
var saved = loadPosition();
if (saved) {
setPosition(saved.left, saved.top);
return;
}
var r = widget.getBoundingClientRect();
var initial = setPosition(window.innerWidth - r.width, window.innerHeight - r.height);
savePosition(initial);
})();
var handle = ensureHandle();
var dragging = false;
var moved = false;
var startPoint = { x: 0, y: 0 };
var startLeft = 0;
var startTop = 0;
var threshold = 3;
function onDown(e) {
if (e && typeof e.button === 'number' && e.button !== 0) return;
dragging = true;
moved = false;
var p = getPoint(e);
startPoint = p;
var rect = widget.getBoundingClientRect();
startLeft = rect.left;
startTop = rect.top;
setPosition(startLeft, startTop);
if (e && e.preventDefault) e.preventDefault();
}
function onMove(e) {
if (!dragging) return;
var p = getPoint(e);
var dx = p.x - startPoint.x;
var dy = p.y - startPoint.y;
if (!moved) {
if (Math.abs(dx) + Math.abs(dy) < threshold) return;
moved = true;
}
var next = setPosition(startLeft + dx, startTop + dy);
savePosition(next);
if (e && e.preventDefault) e.preventDefault();
}
function onUp() {
dragging = false;
moved = false;
}
var hasPointer = false;
try {
hasPointer = !!window.PointerEvent;
} catch (e) {
hasPointer = false;
}
if (hasPointer) {
handle.addEventListener('pointerdown', onDown);
window.addEventListener('pointermove', onMove);
window.addEventListener('pointerup', onUp);
window.addEventListener('pointercancel', onUp);
} else {
handle.addEventListener('mousedown', onDown);
window.addEventListener('mousemove', onMove);
window.addEventListener('mouseup', onUp);
handle.addEventListener('touchstart', onDown, { passive: false });
window.addEventListener('touchmove', onMove, { passive: false });
window.addEventListener('touchend', onUp);
window.addEventListener('touchcancel', onUp);
}
window.addEventListener(
'resize',
function () {
var rect = widget.getBoundingClientRect();
var next = setPosition(rect.left, rect.top);
savePosition(next);
},
{ passive: true }
);
window.setTimeout(syncHandle, 800);
window.setTimeout(syncHandle, 2000);
}
function hideRatingWidgetWhileReviewsAreVisible() {
var reviews = document.querySelector('#reviews-embed[data-hide-rating-widget-when-visible]');
var widget = document.getElementById('rating-widget');
if (!reviews || !widget || !('IntersectionObserver' in window)) return;
var initialDisplay = widget.style.display;
var observer = new IntersectionObserver(function (entries) {
var isVisible = !!(entries.length && entries[0].isIntersecting);
widget.style.display = isVisible ? 'none' : initialDisplay;
var handle = document.getElementById('rating-widget-handle');
if (!handle) return;
handle.style.display = isVisible ? 'none' : '';
if (!isVisible) {
var rect = widget.getBoundingClientRect();
handle.style.left = rect.left + 'px';
handle.style.top = rect.top + 'px';
handle.style.width = rect.width + 'px';
}
});
observer.observe(reviews);
}
function initRevealOnScroll() {
var nodes = document.querySelectorAll('.reveal');
if (!nodes || !nodes.length) return;
var hasIntersectionObserver = false;
try {
hasIntersectionObserver = typeof window.IntersectionObserver !== 'undefined';
} catch (e) {
hasIntersectionObserver = false;
}
if (!hasIntersectionObserver) {
for (var i = 0; i < nodes.length; i++) {
nodes[i].classList.add('in-view');
}
return;
}
var revealObserver = new IntersectionObserver(
function (entries) {
for (var j = 0; j < entries.length; j++) {
var entry = entries[j];
if (entry && entry.isIntersecting && entry.target) {
entry.target.classList.add('in-view');
revealObserver.unobserve(entry.target);
}
}
},
{ rootMargin: '160px 0px', threshold: 0.06 }
);
for (var k = 0; k < nodes.length; k++) {
var node = nodes[k];
if (!node) continue;
if (node.classList.contains('in-view')) continue;
if (!node.style.transitionDelay) {
node.style.transitionDelay = Math.min(k * 40, 320) + 'ms';
}
revealObserver.observe(node);
}
window.setTimeout(function () {
for (var i = 0; i < nodes.length; i++) {
var n = nodes[i];
if (!n) continue;
if (n.classList.contains('in-view')) continue;
n.classList.add('in-view');
}
}, 3500);
}
function updateIslandContours() {
var islands = document.querySelectorAll('.island:not([style*="background"])');
if (!islands || !islands.length) return;
var isDesktop = false;
try {
isDesktop = !!(window.matchMedia && window.matchMedia('(min-width: 980px)').matches);
} catch (e) {
isDesktop = (window.innerWidth || 0) >= 980;
}
function clamp(value, min, max) {
if (value < min) return min;
if (value > max) return max;
return value;
}
var contourPadding = 26;
var contourSvgSeq = 0;
function ensureContourSvg(island) {
var child = island ? island.firstElementChild : null;
while (child) {
if (child.classList && child.classList.contains('island-contour-svg')) {
return child;
}
child = child.nextElementSibling;
}
var svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
var gradientId = 'amaxContourTop-' + String(contourSvgSeq++);
svg.setAttribute('class', 'island-contour-svg');
svg.setAttribute('aria-hidden', 'true');
svg.setAttribute('preserveAspectRatio', 'none');
svg.innerHTML = '' +
'<defs>' +
'<linearGradient id="' + gradientId + '" x1="0%" y1="0%" x2="100%" y2="0%">' +
'<stop offset="0%" stop-color="#ff6b35" stop-opacity="0" />' +
'<stop offset="25%" stop-color="#ff6b35" stop-opacity="0.9" />' +
'<stop offset="75%" stop-color="#4f8cff" stop-opacity="0.85" />' +
'<stop offset="100%" stop-color="#4f8cff" stop-opacity="0" />' +
'</linearGradient>' +
'</defs>' +
'<path class="island-contour-fill"></path>' +
'<path class="island-contour-topline" stroke="url(#' + gradientId + ')"></path>';
island.insertBefore(svg, island.firstChild);
return svg;
}
function getContourBlocks(island) {
var blocks = [];
var child = island ? island.firstElementChild : null;
while (child) {
var tag = child.tagName ? String(child.tagName).toLowerCase() : '';
var skip = false;
if (child.classList) {
skip = child.classList.contains('shine') || child.classList.contains('island-contour-svg');
}
if (!skip && tag !== 'script' && tag !== 'style') {
var rect = child.getBoundingClientRect();
if (rect.width > 30 && rect.height > 20) {
blocks.push(rect);
}
}
child = child.nextElementSibling;
}
return blocks;
}
function buildBands(rects, width, height, padding) {
var ys = [];
for (var i = 0; i < rects.length; i++) {
ys.push(Math.max(0, Math.min(height, Math.round(rects[i].top - padding))));
ys.push(Math.max(0, Math.min(height, Math.round(rects[i].bottom + padding))));
}
ys.sort(function (a, b) { return a - b; });
var uniqueYs = [];
for (var j = 0; j < ys.length; j++) {
if (!uniqueYs.length || uniqueYs[uniqueYs.length - 1] !== ys[j]) {
uniqueYs.push(ys[j]);
}
}
var bands = [];
for (var k = 0; k < uniqueYs.length - 1; k++) {
var top = uniqueYs[k];
var bottom = uniqueYs[k + 1];
if (bottom - top < 2) continue;
var hasContent = false;
var left = width;
var right = 0;
for (var m = 0; m < rects.length; m++) {
var rect = rects[m];
if (rect.top < bottom - 1 && rect.bottom > top + 1) {
hasContent = true;
left = Math.min(left, Math.max(0, rect.left - padding));
right = Math.max(right, Math.min(width, rect.right + padding));
}
}
if (!hasContent) continue;
left = Math.max(12, Math.round(left));
right = Math.min(width - 12, Math.round(right));
if (bands.length) {
var last = bands[bands.length - 1];
if (last.left === left && last.right === right && last.bottom === top) {
last.bottom = bottom;
continue;
}
}
bands.push({ top: top, bottom: bottom, left: left, right: right });
}
return bands;
}
function dedupePoints(points) {
var clean = [];
for (var i = 0; i < points.length; i++) {
var p = points[i];
var last = clean.length ? clean[clean.length - 1] : null;
if (!last || last.x !== p.x || last.y !== p.y) {
clean.push(p);
}
}
return clean;
}
function buildPolygon(bands) {
if (!bands.length) return [];
var leftChain = [{ x: bands[0].left, y: bands[0].top }];
for (var i = 1; i < bands.length; i++) {
var prev = bands[i - 1];
var cur = bands[i];
if (prev.left !== cur.left) {
leftChain.push({ x: prev.left, y: cur.top });
leftChain.push({ x: cur.left, y: cur.top });
}
}
leftChain.push({ x: bands[bands.length - 1].left, y: bands[bands.length - 1].bottom });
var rightChain = [{ x: bands[bands.length - 1].right, y: bands[bands.length - 1].bottom }];
for (var j = bands.length - 1; j > 0; j--) {
var current = bands[j];
var before = bands[j - 1];
if (current.right !== before.right) {
rightChain.push({ x: current.right, y: before.bottom });
rightChain.push({ x: before.right, y: before.bottom });
}
}
rightChain.push({ x: bands[0].right, y: bands[0].top });
return dedupePoints(leftChain.concat(rightChain));
}
function buildRoundedPath(points, radius) {
if (!points || points.length < 3) return '';
var d = '';
var count = points.length;
for (var i = 0; i < count; i++) {
var prev = points[(i - 1 + count) % count];
var curr = points[i];
var next = points[(i + 1) % count];
var inDx = curr.x - prev.x;
var inDy = curr.y - prev.y;
var outDx = next.x - curr.x;
var outDy = next.y - curr.y;
var inLen = Math.sqrt(inDx * inDx + inDy * inDy) || 1;
var outLen = Math.sqrt(outDx * outDx + outDy * outDy) || 1;
var r = Math.min(radius, inLen / 2, outLen / 2);
var start = {
x: curr.x - (inDx / inLen) * r,
y: curr.y - (inDy / inLen) * r
};
var end = {
x: curr.x + (outDx / outLen) * r,
y: curr.y + (outDy / outLen) * r
};
if (i === 0) {
d += 'M ' + start.x + ' ' + start.y;
} else {
d += ' L ' + start.x + ' ' + start.y;
}
d += ' Q ' + curr.x + ' ' + curr.y + ' ' + end.x + ' ' + end.y;
}
d += ' Z';
return d;
}
for (var i = 0; i < islands.length; i++) {
var island = islands[i];
if (!island) continue;
var svg = ensureContourSvg(island);
island.classList.remove('island-contour', 'island-contour-alt');
if (svg) {
svg.style.display = 'none';
}
if (!isDesktop) continue;
var blocks = getContourBlocks(island);
if (!blocks || !blocks.length) continue;
var islandRect = island.getBoundingClientRect();
var relRects = [];
for (var n = 0; n < blocks.length; n++) {
relRects.push({
left: Math.round(blocks[n].left - islandRect.left),
top: Math.round(blocks[n].top - islandRect.top),
right: Math.round(blocks[n].right - islandRect.left),
bottom: Math.round(blocks[n].bottom - islandRect.top)
});
}
var bands = buildBands(relRects, Math.round(islandRect.width), Math.round(islandRect.height), contourPadding);
if (!bands.length) continue;
var points = buildPolygon(bands);
if (!points.length) continue;
var d = buildRoundedPath(points, 22);
if (!d) continue;
svg.setAttribute('viewBox', '0 0 ' + Math.round(islandRect.width) + ' ' + Math.round(islandRect.height));
svg.setAttribute('width', Math.round(islandRect.width));
svg.setAttribute('height', Math.round(islandRect.height));
var fillPath = svg.querySelector('.island-contour-fill');
var topLine = svg.querySelector('.island-contour-topline');
if (!fillPath || !topLine) continue;
fillPath.setAttribute('d', d);
topLine.setAttribute('d', 'M ' + bands[0].left + ' ' + bands[0].top + ' L ' + bands[0].right + ' ' + bands[0].top);
svg.style.display = 'block';
island.classList.add('island-contour');
if ((i + 1) % 2 === 0) {
island.classList.add('island-contour-alt');
}
}
}
var islandContourRaf = 0;
function scheduleIslandContourUpdate() {
if (islandContourRaf) {
try {
window.cancelAnimationFrame(islandContourRaf);
} catch (e) {
islandContourRaf = 0;
}
}
islandContourRaf = window.requestAnimationFrame(function () {
islandContourRaf = 0;
updateIslandContours();
});
}
var islandGeometryObserver = null;
function observeIslandGeometryChanges() {
var hasResizeObserver = false;
try {
hasResizeObserver = typeof window.ResizeObserver !== 'undefined';
} catch (e) {
hasResizeObserver = false;
}
if (!hasResizeObserver) return;
if (!islandGeometryObserver) {
islandGeometryObserver = new ResizeObserver(function () {
scheduleIslandContourUpdate();
});
}
islandGeometryObserver.observe(document.documentElement);
var islands = document.querySelectorAll('.island');
for (var i = 0; i < islands.length; i++) {
islandGeometryObserver.observe(islands[i]);
}
}
function watchIslandImagesForLateLoad() {
var images = document.querySelectorAll('.island img');
for (var i = 0; i < images.length; i++) {
var img = images[i];
if (!img || img.complete) continue;
img.addEventListener('load', scheduleIslandContourUpdate, { once: true });
img.addEventListener('error', scheduleIslandContourUpdate, { once: true });
}
}
function watchIslandGeometryUntilSettled() {
var islands = document.querySelectorAll('.island:not([style*="background"])');
if (!islands || !islands.length) return;
var deadline = Date.now() + 6000;
function widthsSnapshot() {
var widths = [];
for (var i = 0; i < islands.length; i++) {
widths.push(Math.round(islands[i].getBoundingClientRect().width));
}
return widths;
}
function sameWidths(a, b) {
if (!a || !b || a.length !== b.length) return false;
for (var i = 0; i < a.length; i++) {
if (a[i] !== b[i]) return false;
}
return true;
}
var lastWidths = widthsSnapshot();
var stableStreak = 0;
function tick() {
var currentWidths = widthsSnapshot();
if (sameWidths(currentWidths, lastWidths)) {
stableStreak++;
} else {
stableStreak = 0;
lastWidths = currentWidths;
scheduleIslandContourUpdate();
}
if (stableStreak >= 2 || Date.now() >= deadline) return;
window.setTimeout(tick, 300);
}
window.setTimeout(tick, 300);
}
function preloadCardGalleryImages() {
var galleries = document.querySelectorAll('.card-gallery');
if (!galleries || !galleries.length) return;
var hasIntersectionObserver = false;
try {
hasIntersectionObserver = typeof window.IntersectionObserver !== 'undefined';
} catch (e) {
hasIntersectionObserver = false;
}
if (!hasIntersectionObserver) return;
var marginPx = 800;
try {
var vh = window.innerHeight || 0;
if (vh) marginPx = Math.max(800, Math.round(vh * 2));
} catch (e) {
marginPx = 800;
}
var obs = new IntersectionObserver(
function (entries) {
for (var i = 0; i < entries.length; i++) {
var entry = entries[i];
if (!entry || !entry.isIntersecting || !entry.target) continue;
var gallery = entry.target;
obs.unobserve(gallery);
var imgs = gallery.querySelectorAll('img');
if (!imgs || !imgs.length) continue;
for (var k = 0; k < imgs.length; k++) {
var img = imgs[k];
if (!img) continue;
try {
img.loading = 'eager';
} catch (e) {
}
img.setAttribute('loading', 'eager');
if (!img.getAttribute('decoding')) {
img.setAttribute('decoding', 'async');
}
var src = '';
try {
src = img.currentSrc || img.getAttribute('src') || '';
} catch (e) {
src = img.getAttribute('src') || '';
}
if (src) {
try {
var pre = new Image();
pre.src = src;
} catch (e) {
}
}
}
}
},
{ rootMargin: marginPx + 'px 0px', threshold: 0.01 }
);
for (var g = 0; g < galleries.length; g++) {
if (galleries[g]) obs.observe(galleries[g]);
}
}
function initCardGalleries() {
var galleries = document.querySelectorAll('.card-gallery');
if (!galleries || !galleries.length) return;
var prefersReducedMotion = false;
try {
prefersReducedMotion = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
} catch (e) {
prefersReducedMotion = false;
}
for (var g = 0; g < galleries.length; g++) {
var gallery = galleries[g];
if (!gallery) continue;
if (gallery.getAttribute('data-gallery-bound') === '1') continue;
gallery.setAttribute('data-gallery-bound', '1');
var images = gallery.querySelectorAll('img');
if (!images || !images.length) continue;
for (var k = 0; k < images.length; k++) {
if (images[k] && !images[k].getAttribute('decoding')) {
images[k].setAttribute('decoding', 'async');
}
images[k].classList.remove('active');
images[k].classList.remove('fading-out');
}
images[0].classList.add('active');
if (prefersReducedMotion || images.length < 2) continue;
(function (root, imgs) {
root.__amaxGalleryIdx = 0;
root.__amaxGalleryTimer = null;
function step() {
if (!root || !imgs || !imgs.length) return;
if (!document.body || !document.body.contains(root)) {
if (root.__amaxGalleryTimer) {
window.clearInterval(root.__amaxGalleryTimer);
root.__amaxGalleryTimer = null;
}
return;
}
var idx = root.__amaxGalleryIdx || 0;
var current = imgs[idx];
var nextIdx = (idx + 1) % imgs.length;
var next = imgs[nextIdx];
if (current) {
current.classList.remove('active');
current.classList.add('fading-out');
window.setTimeout(function () {
current.classList.remove('fading-out');
}, 1700);
}
if (next) {
next.classList.remove('fading-out');
next.classList.add('active');
}
root.__amaxGalleryIdx = nextIdx;
}
function start() {
if (root.__amaxGalleryTimer) return;
root.__amaxGalleryTimer = window.setInterval(step, 4600);
}
function stop() {
if (!root.__amaxGalleryTimer) return;
window.clearInterval(root.__amaxGalleryTimer);
root.__amaxGalleryTimer = null;
}
var hasIntersectionObserver = false;
try {
hasIntersectionObserver = typeof window.IntersectionObserver !== 'undefined';
} catch (e) {
hasIntersectionObserver = false;
}
if (!hasIntersectionObserver) {
start();
return;
}
var rotObs = new IntersectionObserver(
function (entries) {
for (var i = 0; i < entries.length; i++) {
var entry = entries[i];
if (!entry || !entry.target) continue;
if (entry.isIntersecting) start();
else stop();
}
},
{ rootMargin: '200px 0px', threshold: 0.06 }
);
rotObs.observe(root);
})(gallery, images);
}
}
function bindCarousels() {
var carousels = document.querySelectorAll('[data-carousel]');
if (!carousels || !carousels.length) return;
var prefersReducedMotion = false;
try {
prefersReducedMotion = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
} catch (e) {
prefersReducedMotion = false;
}
function clamp(n, min, max) {
if (n < min) return min;
if (n > max) return max;
return n;
}
function initCarousel(root) {
if (!root) return;
if (root.getAttribute('data-carousel-bound') === '1') return;
root.setAttribute('data-carousel-bound', '1');
var track = root.querySelector('[data-carousel-track]');
if (!track) return;
var slides = track.querySelectorAll('.carousel-slide');
if (!slides || !slides.length) return;
var prevBtn = root.querySelector('[data-carousel-prev]');
var nextBtn = root.querySelector('[data-carousel-next]');
if (prevBtn) prevBtn.setAttribute('aria-label', 'Prev image');
var dotsWrap = root.querySelector('[data-carousel-dots]');
var total = slides.length;
var index = 0;
var timer = null;
function setIndex(next) {
index = clamp(next, 0, total - 1);
track.style.transform = 'translateX(' + String(index * -100) + '%)';
for (var j = 0; j < total; j++) slides[j].inert = j !== index;
if (dotsWrap) {
var dots = dotsWrap.querySelectorAll('button.carousel-dot');
for (var i = 0; i < dots.length; i++) {
dots[i].setAttribute('aria-current', i === index ? 'true' : 'false');
}
}
}
function buildDots() {
if (!dotsWrap) return;
if (dotsWrap.hasAttribute('aria-label')) dotsWrap.setAttribute('role', 'group');
if (dotsWrap.getAttribute('data-carousel-dots-built') === '1') return;
dotsWrap.setAttribute('data-carousel-dots-built', '1');
for (var i = 0; i < total; i++) {
var b = document.createElement('button');
b.type = 'button';
b.className = 'carousel-dot';
b.setAttribute('aria-label', 'Go to image ' + String(i + 1));
b.setAttribute('aria-current', i === 0 ? 'true' : 'false');
(function (n) {
b.addEventListener('click', function () {
stop();
setIndex(n);
start();
});
})(i);
dotsWrap.appendChild(b);
}
}
function next() {
setIndex((index + 1) % total);
}
function prev() {
setIndex((index - 1 + total) % total);
}
function stop() {
if (!timer) return;
window.clearInterval(timer);
timer = null;
}
var paused = prefersReducedMotion;
var visible = !('IntersectionObserver' in window);
function start(explicit) {
if (!visible || paused || (explicit !== true && root.matches(':focus-within, :hover'))) return;
if (timer) return;
timer = window.setInterval(next, 5200);
}
if (nextBtn && total > 1 && !prefersReducedMotion) {
var rotation = document.createElement('button');
rotation.type = 'button';
rotation.className = 'carousel-btn';
rotation.textContent = 'Pause';
rotation.setAttribute('aria-label', 'Pause slideshow');
rotation.addEventListener('click', function () {
paused = !paused;
rotation.textContent = paused ? 'Play' : 'Pause';
rotation.setAttribute('aria-label', rotation.textContent + ' slideshow');
if (paused) stop(); else start(true);
});
nextBtn.insertAdjacentElement('afterend', rotation);
}
if (prevBtn) {
prevBtn.addEventListener('click', function () {
stop();
prev();
start();
});
}
if (nextBtn) {
nextBtn.addEventListener('click', function () {
stop();
next();
start();
});
}
root.addEventListener('mouseenter', stop);
root.addEventListener('mouseleave', start);
root.addEventListener('focusin', stop);
root.addEventListener('focusout', function () { window.setTimeout(start, 0); });
root.addEventListener('keydown', function (event) {
if (!event.target.matches('.carousel-dot') || !dotsWrap) return;
if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
event.preventDefault();
var buttons = dotsWrap.querySelectorAll('.carousel-dot');
var focused = Array.prototype.indexOf.call(buttons, event.target);
setIndex((focused + (event.key === 'ArrowLeft' ? -1 : 1) + total) % total);
buttons[index].focus({ preventScroll: true });
});
buildDots();
setIndex(0);
// Autoplay only once visible; otherwise every slide image downloads on load.
if ('IntersectionObserver' in window) {
var visibilityObserver = new IntersectionObserver(function (entries) {
for (var e = 0; e < entries.length; e++) {
visible = entries[e].isIntersecting;
if (visible) start(); else stop();
}
}, { rootMargin: '100px' });
visibilityObserver.observe(root);
} else {
start();
}
}
for (var i = 0; i < carousels.length; i++) {
initCarousel(carousels[i]);
}
}
function initSite() {
ensureMobileHeaderActions();
initWeatherCardAssets();
initMobileFooterAccordions();
bindMobileMenu();
bindDraggableRatingWidget();
hideRatingWidgetWhileReviewsAreVisible();
preloadCardGalleryImages();
initCardGalleries();
bindCarousels();
initRevealOnScroll();
updateIslandContours();
observeIslandGeometryChanges();
watchIslandImagesForLateLoad();
watchIslandGeometryUntilSettled();
window.setTimeout(scheduleIslandContourUpdate, 60);
window.setTimeout(scheduleIslandContourUpdate, 260);
window.setTimeout(scheduleIslandContourUpdate, 900);
window.setTimeout(scheduleIslandContourUpdate, 2500);
try {
if (document.fonts && document.fonts.ready && typeof document.fonts.ready.then === 'function') {
document.fonts.ready.then(scheduleIslandContourUpdate);
}
} catch (e) {
}
window.addEventListener('resize', scheduleIslandContourUpdate, { passive: true });
window.addEventListener('load', scheduleIslandContourUpdate, { once: true });
}
if (document.readyState === 'loading') {
document.addEventListener('DOMContentLoaded', initSite);
} else {
initSite();
}
})();