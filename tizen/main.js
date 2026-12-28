// Lewis Boards for Samsung TVs. This app only opens the player page full screen, keeps the TV awake and
// reconnects by itself. Everything on screen comes from the website, so the app never needs updating for new boards.
(function () {
  'use strict';
  var PLAYER = 'https://lewis-tv-boards.netlify.app/tv/';
  var frame = document.getElementById('player'), wait = document.getElementById('wait'), awake = document.getElementById('awake');
  var heard = 0, opened = 0, backs = [];

  function ask(fn) { try { return fn() || ''; } catch (e) { return ''; } }
  // The TV's own ID stays the same after a reinstall, so the TV keeps its name and screens
  var duid = ask(function () { return webapis.productinfo.getDuid(); });
  var model = ask(function () { return webapis.productinfo.getRealModel(); }) || ask(function () { return webapis.productinfo.getModel(); });

  function open() {
    opened = Date.now();
    var hash = 'app=1' + (duid ? '&id=tv-' + encodeURIComponent(duid.replace(/[^A-Za-z0-9_-]/g, '')) : '') + (model ? '&model=' + encodeURIComponent(model) : '');
    frame.src = PLAYER + '?t=' + opened + '#' + hash;
  }
  function stayAwake() {
    ask(function () { webapis.appcommon.setScreenSaver(webapis.appcommon.AppCommonScreenSaverState.SCREEN_SAVER_OFF); });
    ask(function () { var p = awake.play(); if (p && p.catch) p.catch(function () {}); });
  }

  // The player says it is alive every 20 seconds. If it goes quiet, open it again.
  window.addEventListener('message', function (e) {
    if (e.source !== frame.contentWindow || !e.data || e.data.lewisTv !== 'alive') return;
    heard = Date.now(); wait.className = 'off';
  });
  setInterval(function () {
    var now = Date.now(), quiet = now - Math.max(heard, opened);
    if (quiet > (heard > opened ? 120000 : 40000)) { wait.className = ''; open(); }
    stayAwake();
  }, 10000);

  // Remote: arrows go to the player. Back three times quickly closes the app, so one stray press doesn't.
  document.addEventListener('keydown', function (e) {
    if (e.keyCode === 10009) {
      e.preventDefault();
      var now = Date.now(); backs = backs.filter(function (t) { return now - t < 3000; }); backs.push(now);
      if (backs.length >= 3) ask(function () { tizen.application.getCurrentApplication().exit(); });
    } else if (frame.contentWindow) frame.contentWindow.postMessage({ lewisKey: e.keyCode }, '*');
  });
  document.addEventListener('visibilitychange', function () { if (!document.hidden) { stayAwake(); if (Date.now() - heard > 60000) open(); } });

  stayAwake(); open();
})();
