(function (win, doc) {
  "use strict";
  var config = win.retailerBoostAdmin;
  var root = doc.getElementById("retailerboost-dashboard");
  if (!config || !root) return;
  var t = win.RetailerBoostNativeOnboarding.copy(config.nativeLocalization);
  var direction = t.locale.startsWith("ar") ? "rtl" : "ltr";
  root.lang = t.locale;
  root.dir = direction;
  var viewLabels = {
    overview: t("Overview"), orders: t("Orders"), insights: t("Insights"), opportunities: t("Opportunities"),
    products: t("Products"), countries: t("Countries"), billing: t("Billing"), funding: t("Funding"),
    "merchant-center": "Merchant Center", referrals: t("Referrals"), setup: t("Setup"), help: t("Help"),
  };
  var orderStatuses = {
    processing: t("Processing"), completed: t("Completed"), complete: t("Completed"), refunded: t("Refunded"),
    cancelled: t("Canceled"), canceled: t("Canceled"), "on-hold": t("On hold"), holded: t("On hold"),
    failed: t("Failed"), pending: t("Pending"), "checkout-draft": t("Draft"), closed: t("Closed"),
    payment_review: t("Payment under review"), pending_payment: t("Payment pending"),
  };
  function dateOnly(value) {
    var dateWithoutTime = /^\d{4}-\d{2}-\d{2}$/.test(value);
    var date = new Date(dateWithoutTime ? value + "T00:00:00Z" : value);
    if (Number.isNaN(date.getTime())) return value;
    return date.toLocaleDateString(t.locale, { calendar: "gregory", timeZone: dateWithoutTime ? "UTC" : undefined, dateStyle: "medium" });
  }
  function statusLabel(status) {
    return Object.prototype.hasOwnProperty.call(orderStatuses, status) ? orderStatuses[status] : status;
  }
  var views = [
    "overview",
    "orders",
    "insights",
    "opportunities",
    "products",
    "countries",
    "billing",
    "funding",
    "merchant-center",
    "referrals",
    "setup",
    "help",
  ];
  var initialView = win.location.hash.replace(/^#rb-/, "");
  var view =
      views.indexOf(initialView) !== -1
        ? initialView
        : config.initialView || "overview",
    page = 1,
    sequence = 0;
  function nextSetupStep(checks) {
    var groups = {
      expectations: checks.expectations,
      google: checks.google && checks.merchantCenter,
      country: checks.country,
      campaign: checks.campaign,
      commission: checks.commission,
      payments: checks.payments,
      tracking: checks.tracking && checks.orders,
    };
    return (
      Object.keys(groups).find(function (key) {
        return !groups[key];
      }) || null
    );
  }
  function requestKey() {
    if (win.crypto && typeof win.crypto.randomUUID === "function")
      return win.crypto.randomUUID();
    var bytes = new Uint8Array(16);
    if (win.crypto && typeof win.crypto.getRandomValues === "function")
      win.crypto.getRandomValues(bytes);
    else
      for (var i = 0; i < bytes.length; i++)
        bytes[i] = Math.floor(Math.random() * 256);
    bytes[6] = (bytes[6] & 15) | 64;
    bytes[8] = (bytes[8] & 63) | 128;
    var hex = Array.from(bytes)
      .map(function (byte) {
        return byte.toString(16).padStart(2, "0");
      })
      .join("");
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
  function node(tag, text, className) {
    var item = doc.createElement(tag);
    if (text !== undefined) item.textContent = text;
    if (className) item.className = className;
    return item;
  }
  function money(value, currency) {
    try {
      return new Intl.NumberFormat(t.locale, {
        style: "currency",
        currency: currency || "USD",
      }).format(value);
    } catch (error) {
      return String(value);
    }
  }
  function link(text, url) {
    var item = node("a", text, "rb-link");
    try {
      var parsed = new URL(url);
      if (parsed.protocol !== "https:") return node("span", text);
      item.href = parsed.href;
    } catch (error) {
      return node("span", text);
    }
    item.target = "_blank";
    item.rel = "noopener noreferrer";
    return item;
  }
  var providerPending = false;
  var setupRecovering = false;
  var header = node("div", undefined, "rb-header");
  var title = node("div"),
    logo = node("img", undefined, "rb-logo");
  logo.src = config.logoUrl;
  logo.alt = "RetailerBoost";
  title.append(logo, node("h2", t("Your store’s Google Shopping performance")));
  header.append(title);
  root.append(header);
  var navigation = node("div", undefined, "rb-tabs");
  navigation.setAttribute("role", "tablist");
  navigation.setAttribute("aria-label", "RetailerBoost");
  views.forEach(function (name) {
    var button = node(
      "button",
      viewLabels[name],
      "rb-tab",
    );
    button.type = "button";
    button.setAttribute("role", "tab");
    button.dataset.view = name;
    button.id = "rb-tab-" + name;
    button.setAttribute("aria-controls", "rb-view");
    button.addEventListener("click", function () {
      if (name !== view) {
        countryPanel = "overview";
        countryFocus = null;
      }
      view = name;
      page = 1;
      win.history.replaceState(null, "", "#rb-" + name);
      load();
    });
    navigation.append(button);
  });
  navigation.addEventListener("keydown", function (event) {
    var buttons = Array.from(navigation.querySelectorAll("button"));
    var index = buttons.indexOf(doc.activeElement);
    if (
      index === -1 ||
      ["ArrowLeft", "ArrowRight", "Home", "End"].indexOf(event.key) === -1
    )
      return;
    event.preventDefault();
    var next =
      event.key === "Home"
        ? 0
        : event.key === "End"
          ? buttons.length - 1
          : (index + ((event.key === "ArrowRight") === (direction === "ltr") ? 1 : -1) + buttons.length) %
            buttons.length;
    buttons[next].focus();
    buttons[next].click();
  });
  root.append(navigation);
  var filters = node("div", undefined, "rb-filters");
  function dateInput(text, date) {
    var label = node("label", text);
    var input = node("input");
    input.type = "date";
    input.value = date;
    label.append(input);
    filters.append(label);
    return input;
  }
  var today = new Date();
  today.setUTCDate(today.getUTCDate() - 1);
  var past = new Date(today);
  past.setUTCDate(past.getUTCDate() - 29);
  var from = dateInput(t("From"), past.toISOString().slice(0, 10)),
    to = dateInput(t("To"), today.toISOString().slice(0, 10));
  var refresh = node("button", t("Refresh"), "rb-button");
  refresh.type = "button";
  refresh.addEventListener("click", load);
  header.append(refresh);
  var presets = node("select");
  presets.setAttribute("aria-label", t("Date range"));
  [
    [30, t("Last {0} days", t.count(30))],
    [7, t("Last {0} days", t.count(7))],
    [90, t("Last {0} days", t.count(90))],
    [0, t("Custom dates")],
  ].forEach(function (entry) {
    var option = node("option", entry[1]);
    option.value = entry[0];
    presets.append(option);
  });
  presets.addEventListener("change", function () {
    var days = Number(presets.value);
    if (!days) return;
    var end = new Date();
    end.setUTCDate(end.getUTCDate() - 1);
    var start = new Date(end);
    start.setUTCDate(start.getUTCDate() - days + 1);
    from.value = start.toISOString().slice(0, 10);
    to.value = end.toISOString().slice(0, 10);
    page = 1;
    load();
  });
  [from, to].forEach(function (input) {
    input.addEventListener("change", function () {
      presets.value = "0";
      page = 1;
      load();
    });
  });
  filters.prepend(presets);
  var searchLabel = node("label", t("Search orders"));
  var search = node("input");
  search.type = "search";
  search.placeholder = t("Order ID or number");
  searchLabel.append(search);
  filters.append(searchLabel);
  var searchTimer;
  search.addEventListener("input", function () {
    win.clearTimeout(searchTimer);
    searchTimer = win.setTimeout(function () {
      page = 1;
      load();
    }, 350);
  });
  root.append(filters);
  var content = node("div", undefined, "rb-content");
  content.id = "rb-view";
  content.setAttribute("role", "tabpanel");
  content.setAttribute("tabindex", "0");
  content.setAttribute("aria-live", "polite");
  root.append(content);
  function table(labels, rows) {
    var wrapper = node("div", undefined, "rb-table-scroll"),
      t = node("table", undefined, "rb-table"),
      thead = node("thead"),
      tr = node("tr");
    labels.forEach(function (label) {
      var th = node("th", label);
      th.setAttribute("scope", "col");
      tr.append(th);
    });
    thead.append(tr);
    t.append(thead);
    var body = node("tbody");
    rows.forEach(function (cells) {
      var row = node("tr");
      cells.forEach(function (cell) {
        var td = node("td");
        if (cell instanceof win.Node) td.append(cell);
        else td.textContent = String(cell);
        row.append(td);
      });
      body.append(row);
    });
    t.append(body);
    wrapper.append(t);
    return wrapper;
  }
  function metric(label, value) {
    var card = node("div", undefined, "rb-metric");
    card.append(node("span", label), node("strong", value));
    return card;
  }
  function overview(data) {
    var pending =
      data.traffic &&
      ["pending", "unavailable"].indexOf(data.traffic.state) !== -1;
    var adsReady = data.measured
      ? data.measured.ads
      : Boolean(data.ads && data.ads.state !== "not_tracked");
    var visitsReady = data.measured
      ? data.measured.visits
      : Boolean(
          data.traffic && ["ok", "zero"].indexOf(data.traffic.state) !== -1,
        );
    if (pending || !visitsReady)
      content.append(
        node(
          "p",
          (data.traffic && data.traffic.state) === "pending"
            ? t("Order and visitor data is loading.")
            : (data.traffic && data.traffic.state) === "no_pixel"
              ? t("Waiting for storefront activity with consent. Open Setup to check tracking.")
              : t("Order and visitor data is temporarily unavailable. Ad delivery figures are shown separately."),
          "rb-notice",
        ),
      );
    var totals = data.totals || {},
      currency = data.currency || "USD",
      cards = node("div", undefined, "rb-metrics");
    cards.append(
      metric(
        t("Sales from our ads"),
        pending ? t("Awaiting data") : money(totals.revenue || 0, currency),
      ),
      metric(
        t("Orders from our ads"),
        pending ? t("Awaiting data") : t.count(totals.orders || 0),
      ),
      metric(
        t("Commission"),
        pending ? t("Awaiting data") : money(totals.commission || 0, currency),
      ),
      metric(
        t("Ad clicks"),
        adsReady ? t.count(totals.clicks || 0) : t("Awaiting data"),
      ),
      metric(
        t("Ad impressions"),
        adsReady ? t.count(totals.impressions || 0) : t("Awaiting data"),
      ),
      metric(
        t("Store visits"),
        visitsReady ? t.count(totals.sessionDays || 0) : t("Awaiting data"),
      ),
    );
    content.append(cards);
    content.append(
      node(
        "p",
        t("RetailerBoost pays for the ads. Commission applies only to orders attributed to our campaigns."),
        "rb-muted",
      ),
    );
    if (data.campaign) {
      var status = node("section", undefined, "rb-setup-card");
      status.append(
        node("h3", data.campaign.headline),
        node("p", data.campaign.detail),
      );
      if (data.campaign.explanation) {
        status.append(node("p", data.campaign.explanation));
        if (data.campaign.metrics && data.campaign.metrics.length) {
          var results = node("div", undefined, "rb-metrics");
          data.campaign.metrics.forEach(function (item) {
            results.append(metric(item.label, item.value));
          });
          status.append(results);
        }
      } else if (data.campaign.explainer) {
        var more = node("details");
        more.append(
          node("summary", t("What happens next")),
          node("p", data.campaign.explainer.what),
          node("p", data.campaign.explainer.action),
        );
        if (data.campaign.explainer.nextStep)
          more.append(node("p", data.campaign.explainer.nextStep));
        status.append(more);
      }
      content.prepend(status);
    }
    var days = data.data || [];
    if (days.length && !pending) content.append(revenueChart(days, currency));
    if (days.length)
      content.append(
        table(
          [
            t("Date"),
            t("Ad impressions"),
            t("Ad clicks"),
            t("Orders from our ads"),
            t("Attributed sales"),
          ],
          days
            .slice(-90)
            .reverse()
            .map(function (day) {
              return [
                dateOnly(day.date),
                adsReady ? t.count(day.impressions) : t("Awaiting data"),
                adsReady ? t.count(day.clicks) : t("Awaiting data"),
                pending ? t("Awaiting data") : t.count(day.orders),
                pending ? t("Awaiting data") : money(day.revenue, currency),
              ];
            }),
        ),
      );
    if (data.meta && data.meta.cacheable === false)
      content.append(
        node(
          "p",
          t("Some data is unavailable. Refresh before using these figures."),
          "rb-notice",
        ),
      );
  }
  function revenueChart(days, currency) {
    var figure = node("figure", undefined, "rb-chart");
    figure.append(node("figcaption", t("Sales from our ads")));
    var svg = doc.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("viewBox", "0 0 900 230");
    svg.setAttribute("role", "img");
    svg.setAttribute(
      "aria-label",
      t("Attributed sales from {0} to {1}. Daily values are in the table below.", dateOnly(days[0].date), dateOnly(days[days.length - 1].date)),
    );
    var max = Math.max(
      1,
      ...days.map(function (day) {
        return Number(day.revenue) || 0;
      }),
    );
    var points = days.map(function (day, index) {
      return [
        35 + (index * 830) / Math.max(1, days.length - 1),
        195 - ((Number(day.revenue) || 0) * 165) / max,
      ];
    });
    var area = doc.createElementNS(svg.namespaceURI, "polygon");
    area.setAttribute(
      "points",
      "35,195 " +
        points
          .map(function (p) {
            return p.join(",");
          })
          .join(" ") +
        " 865,195",
    );
    area.setAttribute("class", "rb-chart-area");
    svg.append(area);
    var line = doc.createElementNS(svg.namespaceURI, "polyline");
    line.setAttribute(
      "points",
      points
        .map(function (p) {
          return p.join(",");
        })
        .join(" "),
    );
    line.setAttribute("class", "rb-chart-line");
    svg.append(line);
    points.forEach(function (point, index) {
      var dot = doc.createElementNS(svg.namespaceURI, "circle");
      dot.setAttribute("cx", point[0]);
      dot.setAttribute("cy", point[1]);
      dot.setAttribute("r", "4");
      dot.setAttribute("class", "rb-chart-dot");
      var title = doc.createElementNS(svg.namespaceURI, "title");
      title.textContent =
        t("{0} · {1}", dateOnly(days[index].date), money(days[index].revenue, currency));
      dot.append(title);
      svg.append(dot);
    });
    figure.append(
      svg,
      node(
        "p",
        t("{0} to {1} · Peak daily sales {2}", dateOnly(days[0].date), dateOnly(days[days.length - 1].date), money(max === 1 && !days.some(function (day) { return day.revenue; }) ? 0 : max, currency)),
        "rb-muted",
      ),
    );
    return figure;
  }
  async function action(endpoint, payload, polling) {
    if (
      endpoint === "retailerboost_onboarding" &&
      !polling &&
      [
        "merchant-centers",
        "merchant-center",
        "country",
        "campaign",
        "sync",
      ].indexOf(payload.action) !== -1
    )
      payload.requestKey = requestKey();
    var response = await win.fetch(config.url, {
      method: "POST",
      credentials: "same-origin",
      body: new URLSearchParams({
        action: endpoint,
        nonce: config.portalNonce,
        payload: JSON.stringify(payload),
      }),
    });
    var result = await response.json();
    if (!result.success)
      throw new Error(
        (result.data && result.data.message) ||
          "Unable to complete this action.",
      );
    if (result.data.operation && !polling) {
      var operationId = result.data.operation.id;
      try {
        win.sessionStorage.setItem("rb-setup-operation", operationId);
      } catch (error) {}
      var notice = node(
        "p",
        "Checking your setup with Google. You can leave this tab open while we finish.",
        "rb-notice",
      );
      notice.setAttribute("role", "status");
      content.prepend(notice);
      try {
        var startedAt = Date.now();
        while (Date.now() - startedAt < 6 * 60 * 1000) {
          await new Promise(function (resolve) {
            win.setTimeout(resolve, 2000);
          });
          var status = await action(
            "retailerboost_onboarding",
            { action: "operation", operationId: operationId },
            true,
          );
          if (!status.operation) {
            try {
              win.sessionStorage.removeItem("rb-setup-operation");
            } catch (error) {}
            return status;
          }
        }
        throw new Error(
          "This check is taking longer than expected. Refresh Setup to check the result before trying again.",
        );
      } finally {
        notice.remove();
      }
    }
    return result.data;
  }
  function actionButton(text, endpoint, payload, callback) {
    var button = node("button", text, "rb-button");
    button.type = "button";
    button.addEventListener("click", async function () {
      button.disabled = true;
      button.setAttribute("aria-busy", "true");
      try {
        var result = await action(
          endpoint,
          typeof payload === "function" ? payload() : payload,
        );
        if (callback) await callback(result);
        else await load();
      } catch (error) {
        var notice = node("p", error.message, "rb-notice");
        notice.setAttribute("role", "alert");
        content.prepend(notice);
      } finally {
        button.disabled = false;
        button.removeAttribute("aria-busy");
      }
    });
    return button;
  }
  function orders(data) {
    content.append(node("h3", t("Orders attributed to RetailerBoost")));
    var exportButton = node("button", t("Download orders CSV"), "rb-button");
    exportButton.onclick = async function () {
      exportButton.disabled = true;
      try {
        var response = await win.fetch(config.url, {
          method: "POST",
          credentials: "same-origin",
          body: new URLSearchParams({
            action: "retailerboost_portal",
            nonce: config.portalNonce,
            view: "orders",
            from: from.value,
            to: to.value,
            search: search.value,
            export: "1",
          }),
        });
        var result = await response.json();
        if (!result.success) throw new Error(result.data.message);
        function csv(value) {
          var text = String(value == null ? "" : value);
          if (/^[\s]*[=+@-]/.test(text)) text = "'" + text;
          return '"' + text.replace(/"/g, '""') + '"';
        }
        var rows = [
          [
            t("Order"),
            t("Date"),
            t(t("Order value after refunds")),
            t("Currency"),
            t("Commission"),
            t("Status"),
          ],
        ].concat(
          result.data.orders.map(function (order) {
            return [
              order.orderNumber || order.orderId,
              order.date,
              order.total,
              order.currency,
              order.commission,
              order.status,
            ];
          }),
        );
        var url = URL.createObjectURL(
          new Blob(
            [
              rows
                .map(function (row) {
                  return row.map(csv).join(",");
                })
                .join("\r\n"),
            ],
            { type: "text/csv;charset=utf-8" },
          ),
        );
        var download = node("a");
        download.href = url;
        download.download =
          "retailerboost-orders-" + from.value + "-" + to.value + ".csv";
        doc.body.append(download);
        download.click();
        download.remove();
        win.setTimeout(function () {
          URL.revokeObjectURL(url);
        }, 10000);
      } catch (error) {
        content.prepend(node("p", error.message, "rb-notice"));
      } finally {
        exportButton.disabled = false;
      }
    };
    content.append(exportButton);

    if (!data.orders.length)
      content.append(
        node(
          "p",
          t("No attributed orders were found for these dates."),
          "rb-muted",
        ),
      );
    else
      content.append(
        table(
          [
            t("Order"),
            t("Date"),
            t("Order value after refunds"),
            t("Commission"),
            t("Order status"),
          ],
          data.orders.map(function (order) {
            return [
              (function () {
                var wrapper = node("div"),
                  detail = node("details");
                detail.append(
                  node("summary", order.orderNumber || order.orderId),
                );
                detail.addEventListener("toggle", async function () {
                  if (!detail.open || detail.dataset.loaded) return;
                  var state = node("p", t("Loading order journey..."));
                  detail.append(state);
                  try {
                    var response = await win.fetch(config.url, {
                      method: "POST",
                      credentials: "same-origin",
                      body: new URLSearchParams({
                        action: "retailerboost_portal",
                        nonce: config.portalNonce,
                        view: "journey",
                        orderId: order.orderId,
                      }),
                    });
                    var result = await response.json();
                    if (!result.success) throw new Error(result.data.message);
                    state.remove();
                    detail.dataset.loaded = "true";
                    if (!result.data.pages.length)
                      detail.append(
                        node("p", t("No attributed page journey is available.")),
                      );
                    else
                      detail.append(
                        table(
                          [t("Date"), t("Page"), t("Source"), t("From our ads")],
                          result.data.pages.map(function (item) {
                            return [
                              new Date(item.date).toLocaleString(t.locale),
                              item.path,
                              item.source || item.medium || t("Not recorded"),
                              item.fromOurAds ? t("Yes") : t("No"),
                            ];
                          }),
                        ),
                      );
                  } catch (error) {
                    state.textContent =
                      t("The order journey could not be loaded. Close and reopen to try again.");
                  }
                });
                wrapper.append(detail);
                return wrapper;
              })(),
              dateOnly(order.date),
              money(order.total, order.currency),
              money(order.commission, order.currency),
              statusLabel(order.status),
            ];
          }),
        ),
      );
    if (data.pendingUpdates)
      content.append(
        node(
          "p",
          t("Pending order updates · {0}", t.count(data.pendingUpdates)),
          "rb-notice",
        ),
      );
    if (data.adjustments && data.adjustments.length) {
      content.append(node("h3", t("Refunds and cancellations")));
      content.append(
        table(
          [t("Order"), t("Status"), t("Refunded amount")],
          data.adjustments.map(function (item) {
            return [
              item.orderId,
              statusLabel(item.status),
              money(item.refunded, item.currency),
            ];
          }),
        ),
      );
    }
    var paging = node("div", undefined, "rb-pagination");
    var previous = node("button", t("Previous"), "rb-button"),
      next = node("button", t("Next"), "rb-button");
    previous.disabled = page <= 1;
    next.disabled = page >= data.pages;
    previous.onclick = function () {
      page--;
      load();
    };
    next.onclick = function () {
      page++;
      load();
    };
    paging.append(
      previous,
      node(
        "span",
        t("Page {0} of {1}", t.count(page), t.count(data.pages)) + " · " + t("Total orders · {0}", t.count(data.count)),
      ),
      next,
    );
    content.append(paging);
  }
  function billing(data) {
    content.append(
      node("h3", t("Commission billing through Stripe")),
      node(
        "p",
        t("Stripe charges your agreed commission only on sales attributed to RetailerBoost. There is no subscription, monthly retainer or setup fee."),
        "rb-muted",
      ),
    );
    var payment = data.payment;
    if (payment) {
      content.append(
        node(
          "p",
          payment.ready
            ? t("Your saved payment card is verified.")
            : t(payment.cardLast4
                ? "Your card is saved. Confirm your commission rate to finish billing setup."
                : "Add a payment card before your campaigns can go live."),
          payment.ready ? "rb-complete" : "rb-notice",
        ),
      );
      if (payment.cardLast4)
        content.append(
          node(
            "p",
            t("{0} ending in {1}", payment.cardBrand || t("Card"), "\u2068" + payment.cardLast4 + "\u2069"),
          ),
        );
      if (config.canManagePayments) {
        var add = node(
          "button",
          payment.ready || payment.cardLast4
            ? t("Update payment card")
            : t("Add payment card"),
          "rb-button",
        );
        add.type = "button";
        add.addEventListener("click", async function () {
          var pending = win.open("about:blank", "_blank");
          if (pending) pending.opener = null;
          add.disabled = true;
          try {
            var response = await win.fetch(config.url, {
              method: "POST",
              credentials: "same-origin",
              body: new URLSearchParams({
                action: "retailerboost_payment_setup",
                nonce: config.portalNonce,
              }),
            });
            var result = await response.json();
            if (!result.success) throw new Error(result.data.message);
            var target = new URL(result.data.url);
            if (target.origin !== "https://checkout.stripe.com")
              throw new Error("Invalid card setup destination");
            providerPending = true;
            if (pending) pending.location = target.href;
            else win.location.assign(target.href);
          } catch (error) {
            if (pending) pending.close();
            var notice = node(
              "p",
              t("Couldn't start card setup. Try again or contact support."),
              "rb-notice",
            );
            notice.setAttribute("role", "alert");
            content.prepend(notice);
          } finally {
            add.disabled = false;
          }
        });
        content.append(
          add,
          node(
            "p",
            t("Stripe opens in a new tab. You won't be charged when you add a card. Return here to check your saved card."),
            "rb-muted",
          ),
        );
      }
    }
    if (data.commissionPercent !== null)
      content.append(
        node("p", t("Your commission rate: {0}", t.percent(data.commissionPercent))),
      );
    else content.append(node("p", t("The agreed commission has not been set.")));
    var invoices = data.invoices || [];
    if (!invoices.length) {
      content.append(
        node(
          "p",
          t("No invoices yet. Commission invoices appear here after attributed sales are billed."),
        ),
      );
      return;
    }
    content.append(
      table(
        [t("Invoice"), t("Date"), t("Amount due"), t("Status"), t("Documents")],
        invoices.map(function (invoice) {
          var links = node("span");
          if (invoice.hostedInvoiceUrl)
            links.append(link(t("Open invoice"), invoice.hostedInvoiceUrl));
          if (invoice.invoicePdf) {
            links.append(
              doc.createTextNode(" · "),
              link("PDF", invoice.invoicePdf),
            );
          }
          return [
            invoice.number,
            invoice.date ? dateOnly(invoice.date) : "",
            money(invoice.amountDueCents / 100, invoice.currency),
            t.invoiceStatus(invoice.status),
            links,
          ];
        }),
      ),
    );
  }
  function insights(data) {
    if (data.state !== "ready" || !data.data) {
      content.append(
        node(
          "p",
          data.state === "not_live"
            ? t("Insights appear after your campaign starts showing ads.")
            : t("We’re preparing your campaign insights. Refresh this page in a moment."),
          "rb-muted",
        ),
      );
      return;
    }
    var snapshot = data.data,
      window = snapshot.windows["30d"];
    content.append(node("h3", t("Campaign insights for the last {0} days", t.count(30))));
    if (snapshot.listings) {
      var health = snapshot.listings;
      content.append(
        node(
          "p",
          [t("Eligible to show: {0}", t.count(health.showing)),
            t("Limited: {0}", t.count(health.limited)),
            t("Not showing: {0}", t.count(health.notShowing))].join(" · "),
        ),
      );
      if (health.topIssues.length)
        content.append(
          table(
            [t("Product listing issue"), t("Products")],
            health.topIssues.map(function (item) {
              var providerDescription = node("span", item.label);
              providerDescription.lang = "en";
              return [providerDescription, t.count(item.count)];
            }),
          ),
        );
    }
    if (window.products.length) {
      content.append(node("h3", t("Products")));
      content.append(
        table(
          [
            t("Product"),
            t("Brand"),
            t("Impressions"),
            t("Clicks"),
            t("Sales credited by Google"),
          ],
          window.products.map(function (item) {
            return [
              item.title,
              item.brand || "",
              t.count(item.impressions),
              t.count(item.clicks),
              window.salesMeasured ? t.count(item.sales) : t("Not measured"),
            ];
          }),
        ),
      );
    }
    if (window.brands.length) {
      content.append(node("h3", t("Brands")));
      content.append(
        table(
          [t("Brand"), t("Clicks"), t("Sales credited by Google")],
          window.brands.map(function (item) {
            return [
              item.name,
              t.count(item.clicks),
              window.salesMeasured ? t.count(item.sales) : t("Not measured"),
            ];
          }),
        ),
      );
    }
    if (window.searches.byClicks.length) {
      content.append(node("h3", t("Search terms")));
      content.append(
        table(
          [t("Search term"), t("Clicks"), t("Sales credited by Google")],
          window.searches.byClicks.map(function (item) {
            return [
              item.term,
              t.count(item.clicks),
              window.salesMeasured ? t.count(item.sales) : t("Not measured"),
            ];
          }),
        ),
      );
    }
    if (window.devices.length) {
      var deviceLabels = { mobile: t("Mobile"), desktop: t("Desktop"), tablet: t("Tablet") };
      content.append(node("h3", t("Devices")));
      content.append(
        table(
          [t("Device"), t("Clicks"), t("Sales credited by Google")],
          window.devices.map(function (item) {
            return [
              Object.prototype.hasOwnProperty.call(deviceLabels, item.device) ? deviceLabels[item.device] : t("Device"),
              t.count(item.clicks),
              window.salesMeasured ? t.count(item.sales) : t("Not measured"),
            ];
          }),
        ),
      );
    }
    content.append(
      node(
        "p",
        t("Google can split credit for a sale across ads. Overview and Orders use RetailerBoost order tracking."),
        "rb-muted",
      ),
    );
  }
  function productReport(item) {
    var report = item.report;
    if (!report || report.state === "none") return;
    var section = node("section", undefined, "rb-setup-card");
    section.append(
      node("h3", report.copy.headline),
      node("p", report.copy.detail),
    );
    function count(value) {
      return !value || value.value === null
        ? "Not measured"
        : (value.exact ? "" : "About ") + value.value;
    }
    if (report.findings.length)
      section.append(
        table(
          ["Finding", "Products", "Why it matters"],
          report.findings.map(function (finding) {
            return [finding.label, count(finding.affected), finding.why];
          }),
        ),
      );
    if (report.gaps.length)
      section.append(
        table(
          ["Missing information", "Products", "What to do"],
          report.gaps.map(function (gap) {
            return [gap.label, count(gap.missing), gap.howToFix];
          }),
        ),
      );
    var searchBox = node("input");
    searchBox.type = "search";
    searchBox.placeholder = "Product name or ID";
    searchBox.setAttribute("aria-label", "Search product report");
    var filter = node("select");
    filter.setAttribute("aria-label", "Product report filter");
    [
      ["all", "All products"],
      ["changes", "With suggested changes"],
      ["needs_input", "Needing information from you"],
      ["findings", "With something to improve"],
    ].forEach(function (pair) {
      var option = node("option", pair[1]);
      option.value = pair[0];
      filter.append(option);
    });
    var results = node("div");
    async function show(cursor, append) {
      if (!append) results.replaceChildren(node("p", "Loading products..."));
      try {
        var response = await action("retailerboost_action", {
          action: "products.items",
          q: searchBox.value,
          filter: filter.value,
          cursor: cursor || "",
          limit: "25",
        });
        var data = response.data;
        if (!append) results.replaceChildren();
        if (!data.items.length && !append)
          results.append(node("p", "No matching products."));
        data.items.forEach(function (product) {
          var detail = node("details", undefined, "rb-help");
          detail.append(
            node(
              "summary",
              product.title +
                (product.variantLabel ? " · " + product.variantLabel : ""),
            ),
            node("p", "Product ID: " + product.offerId),
          );
          if (product.link) detail.append(link("View product", product.link));
          product.findings.forEach(function (finding) {
            detail.append(node("p", finding.label));
          });
          product.gaps.forEach(function (gap) {
            detail.append(node("p", gap.label));
          });
          if (product.changes.length)
            detail.append(
              table(
                ["Detail", "Current", "Suggested", "Reason"],
                product.changes.map(function (change) {
                  return [
                    change.label,
                    change.before || "Not provided",
                    change.after,
                    change.reason,
                  ];
                }),
              ),
            );
          results.append(detail);
        });
        if (data.nextCursor) {
          var next = node("button", "Load more products", "rb-button");
          next.onclick = function () {
            next.remove();
            show(data.nextCursor, true);
          };
          results.append(next);
        }
      } catch (error) {
        results.replaceChildren(node("p", error.message, "rb-notice"));
      }
    }
    var searchButton = node("button", "Search products", "rb-button");
    searchButton.onclick = function () {
      show();
    };
    searchBox.addEventListener("keydown", function (event) {
      if (event.key === "Enter") {
        event.preventDefault();
        show();
      }
    });
    filter.onchange = function () {
      show();
    };
    section.append(searchBox, filter, searchButton, results);
    var open = node("button", "Browse report products", "rb-button");
    open.onclick = function () {
      open.remove();
      show();
    };
    section.append(open);
    (item.downloadOptions || []).forEach(function (download) {
      var form = node("form");
      form.method = "POST";
      form.action = config.url;
      form.target = "_blank";
      [
        { name: "action", value: "retailerboost_action" },
        { name: "nonce", value: config.portalNonce },
        {
          name: "payload",
          value: JSON.stringify({
            action: "products.download",
            kind: download.kind,
          }),
        },
      ].forEach(function (field) {
        var input = node("input");
        input.type = "hidden";
        input.name = field.name;
        input.value = field.value;
        form.append(input);
      });
      var submit = node("button", download.label, "rb-button");
      submit.type = "submit";
      form.append(submit);
      section.append(form);
    });
    content.append(section);
    var changes = node("details", undefined, "rb-setup-card");
    changes.append(node("summary", "Changes and exclusions"));
    changes.addEventListener("toggle", async function () {
      if (!changes.open || changes.dataset.loaded) return;
      var state = node("p", "Loading changes...");
      changes.append(state);
      try {
        var response = await action("retailerboost_action", {
          action: "products.changes",
          limit: "50",
        });
        state.remove();
        changes.dataset.loaded = "true";
        function addChanges(data) {
          data.items.forEach(function (change) {
            var row = node("section", undefined, "rb-help");
            row.append(
              node("h4", change.productTitle),
              node("p", change.label + ": " + change.status),
              table(
                ["Current", "Suggested", "Reason"],
                [
                  [
                    change.before || "Not provided",
                    change.after,
                    change.reason,
                  ],
                ],
              ),
            );
            if (change.statusReason) row.append(node("p", change.statusReason));
            if (config.canManagePayments)
              row.append(
                actionButton(
                  change.excluded
                    ? "Include this product detail"
                    : "Exclude this product detail",
                  "retailerboost_action",
                  {
                    action: "products.exclusions",
                    expectedPolicyVersion: item.policyVersion,
                    idempotencyKey: requestKey(),
                    offerKey: change.offerKey,
                    fieldGroup: change.fieldGroup,
                    excluded: !change.excluded,
                  },
                ),
              );
            changes.append(row);
          });
          if (data.nextCursor) {
            var next = node("button", "Load more changes", "rb-button");
            next.onclick = async function () {
              next.disabled = true;
              try {
                var response = await action("retailerboost_action", {
                  action: "products.changes",
                  limit: "50",
                  cursor: data.nextCursor,
                });
                next.remove();
                addChanges(response.data);
              } catch (error) {
                next.disabled = false;
                changes.append(node("p", error.message, "rb-notice"));
              }
            };
            changes.append(next);
          }
        }
        if (!response.data.items.length)
          changes.append(node("p", "No changes to show yet."));
        addChanges(response.data);
      } catch (error) {
        state.textContent = error.message;
      }
    });
    content.append(changes);
    var history = node("details", undefined, "rb-setup-card");
    history.append(node("summary", "Activity history"));
    history.addEventListener("toggle", async function () {
      if (!history.open || history.dataset.loaded) return;
      try {
        var response = await action("retailerboost_action", {
          action: "products.history",
        });
        history.dataset.loaded = "true";
        history.append(
          table(
            ["Date", "Change", "By"],
            response.data.items.map(function (event) {
              return [
                new Date(event.createdAt || event.at).toLocaleString(),
                event.summary,
                event.actor,
              ];
            }),
          ),
        );
      } catch (error) {
        history.append(node("p", error.message, "rb-notice"));
      }
    });
    content.append(history);
  }

  function opportunities(data) {
    content.append(node("h3", "Opportunities"));
    var countryHolder = node("div");
    content.append(countryHolder);
    countryOpportunity(countryHolder, sequence);
    var section = node("div", undefined, "rb-native");
    var renderer = win.RetailerBoostNativeOnboarding;
    if (!renderer || typeof renderer.renderFeedInterest !== "function" || !renderer.renderFeedInterest({
      localization: config.nativeLocalization,
      root: section,
      view: data.feedInterest,
      assetBase: config.onboardingAssetBase,
      save: config.canManagePayments ? saveFeedInterest : null,
      targeted: data.campaignType === "targeted",
      openProducts: function () { doc.getElementById("rb-tab-products").click(); }
    })) {
      section.append(node("p", "There are no opportunities to review right now.", "rb-muted"));
    }
    content.append(section);
  }

  // Add-only route into Countries while a slot is free. Never blocks the feed section;
  // a stale or failed read shows nothing. Management stays on the Countries tab.
  async function countryOpportunity(holder, current) {
    var data;
    try {
      var response = await win.fetch(config.url, {
        method: "POST",
        credentials: "same-origin",
        body: new URLSearchParams({ action: "retailerboost_portal", nonce: config.portalNonce, view: "countries" }),
      });
      var result = await response.json();
      if (!result.success) return;
      data = result.data;
    } catch (error) {
      return;
    }
    if (current !== sequence || view !== "opportunities" || !holder.isConnected) return;
    var ready = data && data.visible && Array.isArray(data.ready)
      ? data.ready.filter(function (item) { return item && countryCode(item.country); })
      : [];
    if (!ready.length || !(Number(data.slotsLeft) > 0)) return;
    var suggested = ready[0];
    var card = node("section", undefined, "rb-country-card rb-country-opportunity");
    card.setAttribute("aria-labelledby", "rb-opportunity-countries");
    var title = node("h4", "Add a country");
    title.id = "rb-opportunity-countries";
    card.append(title);
    var lead = plainText(data.banner && data.banner.text) || plainText(data.homeRow);
    if (lead) card.append(node("p", lead));
    var flags = node("ul", undefined, "rb-flag-row");
    flags.setAttribute("aria-label", "Ready to turn on");
    ready.slice(0, 6).forEach(function (item) {
      var chip = node("li", undefined, "rb-country-name");
      chip.append(flag(item.country, "sm"), node("span", plainText(item.name)));
      flags.append(chip);
    });
    if (ready.length > 6) flags.append(node("li", "+" + (ready.length - 6) + " more"));
    card.append(flags);
    card.append(node("p", "Suggested first: " + plainText(suggested.name) + ".", "rb-muted"));
    var actions = node("div", undefined, "rb-country-actions");
    if (config.canManagePayments && data.canChange) {
      var on = node(
        "button",
        fillCountry(data.turnOn && data.turnOn.confirm, suggested) || "Turn on " + plainText(suggested.name),
        "rb-button rb-button-small rb-button-primary",
      );
      on.type = "button";
      on.addEventListener("click", function () { countryDialog("on", suggested, data, on); });
      actions.append(on);
    }
    var review = node("button", "See countries", "rb-button rb-button-small");
    review.type = "button";
    review.addEventListener("click", function () { doc.getElementById("rb-tab-countries").click(); });
    actions.append(review);
    card.append(actions);
    holder.append(card);
  }
  function saveFeedInterest(payload) {
    return action("retailerboost_action", payload);
  }

  function products(data) {
    var item = data.view;
    if (!item) {
      content.append(
        node("p", "Connect Merchant Center to review your product listings."),
      );
      return;
    }
    content.append(
      node("h3", item.copy.headline),
      node("p", item.copy.detail, "rb-muted"),
    );
    if (item.counts) {
      var counts = node("div", undefined, "rb-metrics");
      [
        ["scopedProducts", "Products reviewed"],
        ["proposed", "Suggested improvements"],
        ["applied", "Verified at Google"],
      ].forEach(function (pair) {
        var value = item.counts[pair[0]];
        counts.append(
          metric(
            pair[1],
            !value || value.value === null
              ? "Not measured"
              : (value.exact ? "" : "About ") + value.value.toLocaleString(),
          ),
        );
      });
      content.append(counts);
    }
    if (item.examplesAreSample)
      content.append(
        node(
          "p",
          "These examples come from a sample of your catalog.",
          "rb-muted",
        ),
      );
    (item.examples || []).forEach(function (example) {
      content.append(
        node(
          "h4",
          example.productTitle +
            (example.variantLabel ? " · " + example.variantLabel : ""),
        ),
      );
      content.append(
        table(
          ["Product detail", "Current value", "Suggested value", "Why"],
          example.changes.map(function (change) {
            return [
              change.label || change.field,
              change.before || "Not provided",
              change.after,
              change.reason +
                (change.aiAssisted ? " (AI-assisted suggestion)" : ""),
            ];
          }),
        ),
      );
    });
    if (
      config.canManagePayments &&
      item.detailFieldsEditable &&
      item.detailFields
    ) {
      var details = node("details", undefined, "rb-setup-card");
      details.append(node("summary", "Product details to include"));
      var fields = item.detailFields.map(function (field) {
        var label = node("label", undefined, "rb-field"),
          input = node("input");
        input.type = "checkbox";
        input.checked = field.included;
        if (!field.included && item.consent.status === "enabled")
          input.disabled = true;
        label.append(input, doc.createTextNode(field.label));
        details.append(label);
        return { field: field.field, input: input };
      });
      details.append(
        actionButton(
          "Save product detail choices",
          "retailerboost_action",
          function () {
            return {
              action: "products.details",
              expectedPolicyVersion: item.policyVersion,
              idempotencyKey: requestKey(),
              excludedFields: fields
                .filter(function (field) {
                  return !field.input.checked;
                })
                .map(function (field) {
                  return field.field;
                }),
            };
          },
        ),
      );
      content.append(details);
    }
    productReport(item);
    if (item.lastVerifiedAt)
      content.append(
        node(
          "p",
          "Last verified at Google: " +
            new Date(item.lastVerifiedAt).toLocaleDateString(),
          "rb-muted",
        ),
      );
    if (config.canManagePayments) {
      var primary = item.copy.primaryAction;
      if (
        primary &&
        ["start_assessment", "retry_assessment"].indexOf(primary.kind) !== -1
      )
        content.append(
          actionButton(primary.label, "retailerboost_action", {
            action: "products.assess",
            idempotencyKey: requestKey(),
          }),
        );
      var permission = item.permission;
      if (permission && permission.status !== "granted") {
        var prepare = node("details", undefined, "rb-setup-card");
        prepare.append(node("summary", permission.ask.title));
        permission.ask.paragraphs.forEach(function (text) {
          prepare.append(node("p", text));
        });
        prepare.append(
          actionButton(permission.ask.yesLabel, "retailerboost_action", {
            action: "products.permission",
            decision: "granted",
            version: permission.ask.version,
          }),
          actionButton(permission.ask.noLabel, "retailerboost_action", {
            action: "products.permission",
            decision: "declined",
            version: permission.ask.version,
          }),
        );
        content.append(prepare);
      }
      if (item.disclosureOptions && item.disclosureOptions.length) {
        var review = node("details", undefined, "rb-setup-card");
        review.append(node("summary", "Choose product improvements"));
        var select = node("select");
        select.setAttribute("aria-label", "Product improvements to apply");
        var groupLabels = {
          title: "Product titles",
          description: "Descriptions",
          attributes: "Missing product details",
        };
        item.disclosureOptions.forEach(function (option, index) {
          var choice = node(
            "option",
            option.fieldGroups
              .map(function (group) {
                return groupLabels[group] || group;
              })
              .join(" + "),
          );
          choice.value = index;
          select.append(choice);
        });
        var disclosure = node("div");
        review.append(select, disclosure);
        content.append(review);
        function showDisclosure() {
          var option = item.disclosureOptions[Number(select.value)];
          disclosure.replaceChildren(node("h4", option.disclosure.title));
          option.disclosure.paragraphs.forEach(function (text) {
            disclosure.append(node("p", text));
          });
          var label = node("label", undefined, "rb-field");
          var check = node("input");
          check.type = "checkbox";
          label.append(
            check,
            doc.createTextNode(option.disclosure.authorizationLabel),
          );
          var key = requestKey();
          var grant = actionButton(
            option.disclosure.submitLabel,
            "retailerboost_action",
            {
              action: "products.consent",
              expectedPolicyVersion: item.policyVersion,
              idempotencyKey: key,
              fieldGroups: option.fieldGroups,
              disclosureVersion: option.disclosure.version,
              disclosureHash: option.disclosureHash,
              authorized: true,
            },
          );
          grant.disabled = true;
          check.onchange = function () {
            grant.disabled = !check.checked;
          };
          disclosure.append(label, grant);
        }
        select.onchange = showDisclosure;
        showDisclosure();
      }
      if (item.copy.canTurnOff) {
        var remove = node("section", undefined, "rb-setup-card");
        remove.append(
          node(
            "p",
            "Turn off product optimization and request removal of RetailerBoost improvements from Google. Your original product data remains yours.",
          ),
        );
        var label = node("label", undefined, "rb-field");
        var check = node("input");
        check.type = "checkbox";
        label.append(
          check,
          doc.createTextNode("Turn off and remove improvements"),
        );
        var off = actionButton(
          "Turn off and remove improvements",
          "retailerboost_action",
          {
            action: "products.disable",
            expectedPolicyVersion: item.policyVersion,
            idempotencyKey: requestKey(),
          },
        );
        off.disabled = true;
        check.onchange = function () {
          off.disabled = !check.checked;
        };
        remove.append(label, off);
        content.append(remove);
      }
    }
  }
  var COUNTRY_STATES = {
    live: { label: "Live", tone: "good" },
    getting_ready: { label: "Getting ready", tone: "info" },
    paused: { label: "Paused", tone: "wait" },
    turn_off_pending: { label: "Stop unconfirmed", tone: "wait" },
    turned_off: { label: "Turned off", tone: "neutral" },
  };
  var CHECK_COLUMNS = [
    ["products", "Product approvals"],
    ["delivery", "Delivery"],
    ["currency", "Currency"],
    ["language", "Language"],
  ];
  var CHECK_STATUS = {
    ready: { label: "Ready", icon: "ready" },
    needs_setup: { label: "Needs setup", icon: "warning" },
    unknown: { label: "Not confirmed", icon: "unknown" },
  };
  var ICONS = {
    check: "M4.5 12.75l6 6 9-13.5",
    ready: "M9 12.75L11.25 15 15 9.75M21 12a9 9 0 11-18 0 9 9 0 0118 0z",
    warning:
      "M12 9v3.75m-9.303 3.376c-.866 1.5.217 3.374 1.948 3.374h14.71c1.73 0 2.813-1.874 1.948-3.374L13.949 3.378c-.866-1.5-3.032-1.5-3.898 0L2.697 16.126zM12 15.75h.007v.008H12v-.008z",
    unknown:
      "M9.879 7.519c1.171-1.025 3.071-1.025 4.242 0 1.172 1.025 1.172 2.687 0 3.712-.203.179-.43.326-.67.442-.745.361-1.45.999-1.45 1.827v.75M21 12a9 9 0 11-18 0 9 9 0 0118 0zm-9 5.25h.008v.008H12v-.008z",
    chart:
      "M3 13.125C3 12.504 3.504 12 4.125 12h2.25c.621 0 1.125.504 1.125 1.125v6.75C7.5 20.496 6.996 21 6.375 21h-2.25A1.125 1.125 0 013 19.875v-6.75zM9.75 8.625c0-.621.504-1.125 1.125-1.125h2.25c.621 0 1.125.504 1.125 1.125v11.25c0 .621-.504 1.125-1.125 1.125h-2.25a1.125 1.125 0 01-1.125-1.125V8.625zM16.5 4.125c0-.621.504-1.125 1.125-1.125h2.25C20.496 3 21 3.504 21 4.125v15.75c0 .621-.504 1.125-1.125 1.125h-2.25a1.125 1.125 0 01-1.125-1.125V4.125z",
    close: "M6 18L18 6M6 6l12 12",
    back: "M10.5 19.5L3 12m0 0l7.5-7.5M3 12h18",
  };
  var READY_SHOWN = 4;
  var countryPanel = "overview",
    countryFocus = null,
    countryShowAll = false;
  function icon(name, className) {
    var svg = doc.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("fill", "none");
    svg.setAttribute("stroke", "currentColor");
    svg.setAttribute("stroke-width", "2");
    svg.setAttribute("aria-hidden", "true");
    svg.setAttribute("focusable", "false");
    svg.setAttribute("class", "rb-icon " + (className || ""));
    var path = doc.createElementNS("http://www.w3.org/2000/svg", "path");
    path.setAttribute("stroke-linecap", "round");
    path.setAttribute("stroke-linejoin", "round");
    path.setAttribute("d", ICONS[name]);
    svg.append(path);
    return svg;
  }
  function countryCode(code) {
    var upper = String(code || "").toUpperCase();
    if (upper === "UK") upper = "GB";
    return /^[A-Z]{2}$/.test(upper) ? upper : null;
  }
  function flag(code, size) {
    var holder = node("span", undefined, "rb-flag rb-flag-" + (size || "md"));
    holder.setAttribute("aria-hidden", "true");
    var safe = countryCode(code);
    function missing() {
      holder.replaceChildren(doc.createTextNode(safe || ""));
      holder.classList.add("rb-flag-missing");
    }
    if (!safe || typeof config.flagAssetBase !== "string") {
      missing();
      return holder;
    }
    var image = node("img");
    image.alt = "";
    image.decoding = "async";
    image.addEventListener("error", missing);
    image.src = config.flagAssetBase + safe.toLowerCase() + ".svg";
    holder.append(image);
    return holder;
  }
  function countryBoo(code) {
    var safe = countryCode(code);
    if (!safe || typeof config.countryAssetBase !== "string") return null;
    var figure = node("figure", undefined, "rb-country-boo");
    figure.setAttribute("aria-hidden", "true");
    var image = node("img");
    image.alt = "";
    image.width = 160;
    image.height = 160;
    image.addEventListener("error", function () {
      figure.remove();
    });
    image.src = config.countryAssetBase + safe + ".webp";
    figure.append(image);
    return figure;
  }
  function badge(text, tone) {
    return node("span", text, "rb-badge rb-badge-" + (tone || "neutral"));
  }
  function list(value) {
    return Array.isArray(value) ? value : [];
  }
  function plainText(value) {
    return typeof value === "string" ? value : "";
  }
  function stateOf(item) {
    return (
      COUNTRY_STATES[item.state] || { label: plainText(item.line), tone: "neutral" }
    );
  }
  function fillCountry(template, item) {
    return plainText(template).replace(
      /\{country\}/g,
      plainText(item.nameInSentence) || plainText(item.name),
    );
  }
  function readCheck(value) {
    if (!value || typeof value !== "object")
      return { status: "unknown", detail: "" };
    return {
      status: CHECK_STATUS[value.status] ? value.status : "unknown",
      detail: typeof value.detail === "string" ? value.detail : "",
    };
  }
  /** The view links to its hosted Countries page; results by country sit on the hosted overview. */
  function countryResultsUrl(url) {
    try {
      var parsed = new URL(url);
      if (
        parsed.origin !== "https://dashboard.retailerboost.com" ||
        !/^\/[A-Za-z0-9_-]+\/countries$/.test(parsed.pathname)
      )
        return null;
      return (
        parsed.origin +
        parsed.pathname.replace(/countries$/, "dashboard") +
        "#by-country"
      );
    } catch (error) {
      return null;
    }
  }
  function countryDialog(kind, item, data, opener) {
    var copy = kind === "on" ? data.turnOn : data.turnOff;
    if (!copy || !plainText(copy.title) || !plainText(copy.confirm)) return;
    var busy = false;
    var overlay = node("div", undefined, "rb-modal-backdrop");
    overlay.id = "retailerboost-country-dialog";
    var dialog = node("div", undefined, "rb-modal");
    dialog.setAttribute("role", "dialog");
    dialog.setAttribute("aria-modal", "true");
    dialog.setAttribute("aria-labelledby", "rb-country-dialog-title");
    dialog.setAttribute("aria-describedby", "rb-country-dialog-lines");
    dialog.tabIndex = -1;
    var heading = node("div", undefined, "rb-modal-heading");
    var title = node("h2", fillCountry(copy.title, item));
    title.id = "rb-country-dialog-title";
    heading.append(flag(item.country, "lg"), title);
    var body = node("div", undefined, "rb-modal-body");
    var lines = node("ul", undefined, "rb-modal-lines");
    lines.id = "rb-country-dialog-lines";
    list(copy.lines).forEach(function (line) {
      lines.append(node("li", fillCountry(line, item)));
    });
    var boo = kind === "on" ? countryBoo(item.country) : null;
    if (boo) body.append(boo);
    body.append(lines);
    var check = null;
    var confirmText = plainText(copy.confirmation);
    var error = node("p", undefined, "rb-modal-error");
    error.setAttribute("role", "alert");
    error.hidden = true;
    var footer = node("div", undefined, "rb-modal-actions");
    var cancel = node("button", "Cancel", "rb-button");
    cancel.type = "button";
    var submit = node(
      "button",
      fillCountry(copy.confirm, item),
      "rb-button " + (kind === "on" ? "rb-button-primary" : "rb-button-danger"),
    );
    submit.type = "button";
    footer.append(cancel, submit);
    dialog.append(heading, body);
    if (confirmText) {
      var label = node("label", undefined, "rb-modal-check");
      check = node("input");
      check.type = "checkbox";
      label.append(check, node("span", fillCountry(confirmText, item)));
      dialog.append(label);
      submit.disabled = true;
      check.addEventListener("change", function () {
        submit.disabled = busy || !check.checked;
      });
    }
    dialog.append(error, footer);
    overlay.append(dialog);
    var hidden = [];
    Array.from(doc.body.children).forEach(function (element) {
      if (element === overlay || element.inert) return;
      hidden.push([element, element.getAttribute("aria-hidden")]);
      element.inert = true;
      element.setAttribute("aria-hidden", "true");
    });
    function close(focusTarget) {
      hidden.forEach(function (entry) {
        entry[0].inert = false;
        if (entry[1] === null) entry[0].removeAttribute("aria-hidden");
        else entry[0].setAttribute("aria-hidden", entry[1]);
      });
      overlay.remove();
      var target =
        focusTarget || (opener && opener.isConnected ? opener : content);
      target.focus();
    }
    function setBusy(value) {
      busy = value;
      cancel.disabled = value;
      if (check) check.disabled = value;
      submit.disabled = value || (check !== null && !check.checked);
      if (value) submit.setAttribute("aria-busy", "true");
      else submit.removeAttribute("aria-busy");
    }
    cancel.addEventListener("click", function () {
      close();
    });
    overlay.addEventListener("mousedown", function (event) {
      if (event.target === overlay && !busy) close();
    });
    overlay.addEventListener("keydown", function (event) {
      if (event.key === "Escape") {
        event.preventDefault();
        if (!busy) close();
        return;
      }
      if (event.key !== "Tab") return;
      var focusable = Array.from(
        dialog.querySelectorAll("button, input, a[href]"),
      ).filter(function (element) {
        return !element.disabled && !element.hidden;
      });
      if (!focusable.length) {
        event.preventDefault();
        dialog.focus();
        return;
      }
      var first = focusable[0],
        last = focusable[focusable.length - 1];
      if (
        event.shiftKey &&
        (doc.activeElement === first || doc.activeElement === dialog)
      ) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && doc.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    });
    submit.addEventListener("click", async function () {
      if (busy || (check && !check.checked)) return;
      setBusy(true);
      error.hidden = true;
      try {
        await action("retailerboost_action", {
          action: kind === "on" ? "countries.on" : "countries.off",
          country: item.country,
          copyVersion: data.copyVersion,
          confirmed: true,
        });
        if (countryPanel === "manage") countryFocus = item.country;
        close(content);
        await load();
        if (countryPanel !== "manage") content.focus();
      } catch (failure) {
        error.textContent =
          (failure && failure.message) || "Unable to complete this action.";
        error.hidden = false;
        setBusy(false);
      }
    });
    doc.body.append(overlay);
    dialog.focus();
  }
  function countries(data) {
    if (!data.visible) {
      content.append(
        node(
          "p",
          "Additional country campaigns are not available for this store yet. Your main campaign setup remains in Setup.",
          "rb-muted",
        ),
      );
      return;
    }
    var main =
      data.mainMarket && countryCode(data.mainMarket.country)
        ? data.mainMarket
        : null;
    var rows = list(data.countries).filter(function (item) {
      return item && countryCode(item.country);
    });
    var ready = list(data.ready).filter(function (item) {
      return item && countryCode(item.country);
    });
    var notReady = list(data.notReady).filter(function (item) {
      return item && countryCode(item.country);
    });
    var canManage = Boolean(config.canManagePayments && data.canChange);
    var canAdd = canManage && Number(data.slotsLeft) > 0;
    var stopUnconfirmed = rows.filter(function (item) {
      return item.state === "turn_off_pending";
    });
    var turnOnAgain = rows.filter(function (item) {
      return item.canTurnOn;
    });
    function ask(kind, item, button) {
      if (canManage) countryDialog(kind, item, data, button);
    }
    function countryButton(label, kind, item, primary) {
      var button = node(
        "button",
        label,
        "rb-button rb-button-small" + (primary ? " rb-button-primary" : ""),
      );
      button.type = "button";
      button.addEventListener("click", function () {
        ask(kind, item, button);
      });
      return button;
    }
    function rowActions(item) {
      var actions = node("div", undefined, "rb-country-actions");
      if (!canManage) return actions;
      if (item.canTurnOff) {
        var off = countryButton(
          item.state === "turn_off_pending" ? "Retry turn off" : "Turn off",
          "off",
          item,
          false,
        );
        off.setAttribute(
          "aria-label",
          (item.state === "turn_off_pending" ? "Retry turning off " : "Turn off ") +
            plainText(item.name),
        );
        actions.append(off);
      }
      if (item.canTurnOn) {
        var again = countryButton("Turn on again", "on", item, false);
        again.setAttribute("aria-label", "Turn on " + plainText(item.name) + " again");
        actions.append(again);
      }
      return actions;
    }
    function openManage(key) {
      countryPanel = "manage";
      countryFocus = key;
      content.replaceChildren();
      countries(data);
    }
    function readOnlyNote(parent) {
      if (!canManage)
        parent.append(
          node(
            "p",
            "Only a store administrator can turn countries on or off.",
            "rb-muted",
          ),
        );
    }

    if (countryPanel === "manage") {
      var back = node("button", undefined, "rb-button rb-button-small");
      back.type = "button";
      back.append(icon("back"), doc.createTextNode("Back to countries"));
      back.addEventListener("click", function () {
        countryPanel = "overview";
        countryFocus = null;
        content.replaceChildren();
        countries(data);
        var target = content.querySelector("#rb-countries-heading");
        if (target) target.focus();
      });
      var manageHeading = node("h3", "Manage countries");
      manageHeading.id = "rb-countries-manage-heading";
      manageHeading.tabIndex = -1;
      content.append(back, manageHeading);
      readOnlyNote(content);
      var manageList = node("ul", undefined, "rb-country-rows");
      manageList.setAttribute("aria-labelledby", "rb-countries-manage-heading");
      var focusRow = null;
      if (main) {
        var mainRow = node("li", undefined, "rb-country-row");
        mainRow.tabIndex = -1;
        var mainText = node("div", undefined, "rb-country-text");
        var mainName = node("div", undefined, "rb-country-name");
        mainName.append(node("strong", plainText(main.name)));
        if (main.live) mainName.append(badge("Live", "good"));
        mainText.append(mainName, node("p", plainText(main.line), "rb-muted"));
        mainRow.append(flag(main.country, "md"), mainText);
        manageList.append(mainRow);
        if (countryFocus === "main") focusRow = mainRow;
      }
      rows.forEach(function (item) {
        var state = stateOf(item);
        var row = node(
          "li",
          undefined,
          "rb-country-row" +
            (item.state === "turn_off_pending" ? " rb-country-attention" : ""),
        );
        row.tabIndex = -1;
        var info = node("div", undefined, "rb-country-text");
        var name = node("div", undefined, "rb-country-name");
        name.append(node("strong", plainText(item.name)));
        if (COUNTRY_STATES[item.state]) name.append(badge(state.label, state.tone));
        info.append(name, node("p", plainText(item.line), "rb-muted"));
        row.append(flag(item.country, "md"), info, rowActions(item));
        manageList.append(row);
        if (countryFocus === item.country) focusRow = row;
      });
      content.append(manageList);
      (focusRow || manageHeading).focus();
      return;
    }

    var heading = node("h3", "Countries");
    heading.id = "rb-countries-heading";
    heading.tabIndex = -1;
    content.append(heading, node("p", plainText(data.intro), "rb-muted"));
    readOnlyNote(content);

    if (stopUnconfirmed.length) {
      var attention = node("ul", undefined, "rb-country-alerts");
      attention.setAttribute("aria-label", "Countries that need your attention");
      stopUnconfirmed.forEach(function (item) {
        var row = node("li", undefined, "rb-country-row rb-country-attention");
        var info = node("div", undefined, "rb-country-text");
        info.append(
          node("strong", plainText(item.name)),
          node("p", plainText(item.line)),
        );
        row.append(icon("warning", "rb-icon-wait"), flag(item.country, "md"), info, rowActions(item));
        attention.append(row);
      });
      content.append(attention);
    }

    var yours = node("section", undefined, "rb-country-card");
    yours.setAttribute("aria-labelledby", "rb-countries-yours");
    var yoursHead = node("div", undefined, "rb-country-card-head");
    var yoursText = node("div");
    var yoursTitle = node("h4", "Your countries");
    yoursTitle.id = "rb-countries-yours";
    var active = rows.filter(function (item) {
      return item.state !== "turned_off";
    }).length;
    var summary = main
      ? active > 0
        ? plainText(main.name) +
          " and " +
          active +
          " more " +
          (active === 1 ? "country" : "countries")
        : plainText(main.name)
      : active + " " + (active === 1 ? "country" : "countries");
    yoursText.append(yoursTitle, node("p", summary));
    var counts = Object.keys(COUNTRY_STATES)
      .map(function (state) {
        var count = rows.filter(function (item) {
          return item.state === state;
        }).length;
        return count
          ? count + " " + COUNTRY_STATES[state].label.toLowerCase()
          : null;
      })
      .filter(Boolean);
    if (counts.length)
      yoursText.append(node("p", counts.join(" · "), "rb-muted rb-small"));
    yoursHead.append(yoursText);
    var resultsUrl = countryResultsUrl(data.url);
    var hasRun = rows.some(function (item) {
      return item.state !== "getting_ready";
    });
    if (resultsUrl && hasRun) {
      var results = link("Results by country", resultsUrl);
      results.classList.add("rb-results-link");
      results.prepend(icon("chart"));
      yoursHead.append(results);
    }
    yours.append(yoursHead);
    var flags = node("ul", undefined, "rb-flag-row");
    flags.setAttribute("aria-label", "Countries where your products are advertised");
    function flagButton(code, name, status, tone, dimmed, key) {
      var item = node("li");
      var button = node(
        "button",
        undefined,
        "rb-flag-button rb-tone-" + tone + (dimmed ? " rb-flag-dimmed" : ""),
      );
      button.type = "button";
      var dot = node("span", undefined, "rb-flag-dot");
      dot.setAttribute("aria-hidden", "true");
      button.append(
        flag(code, "lg"),
        dot,
        node("span", name + ": " + status, "rb-sr-only"),
      );
      var tip = node("span", undefined, "rb-flag-tip");
      tip.setAttribute("aria-hidden", "true");
      tip.append(node("strong", name), node("span", status));
      button.addEventListener("click", function () {
        openManage(key);
      });
      item.append(button, tip);
      return item;
    }
    if (main)
      flags.append(
        flagButton(
          main.country,
          plainText(main.name),
          main.live ? "Main market, live" : "Main market",
          main.live ? "good" : "neutral",
          false,
          "main",
        ),
      );
    rows.forEach(function (item) {
      var state = stateOf(item);
      flags.append(
        flagButton(
          item.country,
          plainText(item.name),
          state.label,
          state.tone,
          item.state === "turned_off",
          item.country,
        ),
      );
    });
    yours.append(flags);
    if (rows.length || main) {
      var manage = node(
        "button",
        canManage ? "Manage countries" : "Country details",
        "rb-button rb-button-small",
      );
      manage.type = "button";
      manage.addEventListener("click", function () {
        openManage(null);
      });
      yours.append(manage);
    }
    content.append(yours);

    var others = ready.slice(1);
    if (ready.length || (canAdd && turnOnAgain.length)) {
      var readySection = node("section", undefined, "rb-country-section");
      readySection.setAttribute("aria-labelledby", "rb-countries-ready");
      var readyTitle = node("h4", "Ready to turn on");
      readyTitle.id = "rb-countries-ready";
      readySection.append(readyTitle);
      if (plainText(data.slotsLine))
        readySection.append(node("p", data.slotsLine, "rb-muted"));
      var suggested = ready[0];
      if (suggested) {
        var card = node("div", undefined, "rb-country-suggested");
        var cardText = node("div", undefined, "rb-country-text");
        var cardName = node("div", undefined, "rb-country-name");
        cardName.append(node("h5", plainText(suggested.name)), badge("Suggested first", "info"));
        var reasons = node("ul", undefined, "rb-country-reasons");
        list(suggested.reasons).forEach(function (reason) {
          var line = node("li");
          line.append(icon("check", "rb-icon-good"), node("span", plainText(reason)));
          reasons.append(line);
        });
        cardText.append(cardName, reasons);
        if (canAdd)
          cardText.append(
            countryButton(
              fillCountry(data.turnOn && data.turnOn.confirm, suggested) ||
                "Turn on " + plainText(suggested.name),
              "on",
              suggested,
              true,
            ),
          );
        card.append(flag(suggested.country, "xl"), cardText);
        readySection.append(card);
      }
      var shown = countryShowAll ? others : others.slice(0, READY_SHOWN);
      if (shown.length || (canAdd && turnOnAgain.length)) {
        var also = node("ul", undefined, "rb-country-rows");
        also.setAttribute("aria-label", "Also ready");
        shown.forEach(function (item) {
          var row = node("li", undefined, "rb-country-row");
          var info = node("div", undefined, "rb-country-text");
          info.append(node("strong", plainText(item.name)), node("p", plainText(item.summary), "rb-muted"));
          row.append(flag(item.country, "md"), info);
          if (canAdd) {
            var on = countryButton("Turn on", "on", item, false);
            on.setAttribute("aria-label", "Turn on " + plainText(item.name));
            row.append(on);
          }
          also.append(row);
        });
        if (canAdd)
          turnOnAgain.forEach(function (item) {
            var row = node("li", undefined, "rb-country-row");
            var info = node("div", undefined, "rb-country-text");
            var name = node("div", undefined, "rb-country-name");
            name.append(node("strong", plainText(item.name)), badge("Turned off", "neutral"));
            info.append(name, node("p", plainText(item.line), "rb-muted"));
            row.append(flag(item.country, "md"), info, rowActions(item));
            also.append(row);
          });
        readySection.append(also);
      }
      if (others.length > READY_SHOWN) {
        var more = node(
          "button",
          countryShowAll ? "Show fewer" : "Show all " + ready.length + " ready countries",
          "rb-button rb-button-small",
        );
        more.type = "button";
        more.setAttribute("aria-expanded", String(countryShowAll));
        more.addEventListener("click", function () {
          countryShowAll = !countryShowAll;
          content.replaceChildren();
          countries(data);
          var again = content.querySelector("[aria-expanded]");
          if (again) again.focus();
        });
        readySection.append(more);
      }
      content.append(readySection);
    }

    if (notReady.length) {
      var prep = node("section", undefined, "rb-country-section");
      prep.setAttribute("aria-labelledby", "rb-countries-prep");
      var prepTitle = node("h4", "Not ready yet");
      prepTitle.id = "rb-countries-prep";
      prep.append(prepTitle);
      var cards = node("ul", undefined, "rb-prep-list");
      cards.setAttribute(
        "aria-label",
        "What each country needs before RetailerBoost can advertise there",
      );
      notReady.forEach(function (item) {
        var entry = node("li", undefined, "rb-prep-card");
        var name = node("h5", undefined, "rb-country-name");
        name.append(flag(item.country, "sm"), node("span", plainText(item.name)));
        entry.append(name);
        var raw = item.checks;
        if (raw && typeof raw === "object") {
          var checks = node("dl", undefined, "rb-prep-checks");
          CHECK_COLUMNS.forEach(function (column) {
            var check = readCheck(raw[column[0]]);
            var status = CHECK_STATUS[check.status];
            var pair = node("div", undefined, "rb-prep-check");
            var value = node("dd");
            var label = node("span", undefined, "rb-check-status rb-check-" + check.status);
            label.append(icon(status.icon), node("span", status.label));
            value.append(label);
            if (check.detail) value.append(node("p", check.detail, "rb-muted rb-small"));
            pair.append(node("dt", column[1]), value);
            checks.append(pair);
          });
          entry.append(checks);
        } else {
          var legacy = node("span", undefined, "rb-check-status rb-check-needs_setup");
          legacy.append(icon("warning"), node("span", "Needs a fix"));
          entry.append(legacy, node("p", plainText(item.missing), "rb-muted rb-small"));
        }
        cards.append(entry);
      });
      prep.append(cards, link("Open Merchant Center", "https://merchants.google.com/"));
      content.append(prep);
    }

    var how = list(data.howItWorks);
    if (how.length) {
      var howSection = node("section", undefined, "rb-country-card");
      howSection.setAttribute("aria-labelledby", "rb-countries-how");
      var howTitle = node("h4", "How it works");
      howTitle.id = "rb-countries-how";
      var howList = node("ul", undefined, "rb-country-how");
      how.forEach(function (line) {
        howList.append(node("li", plainText(line)));
      });
      howSection.append(howTitle, howList);
      content.append(howSection);
    }
    if (data.credit && plainText(data.credit.text)) {
      var credit = node("p", plainText(data.credit.text) + " ", "rb-muted rb-small");
      credit.append(link(plainText(data.credit.linkLabel), data.credit.href));
      content.append(credit);
    }
  }
  var nativeSetupState = {};
  function setup(data) {
    if (data.presentation && win.RetailerBoostNativeOnboarding) {
      var nativeRoot = node('div'); content.append(nativeRoot);
      win.RetailerBoostNativeOnboarding.render({ root: nativeRoot, data: data, state: nativeSetupState, localization: config.nativeLocalization,
        assetBase: config.onboardingAssetBase, canManage: config.canManagePayments,
        recovering: setupRecovering, consentMode: config.consentMode, consentApiAvailable: config.consentApiAvailable,
        configureTracking: function () {
          var details = doc.getElementById('retailerboost-connection-settings');
          if (details) { details.open = true; details.scrollIntoView({block:'start'}); }
        },
        action: function (payload) { return action('retailerboost_onboarding', payload); },
        saveFeedInterest: config.canManagePayments ? saveFeedInterest : null,
        refresh: load,
        google: async function () {
          var popup = win.open('about:blank', '_blank'); if (popup) popup.opener = null;
          try { var result = await action('retailerboost_onboarding', {action:'google'});
            var url = new URL(result.url); if (url.origin !== 'https://dashboard.retailerboost.com' || url.pathname !== '/api/woocommerce/google') throw new Error('Invalid Google connection destination.');
            nativeSetupState.step = null; providerPending = true; if (popup) popup.location = url.href; else win.location.assign(url.href);
          } catch (error) { if (popup) popup.close(); throw error; }
        },
        payment: async function () {
          var popup = win.open('about:blank', '_blank'); if (popup) popup.opener = null;
          try { var result = await action('retailerboost_payment_setup', {}), url = new URL(result.url);
            if (url.origin !== 'https://checkout.stripe.com') throw new Error('Invalid payment setup destination.');
            nativeSetupState.step = null; providerPending = true; if (popup) popup.location = url.href; else win.location.assign(url.href);
          } catch (error) { if (popup) popup.close(); throw error; }
        }
      }); return;
    }
    content.append(
      node("h3", "Connect your store and prepare your campaign"),
      node("p", data.domain, "rb-domain"),
    );
    var labels = {
      expectations: "How RetailerBoost works",
      tracking: "Storefront tracking",
      orders: "Paid-order tracking",
      google: "Google connection",
      merchantCenter: "Merchant Center account",
      country: "Target country",
      campaign: "Campaign type",
      commission: "Commission confirmed",
      payments: "Payment card saved with Stripe",
    };
    var completed = Object.keys(labels).filter(function (key) {
      return data.checks[key];
    }).length;
    var progress = node("progress");
    progress.max = Object.keys(labels).length;
    progress.value = completed;
    progress.setAttribute("aria-label", "Setup progress");
    content.append(
      progress,
      node(
        "p",
        completed + " of " + progress.max + " checks complete",
        "rb-muted",
      ),
    );
    var list = node("ul", undefined, "rb-checklist");
    Object.keys(labels).forEach(function (key) {
      var li = node("li");
      li.append(
        node(
          "span",
          data.checks[key] ? "Complete" : "Needs attention",
          data.checks[key] ? "rb-complete" : "rb-pending",
        ),
        node("span", labels[key]),
      );
      list.append(li);
    });
    var checkDetails = node("details", undefined, "rb-help");
    checkDetails.append(node("summary", "View all setup checks"), list);
    content.append(checkDetails);
    if (!config.canManagePayments) {
      content.append(
        node(
          "p",
          "A WordPress administrator can complete setup and manage permissions.",
          "rb-notice",
        ),
      );
      return;
    }
    if (setupRecovering) {
      content.append(
        node(
          "p",
          "Finishing your previous setup check. Please wait before changing setup choices.",
          "rb-notice",
        ),
      );
      return;
    }
    var nextStep = nextSetupStep(data.checks);
    function section(title, key) {
      var card = node("details", undefined, "rb-setup-card");
      var summary = node("summary", title);
      card.append(summary);
      card.open = nextStep === key;
      content.append(card);
      return card;
    }
    function field(card, label, tag, value) {
      var wrap = node("label", label, "rb-field");
      var input = node(tag || "input");
      input.setAttribute("aria-label", label);
      if (value) input.value = value;
      wrap.append(input);
      card.append(wrap);
      return input;
    }
    if (!data.checks.expectations) {
      var intro = section("How RetailerBoost works", "expectations");
      intro.append(
        node(
          "p",
          "We fund and manage Google Shopping ads for your products. You pay an agreed commission on sales attributed to our ads. No retainer, monthly fee or setup fee. Results are not guaranteed; campaigns need time to gather data.",
        ),
      );
      var accept = field(
        intro,
        "I understand how RetailerBoost works",
        "input",
      );
      accept.type = "checkbox";
      var save = actionButton("Continue", "retailerboost_onboarding", {
        action: "expectations",
        confirmed: true,
      });
      save.disabled = true;
      accept.onchange = function () {
        save.disabled = !accept.checked;
      };
      intro.append(save);
    }
    var google = section("Connect Google Merchant Center", "google");
    google.append(
      node(
        "p",
        data.merchantCenterId
          ? "Selected Merchant Center: " + data.merchantCenterId
          : "Sign in with the Google account that manages your product feed. Then choose your Merchant Center account.",
        "rb-muted",
      ),
    );
    var connect = node("button", "Sign in with Google", "rb-button");
    connect.type = "button";
    connect.onclick = async function () {
      var popup = win.open("about:blank", "_blank");
      if (popup) popup.opener = null;
      connect.disabled = true;
      try {
        var result = await action("retailerboost_onboarding", {
          action: "google",
        });
        var url = new URL(result.url);
        if (
          url.origin !== "https://dashboard.retailerboost.com" ||
          url.pathname !== "/api/woocommerce/google"
        )
          throw new Error("Invalid Google connection destination.");
        providerPending = true;
        if (popup) popup.location = url.href;
        else win.location.assign(url.href);
      } catch (error) {
        if (popup) popup.close();
        google.append(node("p", error.message, "rb-notice"));
      } finally {
        connect.disabled = false;
      }
    };
    google.append(connect);
    google.append(
      actionButton(
        "Choose Merchant Center",
        "retailerboost_onboarding",
        { action: "merchant-centers" },
        function (result) {
          var select = field(google, "Merchant Center account", "select");
          var placeholder = node("option", "Choose an account");
          placeholder.value = "";
          select.append(placeholder);
          if (!Array.isArray(result.accounts) || result.accounts.length === 0) {
            google.append(
              node(
                "p",
                "No Merchant Center accounts were found for this Google account. Sign in with the account that manages your products, or connect your product data to Merchant Center first.",
                "rb-notice",
              ),
              link(
                "Google for WooCommerce: product syncing and requirements",
                "https://wordpress.org/plugins/google-listings-and-ads/",
              ),
              node(
                "p",
                "Keep an existing product-feed connection if you already have one. RetailerBoost funds and manages our advertising campaigns.",
                "rb-muted",
              ),
            );
            return;
          }
          (result.accounts || []).forEach(function (account) {
            var option = node(
              "option",
              (account.name || account.id) + " (" + account.id + ")",
            );
            option.value = account.id;
            option.disabled =
              account.status === "configured" ||
              !Array.isArray(account.scopes) ||
              account.scopes.indexOf("ADMIN") === -1;
            select.append(option);
          });
          var choose = actionButton(
            "Use this account",
            "retailerboost_onboarding",
            function () {
              return { action: "merchant-center", merchantId: select.value };
            },
          );
          choose.disabled = true;
          select.onchange = function () {
            choose.disabled = !select.value;
          };
          google.append(choose);
        },
      ),
    );
    google.append(
      node(
        "p",
        "Google opens in a separate tab. Account lists can take a minute to load. Setup stays here in WordPress.",
        "rb-muted",
      ),
    );
    var country = section("Choose your target country", "country");
    var countrySelect = field(country, "Target country", "select");
    var blank = node("option", "Choose a country");
    blank.value = "";
    countrySelect.append(blank);
    (data.countries || []).forEach(function (item) {
      var option = node("option", item.name);
      option.value = item.code;
      countrySelect.append(option);
    });
    countrySelect.value = data.targetCountry || "";
    country.append(
      actionButton("Save country", "retailerboost_onboarding", function () {
        return { action: "country", targetCountry: countrySelect.value };
      }),
    );
    var campaign = section("Choose your campaign", "campaign");
    var campaignType = field(campaign, "Campaign type", "select");
    [
      ["full_catalog", "New to Shopping ads: full catalog"],
      ["targeted", "Already running Shopping ads: selected products"],
    ].forEach(function (item) {
      var option = node("option", item[1]);
      option.value = item[0];
      campaignType.append(option);
    });
    campaignType.value = data.campaignType || "full_catalog";
    var instructions = field(
      campaign,
      "Products or brands to include or exclude",
      "textarea",
      data.campaignInstructions || "",
    );
    instructions.maxLength = 5000;
    var keywords = field(
      campaign,
      "Search terms to exclude (one per line)",
      "textarea",
      (data.negativeKeywords || []).join("\n"),
    );
    campaign.append(
      actionButton(
        "Save campaign choices",
        "retailerboost_onboarding",
        function () {
          return {
            action: "campaign",
            campaignType: campaignType.value,
            campaignInstructions: instructions.value,
            negativeKeywords: keywords.value.split(/[,\n]/),
          };
        },
      ),
    );
    if (!data.checks.commission) {
      var commission = section("Confirm your commission", "commission");
      if (
        typeof data.commissionPercent === "number" &&
        data.commissionPercent > 0
      ) {
        commission.append(
          node(
            "p",
            "Your agreed commission is " +
              data.commissionPercent +
              "% of sales attributed to our ads. There is no retainer, monthly fee or setup fee.",
          ),
        );
        var tick = field(
          commission,
          "I agree to this commission rate",
          "input",
        );
        tick.type = "checkbox";
        var confirm = actionButton(
          "Confirm commission",
          "retailerboost_onboarding",
          {
            action: "commission",
            confirmed: true,
            expectedRate: data.commissionPercent,
          },
        );
        confirm.disabled = true;
        tick.onchange = function () {
          confirm.disabled = !tick.checked;
        };
        commission.append(confirm);
      } else
        commission.append(
          node(
            "p",
            "Your commission rate is being prepared. Contact support if you need help.",
            "rb-notice",
          ),
        );
    }
    var payments = section("Add your payment card", "payments");
    payments.append(
      node(
        "p",
        data.checks.payments
          ? "Your saved Stripe card is verified."
          : "Save your card with Stripe before campaigns go live. No invoice is required, and no commission is collected during card setup.",
      ),
    );
    var openBilling = node(
      "button",
      data.checks.payments ? "View payment details" : "Add payment card",
      "rb-button",
    );
    openBilling.type = "button";
    openBilling.onclick = function () {
      view = "billing";
      win.history.replaceState(null, "", "#rb-billing");
      load();
    };
    payments.append(openBilling);
    var tracking = section("Check tracking and consent", "tracking");
    tracking.append(
      node(
        "p",
        "The plugin installs storefront tracking and sends consented paid-order and refund updates automatically. Tracking waits for your consent configuration. Verification needs real consented storefront activity; installation alone does not verify a paid order.",
        "rb-muted",
      ),
    );
    if (config.consentMode === "api" && !config.consentApiAvailable) {
      tracking.append(
        node(
          "p",
          "Install the WordPress Consent API and connect your cookie consent plugin before storefront tracking can start.",
          "rb-notice",
        ),
        link(
          "Get WordPress Consent API",
          "https://wordpress.org/plugins/wp-consent-api/",
        ),
      );
    } else if (config.consentMode === "api") {
      tracking.append(
        node(
          "p",
          "The WordPress Consent API is available. Check that your cookie consent plugin sends marketing and statistics choices.",
          "rb-muted",
        ),
      );
    }
    var settings = node("a", "Configure tracking and consent", "rb-link");
    settings.href = "#retailerboost-connection-settings";
    settings.onclick = function () {
      var details = doc.getElementById("retailerboost-connection-settings");
      if (details) details.open = true;
    };
    tracking.append(settings);
    content.append(
      actionButton("Check campaign readiness", "retailerboost_onboarding", {
        action: "sync",
      }),
      node(
        "p",
        "Campaigns wait for all required setup, payment, tracking and Google eligibility checks. Completing these steps does not guarantee immediate ad delivery.",
        "rb-muted",
      ),
    );
  }
  function funding(data) {
    content.append(
      node("h3", t(data.title)),
      node("p", t(data.status), "rb-notice"),
      node("p", t(data.opening)),
    );
    var metrics = node("div", undefined, "rb-metrics");
    metrics.append(
      metric(
        t("Your commission rate"),
        typeof data.commissionPercent === "number"
          ? t.percent(data.commissionPercent)
          : t("The agreed commission has not been set."),
      ),
      metric(
        t("Orders from our ads"),
        data.measured ? t.count(data.orders) : t("Awaiting data"),
      ),
      metric(
        t("Average attributed order"),
        data.measured && data.orders
          ? money(data.averageOrderValue, data.currency)
          : t("Not enough orders"),
      ),
    );
    content.append(
      metrics,
      node("p", t("Period: {0} to {1}", dateOnly(data.dateFrom), dateOnly(data.dateTo)), "rb-muted"),
    );
    content.append(
      metric(
        t("Orders per tracked visit"),
        data.measured && typeof data.conversionRate === "number"
          ? t.percent(Math.round(data.conversionRate * 10) / 10)
          : t("Not enough visits"),
      ),
    );
    if (data.conversionCaution === "no_visits") {
      content.append(node("p", t("We recorded no visits from RetailerBoost ads in this period."), "rb-muted"));
    } else if (data.conversionCaution === "too_few_visits") {
      content.append(node("p", t("There were too few visits from our ads to draw a reliable trend. The rate shown covers the whole period."), "rb-muted"));
    } else if (data.conversionCaution === undefined && data.conversionNote) {
      var previousNote = node("p", data.conversionNote, "rb-muted");
      previousNote.lang = "en";
      content.append(previousNote);
    }
    content.append(
      node(
        "p",
        t("Visits count distinct visitors per day. A visitor returning on another day is counted again."),
        "rb-muted",
      ),
    );
    if (data.levers.length)
      content.append(
        table(
          [t("What affects the funding"), t("What you can do")],
          data.levers.map(function (lever) {
            return [t(lever.name), t(lever.detail)];
          }),
        ),
      );
    var checks = node("details", undefined, "rb-help");
    checks.append(node("summary", t("Store setup checks")));
    var checkLabels = { tracking: "Tracking", google: "Google connection", country: "Target country", campaign: "Campaign", commission: "Commission" };
    checks.append(
      table(
        [t("Check"), t("Status")],
        Object.keys(checkLabels).filter(function (key) {
          return Object.prototype.hasOwnProperty.call(data.checks, key);
        }).map(function (key) {
          return [
            t(checkLabels[key]),
            t(data.checks[key] ? "Complete" : "Pending setup"),
          ];
        }),
      ),
    );
    content.append(
      checks,
      node("p", t(data.footer), "rb-muted"),
      link(t("Account owner: review commission settings"), data.settingsUrl),
    );
  }
  function referrals(data) {
    content.append(
      node("h3", t("Refer another store")),
      node(
        "p",
        t("Share your account’s referral link with another store."),
        "rb-muted",
      ),
      link(data.url, data.url),
    );
    var copy = node("button", t("Copy referral link"), "rb-button");
    copy.onclick = async function () {
      try {
        await win.navigator.clipboard.writeText(data.url);
        copy.textContent = t("Link copied");
      } catch (error) {
        copy.textContent = t("Select and copy the link above");
      }
    };
    content.append(
      copy,
      node(
        "p",
        t("Referral rewards and payout details belong to the RetailerBoost account owner."),
        "rb-muted",
      ),
      link(t("Open account referral details"), data.accountUrl),
    );
  }
  function merchantCenter(data) {
    content.append(
      node("h3", "Merchant Center"),
      node(
        "p",
        "Review delivery and returns settings that may affect your product listings.",
        "rb-muted",
      ),
    );
    if (!data.items || !data.items.length)
      content.append(
        node(
          "p",
          "There are no delivery or returns notes to show. Open Setup to check your Google connection.",
        ),
      );
    (data.items || []).forEach(function (item) {
      var card = node("section", undefined, "rb-setup-card");
      card.append(node("h3", item.headline), node("p", item.why));
      if (item.quote)
        card.append(
          node("p", item.quote.intro),
          node("blockquote", item.quote.text),
          link("View your policy", item.quote.url),
        );
      (item.steps || []).forEach(function (text) {
        card.append(node("p", text));
      });
      (item.terms || []).forEach(function (text) {
        card.append(node("p", text));
      });
      if (item.link) card.append(link(item.link.label, item.link.url));
      if (config.canManagePayments && item.offer) {
        var offer = item.offer,
          form = node("details", undefined, "rb-help");
        form.append(
          node("summary", offer.open),
          node("h4", offer.heading),
          node("p", offer.intro),
          node("p", offer.source.intro),
          node("blockquote", offer.source.text),
          link("View your policy", offer.source.url),
          node("p", offer.window.text),
          node("p", offer.window.hint, "rb-muted"),
        );
        var fields = {};
        offer.questions.forEach(function (question) {
          var group = node("fieldset", undefined, "rb-field");
          group.append(node("legend", question.label));
          fields[question.id] = {
            question: question,
            group: group,
            inputs: [],
          };
          if (question.kind === "number") {
            var number = node("input");
            number.type = "number";
            number.min = question.min;
            number.max = question.max;
            number.step = "1";
            number.setAttribute("aria-label", question.label);
            group.append(number);
            fields[question.id].inputs.push(number);
          } else
            (question.options || []).forEach(function (option) {
              var label = node("label"),
                input = node("input");
              input.type = question.kind === "many" ? "checkbox" : "radio";
              input.name = "rb-returns-" + question.id;
              input.value = option.value;
              label.append(input, doc.createTextNode(" " + option.label));
              group.append(label);
              fields[question.id].inputs.push(input);
              if (option.stop) {
                var warning = node("p", option.stop, "rb-notice");
                warning.hidden = true;
                input.addEventListener("change", function () {
                  warning.hidden = !input.checked;
                });
                group.append(warning);
              }
            });
          form.append(group);
        });
        var checkbox = node("input");
        checkbox.type = "checkbox";
        var label = node("label", undefined, "rb-field");
        label.append(checkbox, doc.createTextNode(offer.consent));
        var submit = actionButton(
          offer.submit,
          "retailerboost_action",
          function () {
            var body = {
              action: "merchant-center.returns.add",
              offerVersion: offer.version,
              consent: checkbox.checked,
            };
            Object.keys(fields).forEach(function (key) {
              var field = fields[key];
              body[key] =
                field.question.kind === "number"
                  ? Number(field.inputs[0].value)
                  : field.question.kind === "many"
                    ? field.inputs
                        .filter(function (input) {
                          return input.checked;
                        })
                        .map(function (input) {
                          return input.value;
                        })
                    : (
                        field.inputs.find(function (input) {
                          return input.checked;
                        }) || {}
                      ).value;
            });
            return body;
          },
        );
        function updateReturnsForm() {
          var methods = fields.methods;
          var byMail =
            methods &&
            methods.inputs.some(function (input) {
              return input.checked && input.value === "BY_MAIL";
            });
          var valid = checkbox.checked;
          Object.keys(fields).forEach(function (key) {
            var field = fields[key];
            field.group.hidden = Boolean(field.question.byMailOnly && !byMail);
            if (field.group.hidden) return;
            if (field.question.kind === "number") {
              var input = field.inputs[0],
                value = Number(input.value);
              if (
                !input.value ||
                !Number.isInteger(value) ||
                value < field.question.min ||
                value > field.question.max
              )
                valid = false;
            } else {
              var selected = field.inputs.filter(function (input) {
                return input.checked;
              });
              if (
                !selected.length ||
                selected.some(function (input) {
                  return (field.question.options || []).some(function (option) {
                    return option.value === input.value && option.stop;
                  });
                })
              )
                valid = false;
            }
          });
          submit.disabled = !valid;
        }
        checkbox.onchange = updateReturnsForm;
        Object.keys(fields).forEach(function (key) {
          fields[key].inputs.forEach(function (input) {
            input.addEventListener("change", updateReturnsForm);
            input.addEventListener("input", updateReturnsForm);
          });
        });
        updateReturnsForm();
        form.append(label, submit);
        card.append(form);
      }
      if (config.canManagePayments && item.remove) {
        var confirmLabel = node("label", undefined, "rb-field"),
          confirm = node("input");
        confirm.type = "checkbox";
        confirmLabel.append(confirm, doc.createTextNode(item.remove.confirm));
        var remove = actionButton(item.remove.label, "retailerboost_action", {
          action: "merchant-center.returns.remove",
        });
        remove.disabled = true;
        confirm.onchange = function () {
          remove.disabled = !confirm.checked;
        };
        card.append(confirmLabel, remove);
      }
      content.append(card);
    });
  }

  function help() {
    content.append(node("h3", t("Questions about RetailerBoost")));
    [
      [
        t("What do I pay?"),
        t("RetailerBoost pays for the Google Ads we run. You pay the agreed commission only on sales attributed to those ads. There is no setup fee, monthly fee or retainer."),
      ],
      [
        t("Do I need an existing RetailerBoost account?"),
        t("You can create an account or sign in when you select Connect. We assign your store ID when you connect your store."),
      ],
      [
        t("Can my existing agency and ads continue?"),
        t("Yes. RetailerBoost can run alongside your existing campaigns. If you already run Shopping ads, choose a targeted campaign and select which products to include."),
      ],
      [
        t("Why is my report empty?"),
        t("You’ll see visits after shoppers consent to tracking, orders after we can attribute them, and ad metrics after ads start showing."),
      ],
      [
        t("How do refunds work?"),
        t("Open Orders to see refunds, cancellations and order updates that are still syncing."),
      ],
      [
        t("Will installing the plugin start ads?"),
        t("Ads can start after you connect Google, choose a campaign, confirm your commission, set up payment and pass the tracking checks."),
      ],
    ].forEach(function (item) {
      var details = node("details", undefined, "rb-help");
      details.append(node("summary", item[0]), node("p", item[1]));
      content.append(details);
    });
    content.append(
      link(t("Contact support"), "https://www.retailerboost.com/contact"),
      doc.createTextNode(" · "),
      link(
        t("Setup guide"),
        "https://www.retailerboost.com/blog/retailerboost-woocommerce-plugin",
      ),
    );
  }
  async function load() {
    var current = ++sequence;
    content.setAttribute("aria-busy", "true");
    content.setAttribute("aria-labelledby", "rb-tab-" + view);
    refresh.disabled = true;
    content.replaceChildren(
      node("p", t("Loading your store data..."), "rb-loading"),
    );
    navigation.querySelectorAll("button").forEach(function (button) {
      button.tabIndex = button.dataset.view === view ? 0 : -1;
      button.setAttribute(
        "aria-selected",
        String(button.dataset.view === view),
      );
    });
    filters.hidden = ["overview", "orders", "funding"].indexOf(view) === -1;
    searchLabel.hidden = view !== "orders";
    try {
      if (view === "help") {
        content.replaceChildren();
        help();
        return;
      }
      if (
        ["overview", "orders", "funding"].indexOf(view) !== -1 &&
        (!from.value || !to.value || from.value > to.value)
      )
        throw new Error(t("Choose a start date on or before the end date."));
      var body = new URLSearchParams({
        action: "retailerboost_portal",
        nonce: config.portalNonce,
        view: view,
        from: from.value,
        to: to.value,
        page: String(page),
        search: search.value,
      });
      var response = await win.fetch(config.url, {
        method: "POST",
        credentials: "same-origin",
        body: body,
      });
      var result = await response.json();
      if (current !== sequence) return;
      if (!result.success)
        throw new Error(
          (result.data && result.data.message) || t("Unable to load this view."),
        );
      content.replaceChildren();
      ({
        overview: overview,
        orders: orders,
        insights: insights,
        opportunities: opportunities,
        products: products,
        countries: countries,
        billing: billing,
        funding: funding,
        "merchant-center": merchantCenter,
        referrals: referrals,
        setup: setup,
      })[view](result.data);
    } catch (error) {
      if (current !== sequence) return;
      var notice = node(
        "p",
        error.message ||
          t("This information is temporarily unavailable. Please refresh."),
        "rb-notice",
      );
      notice.setAttribute("role", "alert");
      content.replaceChildren(notice);
    } finally {
      if (current === sequence) {
        content.setAttribute("aria-busy", "false");
        refresh.disabled = false;
      }
    }
  }
  var lastFocus = 0;
  win.addEventListener("focus", function () {
    if (!providerPending && view !== "billing") return;
    if (Date.now() - lastFocus < 3000) return;
    providerPending = false;
    lastFocus = Date.now();
    load();
  });
  var unfinished;
  try {
    unfinished = win.sessionStorage.getItem("rb-setup-operation");
  } catch (error) {}
  if (unfinished) {
    view = "setup";
    setupRecovering = true;
    load().then(async function () {
      var errorMessage = null;
      try {
        await action("retailerboost_onboarding", {
          action: "operation",
          operationId: unfinished,
        });
      } catch (error) {
        errorMessage = error.message;
      } finally {
        setupRecovering = false;
        try {
          win.sessionStorage.removeItem("rb-setup-operation");
        } catch (error) {}
      }
      await load();
      if (errorMessage) {
        var notice = node("p", errorMessage, "rb-notice");
        notice.setAttribute("role", "alert");
        content.prepend(notice);
      }
    });
  } else load();
})(window, document);
