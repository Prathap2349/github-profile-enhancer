// content.js — floating button + side panel, works on profiles, repos, AND orgs

(function () {
  'use strict';

  const LANG_COLORS = {
    JavaScript: '#f1e05a', TypeScript: '#2b7489', Python: '#3572A5',
    Java: '#b07219', 'C++': '#f34b7d', C: '#555555', 'C#': '#178600',
    Ruby: '#701516', Go: '#00ADD8', Rust: '#dea584', PHP: '#4F5D95',
    Swift: '#ffac45', Kotlin: '#F18E33', Dart: '#00B4AB', Shell: '#89e051',
    HTML: '#e34c26', CSS: '#563d7c', Vue: '#2c3e50', Scala: '#c22d40',
    R: '#198CE7', MATLAB: '#e16737', Lua: '#000080', Perl: '#0298c3',
    Haskell: '#5e5086', Elixir: '#6e4a7e', Clojure: '#db5855',
  };

  const HEATMAP_LEVELS = ['#161b22', '#0e4429', '#006d32', '#26a641', '#39d353'];

  function esc(str) {
    return String(str)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;')
      .replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function getLangColor(lang) { return LANG_COLORS[lang] || '#8b949e'; }

  // Works on: github.com/user, github.com/user/repo, github.com/orgs/org
  function getPageInfo() {
    const parts = window.location.pathname.split('/').filter(Boolean);
    if (parts.length === 0) return null;

    // IMPROVEMENT: explicit org support via /orgs/:org
    // BUGFIX: bare "/orgs" (no org name) used to fall through and be treated
    // as a profile page for a user literally named "orgs" — now correctly ignored.
    if (parts[0].toLowerCase() === 'orgs') {
      if (!parts[1]) return null;
      return { type: 'org', username: parts[1], org: parts[1], repo: null, isRepo: false, isOrg: true };
    }

    const RESERVED = new Set(['explore','login','logout','signup','settings',
      'notifications','dashboard','issues','pulls','marketplace','sponsors',
      'about','contact','pricing','security','enterprise','features','topics',
      'collections','trending','events','new','organizations','search',
      'stars','watching','import','codespaces','discussions','readme']);

    if (RESERVED.has(parts[0].toLowerCase())) return null;

    // BUGFIX: a second path segment isn't always a repo — profile sub-tabs like
    // /user/followers, /user/repositories, /user/stars, /user/projects, /user/packages
    // were previously misdetected as repos, causing a doomed "repo not found" fetch.
    const USER_TABS = new Set(['followers','following','repositories','projects',
      'packages','stars','sponsors','sponsoring','achievements','orgs']);

    const secondSegment = parts[1] ? parts[1].toLowerCase() : null;
    const isRepo = parts.length >= 2 && !USER_TABS.has(secondSegment);

    return {
      type: isRepo ? 'repo' : 'profile',
      username: parts[0],
      repo: isRepo ? parts[1] : null,
      isRepo,
      isOrg: false,
    };
  }

  function formatTime(ms) {
    const mins = Math.floor(ms / 60000);
    if (mins < 1) return 'just now';
    if (mins < 60) return `${mins}m ago`;
    return `${Math.floor(mins / 60)}h ago`;
  }

  function fmtDelta(n) {
    if (n > 0) return `+${n}`;
    return `${n}`;
  }

  function trendChip(trend, key, label) {
    if (!trend) return '';
    const val = trend[key];
    if (val === 0) return '';
    const cls = val > 0 ? 'gpe-trend-up' : 'gpe-trend-down';
    return `<span class="gpe-trend-chip ${cls}">${fmtDelta(val)} ${esc(label)} since ${esc(trend.sinceDate)}</span>`;
  }

  function buildClipboardText(data) {
    if (data.type === 'repo') {
      const { repo, languages } = data;
      return [
        `GitHub Repo — ${repo.fullName}`,
        `━━━━━━━━━━━━━━━━━━`,
        `⭐ Stars: ${repo.stars}`,
        `🍴 Forks: ${repo.forks}`,
        `👀 Watchers: ${repo.watchers}`,
        `🐛 Open Issues: ${repo.openIssues}`,
        `👥 Contributors: ${repo.contributorsCount}${repo.contributorsCapped ? '+' : ''}`,
        ``,
        `Languages:`,
        ...languages.map(l => `  ${l.lang}: ${l.pct}%`),
      ].join('\n');
    }
    if (data.type === 'org') {
      const { org, stats, languages } = data;
      return [
        `GitHub Org — ${org.login}`,
        `━━━━━━━━━━━━━━━━━━`,
        `⭐ Total Stars: ${stats.totalStars}`,
        `🍴 Total Forks: ${stats.totalForks}`,
        `📦 Public Repos: ${stats.repoCount}`,
        `👥 Public Members: ${org.publicMembersCount}`,
        ``,
        `Languages:`,
        ...languages.map(l => `  ${l.lang}: ${l.pct}%`),
      ].join('\n');
    }
    const { stats, streak, rank, accountAge, languages } = data;
    return [
      `GitHub Stats — ${data.user.login}`,
      `━━━━━━━━━━━━━━━━━━`,
      `🏆 Rank: ${rank.label}`,
      `🔥 Streak: ${streak.currentStreak} days`,
      `⭐ Total Stars: ${stats.totalStars}`,
      `🍴 Total Forks: ${stats.totalForks}`,
      `📦 Repos: ${stats.repoCount}`,
      `🎂 Account Age: ${accountAge}`,
      ``,
      `Top Languages:`,
      ...languages.map(l => `  ${l.lang}: ${l.pct}%`),
    ].join('\n');
  }

  function renderRankColor(rank) {
    return { S:'#a78bfa','A+':'#34d399',A:'#60a5fa',B:'#fbbf24',C:'#f87171',D:'#9ca3af' }[rank] || '#9ca3af';
  }

  // ── IMPROVEMENT: theme detection — mirror GitHub's own light/dark mode ──
  function detectGithubTheme() {
    const html = document.documentElement;
    const mode = html.getAttribute('data-color-mode');
    if (mode === 'light') return 'light';
    if (mode === 'dark') return 'dark';
    if (mode === 'auto') {
      const theme = html.getAttribute('data-dark-theme') ? 'dark' : (html.getAttribute('data-light-theme') ? 'light' : null);
      if (theme) return theme;
      return window.matchMedia && window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
    }
    return 'dark';
  }

  function applyTheme(el) {
    const theme = detectGithubTheme();
    el.classList.toggle('gpe-theme-light', theme === 'light');
    el.classList.toggle('gpe-theme-dark', theme !== 'light');
  }

  // ── Create floating trigger button ──
  function createFloatingBtn(pageInfo) {
    const btn = document.createElement('button');
    btn.id = 'gpe-float-btn';
    btn.title = pageInfo.isRepo
      ? `View ${pageInfo.username}'s GitHub stats`
      : pageInfo.isOrg ? `View ${pageInfo.username} org stats` : 'View GitHub Stats';
    btn.innerHTML = `<span class="gpe-btn-icon">⚡</span><span class="gpe-btn-label">Stats</span>`;
    applyTheme(btn);
    document.body.appendChild(btn);

    btn.addEventListener('click', () => {
      const panel = document.getElementById('gpe-panel');
      if (panel) {
        panel.classList.toggle('gpe-panel-open');
        btn.classList.toggle('gpe-btn-active');
      } else {
        openPanel(pageInfo);
        btn.classList.add('gpe-btn-active');
      }
    });

    return btn;
  }

  // ── Skeleton panel ──
  function skeletonPanel(username) {
    return `
      <div class="gpe-panel-header">
        <div class="gpe-panel-title">
          <span class="gpe-panel-icon">⚡</span>
          <span>Stats: ${esc(username)}</span>
        </div>
        <button class="gpe-close-btn" id="gpe-close">✕</button>
      </div>
      <div class="gpe-panel-body">
        <div class="gpe-sk-block">
          <div class="gpe-sk gpe-sk-title"></div>
          <div class="gpe-sk gpe-sk-row"></div>
          <div class="gpe-sk gpe-sk-row" style="width:80%"></div>
          <div class="gpe-sk gpe-sk-row" style="width:65%"></div>
        </div>
        <div class="gpe-sk-block">
          <div class="gpe-sk gpe-sk-title"></div>
          <div class="gpe-sk gpe-sk-bar"></div>
          <div class="gpe-sk gpe-sk-bar" style="width:75%"></div>
          <div class="gpe-sk gpe-sk-bar" style="width:55%"></div>
        </div>
        <div class="gpe-sk-block">
          <div class="gpe-sk gpe-sk-title"></div>
          <div class="gpe-sk gpe-sk-row"></div>
          <div class="gpe-sk gpe-sk-row" style="width:70%"></div>
        </div>
      </div>
    `;
  }

  // ── IMPROVEMENT: compact contribution heatmap (last 14 weeks) ──
  function renderHeatmap(heatmap) {
    if (!heatmap || !heatmap.days || !heatmap.days.length) return '';
    const days = heatmap.days.slice(-98); // last 14 weeks
    // BUGFIX: pad based on the actual weekday of the first day (not just array
    // length) so grid rows consistently line up Sun→Sat across every column.
    const firstWeekday = new Date(days[0].date + 'T00:00:00').getDay(); // 0=Sun
    const frontPadded = Array(firstWeekday).fill(null).concat(days);
    const trailingPad = (7 - (frontPadded.length % 7)) % 7;
    const padded = frontPadded.concat(Array(trailingPad).fill(null));

    let cells = '';
    for (const d of padded) {
      if (!d) {
        cells += `<div class="gpe-heat-cell gpe-heat-empty"></div>`;
        continue;
      }
      let level = 0;
      if (d.count >= 7) level = 4;
      else if (d.count >= 5) level = 3;
      else if (d.count >= 3) level = 2;
      else if (d.count >= 1) level = 1;
      cells += `<div class="gpe-heat-cell" style="background:${HEATMAP_LEVELS[level]}" title="${esc(d.date)}: ${esc(d.count)} contribution${d.count === 1 ? '' : 's'}"></div>`;
    }

    const sourceNote = heatmap.source === 'events'
      ? '<span class="gpe-heat-note">approx. from recent public pushes — add a token for the real calendar</span>'
      : '<span class="gpe-heat-note">real contribution calendar</span>';

    return `
      <div class="gpe-heatmap-wrap">
        <div class="gpe-heatmap-grid">${cells}</div>
        ${sourceNote}
      </div>`;
  }

  function langBarsHtml(languages) {
    let html = '';
    for (const { lang, pct } of languages) {
      html += `
        <div class="gpe-lang-row">
          <div class="gpe-lang-meta">
            <span class="gpe-lang-dot" style="background:${getLangColor(lang)}"></span>
            <span>${esc(lang)}</span>
            <span class="gpe-lang-pct">${esc(pct)}%</span>
          </div>
          <div class="gpe-bar-track">
            <div class="gpe-bar-fill" style="width:0%;background:${getLangColor(lang)}" data-width="${esc(pct)}%"></div>
          </div>
        </div>`;
    }
    return html;
  }

  // ── Build full panel content: profile ──
  function buildPanelContent(data, fromCache) {
    const { user, languages, stats, streak, activity, heatmap, achievements, rank, accountAge, hasToken, hasCalendar, fetchedAt, trend } = data;
    const cacheNote = fromCache && fetchedAt ? `· cached ${formatTime(Date.now() - fetchedAt)}` : '';

    let html = `
      <div class="gpe-panel-header">
        <div class="gpe-panel-title">
          <img src="${esc(user.avatar_url)}" class="gpe-avatar" alt="" />
          <div>
            <div class="gpe-panel-name">${esc(user.name || user.login)}</div>
            <div class="gpe-panel-sub">@${esc(user.login)} ${cacheNote}</div>
          </div>
        </div>
        <div class="gpe-panel-actions">
          <button class="gpe-action-btn" id="gpe-compare-btn" title="Compare with another user">⚖️</button>
          <button class="gpe-action-btn" id="gpe-export-btn" title="Export as image">🖼️</button>
          <button class="gpe-action-btn" id="gpe-copy-btn" title="Copy stats">📋</button>
          <button class="gpe-action-btn" id="gpe-refresh-btn" title="Refresh">🔄</button>
          <button class="gpe-close-btn" id="gpe-close">✕</button>
        </div>
      </div>

      <div class="gpe-compare-bar" id="gpe-compare-bar" hidden>
        <input type="text" id="gpe-compare-input" placeholder="Compare with username…" autocomplete="off" />
        <button id="gpe-compare-go">Compare</button>
      </div>

      <div class="gpe-rank-strip" style="background:${renderRankColor(rank.rank)}22;border-color:${renderRankColor(rank.rank)}">
        <span class="gpe-rank-badge" style="background:${renderRankColor(rank.rank)}">${esc(rank.label)}</span>
        <div class="gpe-rank-stats">
          <span>🔥 ${esc(streak.currentStreak)} day streak</span>
          <span>⭐ ${stats.totalStars.toLocaleString()} stars</span>
          <span>📦 ${stats.repoCount} repos</span>
        </div>
      </div>

      <div class="gpe-panel-body" id="gpe-panel-scroll">
      <div id="gpe-compare-result"></div>
    `;

    // Activity + heatmap
    html += `
      <div class="gpe-section">
        <div class="gpe-section-title">📊 Activity</div>
        <div class="gpe-grid2">
          <div class="gpe-stat-cell"><div class="gpe-stat-val">${esc(streak.currentStreak)}</div><div class="gpe-stat-lbl">Day Streak</div></div>
          <div class="gpe-stat-cell"><div class="gpe-stat-val">${esc(streak.activeDays)}</div><div class="gpe-stat-lbl">Active Days</div></div>
          <div class="gpe-stat-cell"><div class="gpe-stat-val">${esc(activity.mostActiveDay)}</div><div class="gpe-stat-lbl">Best Day</div></div>
          <div class="gpe-stat-cell"><div class="gpe-stat-val">${esc(activity.mostActiveHour)}</div><div class="gpe-stat-lbl">Peak Hour</div></div>
        </div>
        ${renderHeatmap(heatmap)}
        <div class="gpe-stat-row-inline">
          <span>🎂 Member for</span><strong>${esc(accountAge)}</strong>
        </div>
        ${user.followers !== undefined ? `<div class="gpe-stat-row-inline"><span>👥 Followers</span><strong>${user.followers.toLocaleString()}</strong></div>` : ''}
      </div>
    `;

    // Repos & Stars
    html += `
      <div class="gpe-section">
        <div class="gpe-section-title">📦 Repositories ${trendChip(trend, 'reposDelta', 'repos')}</div>
        <div class="gpe-grid2">
          <div class="gpe-stat-cell"><div class="gpe-stat-val">${stats.totalStars.toLocaleString()}</div><div class="gpe-stat-lbl">Total Stars</div>${trendChip(trend, 'starsDelta', 'stars')}</div>
          <div class="gpe-stat-cell"><div class="gpe-stat-val">${stats.totalForks.toLocaleString()}</div><div class="gpe-stat-lbl">Total Forks</div>${trendChip(trend, 'forksDelta', 'forks')}</div>
          <div class="gpe-stat-cell"><div class="gpe-stat-val">${stats.repoCount}</div><div class="gpe-stat-lbl">Public Repos</div></div>
        </div>
    `;
    if (stats.topRepos.length > 0) {
      html += `<div class="gpe-top-repos">`;
      for (const r of stats.topRepos) {
        html += `
          <a class="gpe-repo-chip" href="${esc(r.url)}" target="_blank" rel="noopener">
            <span class="gpe-repo-chip-name">${esc(r.name)}</span>
            <span class="gpe-repo-chip-meta">⭐ ${esc(r.stars)}</span>
          </a>`;
      }
      html += `</div>`;
    }
    html += `</div>`;

    // Languages
    if (languages.length > 0) {
      html += `<div class="gpe-section"><div class="gpe-section-title">💻 Languages</div>${langBarsHtml(languages)}</div>`;
    }

    // Achievements
    if (achievements.length > 0) {
      html += `<div class="gpe-section"><div class="gpe-section-title">🏆 Achievements</div><div class="gpe-badges">`;
      for (const b of achievements) {
        html += `<div class="gpe-badge" title="${esc(b.desc)}"><span>${b.icon}</span><span>${esc(b.label)}</span></div>`;
      }
      html += `</div></div>`;
    }

    if (!hasToken) {
      html += `<div class="gpe-warning">⚠️ Public API — 60 req/hr, and streak/heatmap are approximated from recent public pushes. Add a token in extension settings for 5,000/hr + the real contribution calendar.</div>`;
    } else if (!hasCalendar) {
      html += `<div class="gpe-warning">⚠️ Token present, but the real contribution calendar couldn't be loaded — showing the approximated heatmap instead.</div>`;
    }

    html += `</div>`; // close panel-body
    return html;
  }

  // ── Build panel content: repo ──
  function buildRepoPanelContent(data, fromCache) {
    const { repo, languages, last4WeeksCommits, weeklyCommits, accountAge, hasToken, fetchedAt, trend } = data;
    const cacheNote = fromCache && fetchedAt ? `· cached ${formatTime(Date.now() - fetchedAt)}` : '';

    let html = `
      <div class="gpe-panel-header">
        <div class="gpe-panel-title">
          <img src="${esc(repo.avatar_url)}" class="gpe-avatar" alt="" />
          <div>
            <div class="gpe-panel-name">${esc(repo.name)}</div>
            <div class="gpe-panel-sub">${esc(repo.fullName)} ${cacheNote}</div>
          </div>
        </div>
        <div class="gpe-panel-actions">
          <button class="gpe-action-btn" id="gpe-export-btn" title="Export as image">🖼️</button>
          <button class="gpe-action-btn" id="gpe-copy-btn" title="Copy stats">📋</button>
          <button class="gpe-action-btn" id="gpe-refresh-btn" title="Refresh">🔄</button>
          <button class="gpe-close-btn" id="gpe-close">✕</button>
        </div>
      </div>

      <div class="gpe-rank-strip">
        <div class="gpe-rank-stats">
          <span>⭐ ${repo.stars.toLocaleString()} stars</span>
          <span>🍴 ${repo.forks.toLocaleString()} forks</span>
          <span>🐛 ${repo.openIssues} open issues</span>
        </div>
      </div>

      <div class="gpe-panel-body" id="gpe-panel-scroll">
    `;

    if (repo.description) {
      html += `<div class="gpe-section"><div class="gpe-stat-row-inline" style="border-top:none;padding-top:0;">${esc(repo.description)}</div></div>`;
    }

    html += `
      <div class="gpe-section">
        <div class="gpe-section-title">📊 Repo Insights ${trendChip(trend, 'starsDelta', 'stars')}</div>
        <div class="gpe-grid2">
          <div class="gpe-stat-cell"><div class="gpe-stat-val">${repo.watchers ?? 0}</div><div class="gpe-stat-lbl">Watchers</div></div>
          <div class="gpe-stat-cell"><div class="gpe-stat-val">${repo.contributorsCount}${repo.contributorsCapped ? '+' : ''}</div><div class="gpe-stat-lbl">Contributors</div></div>
          <div class="gpe-stat-cell"><div class="gpe-stat-val">${last4WeeksCommits !== null ? last4WeeksCommits : '—'}</div><div class="gpe-stat-lbl">Commits/4wk</div></div>
          <div class="gpe-stat-cell"><div class="gpe-stat-val">${esc(repo.defaultBranch)}</div><div class="gpe-stat-lbl">Default Branch</div></div>
        </div>
        <div class="gpe-stat-row-inline"><span>🎂 Created</span><strong>${esc(accountAge)} ago</strong></div>
        <div class="gpe-stat-row-inline"><span>📌 Last push</span><strong>${esc(new Date(repo.pushedAt).toLocaleDateString())}</strong></div>
      </div>
    `;

    if (weeklyCommits && weeklyCommits.length) {
      const max = Math.max(...weeklyCommits, 1);
      html += `<div class="gpe-section"><div class="gpe-section-title">📈 Commit Activity (last ${weeklyCommits.length} weeks)</div><div class="gpe-commit-bars">`;
      for (const c of weeklyCommits) {
        const h = Math.max(2, Math.round((c / max) * 40));
        html += `<div class="gpe-commit-bar" style="height:${h}px" title="${esc(c)} commits"></div>`;
      }
      html += `</div></div>`;
    }

    if (repo.topContributors.length) {
      html += `<div class="gpe-section"><div class="gpe-section-title">👥 Top Contributors</div><div class="gpe-top-repos">`;
      for (const c of repo.topContributors) {
        html += `
          <a class="gpe-repo-chip" href="https://github.com/${esc(c.login)}" target="_blank" rel="noopener">
            <span class="gpe-repo-chip-name">${esc(c.login)}</span>
            <span class="gpe-repo-chip-meta">${esc(c.contributions)} commits</span>
          </a>`;
      }
      html += `</div></div>`;
    }

    if (languages.length > 0) {
      html += `<div class="gpe-section"><div class="gpe-section-title">💻 Languages</div>${langBarsHtml(languages)}</div>`;
    }

    if (!hasToken) {
      html += `<div class="gpe-warning">⚠️ Public API — 60 req/hr. Add token in extension settings for 5,000/hr.</div>`;
    }

    html += `</div>`;
    return html;
  }

  // ── Build panel content: org ──
  function buildOrgPanelContent(data, fromCache) {
    const { org, languages, stats, achievements, hasToken, fetchedAt, trend } = data;
    const cacheNote = fromCache && fetchedAt ? `· cached ${formatTime(Date.now() - fetchedAt)}` : '';

    let html = `
      <div class="gpe-panel-header">
        <div class="gpe-panel-title">
          <img src="${esc(org.avatar_url)}" class="gpe-avatar" alt="" />
          <div>
            <div class="gpe-panel-name">${esc(org.name || org.login)}</div>
            <div class="gpe-panel-sub">@${esc(org.login)} · org ${cacheNote}</div>
          </div>
        </div>
        <div class="gpe-panel-actions">
          <button class="gpe-action-btn" id="gpe-export-btn" title="Export as image">🖼️</button>
          <button class="gpe-action-btn" id="gpe-copy-btn" title="Copy stats">📋</button>
          <button class="gpe-action-btn" id="gpe-refresh-btn" title="Refresh">🔄</button>
          <button class="gpe-close-btn" id="gpe-close">✕</button>
        </div>
      </div>

      <div class="gpe-rank-strip">
        <div class="gpe-rank-stats">
          <span>⭐ ${stats.totalStars.toLocaleString()} stars</span>
          <span>📦 ${stats.repoCount} repos</span>
          <span>👥 ${org.publicMembersCount} members</span>
        </div>
      </div>

      <div class="gpe-panel-body" id="gpe-panel-scroll">
    `;

    if (org.description) {
      html += `<div class="gpe-section"><div class="gpe-stat-row-inline" style="border-top:none;padding-top:0;">${esc(org.description)}</div></div>`;
    }

    html += `
      <div class="gpe-section">
        <div class="gpe-section-title">📊 Org Stats ${trendChip(trend, 'starsDelta', 'stars')}</div>
        <div class="gpe-grid2">
          <div class="gpe-stat-cell"><div class="gpe-stat-val">${stats.totalStars.toLocaleString()}</div><div class="gpe-stat-lbl">Total Stars</div></div>
          <div class="gpe-stat-cell"><div class="gpe-stat-val">${stats.totalForks.toLocaleString()}</div><div class="gpe-stat-lbl">Total Forks</div></div>
          <div class="gpe-stat-cell"><div class="gpe-stat-val">${stats.repoCount}</div><div class="gpe-stat-lbl">Public Repos</div></div>
          <div class="gpe-stat-cell"><div class="gpe-stat-val">${org.publicMembersCount}</div><div class="gpe-stat-lbl">Public Members</div></div>
        </div>
    `;
    if (stats.topRepos.length > 0) {
      html += `<div class="gpe-top-repos">`;
      for (const r of stats.topRepos) {
        html += `
          <a class="gpe-repo-chip" href="${esc(r.url)}" target="_blank" rel="noopener">
            <span class="gpe-repo-chip-name">${esc(r.name)}</span>
            <span class="gpe-repo-chip-meta">⭐ ${esc(r.stars)}</span>
          </a>`;
      }
      html += `</div>`;
    }
    html += `</div>`;

    if (languages.length > 0) {
      html += `<div class="gpe-section"><div class="gpe-section-title">💻 Languages</div>${langBarsHtml(languages)}</div>`;
    }

    if (achievements.length > 0) {
      html += `<div class="gpe-section"><div class="gpe-section-title">🏆 Achievements</div><div class="gpe-badges">`;
      for (const b of achievements) {
        html += `<div class="gpe-badge" title="${esc(b.desc)}"><span>${b.icon}</span><span>${esc(b.label)}</span></div>`;
      }
      html += `</div></div>`;
    }

    if (!hasToken) {
      html += `<div class="gpe-warning">⚠️ Public API — 60 req/hr. Add token in extension settings for 5,000/hr.</div>`;
    }

    html += `</div>`;
    return html;
  }

  // ── Open/create the side panel ──
  function openPanel(pageInfo) {
    let panel = document.getElementById('gpe-panel');
    if (!panel) {
      panel = document.createElement('div');
      panel.id = 'gpe-panel';
      document.body.appendChild(panel);
    }
    applyTheme(panel);

    panel.innerHTML = skeletonPanel(pageInfo.username);
    panel.classList.add('gpe-panel-open');
    bindClose(panel, pageInfo);

    fetchAndRender(panel, pageInfo);
  }

  function bindClose(panel, pageInfo) {
    const closeBtn = panel.querySelector('#gpe-close');
    if (closeBtn) {
      closeBtn.addEventListener('click', () => {
        panel.classList.remove('gpe-panel-open');
        document.getElementById('gpe-float-btn')?.classList.remove('gpe-btn-active');
      });
    }
  }

  function animateBars(panel) {
    requestAnimationFrame(() => {
      panel.querySelectorAll('.gpe-bar-fill').forEach(fill => {
        setTimeout(() => { fill.style.width = fill.dataset.width; }, 80);
      });
    });
  }

  // ── IMPROVEMENT: compare mode — fetch a second profile and render side-by-side ──
  function bindCompare(panel, pageInfo) {
    const compareBtn = panel.querySelector('#gpe-compare-btn');
    const bar = panel.querySelector('#gpe-compare-bar');
    const input = panel.querySelector('#gpe-compare-input');
    const goBtn = panel.querySelector('#gpe-compare-go');
    if (!compareBtn || !bar) return;

    compareBtn.addEventListener('click', () => {
      bar.hidden = !bar.hidden;
      if (!bar.hidden) input.focus();
    });

    const runCompare = async () => {
      const otherUser = input.value.trim().replace(/^@/, '');
      if (!otherUser) return;
      const resultEl = panel.querySelector('#gpe-compare-result');
      resultEl.innerHTML = `<div class="gpe-section"><div class="gpe-sk gpe-sk-row"></div></div>`;

      try {
        const response = await new Promise((resolve, reject) => {
          chrome.runtime.sendMessage({ type: 'FETCH_PROFILE', username: otherUser }, (res) => {
            if (chrome.runtime.lastError) reject(new Error(chrome.runtime.lastError.message));
            else resolve(res);
          });
        });
        if (!response || !response.success) {
          resultEl.innerHTML = `<div class="gpe-error">⚠️ ${esc(response?.error || 'Could not load that user')}</div>`;
          return;
        }
        const other = response.data;
        const mine = panel._data;
        resultEl.innerHTML = `
          <div class="gpe-section">
            <div class="gpe-section-title">⚖️ ${esc(mine.user.login)} vs ${esc(other.user.login)}</div>
            <div class="gpe-compare-grid">
              <div class="gpe-compare-col">
                <div class="gpe-compare-name">${esc(mine.user.login)}</div>
                <div class="gpe-compare-row"><span>${esc(mine.rank.label)}</span></div>
                <div class="gpe-compare-row"><span>⭐ ${mine.stats.totalStars.toLocaleString()}</span></div>
                <div class="gpe-compare-row"><span>📦 ${mine.stats.repoCount}</span></div>
                <div class="gpe-compare-row"><span>🔥 ${mine.streak.currentStreak}d</span></div>
                <div class="gpe-compare-row"><span>👥 ${(mine.user.followers ?? 0).toLocaleString()}</span></div>
              </div>
              <div class="gpe-compare-col">
                <div class="gpe-compare-name">${esc(other.user.login)}</div>
                <div class="gpe-compare-row"><span>${esc(other.rank.label)}</span></div>
                <div class="gpe-compare-row"><span>⭐ ${other.stats.totalStars.toLocaleString()}</span></div>
                <div class="gpe-compare-row"><span>📦 ${other.stats.repoCount}</span></div>
                <div class="gpe-compare-row"><span>🔥 ${other.streak.currentStreak}d</span></div>
                <div class="gpe-compare-row"><span>👥 ${(other.user.followers ?? 0).toLocaleString()}</span></div>
              </div>
            </div>
          </div>`;
      } catch (err) {
        resultEl.innerHTML = `<div class="gpe-error">⚠️ ${esc(err.message)}</div>`;
      }
    };

    goBtn?.addEventListener('click', runCompare);
    input?.addEventListener('keydown', e => { if (e.key === 'Enter') runCompare(); });
  }

  // ── IMPROVEMENT: export the current stats panel as a shareable PNG card ──
  function loadImage(src) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => resolve(img);
      img.onerror = reject;
      img.src = src;
    });
  }

  async function exportCard(data) {
    const W = 640, H = 360;
    const canvas = document.createElement('canvas');
    canvas.width = W; canvas.height = H;
    const ctx = canvas.getContext('2d');

    // background
    const grad = ctx.createLinearGradient(0, 0, W, H);
    grad.addColorStop(0, '#0d1117');
    grad.addColorStop(1, '#161b22');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = '#30363d';
    ctx.lineWidth = 2;
    ctx.strokeRect(1, 1, W - 2, H - 2);

    const isRepo = data.type === 'repo';
    const isOrg = data.type === 'org';
    const avatarUrl = isRepo ? data.repo.avatar_url : isOrg ? data.org.avatar_url : data.user.avatar_url;
    const title = isRepo ? data.repo.fullName : isOrg ? (data.org.name || data.org.login) : (data.user.name || data.user.login);
    const subtitle = isRepo ? `${data.repo.stars} stars · ${data.repo.forks} forks` : isOrg ? `@${data.org.login}` : `@${data.user.login}`;

    try {
      const img = await loadImage(avatarUrl);
      ctx.save();
      ctx.beginPath();
      ctx.arc(70, 70, 40, 0, Math.PI * 2);
      ctx.clip();
      ctx.drawImage(img, 30, 30, 80, 80);
      ctx.restore();
    } catch { /* ignore avatar load failure */ }

    ctx.fillStyle = '#e6edf3';
    ctx.font = 'bold 24px -apple-system, sans-serif';
    ctx.fillText(title, 130, 60);
    ctx.fillStyle = '#7d8590';
    ctx.font = '15px -apple-system, sans-serif';
    ctx.fillText(subtitle, 130, 85);

    // stats row
    let statPairs;
    if (isRepo) {
      statPairs = [
        ['⭐ Stars', data.repo.stars.toLocaleString()],
        ['🍴 Forks', data.repo.forks.toLocaleString()],
        ['👥 Contributors', String(data.repo.contributorsCount)],
        ['🐛 Open Issues', String(data.repo.openIssues)],
      ];
    } else if (isOrg) {
      statPairs = [
        ['⭐ Stars', data.stats.totalStars.toLocaleString()],
        ['📦 Repos', String(data.stats.repoCount)],
        ['👥 Members', String(data.org.publicMembersCount)],
        ['🍴 Forks', data.stats.totalForks.toLocaleString()],
      ];
    } else {
      statPairs = [
        ['🏆 Rank', data.rank.label],
        ['🔥 Streak', `${data.streak.currentStreak}d`],
        ['⭐ Stars', data.stats.totalStars.toLocaleString()],
        ['📦 Repos', String(data.stats.repoCount)],
      ];
    }

    const cellW = W / statPairs.length;
    statPairs.forEach(([label, val], i) => {
      const x = i * cellW + 24;
      ctx.fillStyle = '#161b22';
      ctx.fillRect(i * cellW + 12, 140, cellW - 24, 70);
      ctx.strokeStyle = '#30363d';
      ctx.strokeRect(i * cellW + 12, 140, cellW - 24, 70);
      ctx.fillStyle = '#e6edf3';
      ctx.font = 'bold 20px -apple-system, sans-serif';
      ctx.fillText(val, x, 175);
      ctx.fillStyle = '#7d8590';
      ctx.font = '11px -apple-system, sans-serif';
      ctx.fillText(label, x, 195);
    });

    // languages
    const languages = data.languages || [];
    let ly = 250;
    ctx.fillStyle = '#7d8590';
    ctx.font = '11px -apple-system, sans-serif';
    ctx.fillText('LANGUAGES', 24, ly);
    ly += 14;
    let lx = 24;
    for (const l of languages.slice(0, 5)) {
      ctx.fillStyle = getLangColor(l.lang);
      ctx.beginPath();
      ctx.arc(lx + 5, ly, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#c9d1d9';
      ctx.font = '13px -apple-system, sans-serif';
      const label = `${l.lang} ${l.pct}%`;
      ctx.fillText(label, lx + 15, ly + 4);
      lx += ctx.measureText(label).width + 40;
    }

    ctx.fillStyle = '#484f58';
    ctx.font = '11px -apple-system, sans-serif';
    ctx.fillText('Generated with GitHub Profile Enhancer', 24, H - 16);

    canvas.toBlob((blob) => {
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${(isRepo ? data.repo.name : isOrg ? data.org.login : data.user.login)}-github-stats.png`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
    });
  }

  function routeFetchMessage(pageInfo, forceRefresh) {
    if (pageInfo.type === 'repo') {
      return { type: 'FETCH_REPO', owner: pageInfo.username, repo: pageInfo.repo, forceRefresh };
    }
    if (pageInfo.type === 'org') {
      return { type: 'FETCH_ORG', org: pageInfo.org, forceRefresh };
    }
    return { type: 'FETCH_PROFILE', username: pageInfo.username, forceRefresh };
  }

  function renderForType(data, fromCache) {
    if (data.type === 'repo') return buildRepoPanelContent(data, fromCache);
    if (data.type === 'org') return buildOrgPanelContent(data, fromCache);
    return buildPanelContent(data, fromCache);
  }

  async function fetchAndRender(panel, pageInfo, forceRefresh = false) {
    try {
      const message = routeFetchMessage(pageInfo, forceRefresh);
      const response = await new Promise((resolve, reject) => {
        chrome.runtime.sendMessage(message, (res) => {
          if (chrome.runtime.lastError) reject(new Error(chrome.runtime.lastError.message));
          else resolve(res);
        });
      });

      if (!response || !response.success) {
        panel.innerHTML = `
          <div class="gpe-panel-header">
            <div class="gpe-panel-title"><span class="gpe-panel-icon">⚡</span> Error</div>
            <button class="gpe-close-btn" id="gpe-close">✕</button>
          </div>
          <div class="gpe-panel-body">
            <div class="gpe-error">⚠️ ${esc(response?.error || 'Failed to load stats')}</div>
          </div>`;
        bindClose(panel, pageInfo);
        return;
      }

      panel._data = response.data;
      panel.innerHTML = renderForType(response.data, response.fromCache);
      applyTheme(panel);
      animateBars(panel);
      bindClose(panel, pageInfo);
      bindCompare(panel, pageInfo);

      panel.querySelector('#gpe-refresh-btn')?.addEventListener('click', () => {
        panel.innerHTML = skeletonPanel(pageInfo.username);
        bindClose(panel, pageInfo);
        fetchAndRender(panel, pageInfo, true);
      });

      panel.querySelector('#gpe-copy-btn')?.addEventListener('click', async () => {
        const btn = panel.querySelector('#gpe-copy-btn');
        try {
          await navigator.clipboard.writeText(buildClipboardText(panel._data));
          btn.textContent = '✅';
          setTimeout(() => { btn.textContent = '📋'; }, 1800);
        } catch {
          btn.textContent = '❌';
          setTimeout(() => { btn.textContent = '📋'; }, 1800);
        }
      });

      panel.querySelector('#gpe-export-btn')?.addEventListener('click', async () => {
        const btn = panel.querySelector('#gpe-export-btn');
        btn.textContent = '⏳';
        try {
          await exportCard(panel._data);
          btn.textContent = '✅';
        } catch {
          btn.textContent = '❌';
        }
        setTimeout(() => { btn.textContent = '🖼️'; }, 1800);
      });

    } catch (err) {
      panel.innerHTML = `
        <div class="gpe-panel-header">
          <div class="gpe-panel-title"><span class="gpe-panel-icon">⚡</span> Error</div>
          <button class="gpe-close-btn" id="gpe-close">✕</button>
        </div>
        <div class="gpe-panel-body">
          <div class="gpe-error">⚠️ ${esc(err.message)}</div>
        </div>`;
      bindClose(panel, pageInfo);
    }
  }

  function init() {
    const pageInfo = getPageInfo();
    if (!pageInfo) return;
    if (document.getElementById('gpe-float-btn')) return;
    createFloatingBtn(pageInfo);
  }

  // SPA navigation support
  let lastUrl = location.href;
  const observer = new MutationObserver(() => {
    if (location.href !== lastUrl) {
      lastUrl = location.href;
      document.getElementById('gpe-float-btn')?.remove();
      document.getElementById('gpe-panel')?.remove();
      setTimeout(init, 400);
    }
  });
  observer.observe(document.body, { childList: true, subtree: true });
  init();

})();
