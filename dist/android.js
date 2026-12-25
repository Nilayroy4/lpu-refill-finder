export const androidMode = document.documentElement.classList.contains("android-app");
const nativeShell = document.documentElement.classList.contains("android-native");

export function updateAndroidAccess(profile) {
  if (!androidMode) return;
  const role = profile?.role || "guest";
  document.documentElement.dataset.accessRole = role;
  if (nativeShell) {
    const label = role === "student" ? "Student" : role === "caretaker" ? "Caretaker" : "Guest";
    document.title = `LPU Refill · ${label}`;
  }
  // Guests use the 3D map when available. Preserve the automatic 2D fallback.
  const view3d = document.getElementById("mode-3d");
  if (role === "guest" && !view3d.disabled && view3d.getAttribute("aria-pressed") === "false") view3d.click();
}

function setupAndroidSurface() {
  const viewport = document.getElementById("viewport");
  viewport.append(document.querySelector(".map-head-actions"));
  const sceneTools = document.createElement("div");
  sceneTools.className = "map-tools android-extra-map-tools";
  sceneTools.setAttribute("aria-label", "Scene controls");
  sceneTools.append(document.getElementById("orbit-button"), document.getElementById("lighting-preset"));
  viewport.append(sceneTools);
  const areaLabel = document.createElement("span");
  areaLabel.className = "android-map-area";
  areaLabel.textContent = "LPU · Phagwara";
  viewport.append(areaLabel);

  document.querySelector(".hero-eyebrow span").textContent = "LPU CAMPUS";
  document.querySelector("#tab-map").lastChild.textContent = " Coolers";
  const nearest = document.getElementById("nearest-route");
  nearest.lastChild.textContent = " Nearest";
  nearest.setAttribute("aria-label", "Nearest cooler");
  const list = document.getElementById("open-locations");
  list.textContent = "☷ Cooler list";

  const caretakerTitle = document.getElementById("caretaker-title");
  caretakerTitle.textContent = "Cooler conditions";
  updateAndroidAccess(null);

  // The APK renders its own bottom navigation. This one previews the same layout in a browser.
  if (nativeShell) return;
  const navigation = document.createElement("nav");
  navigation.className = "android-bottom-nav";
  navigation.setAttribute("aria-label", "App navigation");
  navigation.innerHTML = `
    <a href="#home">
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m4 11 8-7 8 7v9h-5v-6H9v6H4z"/></svg>Home
    </a>
    <a href="#explore"><svg aria-hidden="true"><use href="#map"/></svg>Map</a>
    <a href="#about"><svg aria-hidden="true"><use href="#info"/></svg>About</a>`;
  const update = () => {
    const current = location.hash === "#about" ? "#about" : location.hash === "#home" || !location.hash ? "#home" : "#explore";
    for (const link of navigation.querySelectorAll("a")) {
      if (link.hash === current) link.setAttribute("aria-current", "page");
      else link.removeAttribute("aria-current");
    }
  };
  navigation.addEventListener("click", event => {
    const link = event.target.closest("a");
    if (link?.hash === location.hash) dispatchEvent(new HashChangeEvent("hashchange"));
  });
  addEventListener("hashchange", update);
  document.body.append(navigation);
  update();
}

if (androidMode) setupAndroidSurface();
