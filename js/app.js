const REGION_ORDER = [
  "great-southern",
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
let lineState = { shown: 0, total: 0 };

// On the full state map the south-west numbers sit on top of each other.
// These are percentage-point nudges so each number can be tapped.
const FULL_NUDGE = {
  perth: { dx: 0.2, dy: -2.4 },
  murray: { dx: 2.6, dy: 0.2 },
  collie: { dx: 3.2, dy: 1.4 },
  "south-west": { dx: -0.6, dy: 2.4 }
};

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
      fetch("data/map.json").then((r) => r.json()),
      ...REGION_ORDER.map((id) => fetch(`data/${id}.json`).then((r) => r.json()))
    ]);
    mapData = map;
    loaded.forEach((region) => {
      regions[region.id] = region;
    });
    window.addEventListener("hashchange", render);
    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape" && location.hash.includes("/")) {
        const parts = location.hash.split("/");
        if (parts.length > 3) {
          location.hash = `#/region/${parts[2]}`;
        }
      }
    });
    render();
  } catch (error) {
    app.innerHTML = `<div class="shell"><h1>The companion did not load</h1><p>Open this folder with a local web server, then reload. A direct file link cannot fetch the region files.</p></div>`;
  }
}

function render() {
  const parts = (location.hash || "#/").replace(/^#/, "").split("/").filter(Boolean);
  const [head, a, b] = parts;
  if (!location.hash || head === "cover") return renderCover();
  if (!head || head === "south") return renderHome();
  if (head === "region" && a && b) return renderStory(a, b);
  if (head === "region" && a) return renderRegion(a);
  if (head === "whole") return renderWhole();
  if (head === "ending") return renderEnding();
  if (head === "credits") return renderCredits();
  renderHome();
}

function renderHome() {
  const zoomed = location.hash === "#/south";
  document.title = "Historical Hindsights";
  const list = REGION_ORDER.map((id) => {
    const region = regions[id];
    const ready = region.status === "ready";
    return `<li><a class="${ready ? "ready" : ""}" href="#/region/${esc(id)}">
      <span class="num">${region.number}</span>
      <span class="region-copy"><strong>${esc(region.name)}</strong><small>${ready ? "Open the timeline" : "Coming soon"}</small></span>
    </a></li>`;
  }).join("");

  app.innerHTML = `<div class="shell">
    <header>
      <p class="eyebrow">Western Australia</p>
      <h1>Historical Hindsights</h1>
      <p class="deck">Settlement from Deep Time to Quick Time. A companion to the public art and memorials, region by region.</p>
      <p class="deck arty-facts-line">Arty Facts are the statues, murals, museums and buildings that hold each story.</p>
    </header>
    <div class="map-block">
      <div class="map-tools">
        <button type="button" id="zoomToggle" aria-pressed="${zoomed ? "true" : "false"}">${zoomed ? "Show all of Western Australia" : "Show the south"}</button>
      </div>
      <div class="map-frame" id="mapFrame"></div>
      ${sliderHTML()}
      <p class="map-note">Numbers follow the order of settlement. Region areas are approximate. Slide through time to light up the regions with stories up to that era.</p>
    </div>
    <ol class="region-list">${list}</ol>
    <p class="fine"><a href="#/cover">Cover</a> · <a href="#/credits">Image credits</a></p>
  </div>
  <div class="dock">
    <a class="primary" href="#/whole">Whole State timeline</a>
    <a class="ghost" href="#/ending">Ending</a>
  </div>`;

  drawMap(zoomed);
  bindSlider(zoomed);
  document.getElementById("zoomToggle").addEventListener("click", () => {
    location.hash = zoomed ? "#/" : "#/south";
  });
}

function drawMap(zoomed) {
  const frame = document.getElementById("mapFrame");
  const box = zoomed ? mapData.southViewBox : mapData.viewBox;
  const [x, y, w, h] = box;
  const paths = mapData.regions.map((region) => {
    const ready = regions[region.id] && regions[region.id].status === "ready";
    const name = regions[region.id] ? regions[region.id].name : region.id;
    const delay = `${(region.number - 1) * 0.08}s`;
    return `<a href="#/region/${esc(region.id)}" aria-label="${region.number}. ${esc(name)}">
      <path class="map-region${ready ? " ready" : ""}" data-region="${esc(region.id)}" d="${region.d}" fill="${COLOURS[region.id] || "#c4b39a"}" fill-opacity="${ready ? "0.95" : "0.55"}" stroke="#241c16" stroke-width="${ready ? "0.055" : "0.03"}" style="animation-delay:${delay}"></path>
    </a>`;
  }).join("");
  const badges = mapData.regions.map((region) => {
    const ready = regions[region.id] && regions[region.id].status === "ready";
    const name = regions[region.id] ? regions[region.id].name : region.id;
    const nudge = zoomed ? null : FULL_NUDGE[region.id];
    const left = ((region.label.x - x) / w) * 100 + (nudge ? nudge.dx : 0);
    const top = ((region.label.y - y) / h) * 100 + (nudge ? nudge.dy : 0);
    if (left < -2 || left > 102 || top < -2 || top > 102) return "";
    const delay = `${(region.number - 1) * 0.08}s`;
    return `<a class="badge${ready ? " ready" : ""}" data-region="${esc(region.id)}" style="left:${left}%;top:${top}%;animation-delay:${delay}" href="#/region/${esc(region.id)}" aria-label="${region.number}. ${esc(name)}">${region.number}</a>`;
  }).join("");
  frame.innerHTML = `<svg viewBox="${x} ${y} ${w} ${h}" role="img" aria-label="Map of Western Australia divided into ten regions">
    <rect x="${x}" y="${y}" width="${w}" height="${h}" fill="#f7f1e6"></rect>
    ${paths}
  </svg>${badges}`;
}

function renderRegion(id) {
  const region = regions[id];
  if (!region) return renderHome();
  document.title = `${region.name} — Historical Hindsights`;
  if (region.status !== "ready") {
    app.innerHTML = `<div class="shell">
      <a class="back" href="#/">Map</a>
      <h1>Coming soon</h1>
      <p>${esc(region.name)} is not in the app yet.</p>
      <p><a href="#/">Back to the map</a></p>
    </div>`;
    return;
  }
  const sections = region.sections.map((section) => {
    const points = section.points.map((point) => timelineButton(region, point)).join("");
    const body = points || `<p class="fine">Nothing in this section yet.</p>`;
    return `<section class="section-block"><h2>${esc(section.title)}</h2><ol class="timeline">${body}</ol></section>`;
  }).join("");
  app.innerHTML = `<div class="shell">
    <a class="back" href="#/">Map</a>
    <header class="page-head">
      <p class="eyebrow">${region.number}. ${esc(region.shortName)}</p>
      <h1>${esc(region.name)}</h1>
      <p class="deck">${esc(region.blurb || "")}</p>
    </header>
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
    <span class="tag">Arty Facts</span>
  </button></li>`;
}

function bindTimeline() {
  app.querySelectorAll("[data-href]").forEach((button) => {
    button.addEventListener("click", () => {
      location.hash = button.getAttribute("data-href");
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
  const image = point.image ? figureHTML(point.image) : `<div class="no-photo"><p>${esc(point.noPhoto || "No open-licensed photograph of this one could be found, so it is told in words.")}</p></div>`;
  const more = (point.more || []).map((para) => `<p>${esc(para)}</p>`).join("");
  const links = (point.links || []).map((link) => `<li><a href="${esc(link.url)}" target="_blank" rel="noopener noreferrer">${esc(link.label)}</a></li>`).join("");
  const doc = point.document ? documentHTML(point.document) : "";
  app.innerHTML = `<article class="story">
    <div class="story-top">
      <a class="back" href="#/region/${esc(regionId)}">Timeline</a>
      <button type="button" class="close-button" id="closeStory">Close</button>
    </div>
    ${image}
    <div class="story-body">
      <p class="eyebrow">Arty Facts</p>
      <h1>${esc(point.title)}</h1>
      <p class="when">${esc(point.dateLabel)}${point.place ? ` · ${esc(point.place)}` : ""}</p>
      <p class="hook">${esc(point.hook)}</p>
      ${doc}
      ${more ? `<div class="more"><h2>More</h2>${more}</div>` : ""}
      ${links ? `<h2>Sources</h2><ul class="sources">${links}</ul>` : ""}
    </div>
  </article>`;
  document.getElementById("closeStory").addEventListener("click", () => {
    location.hash = `#/region/${regionId}`;
  });
  if (point.document) bindDocument(point.document);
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
    <img src="${esc(image.src)}" alt="${esc(image.alt)}">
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

function renderWhole() {
  document.title = "Whole State timeline — Historical Hindsights";
  const rows = allPoints();
  const sections = [
    { id: "deep", title: "Deep Time" },
    { id: "quick", title: "Quick Time" },
    { id: "our", title: "Our Time" }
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
    <a class="back" href="#/">Map</a>
    <header class="page-head">
      <p class="eyebrow">All regions</p>
      <h1>Whole State timeline</h1>
      <p class="deck">Stories from every region, in date order inside each section.</p>
    </header>
    ${blocks}
    <p><a href="#/ending">Ending</a></p>
  </div>`;
  bindTimeline();
}

function renderEnding() {
  document.title = "Ending — Historical Hindsights";
  const image = ENDING.image;
  app.innerHTML = `<div class="shell ending">
    <a class="back" href="#/">Map</a>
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
        if (point.document && point.document.image) add(point.document.image);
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
  const items = [...seen.values()].map((image) => `<li>
    <img src="${esc(image.src)}" alt="">
    <strong>${esc(image.caption)}</strong>
    <span class="credit">${esc(image.credit)} ${esc(image.licence || "")}</span>
    <div><a href="${esc(image.sourceUrl)}" target="_blank" rel="noopener noreferrer">Source</a></div>
  </li>`).join("");
  app.innerHTML = `<div class="shell">
    <a class="back" href="#/">Map</a>
    <h1>Image credits</h1>
    <p class="deck">Every picture is public domain or openly licensed. The state outline is derived from Natural Earth 1:50m admin-1, public domain.</p>
    <ul class="credits-list">${items}</ul>
  </div>`;
}

renderRegion = (function (original) {
  return function (id) {
    original(id);
    bindTimeline();
  };
})(renderRegion);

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
  document.title = "Historical Hindsights";
  app.innerHTML = `<div class="cover-screen">
    <img class="cover-img" src="images/cover-web.jpg" alt="Historical Hindsights. Settlement from Deep Time to Quick Time. A stereoscope holds a card of the Waiting Woman at the HMAS Sydney II Memorial in Geraldton, in front of an outline of Western Australia.">
    <div class="cover-actions">
      <a class="primary cover-go" href="#/">Open the map</a>
      <a class="ghost" href="#/whole">Whole State timeline</a>
    </div>
    <p class="fine cover-credit">Cover photographs: Holmes stereoscope by Dave Pape, public domain. HMAS Sydney II Memorial, Geraldton, by DaHuzyBru, CC BY-SA 4.0. <a href="#/credits">Image credits</a></p>
  </div>`;
}

boot();
