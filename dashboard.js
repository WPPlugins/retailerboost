(function (win, doc) {
  "use strict";
  var config = win.retailerBoostAdmin;
  var root = doc.getElementById("retailerboost-dashboard");
  if (!config || !root) return;
  var view = "overview",
    page = 1,
    sequence = 0;
  function node(tag, text, className) {
    var item = doc.createElement(tag);
    if (text !== undefined) item.textContent = text;
    if (className) item.className = className;
    return item;
  }
  function money(value, currency) {
    try {
      return new Intl.NumberFormat(undefined, {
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
  var header = node("div", undefined, "rb-header");
  var title = node("div"),
    logo = node("img", undefined, "rb-logo");
  logo.src = config.logoUrl;
  logo.alt = "RetailerBoost";
  title.append(logo, node("h2", "Your store’s Google Shopping performance"));
  header.append(title);
  root.append(header);
  var navigation = node("div", undefined, "rb-tabs");
  navigation.setAttribute("role", "tablist");
  navigation.setAttribute("aria-label", "RetailerBoost");
  [
    "overview",
    "orders",
    "insights",
    "products",
    "countries",
    "billing",
    "setup",
  ].forEach(function (name) {
    var button = node(
      "button",
      name.charAt(0).toUpperCase() + name.slice(1),
      "rb-tab",
    );
    button.type = "button";
    button.setAttribute("role", "tab");
    button.dataset.view = name;
    button.addEventListener("click", function () {
      view = name;
      page = 1;
      load();
    });
    navigation.append(button);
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
  var today = new Date(),
    past = new Date(today);
  past.setUTCDate(past.getUTCDate() - 30);
  var from = dateInput("From", past.toISOString().slice(0, 10)),
    to = dateInput("To", today.toISOString().slice(0, 10));
  var refresh = node("button", "Refresh", "rb-button");
  refresh.type = "button";
  refresh.addEventListener("click", load);
  header.append(refresh);
  root.append(filters);
  var content = node("div", undefined, "rb-content");
  content.setAttribute("aria-live", "polite");
  root.append(content);
  function table(labels, rows) {
    var wrapper = node("div", undefined, "rb-table-scroll"),
      t = node("table", undefined, "rb-table"),
      thead = node("thead"),
      tr = node("tr");
    labels.forEach(function (label) {
      tr.append(node("th", label));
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
      ["pending", "unavailable", "no_pixel"].indexOf(data.traffic.state) !== -1;
    if (pending)
      content.append(
        node(
          "p",
          data.traffic.state === "pending"
            ? "Order and visitor data is loading."
            : data.traffic.state === "no_pixel"
              ? "Waiting for consented storefront activity. Open Setup to check tracking."
              : "Order and visitor data is temporarily unavailable. Ad delivery figures are shown separately.",
          "rb-notice",
        ),
      );
    var totals = data.totals || {},
      currency = data.currency || "USD",
      cards = node("div", undefined, "rb-metrics");
    cards.append(
      metric(
        "Sales from our ads",
        pending ? "Awaiting data" : money(totals.revenue || 0, currency),
      ),
      metric(
        "Orders from our ads",
        pending ? "Awaiting data" : String(totals.orders || 0),
      ),
      metric(
        "Commission",
        pending ? "Awaiting data" : money(totals.commission || 0, currency),
      ),
      metric("Ad clicks", String(totals.clicks || 0)),
      metric("Ad impressions", String(totals.impressions || 0)),
      metric(
        "Store visits",
        pending ? "Awaiting data" : String(totals.sessionDays || 0),
      ),
    );
    content.append(cards);
    content.append(
      node(
        "p",
        "We pay the ad spend. Your commission is based on orders attributed to our ads. No retainer or monthly fee.",
        "rb-muted",
      ),
    );
    if (data.ads)
      content.append(
        node(
          "p",
          "Campaign status: " + data.ads.state.replace(/_/g, " "),
          "rb-status",
        ),
      );
    var days = data.data || [];
    if (days.length)
      content.append(
        table(
          [
            "Date",
            "Ad impressions",
            "Ad clicks",
            "Attributed orders",
            "Attributed sales",
          ],
          days
            .slice(-14)
            .reverse()
            .map(function (day) {
              return [
                day.date,
                day.impressions,
                day.clicks,
                pending ? "Awaiting data" : day.orders,
                pending ? "Awaiting data" : money(day.revenue, currency),
              ];
            }),
        ),
      );
    if (data.meta && data.meta.degraded)
      content.append(
        node(
          "p",
          "Some data is unavailable. Refresh before using these figures.",
          "rb-notice",
        ),
      );
  }
  function orders(data) {
    content.append(node("h3", "Orders attributed to RetailerBoost"));
    if (!data.orders.length)
      content.append(
        node(
          "p",
          "No attributed orders were found for these dates.",
          "rb-muted",
        ),
      );
    else
      content.append(
        table(
          [
            "Order",
            "Date",
            "Order value after refunds",
            "Commission",
            "Order status",
          ],
          data.orders.map(function (order) {
            return [
              order.orderNumber || order.orderId,
              new Date(order.date).toLocaleDateString(),
              money(order.total, order.currency),
              money(order.commission, order.currency),
              order.status,
            ];
          }),
        ),
      );
    if (data.pendingUpdates)
      content.append(
        node(
          "p",
          data.pendingUpdates + " order update(s) are still being delivered.",
          "rb-notice",
        ),
      );
    if (data.adjustments && data.adjustments.length) {
      content.append(node("h3", "Refunds and cancellations"));
      content.append(
        table(
          ["Order", "Status", "Refunded amount"],
          data.adjustments.map(function (item) {
            return [
              item.orderId,
              item.status,
              money(item.refunded, item.currency),
            ];
          }),
        ),
      );
    }
    var paging = node("div", undefined, "rb-pagination");
    var previous = node("button", "Previous", "rb-button"),
      next = node("button", "Next", "rb-button");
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
        "Page " + page + " of " + data.pages + " · " + data.count + " orders",
      ),
      next,
    );
    content.append(paging);
  }
  function billing(data) {
    content.append(
      node("h3", "Commission billing through Stripe"),
      node(
        "p",
        "There is no subscription or monthly retainer. Stripe collects your agreed commission for attributed sales. There is no setup fee.",
        "rb-muted",
      ),
    );
    var payment = data.payment;
    if (payment) {
      content.append(
        node(
          "p",
          payment.ready
            ? "Your saved payment card is verified."
            : payment.reason ||
                "Save your payment card before campaigns can go live.",
          payment.ready ? "rb-complete" : "rb-notice",
        ),
      );
      if (payment.cardLast4)
        content.append(
          node(
            "p",
            (payment.cardBrand || "Card") + " ending in " + payment.cardLast4,
          ),
        );
      if (config.canManagePayments) {
        var add = node(
          "button",
          payment.ready || payment.cardLast4
            ? "Update payment card"
            : "Add payment card",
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
            if (pending) pending.location = target.href;
            else win.location.assign(target.href);
          } catch (error) {
            if (pending) pending.close();
            var notice = node(
              "p",
              error.message || "Unable to start card setup.",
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
            "Stripe opens in a new tab. No invoice is needed and no payment is collected now. Return here and refresh after saving your card.",
            "rb-muted",
          ),
        );
      }
    }
    if (data.commissionPercent !== null)
      content.append(
        node("p", "Your commission rate: " + data.commissionPercent + "%"),
      );
    var invoices = data.invoices || [];
    if (!invoices.length) {
      content.append(
        node(
          "p",
          "No invoices yet. Your account must complete payment setup before advertising begins.",
        ),
      );
      return;
    }
    content.append(
      table(
        ["Invoice", "Date", "Amount due", "Status", "Documents"],
        invoices.map(function (invoice) {
          var links = node("span");
          if (invoice.hostedInvoiceUrl)
            links.append(link("Open invoice", invoice.hostedInvoiceUrl));
          if (invoice.invoicePdf) {
            links.append(
              doc.createTextNode(" · "),
              link("PDF", invoice.invoicePdf),
            );
          }
          return [
            invoice.number,
            new Date(invoice.date).toLocaleDateString(),
            money(invoice.amountDueCents / 100, invoice.currency),
            invoice.status,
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
            ? "Insights will appear after your campaign begins delivering."
            : "Your campaign insights are being prepared. Please refresh shortly.",
          "rb-muted",
        ),
      );
      return;
    }
    var snapshot = data.data,
      window = snapshot.windows["30d"];
    content.append(node("h3", "Campaign insights · last 30 days"));
    if (snapshot.listings) {
      var health = snapshot.listings;
      content.append(
        node(
          "p",
          health.showing +
            " products eligible to show · " +
            health.limited +
            " limited · " +
            health.notShowing +
            " not showing",
        ),
      );
      if (health.topIssues.length)
        content.append(
          table(
            ["Product listing issue", "Products"],
            health.topIssues.map(function (item) {
              return [item.label, item.count];
            }),
          ),
        );
    }
    if (window.products.length) {
      content.append(node("h3", "Products"));
      content.append(
        table(
          [
            "Product",
            "Brand",
            "Impressions",
            "Clicks",
            "Google-credited sales",
          ],
          window.products.map(function (item) {
            return [
              item.title,
              item.brand || "",
              item.impressions,
              item.clicks,
              window.salesMeasured ? item.sales : "Not measured",
            ];
          }),
        ),
      );
    }
    if (window.brands.length) {
      content.append(node("h3", "Brands"));
      content.append(
        table(
          ["Brand", "Clicks", "Google-credited sales"],
          window.brands.map(function (item) {
            return [
              item.name,
              item.clicks,
              window.salesMeasured ? item.sales : "Not measured",
            ];
          }),
        ),
      );
    }
    if (window.searches.byClicks.length) {
      content.append(node("h3", "Searches"));
      content.append(
        table(
          ["Search", "Clicks", "Google-credited sales"],
          window.searches.byClicks.map(function (item) {
            return [
              item.term,
              item.clicks,
              window.salesMeasured ? item.sales : "Not measured",
            ];
          }),
        ),
      );
    }
    if (window.devices.length) {
      content.append(node("h3", "Devices"));
      content.append(
        table(
          ["Device", "Clicks", "Google-credited sales"],
          window.devices.map(function (item) {
            return [
              item.device,
              item.clicks,
              window.salesMeasured ? item.sales : "Not measured",
            ];
          }),
        ),
      );
    }
    content.append(
      node(
        "p",
        "Google can split credit for a sale across ads. The Overview and Orders screens use RetailerBoost order tracking.",
        "rb-muted",
      ),
    );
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
    if (item.lastVerifiedAt)
      content.append(
        node(
          "p",
          "Last verified at Google: " +
            new Date(item.lastVerifiedAt).toLocaleDateString(),
          "rb-muted",
        ),
      );
    content.append(link("Review products and manage permissions", data.url));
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
    content.append(node("h3", "Countries"), node("p", data.intro, "rb-muted"));
    if (data.mainMarket)
      content.append(
        node("p", data.mainMarket.name + " · " + data.mainMarket.line),
      );
    (data.howItWorks || []).forEach(function (text) {
      content.append(node("p", text, "rb-muted"));
    });
    if (data.countries && data.countries.length)
      content.append(
        table(
          ["Country", "Campaign status"],
          data.countries.map(function (item) {
            return [item.name, item.line];
          }),
        ),
      );
    if (data.ready && data.ready.length) {
      content.append(node("h3", "Available countries"));
      content.append(
        table(
          ["Country", "Your store"],
          data.ready.map(function (item) {
            return [item.name, item.summary];
          }),
        ),
      );
    }
    if (data.notReady && data.notReady.length) {
      content.append(node("h3", "Merchant Center requirements"));
      content.append(
        table(
          ["Country", "What is needed"],
          data.notReady.map(function (item) {
            return [item.name, item.missing];
          }),
        ),
      );
    }
    if (data.slotsLine) content.append(node("p", data.slotsLine));
    if (data.credit) {
      content.append(
        node("p", data.credit.text, "rb-muted"),
        link(data.credit.linkLabel, data.credit.href),
      );
    }
    if (data.url)
      content.append(
        node(
          "p",
          "Country campaign permissions open your RetailerBoost dashboard.",
        ),
        link("Manage country campaigns", data.url),
      );
  }
  function setup(data) {
    content.append(
      node("h3", "Your store connection"),
      node("p", data.domain, "rb-domain"),
    );
    var labels = {
      tracking: "Storefront events received",
      orders: "Paid-order tracking verified",
      google: "Google connected",
      commission: "Commission confirmed",
      payments: "Stripe payment setup",
    };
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
    content.append(list);
    content.append(
      node(
        "p",
        "The plugin is active after connection. Storefront tracking waits for the consent configuration below. Campaigns begin after the required setup and eligibility checks.",
        "rb-muted",
      ),
    );
    var actions = node("div", undefined, "rb-actions");
    actions.append(
      link("Finish setup", data.setupUrl),
      link("Payment settings and invoices", data.billingUrl),
      link("Store settings", data.settingsUrl),
    );
    content.append(actions);
    content.append(
      node(
        "p",
        "These account actions open your RetailerBoost dashboard. Sign in if your dashboard session has expired.",
      ),
    );
  }
  async function load() {
    var current = ++sequence;
    content.replaceChildren(
      node("p", "Loading your store data...", "rb-loading"),
    );
    navigation.querySelectorAll("button").forEach(function (button) {
      button.setAttribute(
        "aria-selected",
        String(button.dataset.view === view),
      );
    });
    filters.hidden = ["overview", "orders"].indexOf(view) === -1;
    try {
      var body = new URLSearchParams({
        action: "retailerboost_portal",
        nonce: config.portalNonce,
        view: view,
        from: from.value,
        to: to.value,
        page: String(page),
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
          (result.data && result.data.message) || "Unable to load this view.",
        );
      content.replaceChildren();
      ({
        overview: overview,
        orders: orders,
        insights: insights,
        products: products,
        countries: countries,
        billing: billing,
        setup: setup,
      })[view](result.data);
    } catch (error) {
      if (current !== sequence) return;
      var notice = node(
        "p",
        error.message ||
          "This information is temporarily unavailable. Please refresh.",
        "rb-notice",
      );
      notice.setAttribute("role", "alert");
      content.replaceChildren(notice);
    }
  }
  win.addEventListener("focus", function () {
    load();
  });
  load();
})(window, document);
