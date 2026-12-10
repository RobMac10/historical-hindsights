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
      <p class="map-note">Numbers follow the order of settlement. Region areas are approximate. The Goldfields timeline is ready. The other regions are still to come.</p>
    </div>
    <ol class="region-list">${list}</ol>
    <p class="fine"><a href="#/credits">Image credits</a></p>
  </div>
  <div class="dock">
    <a class="primary" href="#/whole">Whole State timeline</a>
    <a class="ghost" href="#/ending">Ending</a>
  </div>`;

  drawMap(zoomed);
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
      <path class="map-region${ready ? " ready" : ""}" d="${region.d}" fill="${COLOURS[region.id] || "#c4b39a"}" fill-opacity="${ready ? "0.95" : "0.55"}" stroke="#241c16" stroke-width="${ready ? "0.055" : "0.03"}" style="animation-delay:${delay}"></path>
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
    return `<a class="badge${ready ? " ready" : ""}" style="left:${left}%;top:${top}%;animation-delay:${delay}" href="#/region/${esc(region.id)}" aria-label="${region.number}. ${esc(name)}">${region.number}</a>`;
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
  return `<li><button type="button" data-href="#/region/${esc(region.id)}/${esc(point.id)}">
    <span class="when">${esc(point.dateLabel)}</span>
    <span class="what">${esc(point.title)}</span>
    <span class="where">${esc(point.place || "")}</span>
    ${point.evidence ? `<span class="tag">Evidence</span>` : `<span class="tag">Arty Facts</span>`}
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
  const image = figureHTML(point.image);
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
      ${point.evidence ? `<p class="eyebrow">Evidence</p>` : `<p class="eyebrow">Arty Facts</p>`}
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
      <p class="deck">Stories from every region, in date order inside each section. Nine regions are still to come, so this timeline is the Goldfields for now.</p>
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

boot();
