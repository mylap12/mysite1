/* StreamEast player page: decodes ?url= and loads it in the player iframe.
 * Only https URLs on the approved AuraSports player hosts are accepted. */
(function (global, document) {
  "use strict";

  var PLAYER_HOSTS = ["aurasportsplayer.cfd", "aurasports.xyz"];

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

  function message(text) {
    document.body.innerHTML = "<h3 style='text-align:center;margin-top:20px;'>" + text + "</h3>";
  }

  var encodedUrl = null;
  try { encodedUrl = new URLSearchParams(global.location.search).get("url"); } catch (e) { encodedUrl = null; }
  if (!encodedUrl) {
    message("No Player URL Provided");
    return;
  }

  var playerUrl = null;
  try { playerUrl = decodeURIComponent(atob(encodedUrl)); } catch (e) { playerUrl = null; }
  if (!playerUrl || !hostAllowed(playerUrl)) {
    message("Invalid stream link. Go back to the matches and pick a source again.");
    return;
  }

  var frame = document.getElementById("playerFrame");
  if (frame) frame.src = playerUrl;
})(window, document);
