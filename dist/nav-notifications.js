import { getAccountState, getEffectiveRole, getPreviewMode, protectedGet, protectedPost } from "./auth.js?v=android-guest-hud";

const sections = {
  requests: {
    label: "Requests",
    description: count => count === 1 ? "1 request needs attention" : `${count} requests need attention`,
    endpoint: "./api/requests",
    allowed: profile => getEffectiveRole(profile) === "caretaker" || (!getPreviewMode() && Boolean(profile.permissions?.caretaker)),
    needsAttention: request => request.status === "pending" || (request.status === "in-progress" && request.escalation)
  },
  caretaker: {
    label: "Caretaker",
    description: count => count === 1 ? "1 report awaiting your vote" : `${count} reports awaiting your vote`,
    endpoint: "./api/community-incidents",
    allowed: profile => getEffectiveRole(profile) === "student",
    needsAttention: incident => incident.canVote
  },
  dashboard: {
    label: "Dashboard",
    description: count => count === 1 ? "1 credibility review notice" : `${count} credibility review notices`,
    allowed: profile => !getPreviewMode() && profile.role === "student",
    getCount: async profile => {
      const updated = await protectedPost("./api/auth/profile", {});
      if (getAccountState().profile !== profile || !updated?.credibility) return null;
      profile.credibility = updated.credibility;
      dispatchEvent(new CustomEvent("lpu-credibility-updated", { detail: updated.credibility }));
      return Array.isArray(updated.credibility.updates)
        ? updated.credibility.updates.filter(item => item.unread).length
        : 0;
    }
  }
};
const badges = [...document.querySelectorAll("[data-notification]")];
let pending;

function setCount(section, count) {
  const {label, description} = sections[section];
  for (const badge of badges) {
    if (badge.dataset.notification !== section) continue;
    badge.hidden = count === 0;
    badge.textContent = count > 99 ? "99+" : String(count);
    if (count) badge.parentElement.setAttribute("aria-label", `${label}, ${description(count)}`);
    else badge.parentElement.removeAttribute("aria-label");
  }
}

function syncImmediateCounts(profile) {
  if (!profile) {
    for (const key of Object.keys(sections)) setCount(key, 0);
    return;
  }
  if (profile.role === "student") {
    const unread = Array.isArray(profile.credibility?.updates)
      ? profile.credibility.updates.filter(item => item.unread).length
      : 0;
    setCount("dashboard", unread);
  }
}

async function refreshNotifications(force = false) {
  const {profile} = getAccountState();
  if (!profile || document.hidden) return;
  syncImmediateCounts(profile);
  if (pending?.profile === profile) {
    if (force) pending.refreshAgain = true;
    return;
  }
  const refresh = {profile};
  pending = refresh;
  try {
    await Promise.all(Object.entries(sections).map(async ([key, section]) => {
      if (!section.allowed(profile)) return;
      try {
        if (section.getCount) {
          const count = await section.getCount(profile);
          if (pending === refresh && getAccountState().profile === profile && Number.isInteger(count)) {
            setCount(key, count);
          }
          return;
        }
        const items = await protectedGet(section.endpoint);
        if (pending !== refresh || getAccountState().profile !== profile || !Array.isArray(items)) return;
        setCount(key, items.filter(section.needsAttention).length);
      } catch {
        // Keep the previous count until a refresh succeeds.
      }
    }));
  } finally {
    if (pending === refresh) {
      pending = null;
      if (refresh.refreshAgain) refreshNotifications();
    }
  }
}

addEventListener("lpu-account-change", () => {
  pending = null;
  for (const key of Object.keys(sections)) setCount(key, 0);
  refreshNotifications();
});
addEventListener("lpu-notifications-changed", () => refreshNotifications(true));
addEventListener("lpu-feedback-saved", () => refreshNotifications(true));
addEventListener("focus", () => refreshNotifications());
document.addEventListener("visibilitychange", () => refreshNotifications());
setInterval(refreshNotifications, 20_000);
refreshNotifications();
