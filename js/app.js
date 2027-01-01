const REGION_ORDER = [
  "great-southern",
  "fremantle",
  "perth",
  "murray",
  "south-west",
  "geraldton",
  "pilbara",
  "kimberley",
  "goldfields",
  "collie",
  "wheatbelt"
];

const COLOURS = {
  "great-southern": "#7d8f6a",
  fremantle: "#a8512f",
  perth: "#c47b4a",
  murray: "#5f7f80",
  "south-west": "#3f6b4e",
  geraldton: "#c4a15a",
  pilbara: "#b85c38",
  kimberley: "#c9893a",
  goldfields: "#8c3d2f",
  collie: "#4a5d78",
  wheatbelt: "#d4b483"
};

const ENDING = {
  quote: "Those who cannot remember the past are condemned to repeat it.",
  cite: "The Life of Reason: Reason in Common Sense, 1905.",
  image: {
    src: "images/santayana-1909.jpg",
    alt: "Painted portrait of George Santayana, seated, in a dark coat",
    caption: "Denman Waldo Ross, George Santayana, 1909.",
    credit: "Harvard Art Museums. Public domain.",
    sourceUrl: "https://commons.wikimedia.org/wiki/File:Denman_Waldo_Ross_-_George_Santayana_(1863-1952)_-_H361_-_Harvard_Art_Museums.jpg",
    licence: "Public domain"
  }
};

let mapData = null;
let regions = {};
let toursData = null;
let lineState = { shown: 0, total: 0 };

// On the full state map the south-west numbers sit on top of each other.
// These are percentage-point nudges so each number can be tapped.
const FULL_NUDGE = {
  perth: { dx: 1.2, dy: -2.8 },
  fremantle: { dx: -1.8, dy: 2.2 },
  murray: { dx: 2.6, dy: 0.2 },
  collie: { dx: 3.2, dy: 1.4 },
  "south-west": { dx: -0.6, dy: 2.4 }
};

// Same idea on the zoomed south map, where Perth and Fremantle are close together.
const SOUTH_NUDGE = {
  perth: { dx: 1.4, dy: -3.2 },
  fremantle: { dx: -5.5, dy: -1.2 }
};

function numLabel(region) {
  return region.numberLabel || String(region.number);
}

const app = document.getElementById("app");

function esc(value) {
  return String(value ?? "").replace(/[&<>"']/g, (ch) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  }[ch]));
}

async function boot() {
  try {
    const [map, ...loaded] = await Promise.all([
      fetch("data/map.json?v=100").then((r) => r.json()),
      ...REGION_ORDER.map((id) => fetch(`data/${id}.json?v=100`).then((r) => r.json())),
      fetch("data/tours.json?v=100").then((r) => (r.ok ? r.json() : null)).catch(() => null)
    ]);
    toursData = loaded.pop() || null;
    mapData = map;
    loaded.forEach((region) => {
      regions[region.id] = region;
    });
    // Remember where the reader was on each screen, so Back returns to the same spot.
    if ("scrollRestoration" in history) history.scrollRestoration = "manual";
    let navId = (history.state && history.state.navId) || 0;
    let navCounter = navId;
    const navScrolls = {};
    history.replaceState({ ...(history.state || {}), navId, backToContents: 0 }, "");
    window.addEventListener("scroll", () => { navScrolls[navId] = window.scrollY; }, { passive: true });
    window.addEventListener("hashchange", () => {
      navScrolls[navId] = window.scrollY;
      const before = (history.state && history.state.backToContents) || 0;
      const forward = navForward;
      navForward = false;
      render();
      const st = history.state || {};
      if (typeof st.navId === "number") {
        // Back or Forward button: this screen was visited before.
        navId = st.navId;
        if (typeof navScrolls[navId] === "number") restoreScroll(navScrolls[navId]);
        else window.scrollTo(0, 0);
        return;
      }
      // A new screen.
      navCounter += 1;
      navId = navCounter;
      const steps = isContentsView() ? 0 : (forward ? before + 1 : 0);
      history.replaceState({ ...st, navId, backToContents: steps }, "");
      window.scrollTo(0, 0);
    });
    document.addEventListener("click", (event) => {
      const link = event.target.closest && event.target.closest('a[href^="#/"]');
      if (link && link.getAttribute("href") !== location.hash) navForward = true;
    }, true);
    // "Contents" goes back to the contents screen the reader came from, at the same spot.
    // If the reader arrived by a direct link, it opens the contents instead.
    document.addEventListener("click", (event) => {
      const btn = event.target.closest && event.target.closest("[data-contents]");
      if (!btn) return;
      const steps = (history.state && history.state.backToContents) || 0;
      if (steps > 0) {
        event.preventDefault();
        history.go(-steps);
      }
    });
    document.addEventListener("keydown", (event) => {
      if (document.getElementById("lightbox")) return;
      if (event.key === "Escape" && location.hash.includes("/")) {
        const parts = location.hash.split("/");
        if (parts.length > 3 && parts[3] !== "gallery") {
          location.hash = `#/region/${parts[2]}`;
        }
      }
    });
    render();
  } catch (error) {
    app.innerHTML = `<div class="shell"><h1>The companion did not load</h1><p>Open this folder with a local web server, then reload. A direct file link cannot fetch the region files.</p></div>`;
  }
}

let navForward = false;
function restoreScroll(y) {
  window.scrollTo(0, y);
  // Pictures load late, so try again shortly after.
  let tries = 0;
  const again = () => {
    if (Math.abs(window.scrollY - y) > 2 && tries < 10) { window.scrollTo(0, y); tries += 1; setTimeout(again, 120); }
  };
  setTimeout(again, 120);
}

function isContentsView() {
  const h = location.hash;
  return h === "#/" || h === "#/south" || h === "#/metro";
}

// Sticky bar at the top of every screen except the cover and the contents.
function addTopBar() {
  const old = document.querySelector(".top-bar");
  if (old) old.remove();
  document.body.classList.remove("has-top-bar");
  const h = location.hash;
  if (!h || h === "#" || h === "#/cover" || isContentsView()) return;
  if (app.textContent === "Loading the map.") return;
  const bar = document.createElement("nav");
  bar.className = "top-bar";
  bar.setAttribute("aria-label", "Contents");
  bar.innerHTML = '<a class="top-bar-contents" href="#/" data-contents><span aria-hidden="true">\u2039</span> Contents</a><span class="top-bar-title">Historical Hindsights</span>';
  document.body.insertBefore(bar, document.body.firstChild.nextSibling);
  document.body.classList.add("has-top-bar");
  // Older "Contents" links on the page go back the same way as the bar.
  app.querySelectorAll('a[href="#/"]').forEach((a) => a.setAttribute("data-contents", ""));
}

const renderPage = render;
render = function () {
  renderPage();
  addTopBar();
};

function render() {
  const parts = (location.hash || "#/").replace(/^#/, "").split("/").filter(Boolean);
  const [head, a, b] = parts;
  if (!location.hash || head === "cover") return renderCover();
  if (!head || head === "south" || head === "metro") return renderHome();
  if (head === "region" && a && b === "gallery") return renderGallery(a);
  if (head === "region" && a && b && parts[3] === "books") return renderBooks(a, b);
  if (head === "region" && a && b) return renderStory(a, b);
  if (head === "region" && a) return renderRegion(a);
  if (head === "whole") return renderWhole(a === "books");
  if (head === "ending") return renderEnding();
  if (head === "credits") return renderCredits();
  if (head === "classroom") return renderClassroom();
  if (head === "teaching") return renderTeaching();
  if (head === "didyouknow") return renderFunFacts();
  if (head === "zoommap") return renderZoomMap();
  if (head === "tours" && a) return renderTour(a);
  if (head === "tours") return renderTours();
  renderHome();
}

function renderHome() {
  const view = location.hash === "#/metro" ? "metro" : location.hash === "#/south" ? "south" : "all";
  const zoomed = view !== "all";
  document.title = "Historical Hindsights: 2029 Bicentenary Edition";
  const list = REGION_ORDER.map((id) => {
    const region = regions[id];
    const ready = region.status === "ready";
    const pic = regionPhoto(id);
    return `<li><a class="${ready ? "ready" : ""}${pic ? " has-photo" : ""}" href="#/region/${esc(id)}${ready ? "/gallery" : ""}">
      ${pic ? `<img class="region-thumb" src="${esc(pic.src)}" alt="" style="object-position:${esc(pic.pos || "50% 50%")}">` : ""}
      <span class="num">${esc(numLabel(region))}</span>
      <span class="region-copy"><strong>${esc(region.name)}</strong><small>${ready ? `${regionCount(region).total} Arty Facts` : "Coming soon"}</small></span>
    </a></li>`;
  }).join("");
  const mapCard = `<li><a class="ready has-photo map-card" href="#/zoommap">
      <img class="region-thumb" src="images/zoom-map-card.jpg?v=100" alt="">
      <span class="region-copy"><strong>Map</strong><small>Zoom in to towns and roads</small></span>
    </a></li>`;
  const toursCard = toursData ? `<li><a class="ready tours-card" href="#/tours">
      <span class="num tours-num" aria-hidden="true">${TOURS_ICON}</span>
      <span class="region-copy"><strong>Public art tours</strong><small>${toursData.tours.length} walks and drives to public artworks</small></span>
    </a></li>` : "";

  app.innerHTML = `<div class="shell">
    <header class="home-hero hero-photo">
      <img class="hero-photo-img" src="${BELL_TOWER.src}" alt="${esc(BELL_TOWER.alt)}" fetchpriority="high">
      <div class="hero-photo-shade" aria-hidden="true"></div>
      <div class="hero-photo-body">
      <div class="hero-top">
        <div class="hero-text">
          <p class="eyebrow">Western Australia</p>
          <p class="edition-badge"><span>2029 Bicentenary Edition</span></p>
        </div>
        ${clockBadgeHTML()}
      </div>
      <h1>Historical Hindsights</h1>
      <p class="years-line"><span>1829</span><span class="yy-track" aria-hidden="true"></span><span>2029</span></p>
      </div>
      <p class="hero-photo-credit">${esc(BELL_TOWER.shortCredit)}</p>
      <p class="deck">Settlement from Deep Time to Quick Time. A companion to the public art and memorials, region by region.</p>
      <p class="deck arty-facts-line">Arty Facts are the statues, murals, museums and buildings that hold each story.</p>
      <p class="classroom-cta"><a class="primary classroom-button" href="#/classroom">How to use me in the classroom</a> <a class="primary classroom-button" href="#/teaching">Ways of teaching</a> <a class="primary classroom-button funfacts-button" href="#/didyouknow">${FUNFACTS_ICON}<span>Did You Know?</span></a></p>
    </header>
    <div class="map-block">
      <div class="map-tools">
        <button type="button" data-view="all" aria-pressed="${view === "all"}">All of WA</button>
        <button type="button" data-view="south" aria-pressed="${view === "south"}">The south</button>
        <button type="button" data-view="metro" aria-pressed="${view === "metro"}">Perth and Fremantle</button>
      </div>
      <div class="map-frame" id="mapFrame"></div>
      <div class="region-panel" id="regionPanel" aria-live="polite"></div>
      ${searchBoxHTML()}
      <p class="map-note">Numbers follow the order of settlement. Region areas are approximate.</p>
    </div>
    <ol class="region-list">${mapCard}${toursCard}${list}</ol>
    <p class="fine"><a href="#/whole/books">Has books to read with kids</a> · <a href="#/teaching">Ways of teaching</a> · <a href="#/didyouknow">Did You Know?</a> · <a href="#/cover">Cover</a> · <a href="#/credits">Image credits</a></p>
    <section class="about-app" aria-labelledby="about-app-h">
      <h2 id="about-app-h">About this app</h2>
      <p>The author, a former teacher and WA Digital Technologies Project Officer, grew Historical Hindsights from fifty years of school camps, school excursions and work trips, from the Kimberley in the north to the Great Southern, and from attending half a century of Western Australian ANZAC services, including local services at the Coolup Hall.</p>
    </section>
  </div>
  <div class="dock">
    <a class="primary" href="#/whole">Whole State timeline</a>
    <a class="ghost" href="#/ending">Ending</a>
  </div>`;

  drawMap(view);
  bindMapPick();
  showRegionPanel();
  bindSearch();
  document.querySelectorAll(".map-tools button[data-view]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const v = btn.dataset.view;
      location.hash = v === "all" ? "#/" : "#/" + v;
    });
  });
}

// The zoomable street map, on its own screen (opened from the Map card on the contents page).
function renderZoomMap() {
  document.title = "Map — Historical Hindsights";
  app.innerHTML = `<div class="shell zoom-map-page">
    <header class="page-head">
      <p class="eyebrow">Western Australia</p>
      <h1>Map</h1>
    </header>
    <section class="real-map" aria-label="Map">
      <div class="real-map-frame" id="realMap" role="region" aria-label="Zoomable street map of Western Australia" tabindex="0"></div>
      <div class="real-map-tools"><button type="button" id="realMapReset">Show all of WA</button></div>
      <p class="map-note">Pinch or use the plus and minus buttons to zoom, and drag to move. On a computer, click the map first, then use the scroll wheel to zoom.</p>
    </section>
    <p class="zoom-map-back"><a class="primary" href="#/">Back to contents</a></p>
  </div>`;
  drawRealMap();
}

// A real, zoomable street map of Western Australia (Leaflet and OpenStreetMap tiles).
const WA_BOUNDS = [[-35.2, 112.9], [-13.6, 129.0]];
function drawRealMap() {
  const el = document.getElementById("realMap");
  if (!el) return;
  if (typeof L === "undefined") {
    el.innerHTML = '<p class="real-map-fallback">The zoomable map needs an internet connection.</p>';
    return;
  }
  const map = L.map(el, {
    zoomSnap: 0.25,
    maxBounds: [[-42, 104], [-6, 138]],
    maxBoundsViscosity: 0.8,
    scrollWheelZoom: false,
    worldCopyJump: false
  });
  L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
    maxZoom: 18,
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> contributors'
  }).addTo(map);
  L.control.scale({ imperial: false }).addTo(map);
  const fit = () => {
    map.invalidateSize();
    map.fitBounds(WA_BOUNDS, { padding: [8, 8] });
  };
  fit();
  map.setMinZoom(Math.max(map.getBoundsZoom(WA_BOUNDS) - 1, 3));
  // The scroll wheel only zooms the map after you click it, so the page still scrolls.
  map.on("focus click", () => map.scrollWheelZoom.enable());
  map.on("blur", () => map.scrollWheelZoom.disable());
  const reset = document.getElementById("realMapReset");
  if (reset) reset.addEventListener("click", fit);
  window.addEventListener("resize", () => { if (document.body.contains(el)) map.invalidateSize(); });
}

function drawMap(view) {
  const zoomed = view !== "all";
  const frame = document.getElementById("mapFrame");
  const box = view === "metro" ? mapData.metroViewBox : zoomed ? mapData.southViewBox : mapData.viewBox;
  const [x, y, w, h] = box;
  const paths = mapData.regions.map((region) => {
    const ready = regions[region.id] && regions[region.id].status === "ready";
    const name = regions[region.id] ? regions[region.id].name : region.id;
    const delay = `${(region.number - 1) * 0.08}s`;
    return `<a href="#/region/${esc(region.id)}/gallery" data-pick="${esc(region.id)}" aria-label="${esc(numLabel(regions[region.id] || region))}. ${esc(name)}">
      <path class="map-region${ready ? " ready" : ""}" data-region="${esc(region.id)}" d="${region.d}" fill="${COLOURS[region.id] || "#c4b39a"}" fill-opacity="${ready ? "0.95" : "0.55"}" stroke="#07122a" stroke-width="${view === "metro" ? "0.014" : ready ? "0.055" : "0.03"}" style="animation-delay:${delay}"></path>
    </a>`;
  }).join("");
  const badges = mapData.regions.map((region) => {
    const ready = regions[region.id] && regions[region.id].status === "ready";
    const name = regions[region.id] ? regions[region.id].name : region.id;
    const nudge = view === "metro" ? null : zoomed ? SOUTH_NUDGE[region.id] : FULL_NUDGE[region.id];
    const left = ((region.label.x - x) / w) * 100 + (nudge ? nudge.dx : 0);
    const top = ((region.label.y - y) / h) * 100 + (nudge ? nudge.dy : 0);
    if (left < -2 || left > 102 || top < -2 || top > 102) return "";
    const delay = `${(region.number - 1) * 0.08}s`;
    return `<a class="badge${ready ? " ready" : ""}" data-region="${esc(region.id)}" style="left:${left}%;top:${top}%;animation-delay:${delay}" href="#/region/${esc(region.id)}/gallery" data-pick="${esc(region.id)}" aria-label="${esc(numLabel(regions[region.id] || region))}. ${esc(name)}">${esc(numLabel(regions[region.id] || region))}</a>`;
  }).join("");
  frame.innerHTML = `<svg viewBox="${x} ${y} ${w} ${h}" role="img" aria-label="Map of Western Australia divided into eleven regions">
    <rect x="${x}" y="${y}" width="${w}" height="${h}" fill="#0a1a36"></rect>
    ${paths}
  </svg>${badges}`;
  placeBadges(frame, view);
  if (!placeBadges.bound) {
    placeBadges.bound = true;
    window.addEventListener("resize", () => {
      const f = document.getElementById("mapFrame");
      if (f && f.dataset.view) placeBadges(f, f.dataset.view);
    });
  }
}

// Put each number exactly over its region, whatever shape the map frame is.
function placeBadges(frame, view) {
  frame.dataset.view = view;
  const svg = frame.querySelector("svg");
  if (!svg || !svg.getScreenCTM) return;
  const ctm = svg.getScreenCTM();
  const fr = frame.getBoundingClientRect();
  if (!ctm || !fr.width) return;
  const zoomed = view !== "all";
  mapData.regions.forEach((region) => {
    const badge = frame.querySelector(`.badge[data-region="${region.id}"]`);
    if (!badge) return;
    const pt = svg.createSVGPoint();
    pt.x = region.label.x;
    pt.y = region.label.y;
    const px = pt.matrixTransform(ctm);
    const nudge = view === "metro" ? null : zoomed ? SOUTH_NUDGE[region.id] : FULL_NUDGE[region.id];
    const left = ((px.x - fr.left) / fr.width) * 100 + (nudge ? nudge.dx : 0);
    const top = ((px.y - fr.top) / fr.height) * 100 + (nudge ? nudge.dy : 0);
    const out = left < -2 || left > 102 || top < -2 || top > 102;
    badge.style.display = out ? "none" : "";
    badge.style.left = left + "%";
    badge.style.top = top + "%";
  });
}

function mapsButton(point) {
  if (!point || point.noMap || point.culturalNote || !point.mapsQuery) return "";
  const q = encodeURIComponent(point.mapsQuery);
  const url = "https://www.google.com/maps/search/?api=1&query=" + q;
  return `<div class="place-map" data-map-query="${esc(point.mapsQuery)}" data-map-title="${esc(point.title)}">
    <div class="place-map-row">
      <button type="button" class="place-map-toggle" aria-expanded="false">Show on map</button>
      <a class="place-map-link" href="${esc(url)}" target="_blank" rel="noopener">See photos on Google Maps</a>
    </div>
    <div class="place-map-frame" hidden></div>
  </div>`;
}

document.addEventListener("click", (event) => {
  const toggle = event.target.closest && event.target.closest(".place-map-toggle");
  if (!toggle) return;
  const block = toggle.closest(".place-map");
  const frame = block.querySelector(".place-map-frame");
  const open = toggle.getAttribute("aria-expanded") === "true";
  if (open) {
    frame.hidden = true;
    toggle.setAttribute("aria-expanded", "false");
    toggle.textContent = "Show on map";
    return;
  }
  if (!frame.firstChild) {
    const iframe = document.createElement("iframe");
    iframe.src = "https://maps.google.com/maps?q=" + encodeURIComponent(block.dataset.mapQuery) + "&z=16&output=embed";
    iframe.loading = "lazy";
    iframe.referrerPolicy = "no-referrer-when-downgrade";
    iframe.title = "Map: " + block.dataset.mapTitle;
    iframe.setAttribute("allowfullscreen", "");
    frame.appendChild(iframe);
  }
  frame.hidden = false;
  toggle.setAttribute("aria-expanded", "true");
  toggle.textContent = "Hide map";
});

function renderRegion(id) {
  const region = regions[id];
  if (!region) return renderHome();
  document.title = `${region.name} — Historical Hindsights`;
  if (region.status !== "ready") {
    app.innerHTML = `<div class="shell">
      <a class="back" href="#/">Contents</a>
      <h1>Coming soon</h1>
      <p>${esc(region.name)} is not in the app yet.</p>
      <p><a href="#/">Back to contents</a></p>
    </div>`;
    return;
  }
  const sections = region.sections.map((section) => {
    const points = section.points.map((point) => timelineButton(region, point)).join("");
    const body = points || `<p class="fine">Nothing in this section yet.</p>`;
    return `<section class="section-block"><h2>${esc(section.title)}</h2><ol class="timeline">${body}</ol></section>`;
  }).join("");
  app.innerHTML = `<div class="shell">
    <a class="back" href="#/">Contents</a>
    <header class="page-head">
      <p class="eyebrow">${esc(numLabel(region))}. ${esc(region.shortName)}</p>
      <h1>${esc(region.name)}</h1>
      <p class="deck">${esc(region.blurb || "")}</p>
    </header>
    <a class="primary region-go" href="#/region/${esc(id)}/gallery">See the ${esc(region.shortName)} pictures</a>
    <p class="eyebrow list-label">Arty Facts</p>
    ${sections}
    <p><a href="#/ending">Ending</a></p>
  </div>
  <div class="dock"><a class="primary" href="#/whole">Whole State timeline</a></div>`;
}

function timelineButton(region, point) {
  const thumb = point.image
    ? `<span class="thumb"><img src="${esc(point.image.src)}" alt="" loading="lazy"></span>`
    : `<span class="thumb thumb-empty" aria-hidden="true"><span>Arty Facts</span></span>`;
  return `<li><button type="button" data-href="#/region/${esc(region.id)}/${esc(point.id)}">
    ${thumb}
    <span class="when">${esc(point.dateLabel)}</span>
    <span class="what">${esc(point.title)}</span>
    <span class="where">${esc(point.place || "")}</span>
    <span class="tag">${(point.folklore ? 'Folklore and legends' : 'Arty Facts')}</span>${readWithKidsBooks(point).length ? ' <span class="tag tag-books">Books to read with kids</span>' : ""}
  </button></li>`;
}

function bindTimeline() {
  app.querySelectorAll("[data-href]").forEach((button) => {
    button.addEventListener("click", () => {
      location.hash = button.getAttribute("data-href");
    });
  });
}

/* ---------- Read with kids (local mockup only) ---------- */
const BOOK_ICON = `<svg class="rwk-icon" viewBox="0 0 64 64" aria-hidden="true" focusable="false"><path d="M32 16C26 11 17 10 6 12v38c11-2 20-1 26 4 6-5 15-6 26-4V12c-11-2-20-1-26 4Z" fill="#fffaf0" stroke="#6a2c22" stroke-width="3" stroke-linejoin="round"/><path d="M32 16v38" stroke="#6a2c22" stroke-width="3"/><path d="M12 22c6-1 11 0 15 2M12 29c6-1 11 0 15 2M12 36c6-1 11 0 15 2M37 24c4-2 9-3 15-2M37 31c4-2 9-3 15-2M37 38c4-2 9-3 15-2" stroke="#c9a35f" stroke-width="2.4" stroke-linecap="round"/><path d="M44 8v14l4-3 4 3V8Z" fill="#8c3d2f"/></svg>`;

function readWithKidsBooks(point) {
  const b = point.readWithKids;
  if (!b) return [];
  return Array.isArray(b) ? b : [b];
}

function libraryLink(b) {
  return '<a href="' + esc(b.url) + '" target="_blank" rel="noopener noreferrer">Find it in a library</a>';
}

/* One book: the strip shows the book inline. Two or more books: the strip becomes a link to a separate book card. */
function readWithKidsHTML(point, regionId) {
  const books = readWithKidsBooks(point);
  if (!books.length) return "";
  if (books.length === 1) {
    const b = books[0];
    return '<aside class="read-with-kids" aria-label="Read with kids">' + BOOK_ICON +
      '<div class="rwk-text">' +
      '<p class="rwk-heading">Read with kids</p>' +
      '<p class="rwk-book"><cite>' + esc(b.title) + '</cite> by ' + esc(b.author) + '</p>' +
      '<p class="rwk-note">' + esc(b.note) + '</p>' +
      '<p class="rwk-link">' + libraryLink(b) + '</p>' +
      '</div></aside>';
  }
  const href = "#/region/" + esc(regionId) + "/" + esc(point.id) + "/books";
  return '<a class="read-with-kids rwk-button" href="' + href + '" aria-label="Read with kids: ' + books.length + ' books to read with kids">' +
    BOOK_ICON +
    '<span class="rwk-text">' +
      '<span class="rwk-heading">Read with kids</span>' +
      '<span class="rwk-count">' + books.length + ' books to read with kids</span>' +
    '</span>' +
    '<span class="rwk-arrow" aria-hidden="true">&#8250;</span>' +
  '</a>';
}

function bookCoverHTML(b) {
  if (b.cover) return '<img class="book-cover" src="' + esc(b.cover) + '" alt="' + esc(b.coverAlt || ("Front cover of " + b.title)) + '" loading="lazy">';
  return '<div class="book-cover book-cover-plain"><span>' + esc(b.title) + '</span></div>';
}

function renderBooks(regionId, pointId) {
  const region = regions[regionId];
  const point = region && findPoint(region, pointId);
  const books = point ? readWithKidsBooks(point) : [];
  if (!books.length) {
    location.hash = "#/region/" + regionId;
    return;
  }
  document.title = "Read with kids: " + point.title + " — Historical Hindsights";
  const storyHref = "#/region/" + esc(regionId) + "/" + esc(pointId);
  const tiles = books.map((b) => '<li class="book-tile">' +
      '<div class="book-cover-wrap">' + bookCoverHTML(b) + '</div>' +
      '<div class="book-info">' +
        '<p class="book-title"><cite>' + esc(b.title) + '</cite></p>' +
        '<p class="book-by">' + esc(b.author) + (b.year ? " · " + esc(b.year) : "") + '</p>' +
        (b.note ? '<p class="book-note">' + esc(b.note) + '</p>' : "") +
        '<p class="book-link">' + libraryLink(b) + '</p>' +
      '</div></li>').join("");
  app.innerHTML = '<article class="story books-page">' +
    '<div class="story-top">' +
      '<a class="back" href="' + storyHref + '">Back to the story' + '</a>' +    '</div>' +
    '<div class="story-body">' +
      '<p class="eyebrow">' + (point.folklore ? 'Folklore and legends' : 'Arty Facts') + '</p>' +
      '<h1>Read with kids</h1>' +
      '<p class="when">' + esc(point.title) + (point.place ? " · " + esc(point.place) : "") + '</p>' +
      '<ul class="book-list">' + tiles + '</ul>' +
      '<p class="books-back"><a class="text-link" href="' + storyHref + '">Back to the story' + '</a></p>' +
    '</div></article>';
  window.scrollTo(0, 0);
}

/* ---------- Cards with no photograph: a stereograph link card ---------- */
function primaryLink(point) {
  const links = point.links || [];
  const isPdf = (l) => /\.pdf(\?|$)/i.test(l.url);
  const isWiki = (l) => /wikipedia\.org|wikimedia\.org/i.test(l.url);
  const page = links.find((l) => !isPdf(l) && !isWiki(l));
  if (page) return { url: page.url, cta: `See photos and more: ${page.label}` };
  if (point.mapsQuery && !point.noMap) {
    return {
      url: "https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent(point.mapsQuery),
      cta: "See photos and Street View on Google Maps"
    };
  }
  const pdf = links.find((l) => !isWiki(l));
  if (pdf) return { url: pdf.url, cta: `Open: ${pdf.label}` };
  return null;
}

function placeholderHTML(point, kind) {
  if (point.culturalNote) {
    const note = "No picture is shown here, out of respect.";
    return kind === "story"
      ? `<div class="no-photo cultural-note"><p>${esc(note)}</p></div>`
      : `<div class="story-photo story-empty cultural-note"><p>${esc(note)}</p></div>`;
  }
  const link = primaryLink(point);
  const pin = `<svg class="stereo-pin" viewBox="0 0 100 64" aria-hidden="true" focusable="false"><path class="eye" d="M4 32C15 3 85 3 96 32C85 61 15 61 4 32Z"/><path class="pin-mark" fill-rule="evenodd" d="M50 52C48.6 49 38 40 38 29.5a12 12 0 0 1 24 0C62 40 51.4 49 50 52ZM50 34.3a4.9 4.9 0 1 0 0-9.8 4.9 4.9 0 0 0 0 9.8Z"/></svg>`;
  const panels = `<span class="stereo-panels" aria-hidden="true"><span class="stereo-panel">${pin}</span><span class="stereo-panel">${pin}</span></span>`;
  const body = `${panels}
    <span class="stereo-title">${esc(point.title)}</span>
    <span class="stereo-meta">${esc(point.dateLabel)}${point.place ? ` · ${esc(point.place)}` : ""}</span>
    ${link ? `<span class="stereo-cta">${esc(link.cta)}<span aria-hidden="true"> →</span></span>` : ""}`;
  const wrap = kind === "story" ? "stereo-wrap" : "stereo-wrap in-card";
  return link
    ? `<div class="${wrap}"><a class="stereo" href="${esc(link.url)}" target="_blank" rel="noopener noreferrer" aria-label="${esc(link.cta)}: ${esc(point.title)}">${body}</a></div>`
    : `<div class="${wrap}"><div class="stereo static">${body}</div></div>`;
}

function openingHTML(opening) {
  if (!opening) return '';
  const single = opening.panels.length === 1;
  const tabs = single ? '' : '<div class="opening-tabs" role="tablist" aria-label="Choose a story">' + opening.panels.map((panel, i) => '<button type="button" class="opening-tab" role="tab" id="opening-tab-' + esc(panel.id) + '" aria-controls="opening-panel-' + esc(panel.id) + '" aria-selected="' + (i === 0) + '" tabindex="' + (i === 0 ? '0' : '-1') + '">' + esc(panel.tab) + '</button>').join('') + '</div>';
  const panels = opening.panels.map((panel, i) =>
    '<section class="opening-panel" id="opening-panel-' + esc(panel.id) + '"' + (single ? '' : ' role="tabpanel" aria-labelledby="opening-tab-' + esc(panel.id) + '"') + (i === 0 ? '' : ' hidden') + '>' +
    (single ? '' : '<h3>' + esc(panel.title) + '</h3>') + '<p>' + esc(panel.intro) + '</p>' +
    (panel.image ? figureHTML(panel.image) : '') +
    '<ol class="opening-steps">' + panel.steps.map(step => '<li><span class="opening-date">' + esc(step.date) + '</span><div><strong>' + esc(step.title) + '</strong><p>' + esc(step.text) + '</p></div></li>').join('') + '</ol>' +
    (panel.note ? '<aside class="opening-note"><h4>' + esc(panel.note.title) + '</h4><p>' + esc(panel.note.text) + '</p></aside>' : '') +
    '<div class="opening-sources"><span>Read more:</span>' + panel.links.map((link, j) => '<a href="' + esc(link.url) + '" target="_blank" rel="noopener noreferrer"' + (j === 0 ? ' class="opening-primary"' : '') + '>' + esc(link.label) + '</a>').join('') + '</div></section>'
  ).join('');
  return '<section class="story-opening" aria-labelledby="opening-title"><h2 id="opening-title">' + esc(opening.title) + '</h2>' + (opening.intro ? '<p class="opening-intro">' + esc(opening.intro) + '</p>' : '') + tabs + panels + '</section>';
}


function storyGalleryHTML(gallery) {
  if (!gallery) return '';
  return '<section class="story-gallery"><h2>' + esc(gallery.title) + '</h2>' +
    (gallery.intro ? '<p>' + esc(gallery.intro) + '</p>' : '') +
    gallery.images.map(figureHTML).join('') + '</section>';
}

function relatedStoryHTML(related) {
  if (!related) return '';
  return '<p class="related-story">' + esc(related.before) + '<a href="' + esc(related.url) + '">' + esc(related.label) + '</a>' + esc(related.after || '') + '</p>';
}

function storyNoteHTML(note) {
  if (!note) return '';
  return '<aside class="opening-note story-note"><h2>' + esc(note.title) + '</h2><p>' + esc(note.text) + '</p></aside>';
}

function bindOpening() {
  const tabs = [...app.querySelectorAll('.opening-tab')];
  function select(tab, focus) {
    tabs.forEach(t => {
      const active = t === tab;
      t.setAttribute('aria-selected', active ? 'true' : 'false');
      t.tabIndex = active ? 0 : -1;
      document.getElementById(t.getAttribute('aria-controls')).hidden = !active;
    });
    if (focus) tab.focus();
  }
  tabs.forEach((tab, i) => {
    tab.addEventListener('click', () => select(tab, false));
    tab.addEventListener('keydown', event => {
      let next = null;
      if (event.key === 'ArrowRight') next = (i + 1) % tabs.length;
      if (event.key === 'ArrowLeft') next = (i - 1 + tabs.length) % tabs.length;
      if (event.key === 'Home') next = 0;
      if (event.key === 'End') next = tabs.length - 1;
      if (next !== null) { event.preventDefault(); select(tabs[next], true); }
    });
  });
}


function renderStory(regionId, pointId) {
  const region = regions[regionId];
  const point = region && findPoint(region, pointId);
  if (!point) {
    location.hash = `#/region/${regionId}`;
    return;
  }
  document.title = `${point.title} — Historical Hindsights`;
  const image = point.image ? figureHTML(point.image) : placeholderHTML(point, "story");
  const more = (point.more || []).map((para) => `<p>${esc(para)}</p>`).join("");
  const links = (point.links || []).map((link) => link.url ? `<li><a href="${esc(link.url)}" target="_blank" rel="noopener noreferrer">${esc(link.label)}</a></li>` : `<li>${esc(link.label)}</li>`).join("");
  const doc = point.document ? documentHTML(point.document) : "";
  app.innerHTML = `<article class="story">
    <div class="story-top">
      <a class="back" href="#/region/${esc(regionId)}">Timeline</a>
      <span class="story-top-right"><button type="button" class="close-button" id="closeStory">Close</button></span>
    </div>
    ${image}
    <div class="story-body">
      <p class="eyebrow">${(point.folklore ? 'Folklore and legends' : 'Arty Facts')}</p>
      <h1>${esc(point.title)}</h1>
      <p class="when">${esc(point.dateLabel)}${point.place ? ` · ${esc(point.place)}` : ""}</p>
      ${openingHTML(point.opening)}${relatedStoryHTML(point.related)}<p class="hook">${esc(point.hook)}</p>
      ${doc}
      ${more ? `<div class="more"><h2>More</h2>${more}</div>` : ""}
      ${storyGalleryHTML(point.gallery)}
      ${storyNoteHTML(point.note)}
      ${mapsButton(point)}
      ${links ? `<h2>Sources</h2><ul class="sources">${links}</ul>` : ""}
      ${storyExtrasHTML(regionId, pointId, point)}
      ${readWithKidsHTML(point, regionId)}
    </div>
  </article>`;
  document.getElementById("closeStory").addEventListener("click", () => {
    location.hash = `#/region/${regionId}`;
  });
  if (point.opening) bindOpening();
  if (point.document) bindDocument(point.document);
  bindStoryExtras();
  window.scrollTo(0, 0);
}

function findPoint(region, pointId) {
  for (const section of region.sections) {
    const found = section.points.find((point) => point.id === pointId);
    if (found) return found;
  }
  return null;
}

function figureHTML(image) {
  if (!image) return "";
  return `<figure class="figure">
    <button type="button" class="zoom-hit" data-zoom="${esc(image.src)}" aria-label="View full screen and zoom: ${esc(image.alt)}">
      <img src="${esc(image.src)}" alt="${esc(image.alt)}">
      <span class="zoom-cue" aria-hidden="true">Zoom</span>
    </button>
    <figcaption>
      <span>${esc(image.caption)}</span>
      <span class="credit">${esc(image.credit)}${image.licence ? ` ${esc(image.licence)}.` : ""} <a href="${esc(image.sourceUrl)}" target="_blank" rel="noopener noreferrer">Source</a></span>
    </figcaption>
  </figure>`;
}

function documentHTML(doc) {
  const picture = doc.image ? `<figure class="doc-figure">
      <img src="${esc(doc.image.src)}" alt="${esc(doc.image.alt)}">
      <figcaption><span>${esc(doc.image.caption)}</span><span class="credit">${esc(doc.image.credit)}${doc.image.licence ? ` ${esc(doc.image.licence)}.` : ""} <a href="${esc(doc.image.sourceUrl)}" target="_blank" rel="noopener noreferrer">Source</a></span></figcaption>
    </figure>` : "";
  return `<section class="doc">
    <h2>${esc(doc.title)}</h2>
    <p>${esc(doc.intro || "")}</p>
    ${picture}
    <ol class="lines" id="lines"></ol>
    <div class="doc-actions">
      <button type="button" class="line-button" id="nextLine">Show the next line</button>
      <button type="button" class="text-button" id="showAll">Show all lines</button>
    </div>
    <p class="conclusion" id="conclusion" hidden></p>
  </section>`;
}

function bindDocument(doc) {
  lineState = { shown: 0, total: doc.steps.length };
  const list = document.getElementById("lines");
  const next = document.getElementById("nextLine");
  const all = document.getElementById("showAll");
  const conclusion = document.getElementById("conclusion");

  function paint(from) {
    for (let i = from; i < lineState.shown; i += 1) {
      const step = doc.steps[i];
      const item = document.createElement("li");
      item.innerHTML = `<span class="kicker">${esc(step.kicker)}</span><p class="line-text">${esc(step.text)}</p>`;
      list.appendChild(item);
    }
    const done = lineState.shown >= lineState.total;
    next.hidden = done;
    next.textContent = done ? "Show the next line" : `Show the next line (${lineState.shown} of ${lineState.total})`;
    all.hidden = done;
    if (done && doc.conclusion) {
      conclusion.hidden = false;
      conclusion.textContent = doc.conclusion;
    }
  }

  next.addEventListener("click", () => {
    if (lineState.shown >= lineState.total) return;
    const from = lineState.shown;
    lineState.shown += 1;
    paint(from);
  });
  all.addEventListener("click", () => {
    const from = lineState.shown;
    lineState.shown = lineState.total;
    paint(from);
  });
}

function allPoints() {
  const rows = [];
  REGION_ORDER.forEach((id) => {
    const region = regions[id];
    region.sections.forEach((section) => {
      section.points.forEach((point) => {
        rows.push({ region, section, point });
      });
    });
  });
  return rows;
}

/* Filter: show only the stories that have books to read with kids. */
function filterBarHTML(booksOnly, shown, total) {
  return '<nav class="filter-bar" aria-label="Filter the stories">' +
    '<a href="#/whole" aria-pressed="' + (!booksOnly) + '">All stories</a>' +
    '<a href="#/whole/books" aria-pressed="' + (!!booksOnly) + '">' + BOOK_ICON + 'Has books to read with kids</a>' +
    '<span class="filter-count">' + (booksOnly ? shown + ' of ' + total + ' stories have books to read with kids' : total + ' stories') + '</span>' +
  '</nav>';
}

function renderWhole(booksOnly) {
  document.title = (booksOnly ? "Has books to read with kids" : "Whole State timeline") + " — Historical Hindsights";
  const everyRow = allPoints();
  const rows = booksOnly ? everyRow.filter((row) => readWithKidsBooks(row.point).length) : everyRow;
  const sections = [
    { id: "deep", title: "Deep Time" },
    { id: "quick", title: "Quick Time" },
    { id: "our", title: "Our Time" },
    { id: "folklore", title: "Folklore and legends" }
  ];
  const blocks = sections.map((section) => {
    const points = rows
      .filter((row) => row.section.id === section.id)
      .sort((a, b) => String(a.point.sort).localeCompare(String(b.point.sort)));
    const items = points.map((row) => {
      const button = timelineButton(row.region, row.point).replace(
        `<span class="where">${esc(row.point.place || "")}</span>`,
        `<span class="where">${esc(row.region.shortName)}${row.point.place ? ` · ${esc(row.point.place)}` : ""}</span>`
      );
      return button;
    }).join("");
    return `<section class="section-block"><h2>${esc(section.title)}</h2><ol class="timeline">${items || `<li><p class="fine">Nothing in this section yet.</p></li>`}</ol></section>`;
  }).join("");
  app.innerHTML = `<div class="shell">
    <a class="back" href="#/">Contents</a>
    <header class="page-head">
      <p class="eyebrow">All regions</p>
      <h1>Whole State timeline</h1>
      <p class="deck">Stories from every region, in date order inside each section.</p>
    </header>
    ${filterBarHTML(booksOnly, rows.length, everyRow.length)}
    ${blocks}
    <p><a href="#/ending">Ending</a></p>
  </div>`;
  bindTimeline();
}

function renderEnding() {
  document.title = "Ending — Historical Hindsights";
  const image = ENDING.image;
  app.innerHTML = `<div class="shell ending">
    <a class="back" href="#/">Contents</a>
    <h1>Ending</h1>
    <figure class="figure">
      <img src="${esc(image.src)}" alt="${esc(image.alt)}">
      <figcaption>
        <span>${esc(image.caption)}</span>
        <span class="credit">${esc(image.credit)} <a href="${esc(image.sourceUrl)}" target="_blank" rel="noopener noreferrer">Source</a></span>
      </figcaption>
    </figure>
    <blockquote>
      <p>${esc(ENDING.quote)}</p>
      <footer>${esc(ENDING.cite)}</footer>
    </blockquote>
    <p><a href="#/whole">Whole State timeline</a></p>
  </div>`;
}

function renderCredits() {
  document.title = "Image credits — Historical Hindsights";
  const seen = new Map();
  function add(image) {
    if (!image || !image.src || seen.has(image.src)) return;
    seen.set(image.src, image);
  }
  REGION_ORDER.forEach((id) => {
    regions[id].sections.forEach((section) => {
      section.points.forEach((point) => {
        add(point.image);
        if (point.opening) (point.opening.panels || []).forEach((panel) => add(panel.image));
        if (point.document && point.document.image) add(point.document.image);
        (point.anecdotes || []).forEach((a) => (a.images || []).forEach(add));
        if (point.gallery) (point.gallery.images || []).forEach(add);
      });
    });
  });
  add(ENDING.image);
  add({
    src: "images/cover-web.jpg",
    caption: "The cover. A Holmes stereoscope holds a twin card of the Waiting Woman at the HMAS Sydney II Memorial, Geraldton, by Smith Sculptors, over an outline of Western Australia.",
    credit: "Stereoscope: Dave Pape, 2006, public domain. Memorial photograph: DaHuzyBru, 20 October 2023, CC BY-SA 4.0, cropped, toned sepia and shown twice. Outline: Natural Earth, public domain.",
    licence: "",
    sourceUrl: "https://commons.wikimedia.org/wiki/File:HMAS_Sydney_II_Memorial,_Geraldton,_October_2023_12.jpg"
  });
  add(BELL_TOWER.creditEntry);
  REGION_ORDER.forEach((id) => add(REGION_PHOTOS[id]));
  const items = [...seen.values()].map((image) => `<li>
    <img src="${esc(image.src)}" alt="">
    <strong>${esc(image.caption)}</strong>
    <span class="credit">${esc(image.credit)} ${esc(image.licence || "")}</span>
    <div><a href="${esc(image.sourceUrl)}" target="_blank" rel="noopener noreferrer">Source</a></div>
  </li>`).join("");
  app.innerHTML = `<div class="shell">
    <a class="back" href="#/">Contents</a>
    <h1>Image credits</h1>
    <p class="deck">Every picture is public domain or openly licensed. The state outline is derived from Natural Earth 1:50m admin-1, public domain.</p>
    <ul class="credits-list">${items}</ul>
  </div>`;
}

function renderClassroom() {
  document.title = "How to use me in the classroom — Historical Hindsights";
  app.innerHTML = `<div class="shell classroom-page">
    <a class="back" href="#/">Contents</a>
    <h1>How to use me in the classroom</h1>
    <p>I was a teacher, and I spent fifty years on school camps, school excursions and work trips, so I wrote this part with a class in mind. This app works on a computer, a tablet or a phone.</p>
    <h2>Planning an excursion or a school camp stop</h2>
    <p>To plan an excursion or a school camp stop, open the region you are visiting and look through its cards in time order. Each card gives the date, the place and a short account of the story. Where a place can be found, the card links to photos on Google Maps, so you can see where the artwork stands and plan the stops in the order you will walk them.</p>
    <h2>Following the history in order</h2>
    <p>To follow the history in order, use the <a href="#/whole">Whole State timeline</a>, which puts the stories from every region together in date order.</p>
    <h2>Looking closely at a primary source</h2>
    <p>To look closely at a primary source, open one of the two document cards, Paddy Hannan's miner's right or the poem at the Palace Hotel in Kalgoorlie, and show the words one line at a time. For any card with a photograph, show the picture full screen and zoom in, so the class can look at the details. Then open the sources listed on the card, and let the students check the story against the public records.</p>
    <h2>Comparing two regions</h2>
    <p>To compare two regions, open one region's cards, then the other region's cards, and put them side by side. Ask which stories both regions share, such as the railways or the wars, and which stories belong to only one of them.</p>
    <h2>Reading together</h2>
    <p>For reading together, look for the Read with kids strip at the bottom of a card. Read the book it names with the class, then open the card and look at the artwork the book is about.</p>
    <h2>Using the book and the app together</h2>
    <p>The book and this app can be used together in class. Read the chapter first, then open the same region in this app and look at the artworks in pictures.</p>
    <h2>Ways of teaching</h2>
    <p>The School Curriculum and Standards Authority publishes ways of teaching for Humanities and Social Sciences, with sample lessons for each year from Pre-primary to Year 10. The <a href="#/teaching">Ways of teaching</a> page links to them.</p>
    <p class="classroom-back"><a class="primary classroom-button" href="#/">Back to contents</a></p>
  </div>`;
  window.scrollTo(0, 0);
}


// Ways of teaching: links to the School Curriculum and Standards Authority (SCSA)
// HASS teaching page and its year-level exemplars.
const SCSA = "https://k10outline.scsa.wa.edu.au";
const SCSA_TEACHING = {
  page: SCSA + "/home/wa-curriculum/learning-areas/humanities-and-social-sciences/p-10-hass-teaching",
  ways: SCSA + "/home/wa-curriculum/learning-areas/humanities-and-social-sciences/overview/humanities-and-social-sciences-ways-of-teaching",
  principles: SCSA + "/home/wa-curriculum/teaching-and-learning-principles"
};
const SCSA_PDF = SCSA + "/__data/assets/pdf_file/";
const SCSA_EXEMPLARS = {
  y4: { label: "Year 4 Humanities and Social Sciences exemplar", url: SCSA_PDF + "0020/1234235/Updated-Humanities-and-Social-Sciences-Year-4-Teaching-learning-and-assessment-exemplar.PDF" },
  y5: { label: "Year 5 Humanities and Social Sciences exemplar", url: SCSA_PDF + "0006/1235841/Updated-Humanities-and-Social-Sciences-Year-5_Teaching,-learning-and-assessment-exemplar.PDF" },
  y6: { label: "Year 6 Humanities and Social Sciences exemplar", url: SCSA_PDF + "0005/1234823/Updated-HASS-Year-6-Teaching-learning-and-assessment-exemplar.PDF" },
  y9h: { label: "Year 9 History exemplar", url: SCSA_PDF + "0020/1230185/Updated-Humanities-and-Social-Sciences-History-Year-9-Teaching-learning-and-assessment-exemplar.PDF" },
  y10ww2: { label: "Year 10 History World War II exemplar", url: SCSA_PDF + "0008/1230398/Updated-Humanities-and-Social-Sciences-History-World-War-II-Year-10-Teaching-learning-and-assessmentexemplar.PDF" }
};

const TEACHING_YEARS = [
  { year: "Pre-primary", items: [
    ["Pre-primary exemplar, Term 1", SCSA_PDF + "0009/745965/Updated-Pre-primary-Teaching-and-learning-exemplar-Term-1.PDF"],
    ["Pre-primary exemplar, Term 4", SCSA_PDF + "0003/1274709/Updated-Pre-primary-Teaching-and-learning-exemplar-Term-4.PDF"] ] },
  { year: "Year 1", items: [
    ["Year 1 exemplar, Term 1", SCSA_PDF + "0005/1248944/Updated-Year-1_Teaching-and-learning-exemplar-Term-1.PDF"],
    ["Year 1 exemplar, Term 2", SCSA_PDF + "0007/1276828/Updated-Year-1-Teaching-and-learning-exemplar-Term-2.PDF"],
    ["Year 1 exemplar, Term 3", SCSA_PDF + "0006/1276827/Updated-Year-1-Teaching-and-learning-exemplar-Term-3.PDF"],
    ["Year 1 exemplar, Term 4", SCSA_PDF + "0005/1274711/Updated-Year-1-Teaching-and-learning-exemplar-Term-4.PDF"] ] },
  { year: "Year 2", note: "In Year 2, students explore the history of their local area.", items: [
    ["Year 2 exemplar, Term 1", SCSA_PDF + "0009/1276839/Updated-Year-2-Teaching-and-learning-exemplar-Term-1.PDF"],
    ["Year 2 exemplar, Term 2", SCSA_PDF + "0003/1255341/Updated-Year-2_Teaching-and-learning-exemplar-Term-2.PDF"] ] },
  { year: "Year 3", items: [
    ["Year 3 Humanities and Social Sciences exemplar", SCSA_PDF + "0006/1230396/Updated_Humanities-and-Social-Sciences-Year3-Teaching-learning-and-assessment-exemplar.PDF"] ] },
  { year: "Year 4", note: "In Year 4, History looks at European exploration and colonisation up to the early 1800s.", items: [
    ["Year 4 Humanities and Social Sciences exemplar", SCSA_EXEMPLARS.y4.url] ] },
  { year: "Year 5", note: "In Year 5, History looks at colonial Australia in the 1800s, including the Swan River Colony.", items: [
    ["Year 5 Humanities and Social Sciences exemplar", SCSA_EXEMPLARS.y5.url] ] },
  { year: "Year 6", note: "In Year 6, History looks at Australia as a nation, particularly after 1900, and includes stories of people who migrated to Australia.", items: [
    ["Year 6 Humanities and Social Sciences exemplar", SCSA_EXEMPLARS.y6.url] ] },
  { year: "Year 7", items: [
    ["Year 7 History exemplar", SCSA_PDF + "0013/1230160/Updated-HASS-History-Year-7-Teaching,learning-and-assessment-exemplar.PDF"],
    ["Year 7 Geography exemplar", SCSA_PDF + "0020/1230158/Updated-Humanities-and-Social-Sciences-Geography-Year-7-Teaching,-learning-and-assessment-exemplar.PDF"],
    ["Year 7 Civics and Citizenship exemplar", SCSA_PDF + "0015/1230162/Updated_HASS-Civics-and-Citizenship-Year-7-Teaching-learning-and-assessment-exemplar.PDF"] ] },
  { year: "Year 8", items: [
    ["Year 8 History exemplar", SCSA_PDF + "0017/1230173/Updated-Humanities-and-Social-Sciences-History-Year-8-Teaching-learning-and-assessment-exemplar.PDF"],
    ["Year 8 Geography exemplar", SCSA_PDF + "0015/1230171/Updated-HASS-Geography-Year-8-Teaching-learning-and-assessment-exemplar.PDF"],
    ["Year 8 Civics and Citizenship exemplar", SCSA_PDF + "0020/1230167/Updated-Humanities-and-Social-Sciences-Civics-and-Citizenship-Year-8-Teaching,-learning-and-assessment-exemplar.PDF"] ] },
  { year: "Year 9", note: "In Year 9, History looks at the modern world from 1750 to 1918, including World War I and the ANZAC legend.", items: [
    ["Year 9 History exemplar", SCSA_EXEMPLARS.y9h.url],
    ["Year 9 Geography exemplar", SCSA_PDF + "0018/1230183/Updated-Humanities-and-Social-Sciences-Geography-Year-9-Teaching-learning-and-assessment-exemplar.PDF"],
    ["Year 9 Civics and Citizenship exemplar", SCSA_PDF + "0005/1230179/Updated-Humanities-and-Social-Sciences-Civics-and-Citizenship-Year-9-Teaching-learning-and-assessment-exemplar.PDF"] ] },
  { year: "Year 10", note: "In Year 10, History looks at the modern world and Australia from 1918 to the present, including World War II.", items: [
    ["Year 10 History exemplar", SCSA_PDF + "0003/1230195/Updated-Humanities-and-Social-Sciences-History-Year-10-Teaching-learning-and-assessment-exemplar.PDF"],
    ["Year 10 History World War II exemplar", SCSA_EXEMPLARS.y10ww2.url],
    ["Year 10 Geography exemplar", SCSA_PDF + "0019/1230193/Updated-Humanities-and-Social-Sciences-Geography-Year-10-Teaching-learning-and-assessment-exemplar.PDF"],
    ["Year 10 Civics and Citizenship exemplar", SCSA_PDF + "0006/1230189/Updated-Humanities-and-Social-Sciences-Civics-and-Citizenship-Year-10-Teaching-learning-and-assessment-exemplar.PDF"] ] }
];

// Stories where a WA curriculum year level clearly fits.
const STORY_TEACHING = {
  // Year 4: European exploration before settlement
  "geraldton/hartog": ["y4"],
  "geraldton/batavia": ["y4"],
  "geraldton/zuytdorp": ["y4"],
  "geraldton/zeewijk": ["y4"],
  "geraldton/saint-alouarn": ["y4"],
  "perth/vlamingh": ["y4"],
  "great-southern/possession-1791": ["y4"],
  "perth/heirisson-chart": ["y4"],
  "south-west/baudin-busselton": ["y4"],
  "great-southern/two-peoples": ["y4"],
  // Year 5: the colonies in the 1800s, including the Swan River Colony and gold
  "great-southern/amity": ["y5"],
  "great-southern/lockyer": ["y5"],
  "fremantle/round-house": ["y5"],
  "fremantle/parmelia": ["y5"],
  "fremantle/rous-head": ["y5"],
  "perth/stirling-tree": ["y5"],
  "perth/stirling": ["y5"],
  "south-west/augusta": ["y5"],
  "fremantle/round-house-1831": ["y5"],
  "wheatbelt/york": ["y5"],
  "fremantle/prison": ["y5"],
  "perth/the-strike": ["y5"],
  "goldfields/bayley": ["y5"],
  "goldfields/hannan": ["y5"],
  "wheatbelt/southern-cross": ["y5"],
  // Year 6: migration to Australia
  "wheatbelt/northam-camp": ["y6"],
  "perth/monument-migrants": ["y6"],
  "south-west/migrant-tree": ["y6"],
  // Year 9: World War I and ANZAC
  "great-southern/convoy": ["y9h"],
  "perth/anzac-cottage": ["y9h"],
  "collie/omeara": ["y9h"],
  "perth/honour-avenues": ["y9h"],
  "great-southern/avenue-of-honour": ["y9h"],
  "collie/soldiers": ["y9h"],
  "murray/coolup": ["y9h"],
  "perth/midland-peace": ["y9h"],
  "perth/state-war-memorial": ["y9h"],
  "great-southern/dawn": ["y9h"],
  "great-southern/desert-mounted": ["y9h"],
  "perth/light-horse": ["y9h"],
  "great-southern/nac": ["y9h"],
  // Year 10: World War II
  "geraldton/sydney": ["y10ww2"],
  "geraldton/kormoran": ["y10ww2"],
  "kimberley/raid": ["y10ww2"],
  "fremantle/submarines": ["y10ww2"],
  "wheatbelt/merredin-hospital": ["y10ww2"],
  "perth/double-sunrise": ["y10ww2"],
  "murray/marrinup": ["y10ww2"],
  "south-west/nizam": ["y10ww2"],
  "fremantle/us-submariners": ["y10ww2"],
  "perth/pow-memorials": ["y10ww2"],
  "fremantle/periscope": ["y10ww2"],
  "geraldton/denham-wall": ["y10ww2"],
  "fremantle/bullhead": ["y10ww2"]
};

function extLink(url, label) {
  return '<a href="' + esc(url) + '" target="_blank" rel="noopener noreferrer">' + esc(label) + '</a>';
}

// Story page buttons: "For the classroom" and "Did You Know?" (data key: anecdotes).
// Each button only appears when the story has something behind it.
function storyExtrasHTML(regionId, pointId, point) {
  const keys = STORY_TEACHING[regionId + "/" + pointId] || [];
  const anecdotes = point.anecdotes || [];
  if (!keys.length && !anecdotes.length) return "";
  let buttons = "";
  let panels = "";
  if (keys.length) {
    const items = keys.map((k) => '<li>' + extLink(SCSA_EXEMPLARS[k].url, SCSA_EXEMPLARS[k].label) + ' (PDF)</li>');
    items.push('<li><a href="#/teaching">All ways of teaching</a></li>');
    buttons += '<button type="button" class="extra-button extra-classroom" aria-expanded="false" aria-controls="classroomPanel"><span>For the classroom</span><span class="extra-chevron" aria-hidden="true"></span></button>';
    panels += '<div class="extra-panel extra-panel-classroom" id="classroomPanel" hidden><p class="extra-panel-heading">Ways of teaching</p><ul>' + items.join("") + '</ul></div>';
  }
  if (anecdotes.length) {
    const body = anecdotes.map((a) => '<section class="anecdote">' +
      (a.title ? '<h3>' + esc(a.title) + '</h3>' : "") +
      (a.paragraphs || []).map((para) => '<p>' + esc(para) + '</p>').join("") +
      (a.images || []).map((im) => '<figure class="anecdote-figure"><img src="' + esc(im.src) + '" alt="' + esc(im.alt || "") + '" loading="lazy">' +
        '<figcaption><span>' + esc(im.caption) + '</span><span class="credit">' + esc(im.credit) + (im.licence ? ' ' + esc(im.licence) + '.' : "") + ' <a href="' + esc(im.sourceUrl) + '" target="_blank" rel="noopener noreferrer">Source</a></span></figcaption></figure>').join("") +
      (a.sources ? '<p class="anecdote-source">Sources: ' + a.sources.map((sr) => sr.url ? '<a href="' + esc(sr.url) + '" target="_blank" rel="noopener noreferrer">' + esc(sr.label) + '</a>' : esc(sr.label)).join(' · ') + '</p>' : (a.source ? '<p class="anecdote-source">' + esc(a.source) + '</p>' : "")) +
      '</section>').join("");
    buttons += '<button type="button" class="extra-button extra-anecdotes" aria-expanded="false" aria-controls="anecdotesPanel">' + FUNFACTS_ICON + '<span>Did You Know?</span><span class="extra-chevron" aria-hidden="true"></span></button>';
    panels += '<div class="extra-panel extra-panel-anecdotes" id="anecdotesPanel" hidden><p class="extra-panel-heading extra-panel-heading-funfacts">' + FUNFACTS_ICON + '<span>Did You Know?</span></p>' + body + '</div>';
  }
  return '<div class="story-extras"><div class="extra-buttons">' + buttons + '</div>' + panels + '</div>';
}

function bindStoryExtras() {
  document.querySelectorAll(".extra-button").forEach((btn) => {
    btn.addEventListener("click", () => {
      const panel = document.getElementById(btn.getAttribute("aria-controls"));
      if (!panel) return;
      const open = btn.getAttribute("aria-expanded") === "true";
      btn.setAttribute("aria-expanded", open ? "false" : "true");
      panel.hidden = open;
    });
  });
}

function renderTeaching() {
  document.title = "Ways of teaching — Historical Hindsights";
  const years = TEACHING_YEARS.map((y) => '<li class="teaching-year">' +
      '<h3>' + esc(y.year) + '</h3>' +
      (y.note ? '<p>' + esc(y.note) + '</p>' : "") +
      '<ul>' + y.items.map(([label, url]) => '<li>' + extLink(url, label) + ' (PDF)</li>').join("") + '</ul>' +
    '</li>').join("");
  app.innerHTML = '<div class="shell classroom-page teaching-page">' +
    '<a class="back" href="#/classroom">Classroom</a>' +
    '<h1>Ways of teaching</h1>' +
    '<p>The School Curriculum and Standards Authority of Western Australia publishes ways of teaching for Humanities and Social Sciences. It also publishes sample lessons, called exemplars, for each year from Pre-primary to Year 10. Each exemplar gives a sequence of lessons, with suggested assessment tasks and marking keys.</p>' +
    '<ul class="teaching-main">' +
      '<li>' + extLink(SCSA_TEACHING.ways, "Ways of teaching for Humanities and Social Sciences") + '</li>' +
      '<li>' + extLink(SCSA_TEACHING.principles, "Teaching and Learning Principles") + '</li>' +
      '<li>' + extLink(SCSA_TEACHING.page, "Humanities and Social Sciences teaching page, with every exemplar in PDF and Word") + '</li>' +
    '</ul>' +
    '<h2>Sample lessons by year</h2>' +
    '<ol class="teaching-years">' + years + '</ol>' +
    '<p>Some story pages in this app have a short Ways of teaching line near the bottom. It links to the exemplar for the year that studies that story.</p>' +
    '<p class="classroom-back"><a class="primary classroom-button" href="#/classroom">Back to How to use me in the classroom</a></p>' +
  '</div>';
  window.scrollTo(0, 0);
}


// Did You Know?: a small star icon, inline SVG so it shows on every phone.
const FUNFACTS_ICON = '<svg class="funfacts-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M12 2.6l2.9 6 6.6.9-4.8 4.6 1.2 6.5L12 17.5l-5.9 3.1 1.2-6.5L2.5 9.5l6.6-.9z" fill="currentColor" stroke="currentColor" stroke-width="1.2" stroke-linejoin="round"/></svg>';

function renderFunFacts() {
  document.title = "Did You Know? — Historical Hindsights";
  let total = 0;
  const groups = REGION_ORDER.map((id) => {
    const region = regions[id];
    if (!region || !region.sections) return "";
    const items = [];
    region.sections.forEach((section) => {
      section.points.forEach((point) => {
        (point.anecdotes || []).forEach((a) => {
          total += 1;
          items.push('<li><a href="#/region/' + esc(id) + '/' + esc(point.id) + '">' + esc(a.title || point.title) + '</a><span class="funfacts-story">' + esc(point.title) + '</span></li>');
        });
      });
    });
    if (!items.length) return "";
    return '<section class="funfacts-region"><h2>' + esc(region.shortName || region.name) + '</h2><ul>' + items.join("") + '</ul></section>';
  }).join("");
  app.innerHTML = '<div class="shell classroom-page funfacts-page">' +
    '<a class="back" href="#/">Contents</a>' +
    '<h1>' + FUNFACTS_ICON + '<span>Did You Know?</span></h1>' +
    '<p>This list shows every Did You Know? in the app, grouped by region. Tap a heading to open its story, then tap the Did You Know? button there to read it.</p>' +
    groups +
    '<p class="classroom-back"><a class="primary classroom-button" href="#/">Back to contents</a></p>' +
  '</div>';
  window.scrollTo(0, 0);
}


// 2029 Bicentenary Edition: a clock stopped at 11:59 pm on 31 December 2028, just before 2029 begins.
const NYE_CLOCK_SMALL = `<svg class="nye-clock-svg nye-clock-small" viewBox="0 0 40 40" aria-hidden="true" focusable="false"><circle cx="20" cy="20" r="18.5" fill="#0a1a36" stroke="#e8c36a" stroke-width="2"/><line class="ck-major" x1="20.00" y1="6.60" x2="20.00" y2="3.80"/><line class="ck-minor" x1="21.52" y1="5.58" x2="21.69" y2="3.89"/><line class="ck-minor" x1="23.01" y1="5.82" x2="23.37" y2="4.15"/><line class="ck-minor" x1="24.48" y1="6.21" x2="25.01" y2="4.59"/><line class="ck-minor" x1="25.90" y1="6.75" x2="26.59" y2="5.20"/><line class="ck-major" x1="26.70" y1="8.40" x2="28.10" y2="5.97"/><line class="ck-minor" x1="28.52" y1="8.27" x2="29.52" y2="6.89"/><line class="ck-minor" x1="29.70" y1="9.22" x2="30.84" y2="7.96"/><line class="ck-minor" x1="30.78" y1="10.30" x2="32.04" y2="9.16"/><line class="ck-minor" x1="31.73" y1="11.48" x2="33.11" y2="10.48"/><line class="ck-major" x1="31.60" y1="13.30" x2="34.03" y2="11.90"/><line class="ck-minor" x1="33.25" y1="14.10" x2="34.80" y2="13.41"/><line class="ck-minor" x1="33.79" y1="15.52" x2="35.41" y2="14.99"/><line class="ck-minor" x1="34.18" y1="16.99" x2="35.85" y2="16.63"/><line class="ck-minor" x1="34.42" y1="18.48" x2="36.11" y2="18.31"/><line class="ck-major" x1="33.40" y1="20.00" x2="36.20" y2="20.00"/><line class="ck-minor" x1="34.42" y1="21.52" x2="36.11" y2="21.69"/><line class="ck-minor" x1="34.18" y1="23.01" x2="35.85" y2="23.37"/><line class="ck-minor" x1="33.79" y1="24.48" x2="35.41" y2="25.01"/><line class="ck-minor" x1="33.25" y1="25.90" x2="34.80" y2="26.59"/><line class="ck-major" x1="31.60" y1="26.70" x2="34.03" y2="28.10"/><line class="ck-minor" x1="31.73" y1="28.52" x2="33.11" y2="29.52"/><line class="ck-minor" x1="30.78" y1="29.70" x2="32.04" y2="30.84"/><line class="ck-minor" x1="29.70" y1="30.78" x2="30.84" y2="32.04"/><line class="ck-minor" x1="28.52" y1="31.73" x2="29.52" y2="33.11"/><line class="ck-major" x1="26.70" y1="31.60" x2="28.10" y2="34.03"/><line class="ck-minor" x1="25.90" y1="33.25" x2="26.59" y2="34.80"/><line class="ck-minor" x1="24.48" y1="33.79" x2="25.01" y2="35.41"/><line class="ck-minor" x1="23.01" y1="34.18" x2="23.37" y2="35.85"/><line class="ck-minor" x1="21.52" y1="34.42" x2="21.69" y2="36.11"/><line class="ck-major" x1="20.00" y1="33.40" x2="20.00" y2="36.20"/><line class="ck-minor" x1="18.48" y1="34.42" x2="18.31" y2="36.11"/><line class="ck-minor" x1="16.99" y1="34.18" x2="16.63" y2="35.85"/><line class="ck-minor" x1="15.52" y1="33.79" x2="14.99" y2="35.41"/><line class="ck-minor" x1="14.10" y1="33.25" x2="13.41" y2="34.80"/><line class="ck-major" x1="13.30" y1="31.60" x2="11.90" y2="34.03"/><line class="ck-minor" x1="11.48" y1="31.73" x2="10.48" y2="33.11"/><line class="ck-minor" x1="10.30" y1="30.78" x2="9.16" y2="32.04"/><line class="ck-minor" x1="9.22" y1="29.70" x2="7.96" y2="30.84"/><line class="ck-minor" x1="8.27" y1="28.52" x2="6.89" y2="29.52"/><line class="ck-major" x1="8.40" y1="26.70" x2="5.97" y2="28.10"/><line class="ck-minor" x1="6.75" y1="25.90" x2="5.20" y2="26.59"/><line class="ck-minor" x1="6.21" y1="24.48" x2="4.59" y2="25.01"/><line class="ck-minor" x1="5.82" y1="23.01" x2="4.15" y2="23.37"/><line class="ck-minor" x1="5.58" y1="21.52" x2="3.89" y2="21.69"/><line class="ck-major" x1="6.60" y1="20.00" x2="3.80" y2="20.00"/><line class="ck-minor" x1="5.58" y1="18.48" x2="3.89" y2="18.31"/><line class="ck-minor" x1="5.82" y1="16.99" x2="4.15" y2="16.63"/><line class="ck-minor" x1="6.21" y1="15.52" x2="4.59" y2="14.99"/><line class="ck-minor" x1="6.75" y1="14.10" x2="5.20" y2="13.41"/><line class="ck-major" x1="8.40" y1="13.30" x2="5.97" y2="11.90"/><line class="ck-minor" x1="8.27" y1="11.48" x2="6.89" y2="10.48"/><line class="ck-minor" x1="9.22" y1="10.30" x2="7.96" y2="9.16"/><line class="ck-minor" x1="10.30" y1="9.22" x2="9.16" y2="7.96"/><line class="ck-minor" x1="11.48" y1="8.27" x2="10.48" y2="6.89"/><line class="ck-major" x1="13.30" y1="8.40" x2="11.90" y2="5.97"/><line class="ck-minor" x1="14.10" y1="6.75" x2="13.41" y2="5.20"/><line class="ck-minor" x1="15.52" y1="6.21" x2="14.99" y2="4.59"/><line class="ck-minor" x1="16.99" y1="5.82" x2="16.63" y2="4.15"/><line class="ck-minor" x1="18.48" y1="5.58" x2="18.31" y2="3.89"/><line class="ck-hour" x1="20" y1="21.5" x2="20" y2="11.5" transform="rotate(359.5 20 20)"/><line class="ck-minute" x1="20" y1="22" x2="20" y2="6.6" transform="rotate(354 20 20)"/><circle cx="20" cy="20" r="1.8" fill="#e8c36a"/></svg>`;
function nyeClockHTML(extra) {
  return `<figure class="nye-clock${extra || ""}"><svg class="nye-clock-svg" viewBox="0 0 120 120" aria-hidden="true" focusable="false"><defs><radialGradient id="cg2" cx="50%" cy="42%" r="60%"><stop offset="0" stop-color="#16305a"/><stop offset="1" stop-color="#081530"/></radialGradient></defs><circle class="ck-glow" cx="60" cy="60" r="57"/><circle cx="60" cy="60" r="56" fill="none" stroke="#e8c36a" stroke-width="3.2"/><circle cx="60" cy="60" r="52.5" fill="url(#cg2)"/><circle cx="60" cy="60" r="49.5" fill="none" stroke="#e8c36a" stroke-opacity="0.35" stroke-width="0.8"/><line class="ck-major" x1="60.00" y1="18.50" x2="60.00" y2="12.00"/><line class="ck-minor" x1="64.65" y1="15.74" x2="65.02" y2="12.26"/><line class="ck-minor" x1="69.25" y1="16.47" x2="69.98" y2="13.05"/><line class="ck-minor" x1="73.75" y1="17.68" x2="74.83" y2="14.35"/><line class="ck-minor" x1="78.10" y1="19.35" x2="79.52" y2="16.15"/><line class="ck-major" x1="80.75" y1="24.06" x2="84.00" y2="18.43"/><line class="ck-minor" x1="86.16" y1="24.00" x2="88.21" y2="21.17"/><line class="ck-minor" x1="89.78" y1="26.93" x2="92.12" y2="24.33"/><line class="ck-minor" x1="93.07" y1="30.22" x2="95.67" y2="27.88"/><line class="ck-minor" x1="96.00" y1="33.84" x2="98.83" y2="31.79"/><line class="ck-major" x1="95.94" y1="39.25" x2="101.57" y2="36.00"/><line class="ck-minor" x1="100.65" y1="41.90" x2="103.85" y2="40.48"/><line class="ck-minor" x1="102.32" y1="46.25" x2="105.65" y2="45.17"/><line class="ck-minor" x1="103.53" y1="50.75" x2="106.95" y2="50.02"/><line class="ck-minor" x1="104.26" y1="55.35" x2="107.74" y2="54.98"/><line class="ck-major" x1="101.50" y1="60.00" x2="108.00" y2="60.00"/><line class="ck-minor" x1="104.26" y1="64.65" x2="107.74" y2="65.02"/><line class="ck-minor" x1="103.53" y1="69.25" x2="106.95" y2="69.98"/><line class="ck-minor" x1="102.32" y1="73.75" x2="105.65" y2="74.83"/><line class="ck-minor" x1="100.65" y1="78.10" x2="103.85" y2="79.52"/><line class="ck-major" x1="95.94" y1="80.75" x2="101.57" y2="84.00"/><line class="ck-minor" x1="96.00" y1="86.16" x2="98.83" y2="88.21"/><line class="ck-minor" x1="93.07" y1="89.78" x2="95.67" y2="92.12"/><line class="ck-minor" x1="89.78" y1="93.07" x2="92.12" y2="95.67"/><line class="ck-minor" x1="86.16" y1="96.00" x2="88.21" y2="98.83"/><line class="ck-major" x1="80.75" y1="95.94" x2="84.00" y2="101.57"/><line class="ck-minor" x1="78.10" y1="100.65" x2="79.52" y2="103.85"/><line class="ck-minor" x1="73.75" y1="102.32" x2="74.83" y2="105.65"/><line class="ck-minor" x1="69.25" y1="103.53" x2="69.98" y2="106.95"/><line class="ck-minor" x1="64.65" y1="104.26" x2="65.02" y2="107.74"/><line class="ck-major" x1="60.00" y1="101.50" x2="60.00" y2="108.00"/><line class="ck-minor" x1="55.35" y1="104.26" x2="54.98" y2="107.74"/><line class="ck-minor" x1="50.75" y1="103.53" x2="50.02" y2="106.95"/><line class="ck-minor" x1="46.25" y1="102.32" x2="45.17" y2="105.65"/><line class="ck-minor" x1="41.90" y1="100.65" x2="40.48" y2="103.85"/><line class="ck-major" x1="39.25" y1="95.94" x2="36.00" y2="101.57"/><line class="ck-minor" x1="33.84" y1="96.00" x2="31.79" y2="98.83"/><line class="ck-minor" x1="30.22" y1="93.07" x2="27.88" y2="95.67"/><line class="ck-minor" x1="26.93" y1="89.78" x2="24.33" y2="92.12"/><line class="ck-minor" x1="24.00" y1="86.16" x2="21.17" y2="88.21"/><line class="ck-major" x1="24.06" y1="80.75" x2="18.43" y2="84.00"/><line class="ck-minor" x1="19.35" y1="78.10" x2="16.15" y2="79.52"/><line class="ck-minor" x1="17.68" y1="73.75" x2="14.35" y2="74.83"/><line class="ck-minor" x1="16.47" y1="69.25" x2="13.05" y2="69.98"/><line class="ck-minor" x1="15.74" y1="64.65" x2="12.26" y2="65.02"/><line class="ck-major" x1="18.50" y1="60.00" x2="12.00" y2="60.00"/><line class="ck-minor" x1="15.74" y1="55.35" x2="12.26" y2="54.98"/><line class="ck-minor" x1="16.47" y1="50.75" x2="13.05" y2="50.02"/><line class="ck-minor" x1="17.68" y1="46.25" x2="14.35" y2="45.17"/><line class="ck-minor" x1="19.35" y1="41.90" x2="16.15" y2="40.48"/><line class="ck-major" x1="24.06" y1="39.25" x2="18.43" y2="36.00"/><line class="ck-minor" x1="24.00" y1="33.84" x2="21.17" y2="31.79"/><line class="ck-minor" x1="26.93" y1="30.22" x2="24.33" y2="27.88"/><line class="ck-minor" x1="30.22" y1="26.93" x2="27.88" y2="24.33"/><line class="ck-minor" x1="33.84" y1="24.00" x2="31.79" y2="21.17"/><line class="ck-major" x1="39.25" y1="24.06" x2="36.00" y2="18.43"/><line class="ck-minor" x1="41.90" y1="19.35" x2="40.48" y2="16.15"/><line class="ck-minor" x1="46.25" y1="17.68" x2="45.17" y2="14.35"/><line class="ck-minor" x1="50.75" y1="16.47" x2="50.02" y2="13.05"/><line class="ck-minor" x1="55.35" y1="15.74" x2="54.98" y2="12.26"/><text class="ck-num" x="60" y="27">12</text><text class="ck-num" x="95" y="64.5">3</text><text class="ck-num" x="60" y="102">6</text><text class="ck-num" x="25" y="64.5">9</text><line class="ck-hour" x1="60" y1="66" x2="60" y2="33" transform="rotate(359.5 60 60)"/><line class="ck-minute" x1="60" y1="68" x2="60" y2="19" transform="rotate(354 60 60)"/><circle cx="60" cy="60" r="3.6" fill="#e8c36a"/><circle cx="60" cy="60" r="1.5" fill="#081530"/></svg><figcaption><span class="nye-date">31 December 2028</span><span class="nye-time">11:59 pm</span></figcaption></figure>`;
}


// 2029 Bicentenary Edition: the Bell Tower at night as the main image, and a picture for each region.
const BELL_TOWER = {
  src: "images/perth-au-the-bell-tower-2019-0320-4.jpg",
  alt: "The Bell Tower, home of the Swan Bells, at Barrack Square, Perth, at night, lit green and red.",
  shortCredit: "The Bell Tower, Perth, at night. Photograph: Dietmar Rabich, 2019. CC BY-SA 4.0.",
  creditEntry: {
    src: "images/perth-au-the-bell-tower-2019-0320-4.jpg#hero",
    caption: "The main image on the home page and the cover. The Bell Tower, home of the Swan Bells, at Barrack Square, Perth, at night.",
    credit: "Photograph: Dietmar Rabich, 4 October 2019.",
    licence: "CC BY-SA 4.0.",
    sourceUrl: "https://commons.wikimedia.org/wiki/File:Perth_(AU),_The_Bell_Tower_--_2019_--_0320-4.jpg"
  }
};

const REGION_PHOTOS = {
  "great-southern": {"src": "images/memorial-great-southern.jpg", "alt": "Bronze horsemen of the Desert Mounted Corps Memorial silhouetted against a blue sky, with the Australian flag.", "caption": "The Desert Mounted Corps Memorial on Mount Clarence, Albany.", "credit": "Photograph: Calistemon, 23 April 2022. Cropped.", "licence": "CC BY-SA 4.0", "sourceUrl": "https://commons.wikimedia.org/wiki/File:Desert_Mounted_Corps_Memorial,_Albany,_April_2022_01.jpg", "pos": "50% 50%", "bannerPos": "50% 20%"},
  "fremantle": {"src": "images/memorial-fremantle.jpg", "alt": "A bronze fisherman leaning over a cray pot, with a blue fishing boat and the harbour behind.", "caption": "A bronze fisherman hauling a pot, part of To the Fishermen, Fremantle.", "credit": "Photograph: BPUltimate98, 26 August 2019. Cropped.", "licence": "CC BY-SA 4.0", "sourceUrl": "https://commons.wikimedia.org/wiki/File:Fisherman_Statue_Fremantle.jpg", "pos": "50% 50%", "bannerPos": "50% 50%"},
  "perth": {"src": "images/memorial-perth.jpg", "alt": "A bronze of two prospectors, one kneeling and one standing, outside the Perth Mint.", "caption": "The Strike, by Greg James, outside the Perth Mint.", "credit": "Photograph: Alexey V. Kurochkin, 29 October 2019. Cropped.", "licence": "CC BY-SA 4.0", "sourceUrl": "https://commons.wikimedia.org/wiki/File:Statue_The_Strike_by_Greg_James_near_Perth_Mint_(IMGP7557p1).jpg", "pos": "50% 50%", "bannerPos": "50% 50%"},
  "murray": {"src": "images/memorial-murray.jpg", "alt": "A tall grey stone Celtic cross against a blue sky with white clouds.", "caption": "The Coolup War Memorial, a plain Celtic cross unveiled in 1924.", "credit": "Photograph: Calistemon, 20 December 2023. Cropped.", "licence": "CC BY-SA 4.0", "sourceUrl": "https://commons.wikimedia.org/wiki/File:Coolup_War_Memorial,_December_2023_02.jpg", "pos": "50% 50%", "bannerPos": "50% 15%"},
  "south-west": {"src": "images/memorial-south-west.jpg", "alt": "The green bronze head of Nicolas Baudin, with the sea and Busselton Jetty behind.", "caption": "The bronze bust of Nicolas Baudin on the Busselton foreshore.", "credit": "Photograph: Kgbo, 27 June 2022. Cropped.", "licence": "CC BY-SA 4.0", "sourceUrl": "https://commons.wikimedia.org/wiki/File:Nicolas_Baudin_Bust,_Busselton,_WA,_2022,_01.jpg", "pos": "50% 50%", "bannerPos": "50% 35%"},
  "geraldton": {"src": "images/memorial-geraldton.jpg", "alt": "The openwork steel Dome of Souls on white columns above the sea at the HMAS Sydney II Memorial.", "caption": "The Dome of Souls at the HMAS Sydney II Memorial, Geraldton.", "credit": "Photograph: DaHuzyBru, 20 October 2023. Cropped.", "licence": "CC BY-SA 4.0", "sourceUrl": "https://commons.wikimedia.org/wiki/File:HMAS_Sydney_II_Memorial,_Geraldton,_October_2023_06.jpg", "pos": "50% 50%", "bannerPos": "50% 30%"},
  "pilbara": {"src": "images/memorial-pilbara.jpg", "alt": "A bronze dog standing on a large red rock.", "caption": "The Red Dog statue at the entrance to Dampier.", "credit": "Photograph: Nachoman-au, 31 July 2003. Cropped.", "licence": "CC BY-SA 3.0", "sourceUrl": "https://commons.wikimedia.org/wiki/File:Dampier_Red_Dog,_Western_Australia.jpg", "pos": "50% 50%", "bannerPos": "50% 0%"},
  "kimberley": {"src": "images/memorial-kimberley.jpg", "alt": "Three bronze men on red stone plinths under a blue sky.", "caption": "The Cultured Pearl Memorial in Chinatown, Broome, honouring Tokuichi Kuribayashi, Hiroshi Iwaki and Keith Dureau.", "credit": "Photograph: Rocket910, 26 September 2018. Cropped.", "licence": "CC BY-SA 4.0", "sourceUrl": "https://commons.wikimedia.org/wiki/File:Chinatown_statues,_Broome,_Western_Australia_01.jpg", "pos": "50% 50%", "bannerPos": "50% 15%"},
  "goldfields": {"src": "images/memorial-goldfields.jpg", "alt": "A bronze of a seated bearded prospector in a hat, on Hannan Street.", "caption": "The Paddy Hannan bronze on Hannan Street, Kalgoorlie.", "credit": "Photograph: SurveyorMJF, 30 May 2016. Cropped.", "licence": "CC BY-SA 4.0", "sourceUrl": "https://commons.wikimedia.org/wiki/File:Paddy_Hannan_by_John_McLeod.jpg", "pos": "50% 50%", "bannerPos": "50% 50%"},
  "collie": {"src": "images/memorial-collie.jpg", "alt": "A bronze pit pony with a coal skip and a bronze miner.", "caption": "The bronze pit pony at the old Western Collieries No. 1 Mine entrance, Collie.", "credit": "Photograph: Calistemon, 11 April 2022. Cropped.", "licence": "CC BY-SA 4.0", "sourceUrl": "https://commons.wikimedia.org/wiki/File:Coal_Mining_Memorial,_Collie,_April_2022.jpg", "pos": "50% 50%", "bannerPos": "50% 50%"},
  "wheatbelt": {"src": "images/memorial-wheatbelt.jpg", "alt": "A large bronze dog sitting under trees, with dappled light across its back.", "caption": "The Corrigin dog monument, beside the dog cemetery at Corrigin.", "credit": "Photograph: Gnangarra, 18 March 2006. Cropped.", "licence": "CC BY 2.5 AU", "sourceUrl": "https://commons.wikimedia.org/wiki/File:Corrigin_dog.jpg", "pos": "85% 50%", "bannerPos": "50% 10%"}
};

function findRegionPoint(regionId, pointId) {
  const region = regions[regionId];
  if (!region || !region.sections) return null;
  for (const section of region.sections) {
    for (const point of section.points) if (point.id === pointId) return point;
  }
  return null;
}

function regionPhoto(id) {
  return REGION_PHOTOS[id] || null;
}

// Small stopped clock badge: 11:59 pm, 31 December 2028.
function clockBadgeHTML() {
  return '<div class="clock-badge">' + NYE_CLOCK_SMALL + '<span class="clock-badge-text"><span class="nye-date">31 December 2028</span><span class="nye-time">11:59 pm</span></span></div>';
}


// 2029 Bicentenary Edition: a picture banner at the top of each region page and gallery.
function addRegionBanner(id) {
  const pic = regionPhoto(id);
  const shellEl = app.querySelector(".shell");
  if (!pic || !shellEl || shellEl.querySelector(".region-banner")) return;
  const fig = document.createElement("figure");
  fig.className = "region-banner";
  fig.innerHTML = '<img src="' + esc(pic.src) + '" alt="' + esc(pic.alt || "") + '" style="object-position:' + esc(pic.bannerPos || pic.pos || "50% 50%") + '">' +
    (pic.caption ? '<figcaption>' + esc(pic.caption) + '</figcaption>' : "");
  const head = shellEl.querySelector(".page-head");
  if (head) head.insertAdjacentElement("afterend", fig);
  else shellEl.insertBefore(fig, shellEl.firstChild);
}

renderRegion = (function (original) {
  return function (id) {
    original(id);
    bindTimeline();
    addRegionBanner(id);
  };
})(renderRegion);

renderGallery = (function (original) {
  return function (id) {
    original(id);
    addRegionBanner(id);
  };
})(renderGallery);

const ERAS = [
  { label: "Deep Time", range: "Before the ships", test: (p, s) => s === "deep" },
  { label: "Out of Bounds", range: "Before 1829", test: (p, s) => s !== "deep" && yearOf(p) < 1829 },
  { label: "1829 to 1899", range: "The colony", test: (p, s) => s !== "deep" && yearOf(p) >= 1829 && yearOf(p) < 1900 },
  { label: "1900 to 1949", range: "Federation and the wars", test: (p, s) => s !== "deep" && yearOf(p) >= 1900 && yearOf(p) < 1950 },
  { label: "1950 to 1999", range: "Booms and change", test: (p, s) => s !== "deep" && yearOf(p) >= 1950 && yearOf(p) < 2000 },
  { label: "2000 to 2026", range: "Our time", test: (p, s) => s !== "deep" && yearOf(p) >= 2000 },
  { label: "All", range: "Every story", test: () => true }
];
let eraIndex = ERAS.length - 1;

function yearOf(point) {
  const n = parseInt(String(point.sort || "0"), 10);
  return Number.isNaN(n) ? 0 : n;
}

function eraOf(point, sectionId) {
  for (let i = 0; i < ERAS.length - 1; i += 1) {
    if (ERAS[i].test(point, sectionId)) return i;
  }
  return ERAS.length - 2;
}

function sliderHTML() {
  const ticks = ERAS.map((era, i) => `<button type="button" class="era-tick" data-era="${i}">${esc(era.label)}</button>`).join("");
  return `<div class="time-slider" id="timeSlider">
    <div class="era-readout" aria-live="polite"><strong id="eraLabel"></strong><span id="eraRange"></span></div>
    <input type="range" id="eraRange_" min="0" max="${ERAS.length - 1}" step="1" value="${eraIndex}" aria-label="Slide through time">
    <div class="era-ticks">${ticks}</div>
    <ul class="era-stops" id="eraStops"></ul>
  </div>`;
}

function bindSlider(zoomed) {
  const input = document.getElementById("eraRange_");
  if (!input) return;
  const rows = allPoints();
  function update(index) {
    eraIndex = index;
    input.value = String(index);
    input.style.setProperty("--fill", `${(index / (ERAS.length - 1)) * 100}%`);
    const all = index === ERAS.length - 1;
    const era = ERAS[index];
    const upTo = rows.filter((row) => all || eraOf(row.point, row.section.id) <= index);
    const inEra = rows.filter((row) => all || eraOf(row.point, row.section.id) === index);
    document.getElementById("eraLabel").textContent = era.label;
    document.getElementById("eraRange").textContent = all
      ? `${era.range} · ${rows.length} stories`
      : `${era.range} · ${inEra.length} new, ${upTo.length} so far`;
    document.querySelectorAll(".era-tick").forEach((tick) => {
      tick.classList.toggle("on", Number(tick.dataset.era) === index);
    });
    const counts = {};
    const fresh = {};
    upTo.forEach((row) => { counts[row.region.id] = (counts[row.region.id] || 0) + 1; });
    inEra.forEach((row) => { fresh[row.region.id] = true; });
    document.querySelectorAll("#mapFrame path.map-region").forEach((path) => {
      const id = path.dataset.region;
      const n = counts[id] || 0;
      path.style.fillOpacity = n ? (fresh[id] ? "0.95" : "0.6") : "0.12";
      path.classList.toggle("lit", !!fresh[id] && !all);
    });
    document.querySelectorAll("#mapFrame .badge").forEach((badge) => {
      const id = badge.dataset.region;
      const n = counts[id] || 0;
      badge.classList.toggle("dim", !n);
      badge.classList.toggle("fresh", !!fresh[id] && !all);
      badge.setAttribute("data-count", n ? String(n) : "");
    });
    const list = document.getElementById("eraStops");
    const shown = (all ? [] : inEra)
      .slice()
      .sort((a, b) => String(a.point.sort).localeCompare(String(b.point.sort)));
    list.innerHTML = shown.map((row) => `<li><a href="#/region/${esc(row.region.id)}/${esc(row.point.id)}">
        ${row.point.image ? `<img src="${esc(row.point.image.src)}" alt="" loading="lazy">` : `<span class="chip-blank"></span>`}
        <span><small>${esc(row.point.dateLabel)} · ${esc(row.region.shortName)}</small>${esc(row.point.title)}</span>
      </a></li>`).join("");
    list.hidden = !shown.length;
  }
  input.addEventListener("input", () => update(Number(input.value)));
  document.querySelectorAll(".era-tick").forEach((tick) => {
    tick.addEventListener("click", () => update(Number(tick.dataset.era)));
  });
  update(eraIndex);
}

function renderCover() {
  document.title = "Historical Hindsights: 2029 Bicentenary Edition";
  app.innerHTML = `<div class="cover-screen cover-photo-screen">
    <div class="cover-hero hero-photo">
      <img class="hero-photo-img" src="${BELL_TOWER.src}" alt="${esc(BELL_TOWER.alt)}" fetchpriority="high">
      <div class="hero-photo-shade" aria-hidden="true"></div>
      <div class="cover-edition hero-photo-body">
        ${clockBadgeHTML()}
        <p class="edition-badge"><span>2029 Bicentenary Edition</span></p>
        <h1>Historical Hindsights</h1>
        <p class="years-line"><span>1829</span><span class="yy-track" aria-hidden="true"></span><span>2029</span></p>
      </div>
      <p class="hero-photo-credit">${esc(BELL_TOWER.shortCredit)}</p>
    </div>
    <p class="cover-blurb">A region-by-region guide to Western Australia's statues, murals, memorials and the stories they hold.</p>
    <p class="dedication">For Declan and Kate — intrepid travellers who know that the best part of any journey is stopping to see what a place has to say.</p>
    <div class="cover-actions">
      <a class="primary cover-go" href="#/">Open the map</a>
      <a class="ghost" href="#/whole">Whole State timeline</a>
    </div>
    <figure class="cover-original">
    <img class="cover-img" src="images/cover-web.jpg" alt="Historical Hindsights. Settlement from Deep Time to Quick Time. A stereoscope holds a card of the Waiting Woman at the HMAS Sydney II Memorial in Geraldton, in front of an outline of Western Australia.">
    <figcaption>The book cover</figcaption>
    </figure>
    <p class="fine cover-credit">Cover photographs: Holmes stereoscope by Dave Pape, public domain. HMAS Sydney II Memorial, Geraldton, by DaHuzyBru, CC BY-SA 4.0. <a href="#/credits">Image credits</a></p>
  </div>`;
}

boot();


/* ---------- Region gallery: one region's Arty Facts as pictures ---------- */
let pickedRegion = null;

function regionPoints(region) {
  const rows = [];
  region.sections.forEach((section) => {
    section.points.forEach((point) => rows.push({ section, point }));
  });
  return rows;
}

function regionCount(region) {
  const rows = regionPoints(region);
  return { total: rows.length, photos: rows.filter((r) => r.point.image).length };
}

function bindMapPick() {
  document.querySelectorAll("#mapFrame [data-pick]").forEach((el) => {
    el.addEventListener("click", (event) => {
      event.preventDefault();
      pickedRegion = el.getAttribute("data-pick");
      showRegionPanel();
      const panel = document.getElementById("regionPanel");
      if (panel) panel.scrollIntoView({ behavior: "smooth", block: "center" });
    });
  });
}

function showRegionPanel() {
  const panel = document.getElementById("regionPanel");
  if (!panel) return;
  document.querySelectorAll("#mapFrame path.map-region").forEach((path) => {
    path.classList.toggle("picked", path.dataset.region === pickedRegion);
  });
  document.querySelectorAll("#mapFrame .badge").forEach((badge) => {
    badge.classList.toggle("picked", badge.dataset.region === pickedRegion);
  });
  const region = pickedRegion && regions[pickedRegion];
  if (!region) {
    panel.innerHTML = `<p class="panel-hint">Tap a region on the map to see its Arty Facts.</p>`;
    return;
  }
  if (region.status !== "ready") {
    panel.innerHTML = `<p class="panel-name">${esc(numLabel(region))}. ${esc(region.name)}</p><p class="panel-hint">Coming soon.</p>`;
    return;
  }
  const c = regionCount(region);
  panel.innerHTML = `<p class="panel-name">${esc(numLabel(region))}. ${esc(region.name)}</p>
    <p class="panel-hint">${c.total} Arty Facts, ${c.photos} with photographs.</p>
    <a class="primary region-go" href="#/region/${esc(region.id)}/gallery">See the ${esc(region.shortName)} pictures</a>
    <a class="text-link" href="#/region/${esc(region.id)}">Or read the timeline list</a>`;
}

function sortKey(point) {
  const text = String(point.sort || "0");
  const year = parseInt(text, 10) || 0;
  const m = text.match(/^-?\d+-(\d\d)-(\d\d)/);
  return year * 10000 + (m ? Number(m[1]) * 100 + Number(m[2]) : 0);
}

function chronological(region) {
  return regionPoints(region)
    .map((row, order) => ({ ...row, order }))
    .sort((x, y) => (sortKey(x.point) - sortKey(y.point)) || (x.order - y.order));
}

function renderGallery(id) {
  const region = regions[id];
  if (!region || region.status !== "ready") return renderRegion(id);
  document.title = `${region.shortName}, in pictures — Historical Hindsights`;
  const c = regionCount(region);
  const ordered = chronological(region);
  const rows = ordered.filter((row) => !row.point.folklore).concat(ordered.filter((row) => row.point.folklore));
  const folkloreEra = { label: "Folklore and legends", range: "Stories that are not proven" };
  const galleryEra = (index) => index === ERAS.length ? folkloreEra : ERAS[index];
  const items = [];
  const eraSeen = [];
  let last = -1;
  const cards = rows.map((row, i) => {
    const point = row.point;
    const href = `#/region/${esc(region.id)}/${esc(point.id)}`;
    const era = point.folklore ? ERAS.length : eraOf(point, row.section.id);
    let divider = "";
    if (era !== last) {
      last = era;
      eraSeen.push({ era, id: `era-${era}` });
      divider = `<h2 class="era-divider" id="era-${era}">${esc(galleryEra(era).label)}<small>${esc(galleryEra(era).range)}</small></h2>`;
    }
    let media;
    if (point.image) {
      const index = items.length;
      items.push({ ...point.image, title: point.title, href });
      media = `<button type="button" class="story-photo" data-gallery-index="${index}" aria-label="Full screen and zoom: ${esc(point.title)}">
        <img src="${esc(point.image.src)}" alt="${esc(point.image.alt)}" loading="lazy">
        <span class="zoom-cue" aria-hidden="true">Zoom</span>
      </button>
      <p class="story-caption">${esc(point.image.caption)}</p>`;
    } else {
      media = placeholderHTML(point, "card");
    }
    return `${divider}<article class="story-card">
      <p class="step">${i + 1} of ${rows.length}</p>
      ${media}
      <div class="story-card-text">
        <p class="when">${esc(point.dateLabel)}${point.place ? ` · ${esc(point.place)}` : ""}</p>
        <h3>${esc(point.title)}</h3>
        <p class="hook">${esc(point.hook)}</p>
        ${(point.more || []).map((para) => `<p class="more-line">${esc(para)}</p>`).join("")}
        ${mapsButton(point)}
        ${(point.links || []).length ? `<p class="card-links"><span>Sources:</span> ${point.links.map((link) => link.url ? `<a href="${esc(link.url)}" target="_blank" rel="noopener noreferrer">${esc(link.label)}</a>` : `<span>${esc(link.label)}</span>`).join(" · ")}</p>` : ""}
        ${readWithKidsHTML(point, region.id)}
        <p class="tag-row"><span class="tag">${(point.folklore ? 'Folklore and legends' : 'Arty Facts')}</span> <a class="text-link" href="${href}">Open this story on its own page</a></p>
      </div>
    </article>`;
  }).join("");
  const jump = eraSeen.length > 1
    ? `<nav class="era-jump" aria-label="Jump to a time">${eraSeen.map((e) => `<a href="#/region/${esc(region.id)}/gallery" data-jump="${e.id}">${esc(galleryEra(e.era).label)}</a>`).join("")}</nav>`
    : "";
  app.innerHTML = `<div class="shell wide">
    <a class="back" href="#/">Contents</a>
    <header class="page-head">
      <p class="eyebrow">${esc(numLabel(region))}. ${esc(region.shortName)} · Arty Facts, in time order</p>
      <h1>${esc(region.name)}</h1>
      <p class="deck">${c.total} Arty Facts from the earliest to the latest, ${c.photos} with photographs. Tap any picture to see it full screen and zoom in.</p>
      <p><a class="text-link" href="#/region/${esc(region.id)}">Timeline list instead</a></p>
    </header>
    ${jump}
    <div class="story-stream">${cards}</div>
  </div>
  <div class="dock"><a class="ghost" href="#/">Back to contents</a><a class="primary" href="#/whole">Whole State timeline</a></div>`;
  app.querySelectorAll("[data-gallery-index]").forEach((button) => {
    button.addEventListener("click", () => openLightbox(items, Number(button.dataset.galleryIndex), button));
  });
  app.querySelectorAll("[data-jump]").forEach((link) => {
    link.addEventListener("click", (event) => {
      event.preventDefault();
      const target = document.getElementById(link.dataset.jump);
      if (target) target.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  });
  window.scrollTo(0, 0);
}

/* ---------- Full-screen picture viewer ---------- */
let lightboxState = null;

function openLightbox(items, index, opener) {
  closeLightbox(true);
  const state = { items, index, scale: 1, x: 0, y: 0, opener, pointers: new Map(), pinch: 0, drag: null, moved: false, lastTap: 0, showCaption: true };
  lightboxState = state;
  const box = document.createElement("div");
  box.id = "lightbox";
  box.className = "lightbox";
  box.setAttribute("role", "dialog");
  box.setAttribute("aria-modal", "true");
  box.setAttribute("aria-label", "Picture viewer");
  box.innerHTML = `<div class="lb-bar">
      <span class="lb-count" id="lbCount"></span>
      <span class="lb-tools">
        <button type="button" id="lbOut" aria-label="Zoom out">−</button>
        <button type="button" id="lbIn" aria-label="Zoom in">+</button>
        <button type="button" id="lbFit" aria-label="Back to full picture">Fit</button>
        <button type="button" id="lbInfo" aria-pressed="true">Caption</button>
        <button type="button" id="lbClose" aria-label="Close picture viewer">Close</button>
      </span>
    </div>
    <div class="lb-stage" id="lbStage"><img id="lbImg" alt="" draggable="false"></div>
    <button type="button" class="lb-nav lb-prev" id="lbPrev" aria-label="Previous picture">‹</button>
    <button type="button" class="lb-nav lb-next" id="lbNext" aria-label="Next picture">›</button>
    <div class="lb-caption" id="lbCaption"></div>`;
  document.body.appendChild(box);
  document.body.classList.add("lb-open");
  state.box = box;
  state.stage = box.querySelector("#lbStage");
  state.img = box.querySelector("#lbImg");

  box.querySelector("#lbClose").addEventListener("click", () => closeLightbox());
  box.querySelector("#lbIn").addEventListener("click", () => lbZoom(1.6));
  box.querySelector("#lbOut").addEventListener("click", () => lbZoom(1 / 1.6));
  box.querySelector("#lbFit").addEventListener("click", () => lbReset());
  box.querySelector("#lbPrev").addEventListener("click", () => lbGo(-1));
  box.querySelector("#lbNext").addEventListener("click", () => lbGo(1));
  box.querySelector("#lbInfo").addEventListener("click", (event) => {
    state.showCaption = !state.showCaption;
    event.currentTarget.setAttribute("aria-pressed", String(state.showCaption));
    box.classList.toggle("no-caption", !state.showCaption);
  });
  state.stage.addEventListener("wheel", (event) => {
    event.preventDefault();
    lbZoom(event.deltaY < 0 ? 1.2 : 1 / 1.2, event.clientX, event.clientY);
  }, { passive: false });
  state.stage.addEventListener("pointerdown", lbPointerDown);
  state.stage.addEventListener("pointermove", lbPointerMove);
  state.stage.addEventListener("pointerup", lbPointerUp);
  state.stage.addEventListener("pointercancel", lbPointerUp);
  box.addEventListener("keydown", lbKey);
  state.hashHandler = () => closeLightbox(true);
  window.addEventListener("hashchange", state.hashHandler);
  lbShow(index);
  box.querySelector("#lbClose").focus();
}

function lbShow(index) {
  const state = lightboxState;
  if (!state) return;
  const n = state.items.length;
  state.index = (index + n) % n;
  const item = state.items[state.index];
  state.img.src = item.src;
  state.img.alt = item.alt || "";
  lbReset();
  const link = item.href ? `<a class="lb-story" href="${esc(item.href)}">Read the story</a>` : "";
  document.getElementById("lbCaption").innerHTML = `${item.title ? `<strong>${esc(item.title)}</strong>` : ""}
    <span>${esc(item.caption)}</span>
    <span class="lb-credit">${esc(item.credit)}${item.licence ? ` ${esc(item.licence)}.` : ""} <a href="${esc(item.sourceUrl)}" target="_blank" rel="noopener noreferrer">Source</a></span>
    ${link}`;
  document.getElementById("lbCount").textContent = n > 1 ? `${state.index + 1} of ${n}` : "";
  state.box.classList.toggle("single", n < 2);
}

function lbGo(step) {
  if (lightboxState) lbShow(lightboxState.index + step);
}

function lbApply() {
  const s = lightboxState;
  if (!s) return;
  s.img.style.transform = `translate(${s.x}px, ${s.y}px) scale(${s.scale})`;
  s.stage.classList.toggle("zoomed", s.scale > 1.01);
  document.getElementById("lbFit").disabled = s.scale <= 1.01 && !s.x && !s.y;
}

function lbReset() {
  const s = lightboxState;
  if (!s) return;
  s.scale = 1; s.x = 0; s.y = 0;
  lbApply();
}

function lbClamp() {
  const s = lightboxState;
  const w = s.stage.clientWidth;
  const h = s.stage.clientHeight;
  const maxX = Math.max(0, (s.img.clientWidth * s.scale - w) / 2);
  const maxY = Math.max(0, (s.img.clientHeight * s.scale - h) / 2);
  s.x = Math.min(maxX, Math.max(-maxX, s.x));
  s.y = Math.min(maxY, Math.max(-maxY, s.y));
}

function lbZoom(factor, cx, cy) {
  const s = lightboxState;
  if (!s) return;
  const next = Math.min(6, Math.max(1, s.scale * factor));
  const rect = s.stage.getBoundingClientRect();
  const px = (cx ?? rect.left + rect.width / 2) - (rect.left + rect.width / 2);
  const py = (cy ?? rect.top + rect.height / 2) - (rect.top + rect.height / 2);
  const ratio = next / s.scale;
  s.x = px - (px - s.x) * ratio;
  s.y = py - (py - s.y) * ratio;
  s.scale = next;
  if (next === 1) { s.x = 0; s.y = 0; }
  lbClamp();
  lbApply();
}

function lbPointerDown(event) {
  const s = lightboxState;
  s.stage.setPointerCapture(event.pointerId);
  s.pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
  s.moved = false;
  if (s.pointers.size === 2) {
    const [a, b] = [...s.pointers.values()];
    s.pinch = Math.hypot(a.x - b.x, a.y - b.y);
    s.drag = null;
  } else {
    s.drag = { x: event.clientX, y: event.clientY, sx: s.x, sy: s.y, t: Date.now() };
  }
}

function lbPointerMove(event) {
  const s = lightboxState;
  if (!s || !s.pointers.has(event.pointerId)) return;
  s.pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
  if (s.pointers.size === 2) {
    const [a, b] = [...s.pointers.values()];
    const dist = Math.hypot(a.x - b.x, a.y - b.y);
    if (s.pinch) lbZoom(dist / s.pinch, (a.x + b.x) / 2, (a.y + b.y) / 2);
    s.pinch = dist;
    s.moved = true;
  } else if (s.drag) {
    const dx = event.clientX - s.drag.x;
    const dy = event.clientY - s.drag.y;
    if (Math.abs(dx) + Math.abs(dy) > 6) s.moved = true;
    if (s.scale > 1.01) {
      s.x = s.drag.sx + dx;
      s.y = s.drag.sy + dy;
      lbClamp();
      lbApply();
    }
  }
}

function lbPointerUp(event) {
  const s = lightboxState;
  if (!s) return;
  const wasDrag = s.drag;
  s.pointers.delete(event.pointerId);
  if (s.pointers.size < 2) s.pinch = 0;
  if (s.pointers.size === 0 && wasDrag) {
    const dx = event.clientX - wasDrag.x;
    if (!s.moved) {
      const now = Date.now();
      if (event.target === s.stage) { closeLightbox(); return; }
      if (now - s.lastTap < 320) {
        if (s.scale > 1.01) lbReset(); else lbZoom(2.5, event.clientX, event.clientY);
        s.lastTap = 0;
      } else {
        s.lastTap = now;
      }
    } else if (s.scale <= 1.01 && Math.abs(dx) > 70 && s.items.length > 1) {
      lbGo(dx < 0 ? 1 : -1);
    }
    s.drag = null;
  } else if (s.pointers.size === 1) {
    const [p] = [...s.pointers.values()];
    s.drag = { x: p.x, y: p.y, sx: s.x, sy: s.y, t: Date.now() };
  }
}

function lbKey(event) {
  const s = lightboxState;
  if (!s) return;
  if (event.key === "Escape") { event.preventDefault(); event.stopPropagation(); closeLightbox(); return; }
  if (event.key === "ArrowRight") { event.preventDefault(); lbGo(1); return; }
  if (event.key === "ArrowLeft") { event.preventDefault(); lbGo(-1); return; }
  if (event.key === "+" || event.key === "=") { event.preventDefault(); lbZoom(1.6); return; }
  if (event.key === "-") { event.preventDefault(); lbZoom(1 / 1.6); return; }
  if (event.key === "0") { event.preventDefault(); lbReset(); return; }
  if (event.key === "Tab") {
    const focusable = [...s.box.querySelectorAll("button:not([disabled]), a[href]")];
    if (!focusable.length) return;
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
    else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
  }
}

function closeLightbox(quiet) {
  const s = lightboxState;
  if (!s) return;
  window.removeEventListener("hashchange", s.hashHandler);
  s.box.remove();
  document.body.classList.remove("lb-open");
  lightboxState = null;
  if (!quiet && s.opener && document.contains(s.opener)) s.opener.focus();
}

document.addEventListener("click", (event) => {
  const hit = event.target.closest && event.target.closest(".zoom-hit");
  if (!hit) return;
  const figure = hit.closest(".figure");
  const img = hit.querySelector("img");
  const caption = figure ? figure.querySelectorAll("figcaption > span") : [];
  const link = figure ? figure.querySelector("figcaption a") : null;
  const credit = caption[1] ? caption[1].childNodes[0].textContent.trim() : "";
  openLightbox([{ src: img.getAttribute("src"), alt: img.getAttribute("alt"), caption: caption[0] ? caption[0].textContent : "", credit, licence: "", sourceUrl: link ? link.href : "" }], 0, hit);
});

/* Search across every region's cards, from the box on the Contents page. */
const SEARCH_ICON = '<svg class="search-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><circle cx="10.5" cy="10.5" r="6.5" fill="none" stroke="currentColor" stroke-width="2.4"/><line x1="15.4" y1="15.4" x2="21" y2="21" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/></svg>';
let searchQuery = "";
let searchIndex = null;

function searchBoxHTML() {
  return `<div class="search-wrap">
    <form class="search-box" role="search" aria-label="Search">
      <label class="search-label" for="searchInput">Search</label>
      <div class="search-row">
        ${SEARCH_ICON}
        <input id="searchInput" type="search" enterkeyhint="search" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="Search places, people or stories" value="${esc(searchQuery)}" aria-controls="searchResults">
        <button type="button" class="search-clear" id="searchClear" aria-label="Clear search"${searchQuery ? "" : " hidden"}>&times;</button>
      </div>
    </form>
    <div class="search-results" id="searchResults" aria-live="polite"></div>
  </div>`;
}

function searchNorm(text) {
  return String(text ?? "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[\u2018\u2019]/g, "'").replace(/\s+/g, " ");
}

// All region files are already loaded at start, so the index is built once, in memory.
function buildSearchIndex() {
  if (searchIndex) return searchIndex;
  const rows = [];
  REGION_ORDER.forEach((id) => {
    const region = regions[id];
    if (!region || !region.sections) return;
    region.sections.forEach((section) => {
      section.points.forEach((point) => {
        const anecdotes = (point.anecdotes || []).map((a) => [a.title || "", ...(a.paragraphs || [])].join(" ")).join(" ");
        const more = Array.isArray(point.more) ? point.more.join(" ") : (point.more || "");
        const title = searchNorm(point.title);
        rows.push({
          regionId: id,
          regionName: region.shortName || region.name,
          id: point.id,
          title: point.title || "",
          when: [point.dateLabel, point.place].filter(Boolean).join(" \u00b7 "),
          titleNorm: title,
          headNorm: searchNorm([point.title, point.place, point.dateLabel, region.name, region.shortName].filter(Boolean).join(" ")),
          allNorm: searchNorm([point.folklore ? 'Folklore and legends' : '', point.title, point.place, point.dateLabel, point.hook, more, anecdotes, region.name, region.shortName].filter(Boolean).join(" "))
        });
      });
    });
  });
  searchIndex = rows;
  return rows;
}

function searchCards(query) {
  const words = searchNorm(query).trim().split(" ").filter(Boolean);
  if (!words.length) return [];
  const hits = [];
  buildSearchIndex().forEach((row, order) => {
    if (!words.every((w) => row.allNorm.includes(w))) return;
    const rank = words.every((w) => row.titleNorm.includes(w)) ? 0 : words.every((w) => row.headNorm.includes(w)) ? 1 : 2;
    hits.push({ row, rank, order });
  });
  hits.sort((a, b) => a.rank - b.rank || a.order - b.order);
  return hits.map((h) => h.row);
}

function paintSearchResults() {
  const box = document.getElementById("searchResults");
  const clear = document.getElementById("searchClear");
  if (!box) return;
  if (clear) clear.hidden = !searchQuery;
  if (!searchNorm(searchQuery).trim()) { box.innerHTML = ""; return; }
  const hits = searchCards(searchQuery);
  if (!hits.length) {
    box.innerHTML = `<p class="search-count">No matching cards found</p>`;
    return;
  }
  const items = hits.map((row) => `<li><a class="search-hit" href="#/region/${esc(row.regionId)}/${esc(row.id)}">
      <strong>${esc(row.title)}</strong>
      <span class="search-hit-region">${esc(row.regionName)}</span>
      ${row.when ? `<span class="search-hit-when">${esc(row.when)}</span>` : ""}
    </a></li>`).join("");
  box.innerHTML = `<p class="search-count">${hits.length} ${hits.length === 1 ? "result" : "results"}</p><ol class="search-list">${items}</ol>`;
}

function bindSearch() {
  const input = document.getElementById("searchInput");
  const clear = document.getElementById("searchClear");
  if (!input) return;
  input.form.addEventListener("submit", (event) => { event.preventDefault(); input.blur(); });
  input.addEventListener("input", () => {
    searchQuery = input.value;
    // The phone's own clear button on a search field empties it too.
    paintSearchResults();
    showSearchResults();
  });
  clear.addEventListener("click", () => {
    searchQuery = "";
    input.value = "";
    paintSearchResults();
    input.focus();
  });
  paintSearchResults();
}

function showSearchResults() {
  const box = document.getElementById("searchResults");
  const dock = document.querySelector(".dock");
  if (!box || !box.innerHTML) return;
  const limit = window.innerHeight - (dock ? dock.offsetHeight : 0) - 12;
  const rect = box.getBoundingClientRect();
  if (rect.top > limit - 120 || rect.bottom > limit) {
    const input = document.getElementById("searchInput");
    const top = window.scrollY + input.getBoundingClientRect().top - 12;
    window.scrollTo({ top: Math.max(0, top), behavior: "smooth" });
  }
}


// Public art tours: a list of walks and drives, each with a map of numbered stops.
const TOURS_ICON = '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" focusable="false"><path d="M12 21s-6.5-6.1-6.5-11a6.5 6.5 0 0 1 13 0c0 4.9-6.5 11-6.5 11z" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="12" cy="10" r="2.4" fill="currentColor"/></svg>';

function tourStopHref(stop) {
  return stop.card ? `#/region/${esc(stop.card.region)}/${esc(stop.card.id)}` : "";
}

function renderTours() {
  if (!toursData) return renderHome();
  document.title = "Public art tours — Historical Hindsights";
  const items = toursData.tours.map((tour, i) => `<li><a class="ready" href="#/tours/${esc(tour.id)}">
      <span class="num">${i + 1}</span>
      <span class="region-copy"><strong>${esc(tour.title)}</strong><small>${esc(tour.mode)} · ${tour.stops.length} stops</small></span>
    </a></li>`).join("");
  app.innerHTML = `<div class="shell tours-page">
    <header class="page-head">
      <p class="eyebrow">Western Australia</p>
      <h1>${esc(toursData.title)}</h1>
      <p class="deck">${esc(toursData.intro)}</p>
    </header>
    <ol class="region-list tours-list">${items}</ol>
    <p class="zoom-map-back"><a class="primary" href="#/">Back to contents</a></p>
  </div>`;
}

function renderTour(id) {
  const tour = toursData && toursData.tours.find((t) => t.id === id);
  if (!tour) return renderTours();
  document.title = `${tour.title} — Historical Hindsights`;
  const stops = tour.stops.map((stop, i) => {
    const n = i + 1;
    const href = tourStopHref(stop);
    const title = href ? `<a class="tour-stop-title" href="${href}">${esc(stop.title)}</a>` : `<span class="tour-stop-title">${esc(stop.title)}</span>`;
    const action = href
      ? `<a class="tour-stop-link" href="${href}">Read the story</a>`
      : (stop.link ? `<a class="tour-stop-link" href="${esc(stop.link.url)}" target="_blank" rel="noopener noreferrer">${esc(stop.link.label)}</a>` : "");
    return `<li class="tour-stop" id="tour-stop-${n}">
      <span class="tour-stop-num" aria-hidden="true">${n}</span>
      <div class="tour-stop-body">
        <h2>${title}</h2>
        <p class="tour-stop-place">${esc(stop.place)}</p>
        ${stop.travel ? `<p class="tour-stop-travel">${esc(stop.travel)}</p>` : ""}
        ${stop.note ? `<p class="tour-stop-note">${esc(stop.note)}</p>` : ""}
        ${action ? `<p class="tour-stop-action">${action}</p>` : ""}
      </div>
    </li>`;
  }).join("");
  app.innerHTML = `<div class="shell tours-page tour-page">
    <a class="back" href="#/tours">All public art tours</a>
    <header class="page-head">
      <p class="eyebrow">Public art tours · ${esc(tour.mode)}</p>
      <h1>${esc(tour.title)}</h1>
      <p class="deck">${esc(tour.intro)}</p>
    </header>
    <section class="real-map tour-map" aria-label="Map of the stops">
      <div class="real-map-frame" id="tourMap" role="region" aria-label="Map showing the stops in order" tabindex="0"></div>
      <p class="map-note">The numbers on the map match the stops below. Tap a number to see the stop.</p>
    </section>
    <h2 class="tour-stops-heading">Stops in order</h2>
    <ol class="tour-stops">${stops}</ol>
    <p class="zoom-map-back"><a class="primary" href="#/tours">All public art tours</a></p>
  </div>`;
  drawTourMap(tour);
}

function drawTourMap(tour) {
  const el = document.getElementById("tourMap");
  if (!el) return;
  if (typeof L === "undefined") {
    el.innerHTML = '<p class="real-map-fallback">The map needs an internet connection. The stops are listed below.</p>';
    return;
  }
  const map = L.map(el, { scrollWheelZoom: false, worldCopyJump: false });
  L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
    maxZoom: 18,
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> contributors'
  }).addTo(map);
  const pts = tour.stops.map((s) => [s.lat, s.lng]);
  if (pts.length > 1) {
    L.polyline(pts, { color: "#8c3d2f", weight: 3, opacity: 0.75, dashArray: "6 8" }).addTo(map);
  }
  tour.stops.forEach((stop, i) => {
    const n = i + 1;
    const icon = L.divIcon({ className: "tour-marker", html: `<span>${n}</span>`, iconSize: [32, 32], iconAnchor: [16, 16] });
    const marker = L.marker([stop.lat, stop.lng], { icon, title: `${n}. ${stop.title}`, alt: `Stop ${n}: ${stop.title}` }).addTo(map);
    marker.bindTooltip(`${n}. ${esc(stop.title)}`, { direction: "top", offset: [0, -14] });
    marker.on("click", () => {
      const li = document.getElementById(`tour-stop-${n}`);
      if (li) li.scrollIntoView({ behavior: "smooth", block: "center" });
    });
  });
  const fit = () => {
    map.invalidateSize();
    map.fitBounds(L.latLngBounds(pts), { padding: [36, 36], maxZoom: 16 });
  };
  fit();
  map.on("focus click", () => map.scrollWheelZoom.enable());
  map.on("blur", () => map.scrollWheelZoom.disable());
  window.addEventListener("resize", () => { if (document.body.contains(el)) map.invalidateSize(); });
}
