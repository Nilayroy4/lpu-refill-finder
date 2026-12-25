const { randomUUID } = require("node:crypto");
const { band } = require("./credibility.cjs");

const HOUR_MS = 60 * 60 * 1000;
const WINDOW_MS = HOUR_MS;
const INCIDENT_LIFETIME_MS = 3 * HOUR_MS;
const REPORT_COOLDOWN_MS = 4 * HOUR_MS;
const REQUIRED_ACCOUNTS = 3;
const TRUST_PER_POINT = 50;
const REQUIRED_TRUST = 3 * TRUST_PER_POINT;

function issueType(category) {
  const value = category.toLowerCase();
  if (/out of order|not working|faulty/.test(value)) return "faulty";
  if (/warm|slow flow|not cold/.test(value)) return "warm";
  if (/crowd|queue/.test(value)) return "crowded";
  if (/^working\b/.test(value)) return "working";
  return "other";
}

function tally(incident, now, weightFor) {
  const eligible = incident.votes.filter(vote => vote.at > now - WINDOW_MS && vote.at <= now)
    .map(vote => ({ ...vote, weight: weightFor(vote.uid, vote.score ?? vote.trust) }))
    .filter(vote => vote.weight > 0);
  const disapprovals = eligible.filter(vote => vote.choice === "disapprove").length;
  const trust = eligible.reduce((total, vote) => total + (vote.choice === "disapprove" ? -vote.weight : vote.weight) * TRUST_PER_POINT, 0);
  return { accounts: eligible.length, approvals: eligible.length - disapprovals, disapprovals, trust };
}

function voteWeight(profile) {
  if (profile?.role === "student" && profile.status === "active" && Number.isFinite(profile.trustScore)) {
    return band(profile.trustScore).weight;
  }
  return null;
}

function addVote(incident, profile, choice, now, weightFor) {
  incident.votes.push({ uid: profile.uid, score: profile.trustScore, choice, at: now });
  const score = tally(incident, now, weightFor);
  if (!incident.confirmedAt && score.approvals >= REQUIRED_ACCOUNTS && score.trust >= REQUIRED_TRUST) {
    incident.confirmedAt = new Date(now).toISOString();
    incident.confirmation = score;
  }
}

function incidentTimes(incident) {
  // Older incidents were saved with timestamps on the votes only.
  const createdAt = incident.createdAt ?? new Date(incident.votes[0].at).toISOString();
  const expiresAt = incident.expiresAt ?? new Date(Date.parse(createdAt) + INCIDENT_LIFETIME_MS).toISOString();
  return { createdAt, expiresAt };
}

function isOpen(incident, now) {
  return !incident.confirmedAt && now < Date.parse(incidentTimes(incident).expiresAt);
}

function isReportOnCooldown(requests, coolerId, uid, now) {
  return requests.some(request => request.coolerId === coolerId &&
    request.reports.some(report => report.reporterUid === uid &&
      Date.parse(report.createdAt) > now - REPORT_COOLDOWN_MS));
}

function recordVote(incidents, request, report, profile, now, weightFor) {
  if (!voteWeight(profile)) return;

  const type = request.kind === "safety" ? "safety" : issueType(report.category);
  let incident = incidents.findLast(item => item.requestId === request.id &&
    item.coolerId === report.coolerId && item.type === type &&
    (item.confirmedAt || isOpen(item, now)));
  if (incident?.confirmedAt || incident?.votes.some(vote => vote.uid === profile.uid)) return incident;
  if (!incident) {
    incident = {
      id: randomUUID(),
      requestId: request.id,
      coolerId: report.coolerId,
      type,
      createdAt: new Date(now).toISOString(),
      expiresAt: new Date(now + INCIDENT_LIFETIME_MS).toISOString(),
      votes: []
    };
    incidents.push(incident);
  }
  addVote(incident, profile, "approve", now, weightFor);
  return incident;
}

function voteOnIncident(incident, profile, choice, now, weightFor) {
  if (!voteWeight(profile)) return "ineligible";
  if (!incident || !isOpen(incident, now)) return "closed";
  if (incident.votes.some(vote => vote.uid === profile.uid)) return "duplicate";
  addVote(incident, profile, choice, now, weightFor);
  return "accepted";
}

function visibleIncidents(incidents, requests, now, profile, weightFor) {
  const openRequests = new Map(requests.filter(request => request.status !== "resolved")
    .map(request => [request.id, request]));
  return incidents.flatMap(incident => {
    const request = openRequests.get(incident.requestId);
    if (!request || (!incident.confirmedAt && !isOpen(incident, now))) return [];
    const score = incident.confirmation || tally(incident, now, weightFor);
    const own = incident.votes.find(vote => vote.uid === profile?.uid);
    return [{
      id: incident.id,
      coolerId: incident.coolerId,
      coolerName: request.coolerName,
      type: incident.type,
      title: request.title,
      accounts: score.accounts,
      approvals: score.approvals ?? score.accounts,
      disapprovals: score.disapprovals ?? 0,
      points: score.trust / TRUST_PER_POINT,
      myVote: own ? own.choice || "approve" : null,
      canVote: Boolean(voteWeight(profile) && !own && !incident.confirmedAt),
      state: incident.confirmedAt ? "confirmed" : score.disapprovals ? "disputed" : "pending",
      confirmedAt: incident.confirmedAt || null,
      ...incidentTimes(incident)
    }];
  });
}

module.exports = { incidentTimes, isReportOnCooldown, issueType, recordVote, visibleIncidents, voteOnIncident, voteWeight };
