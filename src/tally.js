// The tally: how many focus sessions were finished, day by day.
// Kept as { days: { 'YYYY-MM-DD': { sessions, minutes } }, total } in settings.
const KEEP_DAYS = 400;

const pad = (n) => String(n).padStart(2, '0');
const dayKey = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const daysAgo = (now, n) => new Date(now.getFullYear(), now.getMonth(), now.getDate() - n);

// Makes sure whatever was read from disk has the right shape.
function clean(stats) {
  const out = { days: {}, total: 0 };
  if (!stats || typeof stats !== 'object') return out;
  for (const [key, day] of Object.entries(stats.days || {})) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(key) || !day) continue;
    const sessions = Math.max(0, Math.round(Number(day.sessions) || 0));
    if (sessions) out.days[key] = { sessions, minutes: Math.max(0, Math.round(Number(day.minutes) || 0)) };
  }
  const counted = Object.values(out.days).reduce((n, d) => n + d.sessions, 0);
  out.total = Math.max(counted, Math.round(Number(stats.total) || 0));
  return out;
}

// One more finished focus session.
function record(stats, lengthMs, now = new Date()) {
  const key = dayKey(now);
  const day = stats.days[key] || { sessions: 0, minutes: 0 };
  day.sessions += 1;
  day.minutes += Math.max(1, Math.round(lengthMs / 60000));
  stats.days[key] = day;
  stats.total += 1;
  // old days are dropped, but they stay counted in the all-time total
  const keys = Object.keys(stats.days).sort();
  for (const old of keys.slice(0, Math.max(0, keys.length - KEEP_DAYS))) delete stats.days[old];
  return stats;
}

// A title that grows with the day's sessions.
const RANKS = [
  [0, '🌱', 'Seedling', 'Plant your first one'],
  [1, '🌿', 'Sprout', 'Off to a good start'],
  [4, '🍅', 'Ripe tomato', 'A full set, lovely'],
  [8, '🧺', 'Harvest hero', 'Two full sets today'],
  [12, '👑', 'Tomato royalty', 'What a day'],
];
function rankFor(sessions) {
  let pick = RANKS[0];
  for (const r of RANKS) if (sessions >= r[0]) pick = r;
  const next = RANKS[RANKS.indexOf(pick) + 1];
  return { emoji: pick[1], name: pick[2], cheer: pick[3], next: next ? { name: next[2], at: next[0] } : null };
}

// Everything the scoreboard shows.
function summarize(stats, now = new Date(), perSet = 4) {
  const count = (d) => (stats.days[dayKey(d)] || { sessions: 0 }).sessions;
  const today = count(now);
  const minutesToday = (stats.days[dayKey(now)] || { minutes: 0 }).minutes;

  // days in a row with at least one session. Today not done yet doesn't break it.
  let streak = 0;
  for (let i = today ? 0 : 1; i < KEEP_DAYS + 1; i++) {
    if (!count(daysAgo(now, i))) break;
    streak++;
  }

  let best = 0;
  for (const d of Object.values(stats.days)) best = Math.max(best, d.sessions);

  const week = [];
  for (let i = 6; i >= 0; i--) {
    const d = daysAgo(now, i);
    week.push({ key: dayKey(d), label: d.toLocaleDateString([], { weekday: 'short' }).slice(0, 2), count: count(d), isToday: i === 0 });
  }

  const sets = Math.floor(today / Math.max(1, perSet));
  return { today, minutesToday, streak, best, total: stats.total, week, sets, rank: rankFor(today) };
}

module.exports = { clean, record, summarize, rankFor, dayKey };
