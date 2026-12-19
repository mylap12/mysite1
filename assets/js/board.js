/* StreamEast home board: loads the AuraSports daily schedule feed and renders
 * the same .match-card markup the reference home page ships, then wires the
 * search box, the sport links, the ET clock and the card -> channel handoff. */
(function (global, document) {
  "use strict";

  var API_URL = "https://aurasports.xyz/api/schedule";
  var REFRESH_MS = 5 * 60 * 1000;
  var CHANNEL_PAGE = "channel/";
  var PLAYER_HOSTS = ["aurasportsplayer.cfd", "aurasports.xyz"];
  var BADGE_DIR = "assets/leagues/";

  /* Roughly how long a fixture stays on air, per league. Used only to decide
     how long the LIVE badge shows after kickoff - the API gives no end time. */
  var LIVE_TICK_MS = 30 * 1000;
  var SOON_MS = 60 * 60 * 1000;
  var DEFAULT_RUNTIME = 3 * 60 * 60 * 1000;
  var RUNTIME = {
    "nfl": 3.5, "cfb": 3.5, "mlb": 3.5, "ufc": 4,
    "nba": 2.5, "nhl": 2.5, "formula 1": 2.5,
    "serie a": 2, "laliga": 2, "laliga 2": 2, "ligue 1": 2, "bundesliga": 2,
    "premier league": 2, "efl championship": 2, "liga mx": 2,
    "mls": 2, "champions league": 2, "europa league": 2, "conference league": 2
  };

  function runtimeFor(slug) {
    var h = RUNTIME[slug];
    return h ? h * 60 * 60 * 1000 : DEFAULT_RUNTIME;
  }

  /* Feed league_name (lowercase) -> [data-league slug, badge label]. */
  var LEAGUES = {
    "nfl": ["nfl", "NFL"],
    "nba": ["nba", "NBA"],
    "nhl": ["nhl", "NHL"],
    "mlb": ["mlb", "MLB"],
    "mls": ["mls", "MLS"],
    "wnba": ["wnba", "WNBA"],
    "ufc": ["ufc", "UFC"],
    "mma": ["mma", "MMA"],
    "cfb": ["cfb", "NCAAF"],
    "ncaaf": ["cfb", "NCAAF"],
    "college football": ["cfb", "NCAAF"],
    "ncaab": ["ncaab", "NCAAB"],
    "college basketball": ["ncaab", "NCAAB"],
    "wwe": ["wwe", "WWE"],
    "boxing": ["boxing", "BOXING"],
    "golf": ["golf", "GOLF"],
    "pga": ["golf", "GOLF"],
    "serie a": ["serie a", "SERIE A"],
    "italian serie a": ["serie a", "SERIE A"],
    "laliga": ["laliga", "LALIGA"],
    "la liga": ["laliga", "LALIGA"],
    "laliga 2": ["laliga 2", "LALIGA 2"],
    "la liga 2": ["laliga 2", "LALIGA 2"],
    "ligue 1": ["ligue 1", "LIGUE 1"],
    "bundesliga": ["bundesliga", "BUNDESLIGA"],
    "german bundesliga": ["bundesliga", "BUNDESLIGA"],
    "premier league": ["premier league", "PREMIER LEAGUE"],
    "english premier league": ["premier league", "PREMIER LEAGUE"],
    "epl": ["premier league", "PREMIER LEAGUE"],
    "efl championship": ["efl championship", "EFL CHAMPIONSHIP"],
    "liga mx": ["liga mx", "LIGA MX"],
    "formula 1": ["formula 1", "FORMULA 1"],
    "formula one": ["formula 1", "FORMULA 1"],
    "f1": ["formula 1", "FORMULA 1"],
    "champions league": ["champions league", "CHAMPIONS LEAGUE"],
    "uefa champions league": ["champions league", "CHAMPIONS LEAGUE"],
    "europa league": ["europa league", "EUROPA LEAGUE"],
    "conference league": ["conference league", "CONFERENCE LEAGUE"]
  };

  /* Which sport a league slug belongs to (picks the local league badge). */
  var SPORTS = {
    "premier league": "soccer", "laliga": "soccer", "laliga 2": "soccer",
    "serie a": "soccer", "bundesliga": "soccer", "ligue 1": "soccer",
    "efl championship": "soccer", "liga mx": "soccer", "mls": "soccer",
    "champions league": "soccer", "europa league": "soccer", "conference league": "soccer",
    "nfl": "nfl", "cfb": "cfb", "nba": "nba", "wnba": "nba", "ncaab": "nba",
    "nhl": "nhl", "boxing": "boxing", "ufc": "boxing", "mma": "boxing"
  };

  var host = document.getElementById("matchList");
  var searchInput = document.querySelector(".search-box input");
  if (!host) return;

  var state = {
    query: "",
    searchRaw: "",
    league: "",
    leagueLabel: "",
    loading: false,
    loaded: false
  };

  function esc(value) {
    return String(value == null ? "" : value)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  }

  function trim(value) {
    return String(value == null ? "" : value).replace(/\s+/g, " ").trim();
  }

  function httpsUrl(url, upgrade) {
    var s = trim(url);
    if (!s) return "";
    if (upgrade && /^http:\/\//i.test(s)) s = "https://" + s.slice(7);
    return /^https:\/\//i.test(s) ? s : "";
  }

  function hostAllowed(url) {
    var parsed;
    try { parsed = new URL(url); } catch (e) { return false; }
    if (parsed.protocol !== "https:") return false;
    var name = parsed.hostname.toLowerCase();
    for (var i = 0; i < PLAYER_HOSTS.length; i++) {
      var domain = PLAYER_HOSTS[i];
      if (name === domain) return true;
      if (name.length > domain.length + 1 && name.slice(-(domain.length + 1)) === "." + domain) return true;
    }
    return false;
  }

  function leagueMeta(leagueName, category) {
    var key = trim(leagueName).toLowerCase();
    var hit = LEAGUES[key];
    if (!hit) {
      key = trim(category).toLowerCase() || key || "other";
      hit = LEAGUES[key];
    }
    if (hit) return { slug: hit[0], label: hit[1] };
    return { slug: key, label: key.toUpperCase() };
  }

  function badgeFor(slug) {
    var sport = SPORTS[slug] || slug;
    if (["soccer", "boxing", "nhl", "cfb", "nfl", "nba"].indexOf(sport) !== -1) {
      return BADGE_DIR + "league-" + sport + ".png";
    }
    return BADGE_DIR + "league-default.png";
  }

  function etTime(ms) {
    return "ET " + new Date(ms).toLocaleString("en-US", {
      timeZone: "America/New_York", hour: "numeric", minute: "2-digit", hour12: true
    });
  }

  function etDate(ms) {
    return new Date(ms).toLocaleDateString("en-US", {
      timeZone: "America/New_York", month: "long", day: "numeric", year: "numeric"
    });
  }

  function flatten(body) {
    if (!body) return null;
    if (Array.isArray(body.matches)) return body.matches;
    if (!Array.isArray(body)) return null;
    var grouped = body.some(function (g) { return g && Array.isArray(g.schedule); });
    if (!grouped) return body;
    var out = [];
    body.forEach(function (g) { if (g && Array.isArray(g.schedule)) out.push.apply(out, g.schedule); });
    return out;
  }

  function normalise(raw) {
    var out = [];
    var seen = {};
    for (var i = 0; i < raw.length; i++) {
      var m = raw[i];
      if (!m || typeof m !== "object") continue;
      var id = trim(m.id || m.match_id);
      if (id && seen[id]) continue;

      var ts = Number(m.date);
      if (!isFinite(ts) || ts <= 0) {
        var iso = Date.parse(String(m.date_iso || ""));
        if (isNaN(iso)) continue;
        ts = iso;
      }

      var firstSource = Array.isArray(m.sources) && m.sources.length ? m.sources[0] : null;
      var player = httpsUrl(m.iframeUrl, false) || httpsUrl(m.watchUrl, false) ||
                   httpsUrl(firstSource && (firstSource.url || firstSource.embedUrl), false);
      if (!player || !hostAllowed(player)) continue;

      var meta = leagueMeta(m.league_name, m.category);
      var badge = badgeFor(meta.slug);
      var teams = m.teams || {};
      var home = teams.home || {};
      var away = teams.away || {};
      var logo1 = httpsUrl(away.badge, true) || badge;
      var logo2 = httpsUrl(home.badge, true) || badge;

      out.push({
        id: id,
        slug: meta.slug,
        label: meta.label,
        badge: badge,
        team1: trim(away.name) || "TBD",
        team2: trim(home.name) || "TBD",
        logo1: logo1,
        logo2: logo2,
        time2: etTime(ts),
        dateLabel: etDate(ts),
        ts: ts,
        endsAt: ts + runtimeFor(meta.slug),
        /* The feed says outright what is on air. Trust it, and keep the
           clock-based window as cover between pulls. */
        apiLive: String(m.status || "").toLowerCase() === "live",
        player: player
      });
      if (id) seen[id] = true;
    }
    out.sort(function (a, b) { return a.ts - b.ts; });
    return out;
  }

  /* "2d 4h", "3h 12m", "47m", "<1m" -- always the two largest useful
     units, so the label never grows wider than the column. */
  function waitLabel(ms) {
    var mins = Math.floor(ms / 60000);
    if (mins < 1) return "<1m";
    var days = Math.floor(mins / 1440);
    var hours = Math.floor((mins % 1440) / 60);
    var rest = mins % 60;
    if (days) return days + "d" + (hours ? " " + hours + "h" : "");
    if (hours) return hours + "h" + (rest ? " " + rest + "m" : "");
    return rest + "m";
  }

  /* Every card says where it stands: on air, how long until kick-off, or
     finished. The feed is trusted for LIVE, with the clock-based window
     as cover between pulls. */
  function liveHtml(ts, endsAt, apiLive) {
    var now = Date.now();
    if (apiLive || (now >= ts && now < endsAt)) {
      return '<span class="live-badge"><span class="live-dot"></span>LIVE</span>';
    }
    var wait = ts - now;
    if (wait <= 0) return '<span class="ended-note">Ended</span>';
    if (wait <= SOON_MS) {
      return '<span class="soon-badge">Starts in ' + waitLabel(wait) + '</span>';
    }
    return '<span class="starts-in">in ' + waitLabel(wait) + '</span>';
  }

  /* Re-evaluate every card so a match flips to LIVE on its own, without
     waiting for the next API pull or a page reload. */
  function refreshLiveStates() {
    if (!host) return;
    var all = host.querySelectorAll(".match-card");
    for (var i = 0; i < all.length; i++) {
      var card = all[i];
      var slot = card.querySelector(".countdown");
      if (!slot) continue;
      var ts = Number(card.getAttribute("data-ts"));
      var ends = Number(card.getAttribute("data-ends"));
      if (!ts || !ends) continue;
      var apiLive = card.getAttribute("data-api-live") === "1";
      var next = liveHtml(ts, ends, apiLive);
      if (slot.innerHTML !== next) slot.innerHTML = next;
    }
  }

  function cardHtml(m) {
    return '<div class="match-card" role="link" tabindex="0"' +
      ' data-league="' + esc(m.slug) + '"' +
      ' data-team1="' + esc(m.team1) + '"' +
      ' data-team2="' + esc(m.team2) + '"' +
      ' data-logo1="' + esc(m.logo1) + '"' +
      ' data-logo2="' + esc(m.logo2) + '"' +
      ' data-time2="' + esc(m.time2) + '"' +
      ' data-ts="' + m.ts + '"' +
      ' data-ends="' + m.endsAt + '"' +
      ' data-api-live="' + (m.apiLive ? "1" : "0") + '"' +
      ' data-player="' + esc(m.player) + '">' +
        '<div class="match-head">' +
          '<div class="league-badge"> <img src="' + esc(m.badge) + '" alt="' + esc(m.label) +
            ' logo" class="league-logo" loading="lazy"> ' + esc(m.label) + ' </div>' +
          '<div class="match-date">' + esc(m.dateLabel) + '</div>' +
        '</div>' +
        '<div class="match-row">' +
          '<div class="team"> <img src="' + esc(m.logo1) + '" alt="' + esc(m.team1) + '"> ' + esc(m.team1) + ' </div>' +
          '<div class="vs">VS</div>' +
          '<div class="team"> <img src="' + esc(m.logo2) + '" alt="' + esc(m.team2) + '"> ' + esc(m.team2) + ' </div>' +
          '<div class="match-info">' +
            '<div class="match-time">' + esc(m.time2) + '</div>' +
            '<div class="countdown">' + liveHtml(m.ts, m.endsAt, m.apiLive) + '</div>' +
          '</div>' +
        '</div>' +
      '</div>';
  }

  function statusHtml(title, detail) {
    return '<div class="no-matches board-status" style="display:flex;">' +
      '<h3>' + esc(title) + '</h3><p>' + esc(detail) + '</p></div>';
  }

  function cards() {
    return Array.prototype.slice.call(host.querySelectorAll(".match-card"));
  }

  function leagueAliases(league) {
    if (league === "cfb") return ["cfb", "ncaaf"];
    if (league === "ufc" || league === "mma") return ["ufc", "mma"];
    if (league === "soccer") {
      return ["premier league", "laliga", "laliga 2", "serie a", "bundesliga", "ligue 1",
              "efl championship", "liga mx", "mls", "champions league", "europa league", "conference league"];
    }
    if (league === "f1" || league === "formula 1") return ["formula 1", "f1"];
    if (league === "golf") return ["golf", "pga"];
    return [league];
  }

  function applyView() {
    var query = state.query;
    var aliases = state.league ? leagueAliases(state.league) : null;
    var visible = 0;
    cards().forEach(function (card) {
      var ok = true;
      if (query) {
        var t1 = (card.dataset.team1 || "").toLowerCase();
        var t2 = (card.dataset.team2 || "").toLowerCase();
        ok = t1.indexOf(query) !== -1 || t2.indexOf(query) !== -1;
      } else if (aliases) {
        ok = aliases.indexOf((card.dataset.league || "").toLowerCase()) !== -1;
      }
      card.style.display = ok ? "block" : "none";
      if (ok) visible++;
    });
    return visible;
  }

  function refreshEmptyStates() {
    var total = cards().length;
    var visible = applyView();
    var noMatches = document.querySelector(".no-matches");
    var noLeague = document.querySelector(".no-league");
    var showMatches = total > 0 && visible === 0 && !state.league && state.query !== "";
    var showLeague = total > 0 && visible === 0 && state.league !== "";

    if (noMatches) {
      if (showMatches) {
        var span = noMatches.querySelector(".query-text");
        if (span) span.textContent = state.searchRaw || state.query;
        noMatches.style.display = "flex";
      } else {
        noMatches.style.display = "none";
      }
    }
    if (noLeague) {
      if (showLeague) {
        var qspan = noLeague.querySelector(".query-text");
        if (qspan) qspan.textContent = state.leagueLabel;
        noLeague.style.display = "flex";
      } else {
        noLeague.style.display = "none";
      }
    }
  }

  function wireImageFallbacks() {
    host.addEventListener("error", function (event) {
      var img = event.target;
      if (!img || img.tagName !== "IMG") return;
      var card = img.closest ? img.closest(".match-card") : null;
      var backup = card ? (card.querySelector(".league-badge img") || {}).src || "" : "";
      if (backup && img.getAttribute("src") !== backup) {
        img.setAttribute("src", backup);
      } else {
        img.style.visibility = "hidden";
      }
    }, true);
  }

  /* ---------- card -> channel ---------- */

  function openCard(card) {
    var data = {
      league: card.dataset.league,
      team1: card.dataset.team1,
      team2: card.dataset.team2,
      logo1: card.dataset.logo1,
      logo2: card.dataset.logo2,
      time2: card.dataset.time2,
      player: card.dataset.player,
      leagueLogo: (card.querySelector(".league-badge img") || {}).src || ""
    };
    if (!data.team1 || !data.team2 || !data.player) return;
    global.location.href = CHANNEL_PAGE + "?m=" + encodeURIComponent(btoa(encodeURIComponent(JSON.stringify(data))));
  }

  /* ---------- feed ---------- */

  function load() {
    if (state.loading) return;
    state.loading = true;
    if (!cards().length) {
      host.setAttribute("aria-busy", "true");
      host.innerHTML = statusHtml("Loading today's schedule\u2026", "Fetching the latest fixtures.");
    }

    fetch(API_URL, { cache: "no-store", headers: { Accept: "application/json" } })
      .then(function (res) {
        if (!res.ok) throw new Error("HTTP " + res.status);
        return res.json();
      })
      .then(function (body) {
        var raw = flatten(body);
        if (!raw) throw new Error("Unexpected schedule payload");
        var list = normalise(raw);
        if (!list.length) {
          host.innerHTML = statusHtml("No matches scheduled right now", "Nothing is listed at the moment. Please check back later.");
          return;
        }
        host.innerHTML = list.map(cardHtml).join("");
        state.loaded = true;
        refreshEmptyStates();
      })
      .catch(function (err) {
        if (!state.loaded) {
          host.innerHTML = statusHtml("Unable to load the schedule right now", "Please check your connection and try again in a moment.");
        }
        if (global.console) global.console.error("[schedule]", err);
      })
      .then(function () {
        state.loading = false;
        host.setAttribute("aria-busy", "false");
      });
  }

  /* ---------- clock + date ---------- */

  function tickClock() {
    var timeEl = document.getElementById("etTime");
    var dateEl = document.getElementById("etDate");
    var now = new Date();
    if (timeEl) timeEl.innerText = now.toLocaleString("en-US", {
      timeZone: "America/New_York", hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: true
    });
    if (dateEl) dateEl.innerText = now.toLocaleString("en-US", {
      timeZone: "America/New_York", weekday: "long", month: "long", day: "numeric", year: "numeric"
    });
  }

  function setCurrentDate() {
    var el = document.getElementById("currentDate");
    if (!el) return;
    el.textContent = new Date().toLocaleDateString("en-US", {
      weekday: "long", year: "numeric", month: "long", day: "numeric"
    }) + " - Schedule";
  }

  /* ---------- boot ---------- */

  function init() {
    tickClock();
    global.setInterval(tickClock, 1000);
    setCurrentDate();

    wireImageFallbacks();

    if (searchInput) {
      searchInput.addEventListener("input", function () {
        state.query = this.value.toLowerCase().trim();
        state.searchRaw = this.value;
        state.league = "";
        state.leagueLabel = "";
        refreshEmptyStates();
      });
    }

    Array.prototype.forEach.call(document.querySelectorAll(".navbar-nav .nav-link"), function (link) {
      link.addEventListener("click", function (event) {
        event.preventDefault();
        var label = trim(this.textContent);
        var league = label.toLowerCase().replace(" streams", "").trim();
        if (searchInput) searchInput.value = "";
        state.query = "";
        state.searchRaw = "";
        if (state.league === league) {
          state.league = "";
          state.leagueLabel = "";
        } else {
          state.league = league;
          state.leagueLabel = label;
        }
        refreshEmptyStates();
      });
    });

    document.addEventListener("click", function (event) {
      /* Sport cards in the article carry data-filter-link; filter, then let the
       * anchor's own href="#schedule" scroll the board into view. */
      var link = event.target.closest ? event.target.closest("[data-filter-link]") : null;
      if (link) {
        var value = String(link.getAttribute("data-filter-link") || "").trim().toLowerCase();
        if (searchInput) searchInput.value = "";
        state.query = "";
        state.searchRaw = "";
        if (value) {
          state.league = value;
          state.leagueLabel = trim(link.textContent) || value.toUpperCase();
        }
        refreshEmptyStates();
        return;
      }
      var card = event.target.closest ? event.target.closest(".match-card") : null;
      if (!card || !host.contains(card)) return;
      openCard(card);
    });

    document.addEventListener("keydown", function (event) {
      if (event.key !== "Enter" && event.key !== " " && event.key !== "Spacebar") return;
      var card = event.target.closest ? event.target.closest(".match-card") : null;
      if (!card || !host.contains(card)) return;
      event.preventDefault();
      openCard(card);
    });

    load();
    global.setInterval(refreshLiveStates, LIVE_TICK_MS);
    global.setInterval(function () {
      if (document.visibilityState === "visible") load();
    }, REFRESH_MS);
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})(window, document);
