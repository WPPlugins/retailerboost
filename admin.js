(function (win, doc) {
  "use strict";
  var config = win.retailerBoostAdmin;
  if (!config) return;
  var attempts = 0;
  var timer;
  var waiting = false;
  function check() {
    if (++attempts > 90) {
      win.clearInterval(timer);
      timer = null;
      return;
    }
    var body = new URLSearchParams({
      action: "retailerboost_poll",
      nonce: config.nonce,
    });
    win
      .fetch(config.url, {
        method: "POST",
        credentials: "same-origin",
        body: body,
      })
      .then(function (response) {
        return response.json();
      })
      .then(function (response) {
        if (response.success && response.data.connected) {
          win.clearInterval(timer);
          win.location.reload();
        }
      })
      .catch(function () {});
  }
  var connect = doc.querySelector(
    'input[name="action"][value="retailerboost_connect"]',
  );
  if (connect)
    connect.form.addEventListener("submit", function () {
      waiting = true;
      attempts = 0;
      if (!timer) timer = win.setInterval(check, 4000);
    });
  var pending = doc.querySelector(
    'input[name="action"][value="retailerboost_check"]',
  );
  if (connect && pending) {
    waiting = true;
    timer = win.setInterval(check, 4000);
  }
  win.addEventListener("focus", function () {
    if (waiting) {
      attempts = 0;
      check();
      if (!timer) timer = win.setInterval(check, 4000);
    }
  });
})(window, document);
