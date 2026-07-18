// background.js — GitHub API fetcher with token support

async function getToken() {
  return new Promise((resolve) => {
    chrome.storage.sync.get(['githubToken'], (result) => {
      resolve(result.githubToken || null);
    });
  });
}

async function getThresholds() {
  return new Promise((resolve) => {
    chrome.storage.sync.get(['badgeThresholds'], (result) => {
      resolve(Object.assign({}, DEFAULT_THRESHOLDS, result.badgeThresholds || {}));
    });
  });
}

const DEFAULT_THRESHOLDS = {
  repoBuilder: 10,
  repoProlific: 50,
  starsRising: 10,
  starsCollector: 100,
  starsMagnet: 500,
  streakFire: 3,
  streakWeek: 7,
  streakUnstoppable: 30,
  forks: 10,
};

async function githubFetch(url, token, opts = {}) {
  const headers = Object.assign({ 'Accept': 'application/vnd.github.v3+json' }, opts.headers || {});
  if (token) headers['Authorization'] = `token ${token}`;

  const response = await fetch(url, { headers, method: opts.method || 'GET', body: opts.body });

  if (response.status === 202) {
    const err = new Error('GitHub is still computing this data, try again shortly');
    err.pending = true;
    throw err;
  }

  if (!response.ok) {
    const err = new Error(`GitHub API error: ${response.status} ${response.statusText}`);
    err.status = response.status;
    throw err;
  }

  return response.json();
}

async function githubGraphQL(query, variables, token) {
  if (!token) throw new Error('A GitHub token is required for the real contribution calendar');
  const res = await fetch('https://api.github.com/graphql', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${token}`,
    },
    body: JSON.stringify({ query, variables }),
  });
  const json = await res.json();
  if (json.errors && json.errors.length) throw new Error(json.errors[0].message);
  return json.data;
}

async function fetchAllRepos(username, token, base = 'users') {
  let repos = [];
  let page = 1;
  while (true) {
    const url = base === 'orgs'
      ? `https://api.github.com/orgs/${username}/repos?per_page=100&page=${page}&type=public`
      : `https://api.github.com/users/${username}/repos?per_page=100&page=${page}&type=owner`;
    const batch = await githubFetch(url, token);
    repos = repos.concat(batch);
    if (batch.length < 100) break;
    page++;
    if (page > 5) break;
  }
  return repos;
}

async function fetchContributionData(username, token) {
  try {
    return await githubFetch(`https://api.github.com/users/${username}/events/public?per_page=100`, token);
  } catch {
    return [];
  }
}

// IMPROVEMENT: Real contribution calendar via GraphQL (accurate, includes private contributions).
// Falls back silently to null if no token — caller uses the events-based approximation instead.
async function fetchContributionCalendar(username, token) {
  if (!token) return null;
  try {
    const query = `
      query($login: String!) {
        user(login: $login) {
          contributionsCollection {
            contributionCalendar {
              totalContributions
              weeks { contributionDays { date contributionCount } }
            }
          }
        }
      }`;
    const data = await githubGraphQL(query, { login: username }, token);
    const cal = data?.user?.contributionsCollection?.contributionCalendar;
    if (!cal) return null;
    const days = cal.weeks.flatMap(w => w.contributionDays);
    return { totalContributions: cal.totalContributions, days };
  } catch {
    return null;
  }
}

function computeStreakFromCalendar(days) {
  if (!days || !days.length) return null;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const yesterday = new Date(today);
  yesterday.setDate(today.getDate() - 1);

  const sorted = [...days].sort((a, b) => (a.date < b.date ? 1 : -1));
  const mostRecent = sorted.find(d => d.contributionCount > 0);
  if (!mostRecent) return { currentStreak: 0, activeDays: 0 };

  const mostRecentDate = new Date(mostRecent.date + 'T00:00:00');
  let startOffset;
  if (mostRecentDate.toDateString() === today.toDateString()) startOffset = 0;
  else if (mostRecentDate.toDateString() === yesterday.toDateString()) startOffset = 1;
  else {
    const activeDays = days.filter(d => d.contributionCount > 0).length;
    return { currentStreak: 0, activeDays };
  }

  const byDate = new Map(days.map(d => [d.date, d.contributionCount]));
  let streak = 0;
  for (let i = 0; ; i++) {
    const expected = new Date(today);
    expected.setDate(today.getDate() - (i + startOffset));
    const key = expected.toISOString().slice(0, 10);
    if (!byDate.has(key)) break;
    if (byDate.get(key) > 0) streak++;
    else break;
  }
  const activeDays = days.filter(d => d.contributionCount > 0).length;
  return { currentStreak: streak, activeDays };
}

function computeLanguages(repos) {
  const langMap = {};
  let total = 0;
  for (const repo of repos) {
    if (repo.language) {
      langMap[repo.language] = (langMap[repo.language] || 0) + 1;
      total++;
    }
  }
  if (total === 0) return [];
  return Object.entries(langMap)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6)
    .map(([lang, count]) => ({ lang, pct: Math.round((count / total) * 100) }));
}

function computeStats(repos) {
  const totalStars = repos.reduce((sum, r) => sum + (r.stargazers_count || 0), 0);
  const totalForks = repos.reduce((sum, r) => sum + (r.forks_count || 0), 0);
  const topRepos = [...repos]
    .sort((a, b) => b.stargazers_count - a.stargazers_count)
    .slice(0, 3)
    .map(r => ({ name: r.name, stars: r.stargazers_count, forks: r.forks_count, url: r.html_url }));
  return { totalStars, totalForks, repoCount: repos.length, topRepos };
}

function computeStreak(events) {
  const pushDays = new Set();
  for (const event of events) {
    if (event.type === 'PushEvent') pushDays.add(event.created_at.slice(0, 10));
  }

  const sorted = [...pushDays].sort().reverse();
  if (!sorted.length) return { currentStreak: 0, activeDays: 0 };

  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const yesterday = new Date(today);
  yesterday.setDate(today.getDate() - 1);

  const mostRecentPush = new Date(sorted[0] + 'T00:00:00');
  let startOffset = 0;
  if (mostRecentPush.toDateString() === today.toDateString()) startOffset = 0;
  else if (mostRecentPush.toDateString() === yesterday.toDateString()) startOffset = 1;
  else return { currentStreak: 0, activeDays: pushDays.size };

  let streak = 0;
  for (let i = 0; i < sorted.length; i++) {
    const day = new Date(sorted[i] + 'T00:00:00');
    const expected = new Date(today);
    expected.setDate(today.getDate() - (i + startOffset));
    if (day.toDateString() === expected.toDateString()) streak++;
    else break;
  }

  return { currentStreak: streak, activeDays: pushDays.size };
}

// IMPROVEMENT: build a ~14-week heatmap grid from either the real GraphQL calendar
// or, lacking a token, an approximation from the last ~100 public push events.
function computeHeatmap(calendar, events) {
  if (calendar && calendar.days && calendar.days.length) {
    return { source: 'calendar', days: calendar.days.map(d => ({ date: d.date, count: d.contributionCount })) };
  }
  const counts = {};
  for (const event of events) {
    if (event.type === 'PushEvent') {
      const day = event.created_at.slice(0, 10);
      const n = event.payload?.commits?.length || 1;
      counts[day] = (counts[day] || 0) + n;
    }
  }
  const days = [];
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  for (let i = 97; i >= 0; i--) {
    const d = new Date(today);
    d.setDate(today.getDate() - i);
    const key = d.toISOString().slice(0, 10);
    days.push({ date: key, count: counts[key] || 0 });
  }
  return { source: 'events', days };
}

function computeActivityMap(events) {
  const dayMap = { 0: 0, 1: 0, 2: 0, 3: 0, 4: 0, 5: 0, 6: 0 };
  const hourMap = {};
  for (const event of events) {
    if (event.type === 'PushEvent') {
      const d = new Date(event.created_at);
      dayMap[d.getDay()]++;
      const h = d.getHours();
      hourMap[h] = (hourMap[h] || 0) + 1;
    }
  }
  const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const mostActiveDay = days[parseInt(Object.entries(dayMap).sort((a, b) => b[1] - a[1])[0][0])];
  const peakHour = Object.entries(hourMap).sort((a, b) => b[1] - a[1])[0];
  const mostActiveHour = peakHour ? `${String(peakHour[0]).padStart(2, '0')}:00` : 'N/A';
  return { mostActiveDay, mostActiveHour };
}

// IMPROVEMENT: thresholds are now customizable via settings (popup).
function computeAchievements(stats, streak, thresholds) {
  const t = thresholds || DEFAULT_THRESHOLDS;
  const badges = [];
  if (stats.repoCount >= 1) badges.push({ id: 'first_repo', icon: '🌱', label: 'First Repo', desc: 'Created first repository' });
  if (stats.repoCount >= t.repoBuilder) badges.push({ id: 'ten_repos', icon: '📦', label: 'Repo Builder', desc: `${t.repoBuilder}+ repositories` });
  if (stats.repoCount >= t.repoProlific) badges.push({ id: 'fifty_repos', icon: '🏗️', label: 'Prolific Builder', desc: `${t.repoProlific}+ repositories` });
  if (stats.totalStars >= t.starsRising) badges.push({ id: 'ten_stars', icon: '⭐', label: 'Rising Star', desc: `${t.starsRising}+ total stars` });
  if (stats.totalStars >= t.starsCollector) badges.push({ id: 'hundred_stars', icon: '🌟', label: 'Star Collector', desc: `${t.starsCollector}+ total stars` });
  if (stats.totalStars >= t.starsMagnet) badges.push({ id: 'five_hundred_stars', icon: '💫', label: 'Star Magnet', desc: `${t.starsMagnet}+ total stars` });
  if (streak.currentStreak >= t.streakFire) badges.push({ id: 'streak_3', icon: '🔥', label: 'On Fire', desc: `${t.streakFire}+ day streak` });
  if (streak.currentStreak >= t.streakWeek) badges.push({ id: 'streak_7', icon: '⚡', label: 'Week Warrior', desc: `${t.streakWeek}+ day streak` });
  if (streak.currentStreak >= t.streakUnstoppable) badges.push({ id: 'streak_30', icon: '🏆', label: 'Unstoppable', desc: `${t.streakUnstoppable}+ day streak` });
  if (stats.totalForks >= t.forks) badges.push({ id: 'forks', icon: '🍴', label: 'Fork Popular', desc: `${t.forks}+ total forks` });
  return badges;
}

function computeRank(stats, streak) {
  let score = 0;
  score += Math.min(stats.totalStars * 2, 200);
  score += Math.min(stats.repoCount * 3, 150);
  score += Math.min(stats.totalForks * 3, 100);
  score += Math.min(streak.currentStreak * 5, 100);
  score += Math.min(streak.activeDays * 2, 100);

  if (score >= 500) return { rank: 'S', label: 'S Tier' };
  if (score >= 350) return { rank: 'A+', label: 'A+ Tier' };
  if (score >= 200) return { rank: 'A', label: 'A Tier' };
  if (score >= 100) return { rank: 'B', label: 'B Tier' };
  if (score >= 50) return { rank: 'C', label: 'C Tier' };
  return { rank: 'D', label: 'D Tier' };
}

function computeAccountAge(createdAt) {
  const created = new Date(createdAt);
  const now = new Date();
  const diffMs = now - created;
  const years = Math.floor(diffMs / (1000 * 60 * 60 * 24 * 365));
  const months = Math.floor((diffMs % (1000 * 60 * 60 * 24 * 365)) / (1000 * 60 * 60 * 24 * 30));
  if (years > 0) return `${years}y ${months}m`;
  return `${months} months`;
}

// Caching — store results in memory keyed by subject, expire after 5 min
const CACHE_TTL_MS = 5 * 60 * 1000;
const memCache = {};

function getCached(key) {
  const entry = memCache[key];
  if (!entry) return null;
  if (Date.now() - entry.ts > CACHE_TTL_MS) {
    delete memCache[key];
    return null;
  }
  return entry.data;
}

function setCache(key, data) {
  memCache[key] = { ts: Date.now(), data };
}

// IMPROVEMENT: Trend tracking — rolling history of daily snapshots per subject
// in chrome.storage.local, used to show "+N this week" deltas.
const SNAPSHOT_CAP = 60;

function todayKey() {
  return new Date().toISOString().slice(0, 10);
}

async function recordSnapshot(subjectKey, stats) {
  return new Promise((resolve) => {
    const storageKey = `gpe_snapshots_${subjectKey}`;
    chrome.storage.local.get([storageKey], (result) => {
      const list = result[storageKey] || [];
      const today = todayKey();
      if (!list.length || list[list.length - 1].date !== today) {
        list.push({
          date: today,
          totalStars: stats.totalStars,
          totalForks: stats.totalForks,
          repoCount: stats.repoCount,
        });
        while (list.length > SNAPSHOT_CAP) list.shift();
        chrome.storage.local.set({ [storageKey]: list }, () => resolve(list));
      } else {
        resolve(list);
      }
    });
  });
}

function computeTrend(history, currentStats) {
  if (!history || history.length < 2) return null;
  const now = new Date();
  let reference = history[0];
  for (const snap of history) {
    const days = (now - new Date(snap.date)) / (1000 * 60 * 60 * 24);
    if (days >= 6) reference = snap;
  }
  if (reference === history[history.length - 1]) return null;
  return {
    sinceDate: reference.date,
    starsDelta: currentStats.totalStars - reference.totalStars,
    forksDelta: currentStats.totalForks - reference.totalForks,
    reposDelta: currentStats.repoCount - reference.repoCount,
  };
}

// ── Profile (user) fetch ──
async function handleFetchProfile(username, forceRefresh) {
  const cacheKey = `profile:${username}`;
  if (!forceRefresh) {
    const cached = getCached(cacheKey);
    if (cached) return { success: true, data: cached, fromCache: true };
  }

  const token = await getToken();
  const thresholds = await getThresholds();
  const [user, repos, events] = await Promise.all([
    githubFetch(`https://api.github.com/users/${username}`, token),
    fetchAllRepos(username, token, 'users'),
    fetchContributionData(username, token),
  ]);

  const calendar = await fetchContributionCalendar(username, token);

  const languages = computeLanguages(repos);
  const stats = computeStats(repos);
  const streak = calendar ? (computeStreakFromCalendar(calendar.days) || computeStreak(events)) : computeStreak(events);
  const activity = computeActivityMap(events);
  const heatmap = computeHeatmap(calendar, events);
  const achievements = computeAchievements(stats, streak, thresholds);
  const rank = computeRank(stats, streak);
  const accountAge = computeAccountAge(user.created_at);

  const history = await recordSnapshot(`user:${username}`, stats);
  const trend = computeTrend(history, stats);

  const data = {
    type: 'profile',
    user, languages, stats, streak, activity, heatmap, achievements, rank, accountAge, trend,
    hasToken: !!token,
    hasCalendar: !!calendar,
    fetchedAt: Date.now(),
  };

  setCache(cacheKey, data);
  return { success: true, data, fromCache: false };
}

// ── Repo fetch ──
async function handleFetchRepo(owner, repo, forceRefresh) {
  const cacheKey = `repo:${owner}/${repo}`;
  if (!forceRefresh) {
    const cached = getCached(cacheKey);
    if (cached) return { success: true, data: cached, fromCache: true };
  }

  const token = await getToken();
  const [repoInfo, languagesRaw, contributors] = await Promise.all([
    githubFetch(`https://api.github.com/repos/${owner}/${repo}`, token),
    githubFetch(`https://api.github.com/repos/${owner}/${repo}/languages`, token),
    githubFetch(`https://api.github.com/repos/${owner}/${repo}/contributors?per_page=100&anon=1`, token).catch(() => []),
  ]);

  let commitActivity = null;
  try {
    commitActivity = await githubFetch(`https://api.github.com/repos/${owner}/${repo}/stats/commit_activity`, token);
  } catch {
    commitActivity = null;
  }

  const totalLangBytes = Object.values(languagesRaw).reduce((a, b) => a + b, 0);
  const languages = Object.entries(languagesRaw)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6)
    .map(([lang, bytes]) => ({ lang, pct: totalLangBytes ? Math.round((bytes / totalLangBytes) * 100) : 0 }));

  let last4WeeksCommits = null;
  let weeklyCommits = null;
  if (Array.isArray(commitActivity) && commitActivity.length) {
    weeklyCommits = commitActivity.slice(-12).map(w => w.total);
    last4WeeksCommits = commitActivity.slice(-4).reduce((a, w) => a + w.total, 0);
  }

  const stats = {
    totalStars: repoInfo.stargazers_count || 0,
    totalForks: repoInfo.forks_count || 0,
    repoCount: 1,
    topRepos: [],
  };

  const history = await recordSnapshot(`repo:${owner}/${repo}`, stats);
  const trend = computeTrend(history, stats);

  const data = {
    type: 'repo',
    repo: {
      name: repoInfo.name,
      fullName: repoInfo.full_name,
      owner: repoInfo.owner?.login,
      avatar_url: repoInfo.owner?.avatar_url,
      description: repoInfo.description,
      stars: repoInfo.stargazers_count,
      forks: repoInfo.forks_count,
      watchers: repoInfo.subscribers_count,
      openIssues: repoInfo.open_issues_count,
      defaultBranch: repoInfo.default_branch,
      createdAt: repoInfo.created_at,
      pushedAt: repoInfo.pushed_at,
      url: repoInfo.html_url,
      contributorsCount: Array.isArray(contributors) ? contributors.length : 0,
      contributorsCapped: Array.isArray(contributors) && contributors.length >= 100,
      topContributors: Array.isArray(contributors) ? contributors.slice(0, 5).map(c => ({ login: c.login, avatar_url: c.avatar_url, contributions: c.contributions })) : [],
    },
    languages,
    last4WeeksCommits,
    weeklyCommits,
    accountAge: computeAccountAge(repoInfo.created_at),
    trend,
    hasToken: !!token,
    fetchedAt: Date.now(),
  };

  setCache(cacheKey, data);
  return { success: true, data, fromCache: false };
}

// ── Org fetch ──
async function handleFetchOrg(org, forceRefresh) {
  const cacheKey = `org:${org}`;
  if (!forceRefresh) {
    const cached = getCached(cacheKey);
    if (cached) return { success: true, data: cached, fromCache: true };
  }

  const token = await getToken();
  const thresholds = await getThresholds();
  const [orgInfo, repos, members] = await Promise.all([
    githubFetch(`https://api.github.com/orgs/${org}`, token),
    fetchAllRepos(org, token, 'orgs'),
    githubFetch(`https://api.github.com/orgs/${org}/public_members?per_page=100`, token).catch(() => []),
  ]);

  const languages = computeLanguages(repos);
  const stats = computeStats(repos);
  const streak = { currentStreak: 0, activeDays: 0 };
  const achievements = computeAchievements(stats, streak, thresholds).filter(b => !b.id.startsWith('streak'));

  const history = await recordSnapshot(`org:${org}`, stats);
  const trend = computeTrend(history, stats);

  const data = {
    type: 'org',
    org: {
      login: orgInfo.login,
      name: orgInfo.name,
      avatar_url: orgInfo.avatar_url,
      description: orgInfo.description,
      blog: orgInfo.blog,
      publicMembersCount: Array.isArray(members) ? members.length : 0,
    },
    languages,
    stats,
    achievements,
    trend,
    hasToken: !!token,
    fetchedAt: Date.now(),
  };

  setCache(cacheKey, data);
  return { success: true, data, fromCache: false };
}

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.type === 'FETCH_PROFILE') {
    handleFetchProfile(message.username, message.forceRefresh)
      .then(sendResponse)
      .catch(err => sendResponse({ success: false, error: err.message }));
    return true;
  }

  if (message.type === 'FETCH_REPO') {
    handleFetchRepo(message.owner, message.repo, message.forceRefresh)
      .then(sendResponse)
      .catch(err => sendResponse({ success: false, error: err.message }));
    return true;
  }

  if (message.type === 'FETCH_ORG') {
    handleFetchOrg(message.org, message.forceRefresh)
      .then(sendResponse)
      .catch(err => sendResponse({ success: false, error: err.message }));
    return true;
  }
});
