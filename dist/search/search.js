import { readTweaks, mountTweaks } from "./tweaks.js";
import { createScene } from "./scene.js";

const byId = (id) => document.getElementById(id);
const storageKey = "stillwater.settings.v1";
const engines = {
  duckduckgo: "https://duckduckgo.com/",
  google: "https://www.google.com/search",
  bing: "https://www.bing.com/search"
};
const scenes = ["moth", "koi", "jelly", "dragonfly", "frog", "crane", "crab", "whale"];
const defaultLinks = [
  { name: "Wikipedia", url: "https://www.wikipedia.org/" },
  { name: "YouTube", url: "https://www.youtube.com/" },
  { name: "GitHub", url: "https://github.com/" }
];
const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
const maxFileSize = 2 * 1024 * 1024;
const maxFiles = 8;
const supportedFiles = /\.(txt|md|csv|json|log|tsv|xml|ya?ml|html)$/i;
const files = new Map();
const query = byId("query");
const searchForm = byId("search-form");
const scope = byId("scope");
const results = byId("results");
const status = byId("status");
const filePicker = byId("file-picker");
const addFiles = byId("add-files");
const addLink = byId("add-link");
const settingsDialog = byId("settings");
const linkDialog = byId("link-dialog");
const scenePicker = document.querySelector(".scenes");
const preferences = loadPreferences();
const scene = createScene(byId("scene"));
let lastLocalQuery = "";
let nextFileId = 0;

function address(value) {
  const input = value.trim();
  if (/\s/u.test(input)) return null;
  const isWebUrl = /^https?:\/\//i.test(input);
  const isHost = /^(?:localhost(?=[:/?#]|$)|\[[\da-f:]+\](?=[:/?#]|$)|[^./:@?#]+(?:\.[^./:@?#]+)+(?=[:/?#]|$))/iu.test(input);
  if (!isWebUrl && !isHost) return null;
  try {
    const url = new URL(isWebUrl ? input : "https://" + input);
    return url.username || url.password ? null : url;
  } catch {
    return null;
  }
}

function loadPreferences() {
  let saved;
  try {
    saved = JSON.parse(localStorage.getItem(storageKey));
  } catch {
    saved = null;
  }
  const animalSettings = Object.fromEntries(scenes.map((animal) => {
    const savedAnimal = saved?.animalSettings?.[animal];
    const motion = savedAnimal ? savedAnimal.motion : saved?.motion;
    return [animal, {
      tweaks: readTweaks(savedAnimal ? savedAnimal.tweaks : saved?.tweaks),
      motion: typeof motion === "boolean" ? motion : null
    }];
  }));
  return {
    animalSettings,
    name: typeof saved?.name === "string" ? saved.name.trim().slice(0, 40) : "",
    engine: Object.hasOwn(engines, saved?.engine) ? saved.engine : "duckduckgo",
    scene: scenes.includes(saved?.scene) ? saved.scene : "moth",
    links: Array.isArray(saved?.links)
      ? saved.links.filter((link) => typeof link?.name === "string" && typeof link.url === "string" && address(link.url))
      : defaultLinks.map((link) => ({ ...link }))
  };
}

function savePreferences() {
  try {
    localStorage.setItem(storageKey, JSON.stringify(preferences));
    return true;
  } catch {
    status.textContent = "Browser storage is unavailable. Changes apply until you reload.";
    return false;
  }
}

function renderGreeting() {
  const hour = new Date().getHours();
  const greeting = hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";
  byId("greeting").textContent = preferences.name ? `${greeting}, ${preferences.name}.` : `${greeting}.`;
}

const tweakPanel = mountTweaks(byId("tweaks"), scene.configure);
const motionToggle = byId("motion");
let draftMotion = null;
settingsDialog.addEventListener("close", renderScene);
motionToggle.addEventListener("change", () => {
  draftMotion = motionToggle.checked;
  scene.show(preferences.scene, draftMotion);
});
byId("reset-tweaks").onclick = () => {
  tweakPanel.load({});
  scene.configure(tweakPanel.values());
  draftMotion = null;
  motionToggle.checked = !reducedMotion.matches;
  scene.show(preferences.scene, motionToggle.checked);
};
byId("copy-tweaks").onclick = async () => {
  try {
    await navigator.clipboard.writeText(JSON.stringify(tweakPanel.values(), null, 2));
    byId("copy-status").textContent = "Copied animal tweaks.";
  } catch {
    byId("copy-status").textContent = "Clipboard access is unavailable.";
  }
};

function positionSceneSelection() {
  const selected = scenePicker.querySelector("input:checked + span");
  if (!selected) return;
  const panel = scenePicker.getBoundingClientRect();
  const button = selected.parentElement.getBoundingClientRect();
  scenePicker.style.setProperty("--selection-x", (button.left - panel.left - scenePicker.clientLeft) + "px");
  scenePicker.style.setProperty("--selection-y", (button.top - panel.top - scenePicker.clientTop) + "px");
  scenePicker.style.setProperty("--selection-width", button.width + "px");
  scenePicker.style.setProperty("--selection-height", button.height + "px");
  scenePicker.classList.add("slider-ready");
}

function renderScene() {
  const { tweaks, motion } = preferences.animalSettings[preferences.scene];
  document.body.dataset.scene = preferences.scene;
  document.querySelector(`[name="scene"][value="${preferences.scene}"]`).checked = true;
  positionSceneSelection();
  scene.configure(tweaks);
  scene.show(preferences.scene, motion ?? !reducedMotion.matches);
}

function linkElement(name, url) {
  const link = document.createElement("a");
  link.textContent = name;
  link.href = url;
  link.target = "_blank";
  link.rel = "noopener noreferrer";
  return link;
}

function renderLinks() {
  const list = byId("links");
  list.replaceChildren();
  if (!preferences.links.length) {
    const item = document.createElement("li");
    item.className = "empty-links";
    item.textContent = "Add a site you want to keep handy.";
    list.append(item);
    return;
  }
  preferences.links.forEach(({ name, url }, index) => {
    const item = document.createElement("li");
    const link = linkElement("", address(url).href);
    const mark = document.createElement("span");
    mark.className = "link-mark";
    mark.setAttribute("aria-hidden", "true");
    mark.textContent = Array.from(name)[0]?.toUpperCase() || "↗";
    const label = document.createElement("span");
    label.className = "link-name";
    label.textContent = name;
    link.append(mark, label);
    const remove = document.createElement("button");
    remove.type = "button";
    remove.textContent = "×";
    remove.setAttribute("aria-label", `Remove ${name}`);
    remove.addEventListener("click", () => {
      preferences.links.splice(index, 1);
      status.textContent = `Removed ${name}.`;
      savePreferences();
      renderLinks();
      rerunLocalSearch("links");
      const next = list.querySelectorAll("button");
      (next[Math.min(index, next.length - 1)] || addLink).focus();
    });
    item.append(link, remove);
    list.append(item);
  });
}

function renderFiles() {
  const list = byId("file-list");
  list.replaceChildren();
  for (const [id, file] of files) {
    const item = document.createElement("li");
    const name = document.createElement("span");
    name.textContent = file.name;
    name.title = file.name;
    const remove = document.createElement("button");
    remove.type = "button";
    remove.textContent = "×";
    remove.setAttribute("aria-label", `Remove file ${file.name}`);
    remove.addEventListener("click", () => {
      files.delete(id);
      renderFiles();
      rerunLocalSearch("files");
      (list.querySelector("button") || addFiles).focus();
      status.textContent = `Removed ${file.name}.`;
    });
    item.append(name, remove);
    list.append(item);
  }
  list.hidden = !files.size;
}

function searchLocal(value, focus) {
  const needle = value.toLowerCase();
  const list = byId("result-list");
  list.replaceChildren();
  if (scope.value === "links") {
    for (const { name, url } of preferences.links) {
      if (!`${name} ${url}`.toLowerCase().includes(needle)) continue;
      const item = document.createElement("li");
      const detail = document.createElement("p");
      detail.textContent = url;
      item.append(linkElement(name, address(url).href), detail);
      list.append(item);
    }
  } else {
    for (const file of files.values()) {
      const match = file.folded.indexOf(needle);
      if (match < 0 && !file.name.toLowerCase().includes(needle)) continue;
      const start = Math.max(0, match - 65);
      const end = Math.max(0, match) + value.length + 105;
      const item = document.createElement("li");
      const title = document.createElement("strong");
      const snippet = document.createElement("p");
      title.textContent = file.name;
      snippet.textContent = (start ? "…" : "") + file.text.slice(start, end).trim() + (end < file.text.length ? "…" : "");
      item.append(title, snippet);
      list.append(item);
    }
  }
  if (!list.children.length) {
    const empty = document.createElement("li");
    empty.textContent = scope.value === "files" && !files.size ? "Add a text file to search its contents." : "No matches.";
    list.append(empty);
  }
  lastLocalQuery = value;
  results.hidden = false;
  if (focus) byId("results-heading").focus();
}

function rerunLocalSearch(source) {
  if (scope.value === source && lastLocalQuery) searchLocal(lastLocalQuery, false);
}

function setScope() {
  query.placeholder = { web: "Search the web or enter a URL", links: "Search your saved links", files: "Search in your text files" }[scope.value];
  query.setAttribute("aria-label", query.placeholder);
  results.hidden = true;
  lastLocalQuery = "";
}

searchForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const value = query.value.trim();
  if (!value) {
    status.textContent = "Enter something to search.";
    query.focus();
    return;
  }
  status.textContent = "";
  if (scope.value !== "web") {
    searchLocal(value, true);
    return;
  }
  let url = address(value);
  if (!url) {
    url = new URL(engines[preferences.engine]);
    url.searchParams.set("q", value);
  }
  window.open(url.href, "_blank", "noopener,noreferrer");
});

searchForm.addEventListener("click", (event) => {
  if (event.target === searchForm || event.target.closest(".search-input")) query.focus();
});
searchForm.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && !event.defaultPrevented && event.target !== scope) {
    event.preventDefault();
    event.target.blur();
  }
});
document.addEventListener("pointerdown", (event) => {
  const focused = document.activeElement;
  if (searchForm.contains(focused) && !searchForm.contains(event.target)) focused.blur();
});

scope.addEventListener("change", setScope);
addFiles.addEventListener("click", () => filePicker.click());
filePicker.addEventListener("change", async () => {
  const selected = Array.from(filePicker.files);
  filePicker.value = "";
  if (!selected.length) return;
  addFiles.disabled = true;
  const skipped = [];
  let loaded = 0;
  for (const file of selected) {
    if (files.size >= maxFiles) {
      skipped.push("Up to eight files can be loaded.");
      break;
    }
    if ((!supportedFiles.test(file.name) && !file.type.startsWith("text/")) || file.size > maxFileSize) {
      skipped.push(`${file.name} must be a text file no larger than 2 MB.`);
      continue;
    }
    try {
      const text = await file.text();
      if (text.includes("\0")) throw new Error("Binary file");
      files.set(nextFileId++, { name: file.name, text, folded: text.toLowerCase() });
      loaded += 1;
    } catch {
      skipped.push(`Could not read ${file.name} as text.`);
    }
  }
  addFiles.disabled = false;
  renderFiles();
  if (loaded) {
    scope.value = "files";
    setScope();
    query.focus();
  }
  const summary = loaded ? `Loaded ${loaded} ${loaded === 1 ? "file" : "files"} for this session.` : "";
  status.textContent = [summary, ...skipped].filter(Boolean).join(" ");
});

byId("open-settings").addEventListener("click", () => {
  const selected = document.querySelector('[name="scene"]:checked');
  const { tweaks, motion } = preferences.animalSettings[preferences.scene];
  byId("name").value = preferences.name;
  byId("engine").value = preferences.engine;
  byId("animal-tweaks-title").textContent = selected.nextElementSibling.textContent.trim() + " tweaks";
  draftMotion = motion;
  motionToggle.checked = motion ?? !reducedMotion.matches;
  tweakPanel.load(tweaks);
  byId("copy-status").textContent = "";
  settingsDialog.showModal();
});
byId("settings-form").addEventListener("submit", (event) => {
  event.preventDefault();
  preferences.animalSettings[preferences.scene] = { tweaks: tweakPanel.values(), motion: draftMotion };
  preferences.name = byId("name").value.trim();
  preferences.engine = byId("engine").value;
  status.textContent = "";
  savePreferences();
  renderGreeting();
  settingsDialog.close();
});

addLink.addEventListener("click", () => linkDialog.showModal());
const linkUrl = byId("link-url");
const linkName = byId("link-name");
linkUrl.addEventListener("input", () => linkUrl.setCustomValidity(""));
linkName.addEventListener("input", () => linkName.setCustomValidity(""));
byId("link-form").addEventListener("submit", (event) => {
  event.preventDefault();
  const url = address(linkUrl.value);
  const name = linkName.value.trim();
  linkUrl.setCustomValidity(url ? "" : "Enter a valid HTTP or HTTPS web address.");
  linkName.setCustomValidity(name ? "" : "Enter a name for this link.");
  if (!event.currentTarget.reportValidity()) return;
  preferences.links.push({ name, url: url.href });
  status.textContent = `Saved ${name}.`;
  savePreferences();
  renderLinks();
  rerunLocalSearch("links");
  event.currentTarget.reset();
  linkDialog.close();
});

for (const button of document.querySelectorAll("[data-close]")) {
  button.addEventListener("click", () => button.closest("dialog").close());
}
for (const option of document.querySelectorAll("[name='scene']")) {
  option.addEventListener("change", () => {
    preferences.scene = option.value;
    savePreferences();
    renderScene();
  });
}
reducedMotion.addEventListener("change", () => {
  if (!settingsDialog.open) renderScene();
  else if (draftMotion === null) {
    motionToggle.checked = !reducedMotion.matches;
    scene.show(preferences.scene, motionToggle.checked);
  }
});
document.addEventListener("keydown", (event) => {
  if (event.key !== "/" || event.ctrlKey || event.altKey || event.metaKey || event.defaultPrevented) return;
  if (document.querySelector("dialog[open]") || event.target.closest?.("input, select, textarea, [contenteditable]")) return;
  event.preventDefault();
  query.focus();
});

renderGreeting();
renderScene();
renderLinks();
new ResizeObserver(positionSceneSelection).observe(scenePicker);
