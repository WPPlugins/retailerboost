(function (win, doc) {
  "use strict";
  var config = win.retailerBoostConfig;
  if (
    !config ||
    !/^[a-zA-Z0-9_-]{10,80}$/.test(config.sourceId) ||
    win.retailerBoostFlush
  )
    return;
  var sent = {};
  var knownEvents = {};
  var sentOrders = {};
  var pageSent = false;
  var params = [
    "gclid",
    "gbraid",
    "wbraid",
    "msclkid",
    "utm_source",
    "utm_medium",
    "utm_campaign",
    "utm_term",
    "utm_content",
    "ref",
    "ref2",
    "vrb",
    "vrm",
  ];
  function allowed() {
    try {
      if (
        typeof win.wp_is_service_denied === "function" &&
        win.wp_is_service_denied("retailerboost")
      )
        return false;
      if (typeof win.wp_has_consent === "function") {
        var consentType =
          typeof win.wp_consent_type !== "undefined"
            ? win.wp_consent_type
            : win.wp_fallback_consent_type;
        if (
          (typeof consentType !== "string" || !consentType.trim()) &&
          config.consentMode !== "not_required"
        )
          return false;
        return (
          win.wp_has_consent("marketing") === true &&
          win.wp_has_consent("statistics") === true
        );
      }
      return config.consentMode === "not_required";
    } catch (error) {
      return false;
    }
  }
  function cookie(name, value, days) {
    try {
      doc.cookie =
        name +
        "=" +
        encodeURIComponent(value) +
        ";path=/;max-age=" +
        days * 86400 +
        ";SameSite=Lax;Secure";
    } catch (error) {}
  }
  function uuid() {
    if (win.crypto.randomUUID) return win.crypto.randomUUID();
    var bytes = new Uint8Array(16);
    win.crypto.getRandomValues(bytes);
    bytes[6] = (bytes[6] & 15) | 64;
    bytes[8] = (bytes[8] & 63) | 128;
    var parts = [];
    for (var i = 0; i < bytes.length; i++)
      parts.push(("0" + bytes[i].toString(16)).slice(-2));
    var hex = parts.join("");
    return (
      hex.slice(0, 8) +
      "-" +
      hex.slice(8, 12) +
      "-" +
      hex.slice(12, 16) +
      "-" +
      hex.slice(16, 20) +
      "-" +
      hex.slice(20)
    );
  }
  function visitor() {
    var match = doc.cookie.match(/(?:^|; )_rb_vid=([a-f0-9-]{36})(?:;|$)/i);
    var id = match ? match[1] : uuid();
    cookie("_rb_vid", id, 30);
    cookie("_rb_consent", "yes", 30);
    return id;
  }
  // Query keys such as WooCommerce order keys, emails and search terms never leave the store.
  function safeUrl(input, includeAttribution) {
    try {
      var url = new URL(input);
      var clean = new URL(url.origin + url.pathname);
      if (includeAttribution)
        params.forEach(function (key) {
          var value = url.searchParams.get(key);
          if (value && value.length <= 500) clean.searchParams.set(key, value);
        });
      return clean.href;
    } catch (error) {
      return "";
    }
  }
  function send(path, payload) {
    if (!allowed()) return;
    win
      .fetch("https://s1.rbrun.com/api/" + path, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "omit",
        keepalive: true,
        body: JSON.stringify(payload),
      })
      .catch(function () {});
  }
  win.retailerBoostQueue = win.retailerBoostQueue || [];
  win.retailerBoostFlush = function () {
    if (!allowed()) {
      cookie("_rb_vid", "", 0);
      cookie("_rb_consent", "", 0);
      sent = {};
      pageSent = false;
      return;
    }
    // Refuse duplicate legacy installers rather than reporting each visit twice.
    var scripts = doc.querySelectorAll("script[src]");
    for (var i = 0; i < scripts.length; i++)
      if (
        /^https:\/\/s1\.rbrun\.com\/[ec]\.min\.js(?:\?|$)/.test(scripts[i].src)
      )
        return;
    var vid = visitor();
    var url = safeUrl(win.location.href, true);
    if (!pageSent) {
      pageSent = true;
      send("visit", {
        source_id: config.sourceId,
        vid: vid,
        landing_page: url,
        referrer: safeUrl(doc.referrer, false),
        event_type: "page_view",
      });
    }
    while (win.retailerBoostQueue.length) {
      var entry = win.retailerBoostQueue.shift();
      if (
        config.legacyMode &&
        entry.order &&
        !sentOrders[entry.order.order_id]
      ) {
        sentOrders[entry.order.order_id] = true;
        send("conversion", {
          source_id: config.sourceId,
          vid: vid,
          order_id: entry.order.order_id,
          order_number: entry.order.order_number,
          order_total_cents: entry.order.order_total_cents,
          currency: entry.order.currency,
        });
      }
      (entry.events || []).forEach(function (event) {
        knownEvents[event] = true;
        if (
          sent[event] ||
          [
            "page_viewed",
            "product_viewed",
            "collection_viewed",
            "cart_viewed",
            "checkout_started",
          ].indexOf(event) === -1
        )
          return;
        sent[event] = true;
        send("heartbeat", {
          source_id: config.sourceId,
          vid: vid,
          event_name: event,
          url: url,
        });
      });
    }
    Object.keys(knownEvents).forEach(function (event) {
      if (
        !sent[event] &&
        [
          "page_viewed",
          "product_viewed",
          "collection_viewed",
          "cart_viewed",
          "checkout_started",
        ].indexOf(event) !== -1
      ) {
        sent[event] = true;
        send("heartbeat", {
          source_id: config.sourceId,
          vid: vid,
          event_name: event,
          url: url,
        });
      }
    });
  };
  doc.addEventListener("wp_listen_for_consent_change", win.retailerBoostFlush);
  doc.addEventListener(
    "wp_consent_api_status_change_service",
    win.retailerBoostFlush,
  );
  doc.addEventListener("wp_consent_type_defined", win.retailerBoostFlush);
  win.retailerBoostFlush();
})(window, document);
