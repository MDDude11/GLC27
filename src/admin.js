export const ADMIN_SESSION_KEY = "glc27_admin_session_v2";
export const INTERNAL_MATCH_PREFIX = "custom-";
export const LEGACY_INTERNAL_MATCH_PREFIX = "ITB11-";
export const INTERNAL_STORAGE_KEY = "glt_drafts_internal_matches_v11";

export const ADMIN_ROSTER = [
  "Arsh", "Ishaansh", "Yug",
  "Arnav", "Naisha", "Agastya/Arsh",
  "Nishil", "Tanmay", "Vivaan",
  "Manaansh", "Aarya", "Paranjay",
  "Yash", "Ayaansh", "Manan"
];

export const isInternalMatchId = (id = "") => {
  const value = String(id);
  return value.startsWith(INTERNAL_MATCH_PREFIX) || value.startsWith(LEGACY_INTERNAL_MATCH_PREFIX);
};

export function createInternalMatchId(existingIds = new Set()) {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
  const digits = "0123456789";
  const mixedAlphabet = `${alphabet}${digits}`;
  if (!globalThis.crypto?.getRandomValues) throw new Error("Secure random generation is unavailable in this browser.");
  const randInt = (max) => {
    const limit = Math.floor(256 / max) * max;
    const buf = new Uint8Array(1);
    do { globalThis.crypto.getRandomValues(buf); } while (buf[0] >= limit);
    return buf[0] % max;
  };
  const pick = (source) => source[randInt(source.length)];

  const makeSuffix = () => {
    const chars = [
      pick(alphabet), pick(alphabet), pick(alphabet),
      pick(digits), pick(digits), pick(digits), pick(digits)
    ];

    for (let i = chars.length - 1; i > 0; i -= 1) {
      const j = randInt(i + 1);
      [chars[i], chars[j]] = [chars[j], chars[i]];
    }

    return chars.join("");
  };

  let id = "";
  do {
    const head = Array.from(
      { length: 5 },
      () => mixedAlphabet[randInt(mixedAlphabet.length)]
    ).join("");
    id = `${INTERNAL_MATCH_PREFIX}${head}-${makeSuffix()}`;
  } while (existingIds.has(id));

  return id;
}

export function createEmptyInternalMatch({ id, label, date, time, venue = "", teamA, teamB }) {
  return {
    id,
    label: label || id,
    date: date || "",
    time: time || "",
    venue: venue || "",
    type: "internal",
    status: "upcoming",
    teams: {
      A: { code: teamA.code, name: teamA.name, accent: teamA.accent, paper: teamA.paper, players: [...teamA.players] },
      B: { code: teamB.code, name: teamB.name, accent: teamB.accent, paper: teamB.paper, players: [...teamB.players] }
    },
    t1: "A",
    t2: "B",
    toss: null,
    innings: [],
    live: { striker: "", nonStriker: "", bowler: "", previousBowler: "", freeHit: false },
    result: null,
    playerStats: {},
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  };
}

export function fixtureFromInternalMatch(match) {
  if (!match?.id || !match?.teams) return null;
  return {
    id: match.id,
    label: match.label || match.id,
    date: match.date || "TBD",
    time: match.time || "TBD",
    venue: match.venue || "",
    t1: "A",
    t2: "B",
    internal: true,
    teams: match.teams
  };
}

// Session marker controls the admin UI only. Firebase Authentication and database rules enforce access.
export function isAdminSessionActive() {
  try {
    return typeof sessionStorage !== "undefined" && sessionStorage.getItem(ADMIN_SESSION_KEY) === "active";
  } catch {
    return false;
  }
}

export function startAdminSession() {
  try {
    sessionStorage.setItem(ADMIN_SESSION_KEY, "active");
  } catch {
    // The current view still receives its local unlocked state; persistence is optional.
  }
}

export function endAdminSession() {
  try {
    sessionStorage.removeItem(ADMIN_SESSION_KEY);
  } catch {}
}
