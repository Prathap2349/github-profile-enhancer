# ⚡ GitHub Profile Enhancer

A Chrome extension that adds a floating stats panel to any GitHub **profile**, **repository**, or **organization** page — rank score, contribution heatmap, streaks, language breakdown, trend deltas, achievement badges, and one-click comparisons, all without leaving GitHub.

![version](https://img.shields.io/badge/version-1.1.0-238636)
![manifest](https://img.shields.io/badge/manifest-v3-blue)
![license](https://img.shields.io/badge/license-MIT-informational)

---

## ✨ Features

| | |
|---|---|
| 🏆 **Rank score** | A weighted S → D tier computed from stars, repos, forks, and streak |
| 🔥 **Real contribution streak & heatmap** | Uses GitHub's GraphQL contribution calendar (with a token) for accurate results, including private contributions; falls back to an approximation from recent public activity without one |
| 💻 **Language breakdown** | Top languages across all repos, weighted by repo count |
| 📦 **Repo insights** | Stars, forks, watchers, contributors, commit-activity chart, top contributors, and languages — on any repo page |
| 🏢 **Org support** | Aggregate stats for any organization at `/orgs/:name` |
| 📈 **Trend tracking** | "+N stars since last week" deltas, tracked locally over time |
| ⚖️ **Compare mode** | Drop in a second username for an instant side-by-side comparison |
| 🖼️ **Export as image** | Download a shareable PNG stat card |
| 📋 **Copy to clipboard** | Paste a plain-text stats summary anywhere |
| 🌗 **Theme aware** | Matches GitHub's own light/dark mode automatically |
| 🎖️ **Achievement badges** | Repo, star, streak, and fork milestones — thresholds fully customizable |
| ⚡ **Fast & cached** | 5-minute in-memory cache, plus optional token support for a 60 → 5,000 req/hr rate limit boost |

---

## 📸 Preview

> _Add a screenshot or GIF of the panel here — e.g. `docs/preview.png` — once you have one. A picture of the open panel next to a GitHub profile sells this instantly._

```md
![preview](docs/preview.png)
```

---

## 🚀 Installation

1. Download or clone this repository.
2. Open `chrome://extensions` in Chrome (or any Chromium browser — Edge, Brave, etc.).
3. Enable **Developer mode** (top-right toggle).
4. Click **Load unpacked** and select the `github-enhancer` folder.
5. Visit any GitHub profile, repo, or org page — a green **⚡ Stats** button appears in the bottom-right corner.

To update after pulling new changes, click the reload icon (⟳) on the extension's card in `chrome://extensions`.

---

## 🔑 Optional: Add a GitHub Token

Without a token you get the public API's 60 requests/hour and an *approximated* streak/heatmap based on recent public push events.

Adding a personal access token unlocks:
- **5,000 requests/hour**
- The **real contribution calendar** (via GitHub's GraphQL API) — accurate streaks, and includes private contributions

**Setup:**
1. Click the extension icon in your toolbar.
2. [Generate a token](https://github.com/settings/tokens/new?scopes=public_repo&description=GitHub+Profile+Enhancer) with the `public_repo` scope (read-only access is sufficient — no write scopes are required).
3. Paste it into the popup and click **Save Token**.

Your token is stored only in `chrome.storage.sync` (synced across your own signed-in Chrome instances) and is never sent anywhere except directly to `api.github.com`.

---

## 🎖️ Customizing Achievement Thresholds

Open the extension popup → **Achievement Thresholds** to tune exactly how many repos/stars/streak-days/forks each badge requires. Click **Reset to defaults** to restore the original tiers at any time.

| Badge | Default threshold |
|---|---|
| 🌱 First Repo | 1 repo |
| 📦 Repo Builder | 10 repos |
| 🏗️ Prolific Builder | 50 repos |
| ⭐ Rising Star | 10 stars |
| 🌟 Star Collector | 100 stars |
| 💫 Star Magnet | 500 stars |
| 🔥 On Fire | 3-day streak |
| ⚡ Week Warrior | 7-day streak |
| 🏆 Unstoppable | 30-day streak |
| 🍴 Fork Popular | 10 forks |

---

## 🧭 Usage

- **Any profile page** (`github.com/username`) → rank, streak, heatmap, languages, top repos, achievements.
- **Any repo page** (`github.com/owner/repo`) → stars/forks/watchers, contributors, commit-activity chart, languages.
- **Any org page** (`github.com/orgs/orgname`) → aggregate stats across all public repos, member count, languages.
- **⚖️ Compare** — on a profile panel, click the scale icon and type a second username.
- **🖼️ Export** — click the image icon to download a PNG stat card, ready to share.
- **📋 Copy** — click the clipboard icon to copy a plain-text summary.
- **🔄 Refresh** — bypasses the 5-minute cache and re-fetches live data.

---

## 🗂️ Project Structure

```
github-enhancer/
├── manifest.json      # MV3 manifest — permissions, content script, popup
├── background.js       # Service worker: GitHub REST + GraphQL fetching, caching,
│                        # trend snapshots, achievement/rank computation
├── content.js           # Injected UI: floating button, side panel, heatmap,
│                        # compare mode, PNG export, theme detection
├── styles.css           # Panel styling, incl. light/dark theme variables
├── popup.html/.js        # Toolbar popup: token + achievement threshold settings
└── icons/                # Extension icons (16/48/128px)
```

---

## 🔒 Permissions & Privacy

| Permission | Why it's needed |
|---|---|
| `storage` | Save your token, badge thresholds, and trend-history snapshots locally/synced — never sent to any third party |
| `activeTab` | Detect the current GitHub page to know what to fetch |
| `https://api.github.com/*` | Fetch profile/repo/org data (REST + GraphQL) |
| `https://github.com/*` | Inject the floating button and panel into GitHub pages |

No analytics, no third-party servers — every request goes straight from your browser to GitHub's own API.

---

## 🛠️ Rate Limits

| | Without token | With token |
|---|---|---|
| Requests/hour | 60 | 5,000 |
| Contribution calendar | Approximated from public push events (last ~90 days) | Real calendar via GraphQL (full year, includes private contributions) |

---

## 🗺️ Roadmap Ideas

- README-embeddable SVG/markdown stat card generator
- PR/issue review-turnaround analytics
- Team/leaderboard mode for tracking multiple teammates
- Options page with rate-limit display and configurable cache TTL

Contributions and issues welcome!

---

## 📄 License

MIT — see [LICENSE](LICENSE).
