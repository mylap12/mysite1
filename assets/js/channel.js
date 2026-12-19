/* StreamEast channel page: reads the fixture from ?m=, renders the fixture
 * card and the five-row "Available streams" table, then hands the selected
 * row to the player page. Same markup and behaviour as the reference. */
(function (global, document) {
  "use strict";

  var box = document.getElementById("matchBox");
  var body = document.getElementById("streamBody");
  var HOME_PAGE = "../";
  var PLAYER_PAGE = "../player/";
  var PLAYER_HOSTS = ["aurasportsplayer.cfd", "aurasports.xyz"];

  function esc(value) {
    return String(value == null ? "" : value)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  }

  function isHttps(url) {
    return /^https:\/\//i.test(String(url || "").trim());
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

  function encodeParam(value) {
    return encodeURIComponent(btoa(encodeURIComponent(value)));
  }

  function showError(message) {
    document.title = "Match not found - StreamEast";
    if (box) {
      box.innerHTML = '<div class="match-card"><div class="league">StreamEast</div>' +
        '<div class="teams" style="display:block;padding:18px 0;text-align:center;font-weight:600;">' + esc(message) + '</div>' +
        '<div class="time"><a href="' + HOME_PAGE + '" style="color:inherit;text-decoration:none;">Back to Matches</a></div></div>';
    }
    var table = document.querySelector(".table-box");
    if (table) table.remove();
  }

  var param = null;
  try { param = new URLSearchParams(global.location.search).get("m"); } catch (e) { param = null; }
  if (!param) {
    showError("No match selected. Pick a fixture from the schedule.");
    return;
  }

  var d = null;
  try { d = JSON.parse(decodeURIComponent(atob(param))); } catch (e) { d = null; }
  if (!d || typeof d !== "object" || !d.team1 || !d.team2) {
    showError("That link is incomplete or has expired. Pick the fixture again from the schedule.");
    return;
  }

  var player = typeof d.player === "string" ? d.player.trim() : "";
  if (!isHttps(player) || !hostAllowed(player)) {
    showError("That link does not point to an approved stream source.");
    return;
  }

  if (box) {
    box.innerHTML =
      '<div class="match-card">' +
        '<div class="league">' + esc(d.league || "") + '</div>' +
        '<div class="teams">' +
          '<div>' + (isHttps(d.logo1) ? '<img src="' + esc(d.logo1) + '" alt="">' : '') + '<span>' + esc(d.team1) + '</span></div>' +
          '<div class="vs">VS</div>' +
          '<div>' + (isHttps(d.logo2) ? '<img src="' + esc(d.logo2) + '" alt="">' : '') + '<span>' + esc(d.team2) + '</span></div>' +
        '</div>' +
        '<div class="time">' + esc(d.time2 || "") + '</div>' +
      '</div>';
  }

  document.title = d.team1 + " vs " + d.team2 + " Live Stream | " + (d.league || "") + " \u2013 StreamEast";

  var sources = ["MethStreams", "BuffStreams", "TotalSportek", "SportSurge", "CrackStreams"];
  if (body) {
    body.innerHTML = "";
    sources.forEach(function (name) {
      var row = document.createElement("tr");
      row.tabIndex = 0;
      row.setAttribute("role", "button");
      row.setAttribute("aria-label", "Watch " + name);
      row.innerHTML =
        '<td class="cell-name">' + esc(name.trim()) + '</td>' +
        '<td><span class="pill">HD</span></td>' +
        '<td><span class="gold">\ud83e\udd47 Gold</span></td>' +
        '<td>ENG</td>' +
        '<td>2</td>' +
        '<td><button type="button" class="watch-btn" tabindex="-1"> Watch</button></td>';
      body.appendChild(row);
    });
  }

  function goPlay() {
    global.location.href = PLAYER_PAGE + "?url=" + encodeParam(player);
  }

  if (body) {
    body.addEventListener("click", function (event) {
      if (event.target.closest && event.target.closest("tr")) goPlay();
    });
    body.addEventListener("keydown", function (event) {
      if (event.key !== "Enter" && event.key !== " " && event.key !== "Spacebar") return;
      if (!event.target.closest || !event.target.closest("tr")) return;
      event.preventDefault();
      goPlay();
    });
  }
})(window, document);
