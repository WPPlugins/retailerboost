(function (win, doc) {
  'use strict';
  /** The host chooses a reviewed catalog using its Admin interface language. */
  function nativeCopy(localization) {
    var locale = localization && localization.locale || 'en-US';
    var messages = localization && localization.messages || {};
    function t(message) {
      if (typeof message !== 'string') return message == null ? '' : String(message);
      var values = arguments;
      var phrase = Object.prototype.hasOwnProperty.call(messages, message) ? messages[message] : message;
      return phrase.replace(/\{(\d+)\}/g, function (placeholder, index) {
        return values[Number(index) + 1] === undefined ? placeholder : String(values[Number(index) + 1]);
      });
    }
    t.locale = locale;
    t.number = new Intl.NumberFormat(locale, { useGrouping: false }).format;
    t.count = new Intl.NumberFormat(locale).format;
    t.percent = function (rate) {
      var digits = String(rate).split('.')[1];
      return new Intl.NumberFormat(locale, { style: 'percent', maximumFractionDigits: digits ? Math.min(digits.length, 20) : 0 }).format(rate / 100);
    };
    var invoiceStatuses = { paid: 'Paid', open: 'Awaiting payment', draft: 'Draft', uncollectible: 'Uncollectible', void: 'Voided' };
    t.invoiceStatus = function (status) {
      return t(Object.prototype.hasOwnProperty.call(invoiceStatuses, status) ? invoiceStatuses[status] : 'Unknown status');
    };
    var regions = !locale.startsWith('en') && typeof Intl.DisplayNames === 'function' ? new Intl.DisplayNames(locale, { type: 'region', fallback: 'none' }) : null;
    t.region = function (code, fallback) { return regions && /^[A-Z]{2}$/.test(code) ? regions.of(code) || fallback : fallback; };
    return t;
  }
  var scene = {
    expectations: 'teacher-ghost-cap-v3.webp', outcomes: 'outcome-scale-jetpack-v2.webp',
    afford: 'investor-ghost-clean.webp', requirements: 'requirements-height-ghost-v2.webp',
    billing: 'billing-ghost-transparent-v5.webp', google: 'connect-google-left-v2.webp',
    merchantCenter: 'select-merchant-center-ghost-approved.webp', country: 'tourist-ghost-approved.webp', campaign: 'select-campaign-ghost-approved.webp'
  };
  function node(tag, text, css) { var el = doc.createElement(tag); if (text !== undefined) el.textContent = text; if (css) el.className = css; return el; }
  function button(text, run, css) { var b = node('button', text, css || 'rb-button'); b.type = 'button'; b.onclick = run; return b; }
  function external(text, url) { var a = node('a', text, 'rb-link'); try { var parsed = new URL(url); if (parsed.protocol !== 'https:') return node('span', text); a.href = parsed.href; } catch (_) { return node('span', text); } a.target = '_blank'; a.rel = 'noopener noreferrer'; return a; }
  function feedStage(view, t) {
    if (view.stage === 'preparing') return t('We are checking your feed now.');
    if (view.stage === 'ready') return t('Your feed check is ready.');
    if (view.stage === 'failed') return t('We could not finish the check. We will try again in a day.');
    if (view.waitingOn === 'merchant_center') return t('We will check your feed once your Merchant Center products are ready.');
    return view.readyToCheck ? t('Your feed check is queued.') : t('We will check your feed once setup is finished.');
  }
  var feedExampleCount = 0;
  /** Shared photo, then Title/Brand/Size rows under Before and After. assetBase is optional; without it the photo is omitted. */
  function feedExample(assetBase, t) {
    var id = 'rb-feed-preview-' + (++feedExampleCount);
    var example = node('figure', undefined, 'rb-feed-example');
    example.setAttribute('aria-labelledby', id + '-label');
    example.setAttribute('aria-describedby', id + '-note');
    var head = node('div', undefined, 'rb-feed-preview-head');
    if (typeof assetBase === 'string') {
      var photo = node('img');
      photo.src = assetBase + 'feed-preview-lavender-soap.webp';
      photo.alt = t('Lavender soap bar');
      photo.width = photo.height = 56;
      head.append(photo);
    }
    var label = node('p', t('Product feed preview'), 'rb-feed-preview-label');
    label.id = id + '-label';
    var star = node('span', '*');
    star.setAttribute('aria-hidden', 'true');
    label.append(star);
    head.append(label);
    var table = node('table', undefined, 'rb-feed-table');
    var headRow = node('tr');
    headRow.append(node('td'));
    ['Before', 'After'].forEach(function (text) {
      var th = node('th', t(text), text === 'After' ? 'rb-feed-after' : undefined);
      th.scope = 'col';
      headRow.append(th);
    });
    var thead = node('thead'), tbody = node('tbody');
    thead.append(headRow);
    [
      [t('Title'), t('Soap'), t('Lavender Soap Bar, 100\u00a0g')],
      [t('Brand'), 'Missing', 'Meadow & Mill'],
      [t('Size'), 'Missing', '100\u00a0g']
    ].forEach(function (row) {
      var tr = node('tr'), th = node('th', row[0]);
      th.scope = 'row';
      tr.append(th, node('td', t(row[1]), row[1] === 'Missing' ? 'rb-feed-missing' : undefined), node('td', row[2], 'rb-feed-after'));
      tbody.append(tr);
    });
    table.append(thead, tbody);
    var note = node('p', t('* This is an illustrative example. We\'ll use your live product data to suggest improvements.'), 'rb-feed-note');
    note.id = id + '-note';
    example.append(head, table, note);
    return example;
  }
  /** Targeted campaigns only: the check covers one market's feed, not the campaign's product selection. */
  var FEED_SCOPE_NOTE = 'The feed check covers eligible products across the Merchant Center feed for your market, including products outside your targeted campaign. Your campaign keeps the product selection you saved.';
  /**
   * Offers Yes / Skip for now. Yes saves a versioned decision; Skip never writes.
   * options.targeted (Opportunities hosts) adds FEED_SCOPE_NOTE above the choices.
   * options.onSaved(view) / options.onSkip() let onboarding move on instead of redrawing in place.
   * Without onSkip, Skip shows a brief confirmation for this visit only, so the offer can return later.
   */
  function renderFeedInterest(options) {
    var t = nativeCopy(options.localization);
    var view = options.view;
    if (!view || !view.visible) return false;
    var onboarding = options.onboarding === true;
    var canAnswer = typeof options.save === 'function';
    if (onboarding && (!view.askable || view.decision !== null || !canAnswer)) return false;

    var section = node('section', undefined, 'rb-feed-interest');
    section.lang = t.locale;
    section.dir = t.locale.startsWith('ar') ? 'rtl' : 'ltr';
    section.setAttribute('aria-label', t('Product feed optimization'));
    options.root.append(section);

    function draw(answered) {
      section.replaceChildren();
      var showQuestion = view.askable && (!onboarding || !answered);
      var heading = node('h4', showQuestion
        ? t('Would you like us to check your Google Shopping product feed?')
        : t('Product feed optimization'));
      section.append(heading);
      var status = node('p', undefined, 'rb-muted');
      status.setAttribute('role', 'status');
      if (showQuestion && canAnswer) {
        section.append(node('p', t('Better product data helps Google match your ads to relevant searches and can improve campaign performance.'), 'rb-muted rb-feed-benefit'));
        var example = feedExample(options.assetBase, t);
        var benefits = node('ul', undefined, 'rb-feed-benefits');
        [t('We suggest clearer product titles.'), t('We spot missing details like brand or size.'), t('Nothing changes on Google until you approve.')].forEach(function (line) {
          benefits.append(node('li', line));
        });
        section.append(example, benefits);
        if (options.targeted === true) section.append(node('p', t(FEED_SCOPE_NOTE), 'rb-muted rb-feed-scope-note'));
        var controls = node('div', undefined, 'rb-feed-actions');
        var error = node('p', undefined, 'rb-notice');
        error.setAttribute('role', 'alert');
        error.hidden = true;
        var pending = false;
        var yes = button(t('Yes'), function () { void save('yes'); }, 'rb-button rb-feed-yes');
        var skip = button(t('Skip for now'), function () {
          if (pending) return;
          if (typeof options.onSkip === 'function') { options.onSkip(); return; }
          section.replaceChildren(node('h4', t('Product feed optimization')));
          var skipped = node('p', t('Skipped for now. You can choose Yes next time you open Opportunities.'), 'rb-muted');
          skipped.setAttribute('role', 'status');
          skipped.tabIndex = -1;
          section.append(skipped);
          skipped.focus();
        });

        async function save(decision) {
          if (pending) return;
          pending = true;
          yes.disabled = skip.disabled = true;
          section.setAttribute('aria-busy', 'true');
          error.hidden = true;
          try {
            var result = await options.save({ action: 'products.interest', decision: decision, version: view.version });
            if (!result || !result.data || result.data.decision !== decision) throw new Error(t('Choice unavailable'));
            view = result.data;
            if (typeof options.onSaved === 'function') { options.onSaved(view); return; }
            draw(decision);
            var feedback = section.querySelector('[role="status"]');
            if (feedback) { feedback.tabIndex = -1; feedback.focus(); }
          } catch (_) {
            error.textContent = t('We could not save your answer. Please try again.');
            error.hidden = false;
          } finally {
            pending = false;
            section.removeAttribute('aria-busy');
            yes.disabled = skip.disabled = false;
          }
        }

        controls.append(yes, skip);
        section.append(controls, error);
      } else if (showQuestion) {
        status.textContent = t('An authorized store administrator can request a feed check.');
        section.append(status);
      } else {
        status.textContent = answered === 'yes' ? t('Thanks for your answer. {0}', feedStage(view, t)) : feedStage(view, t);
        if (view.stage || view.decision === 'yes') section.append(status);
        if (!onboarding && options.openProducts && (view.reportAvailable || view.enrolled)) {
          section.append(button(view.reportAvailable ? t('See suggested improvements') : t('Open Products'), options.openProducts));
        }
      }
    }

    draw(null);
    return true;
  }
  /** Native host adapters provide transport, assets and refresh; credentials never enter this renderer. */
  function render(options) {
    var t = nativeCopy(options.localization);
    var root = options.root, data = options.data, model = data.presentation;
    if (!model || !Array.isArray(model.steps) || !model.content) throw new Error(t('Refresh setup to load the current onboarding information.'));
    var state = options.state || {}, current = state.step && model.steps.some(function (s) { return s.key === state.step && s.reachable; }) ? state.step : model.nextStep;
    var busy = false, content = model.content, outer = node('div', undefined, 'rb-native');
    var canBill = options.canBill === undefined ? options.canManage !== false : options.canBill === true;
    outer.lang = t.locale;
    outer.dir = t.locale.startsWith('ar') ? 'rtl' : 'ltr';
    root.replaceChildren(outer);
    function notify(error) { var p = node('p', t(error.message || String(error)), 'rb-notice'); p.setAttribute('role', 'alert'); outer.prepend(p); }
    async function act(action, extra, onSaved) {
      if (busy) return; busy = true;
      outer.setAttribute('aria-busy', 'true'); var disabledBefore = Array.from(outer.querySelectorAll('button')).map(function (b) { return [b, b.disabled]; }); disabledBefore.forEach(function (item) { item[0].disabled = true; });
      try { var result = await options.action(Object.assign({ action: action }, extra || {})); state.step = null; if (onSaved) onSaved(); await options.refresh(); return result; }
      catch (error) { notify(error); return null; }
      finally { busy = false; outer.removeAttribute('aria-busy'); disabledBefore.forEach(function (item) { item[0].disabled = item[1]; }); }
    }
    function field(parent, label, tag, value) { var wrap = node('label', label, 'rb-field'), input = node(tag || 'input'); input.setAttribute('aria-label', label); if (value != null) input.value = value; wrap.append(input); parent.append(wrap); return input; }
    function focusLesson() { var heading = root.querySelector('h3'); if (heading) { heading.tabIndex = -1; heading.focus(); } }
    function redraw(step) { state.step = step; state.lesson = 0; state.feedOffer = false; render(options); focusLesson(); }
    function feedOffer() {
      var opening = state.feedOffer === 'pending'; state.feedOffer = 'open';
      var screen = node('section', undefined, 'rb-native-card rb-native-feed-offer');
      screen.append(node('h3', t('Product feed optimization')));
      // Already above the prompt here, so the shared renderer is not also asked for it.
      if (data.campaignType === 'targeted') screen.append(node('p', t(FEED_SCOPE_NOTE), 'rb-muted rb-feed-scope-note'));
      outer.append(screen);
      // Leave only if this exact screen is still showing; navigation or a host refresh may have replaced it mid-save.
      function finish() {
        if (!screen.isConnected || state.feedOffer !== 'open') return;
        state.feedOffer = false; render(options); focusLesson();
      }
      var shown = renderFeedInterest({ root: screen, localization: options.localization, view: data.feedInterest, onboarding: true, assetBase: options.assetBase,
        save: options.saveFeedInterest,
        onSaved: function (view) { if (screen.isConnected) data.feedInterest = view; finish(); },
        onSkip: finish });
      if (!shown) { state.feedOffer = false; render(options); return; }
      if (opening) focusLesson();
    }
    function changeLesson(lesson) { state.lesson = lesson; render(options); focusLesson(); }
    function readiness() {
      var details = node('details', undefined, 'rb-native-readiness'); details.open = !current;
      details.append(node('summary', t('Tracking and campaign readiness')));
      details.append(node('p', t('The plugin installs tracking automatically. Activity waits for your consent configuration. Installation alone does not verify a paid order.'), 'rb-muted'));
      var health = node('ul', undefined, 'rb-native-health');
      [['tracking',t('Consented storefront activity')],['orders',t('Paid-order tracking')],['payments',t('Payment readiness')]].forEach(function (item) { health.append(node('li', t('{0}: {1}', item[1], data.checks[item[0]] ? t('Verified') : t('Waiting for verification')))); });
      details.append(health);
      if (options.consentMode === 'magento') {
        details.append(node('p', t('Connect your Magento consent manager to the RetailerBoost consent bridge. Both marketing and statistics choices are required before storefront activity is measured.'), 'rb-muted'));
      }
      if (options.consentMode === 'api') {
        details.append(node('p', options.consentApiAvailable ? t('The WordPress Consent API is available. Check that your consent manager sends marketing and statistics choices.') : t('Connect your cookie consent manager to the WordPress Consent API before tracking can start.'), options.consentApiAvailable ? 'rb-muted' : 'rb-notice'));
        if (!options.consentApiAvailable) details.append(external(t('Get WordPress Consent API'), 'https://wordpress.org/plugins/wp-consent-api/'));
      }
      if (options.configureTracking) details.append(button(t('Configure tracking and consent'), options.configureTracking));
      if (!current && options.canManage !== false && !options.recovering) details.append(button(t('Refresh campaign readiness'), function () { void act('sync'); }));
      details.append(node('p', t('Campaigns wait for payment, tracking, product feed and Google eligibility checks. Setup completion does not guarantee immediate ad delivery.'), 'rb-muted'));
      outer.append(details);
    }
    if (data.riskReviewRequired || data.riskReviewUnavailable) {
      var reviewMessage = data.riskReviewRequired
        ? t('Your store needs a review before setup can continue. Contact support@retailerboost.com for help.')
        : t('We could not check your store review status. Refresh and try again. Advertising waits until the checks can be verified.');
      var review = node('p', reviewMessage, 'rb-notice'); review.setAttribute('role', 'status'); outer.append(review);
      return;
    }
    var nav = node('nav', undefined, 'rb-native-steps'); nav.setAttribute('aria-label', t('Setup steps'));
    model.steps.forEach(function (s, i) { var b = button(s.done ? t('Complete: {0}', t(s.label)) : t('{0}. {1}', t.number(i + 1), t(s.label)), function () { redraw(s.key); }, 'rb-native-step'); b.disabled = !s.reachable || busy; b.setAttribute('aria-current', current === s.key ? 'step' : 'false'); nav.append(b); });
    outer.append(nav);
    // Optional feed screen: only bridged from a successful campaign save in this visit, confirmed by the refreshed payload.
    if (state.feedOffer && !options.recovering) {
      var offerView = data.feedInterest;
      var offerable = data.checks && data.checks.campaign && offerView && offerView.visible && offerView.askable && offerView.decision === null
        && typeof options.saveFeedInterest === 'function' && options.canManage !== false;
      if (offerable) { feedOffer(); return; }
      state.feedOffer = false;
    }
    if (!current) {
      outer.append(node('h3', t('Your setup choices are saved')), node('p', t('RetailerBoost is checking tracking, payment readiness, your product feed and Google eligibility. Completed setup does not mean ads are already serving.'), 'rb-muted'));
      readiness(); return;
    }
    var index = model.steps.findIndex(function (s) { return s.key === current; });
    outer.append(node('p', t('Setup: step {0} of {1}', t.number(index + 1), t.number(model.steps.length)), 'rb-muted'));
    readiness();
    if (options.recovering) { outer.append(node('p', t('Finishing your previous setup check. Please wait before changing setup choices.'), 'rb-notice')); return; }
    if (current === 'billing' ? !canBill : options.canManage === false) { outer.append(node('p', current === 'billing' ? t('An authorized billing administrator can confirm commission and manage the saved card.') : t('An authorized store administrator can complete setup and manage permissions.'), 'rb-notice')); return; }
    var layout = node('div', undefined, 'rb-native-lesson'), card = node('section', undefined, 'rb-native-card'), figure = node('figure', undefined, 'rb-native-mascot');
    var image = node('img'); image.alt = ''; image.src = options.assetBase + scene[current]; image.loading = 'eager'; figure.append(image); layout.append(card, figure); outer.append(layout);
    if (current === 'expectations') {
      var lessons = [t('How it works'), t('What can happen'), t('How we afford it'), t('Requirements')], lesson = Math.max(0, Math.min(3, state.lesson || 0));
      var lessonProgress = node('p', t('Introduction: {0} of {1} · {2}', t.number(lesson + 1), t.number(lessons.length), lessons[lesson]), 'rb-muted'); lessonProgress.setAttribute('role', 'status'); card.append(lessonProgress);
      var title = [content.howItWorksHeading, content.outcomesHeading, content.howWeAffordHeading, content.eligibilityHeading][lesson]; card.append(node('h3', t(title)));
      image.src = options.assetBase + scene[['expectations','outcomes','afford','requirements'][lesson]]; image.alt = '';
      if (lesson === 0) { var list = node('ul', undefined, 'rb-native-points'); content.howItWorks.forEach(function (p) { list.append(node('li', t(p.text))); }); card.append(list); }
      if (lesson === 1) {
        layout.classList.add('rb-native-lesson--outcomes'); figure.hidden = true;
        var outcomes = node('div', undefined, 'rb-native-outcomes');
        var outcomeImages = { scale: 'outcome-scale-jetpack-v2.webp', pause: 'retailerboost-white-ghost-v2.webp', stop: 'outcome-stuck-approved.webp' };
        content.outcomes.forEach(function (row) {
          var box = node('article', undefined, 'rb-native-outcome'), outcomeImage = node('img');
          outcomeImage.src = options.assetBase + outcomeImages[row.image]; outcomeImage.alt = '';
          box.append(outcomeImage, node('h4', t(row.name)), node('p', t(row.line)));
          if (row.tip) box.append(node('p', t(row.tip), 'rb-muted')); outcomes.append(box);
        }); card.append(outcomes);
      }
      if (lesson === 2) content.howWeAfford.forEach(function (p) { var box = node('div', undefined, 'rb-native-outcome'); box.append(node('strong', t(p.name)), node('p', t(p.line))); card.append(box); });
      if (lesson === 3) {
        card.append(node('p', t(content.eligibilityIntro), 'rb-muted'));
        var criteria = node('ul', undefined, 'rb-native-points'); content.eligibility.forEach(function (text) { criteria.append(node('li', t(text))); }); var countries = node('details', undefined, 'rb-native-countries'); countries.append(node('summary', t('View supported countries')), node('p', t(content.countriesTip), 'rb-muted')); card.append(criteria, countries);
        var ack = field(card, t(content.ackLabel), 'input'); ack.type = 'checkbox'; ack.checked = state.ack === true;
        var accept = button(t('Continue to billing'), function () { if (ack.checked) void act('expectations', { confirmed: true, contentVersion: model.contentVersion }); }); accept.disabled = !ack.checked; accept.dataset.requiresTick = ack.checked ? '0' : '1';
        var hint = node('p', t(content.ackRequiredHint), 'rb-muted'); hint.hidden = ack.checked;
        ack.onchange = function () { state.ack = ack.checked; accept.disabled = !ack.checked; hint.hidden = ack.checked; }; card.append(accept, hint);
      }
      var pager = node('div', undefined, 'rb-native-actions');
      if (lesson > 0) pager.append(button(t('Back'), function () { changeLesson(lesson - 1); }));
      if (lesson < 3) pager.append(button(t('Next'), function () { changeLesson(lesson + 1); }));
      card.append(pager);
      content.links.forEach(function (link) { card.append(external(t(link.label), link.href)); });
      card.append(node('p', t(content.notForYou), 'rb-muted')); return;
    }
    if (current === 'billing') {
      card.append(node('h3', t('Commission and payment setup')), node('p', t('You pay the agreed commission only on orders attributed to RetailerBoost ads. There is no retainer, monthly fee or setup fee. Stripe saves your card securely; no payment is collected during card setup.')));
      if (!data.checks.commission) {
        if (typeof data.commissionPercent !== 'number' || data.commissionPercent <= 0) card.append(node('p', t('Your commission rate needs review. Contact RetailerBoost before continuing.'), 'rb-notice'));
        else { var agree = field(card, t('I agree to the {0} commission rate', t.percent(data.commissionPercent)), 'input'); agree.type = 'checkbox'; var confirm = button(t('Confirm commission'), function () { if (agree.checked) void act('commission', { confirmed: true, expectedRate: data.commissionPercent }); }); confirm.disabled = true; confirm.dataset.requiresTick = '1'; agree.onchange = function () { confirm.disabled = !agree.checked; confirm.dataset.requiresTick = agree.checked ? '0' : '1'; }; card.append(confirm); }
      } else card.append(node('p', t('Your {0} commission is confirmed.', t.percent(data.commissionPercent)), 'rb-muted'));
      if (data.checks.payments) card.append(node('p', t('Your saved card and direct billing setup are verified.'), 'rb-muted'));
      card.append(button(data.checks.payments ? t('Update saved card') : t('Add payment card'), function () { options.payment().catch(notify); }), button(t('Refresh payment status'), function () { options.refresh().catch(notify); }));
    }
    if (current === 'google') {
      card.append(node('h3', t('Connect Google')), node('p', t('Sign in with the Google account that manages your Merchant Center. RetailerBoost links your Merchant Center to our Google Ads account, where we run and fund your campaigns. Product optimization stays off unless you separately enable it.')));
      if (data.googleStatusUnknown) card.append(node('p', t('Google connection status is temporarily unavailable. Refresh before signing in again.'), 'rb-notice'));
      card.append(button(t('Sign in with Google'), function () { options.google().catch(notify); }));
      card.append(node('p', t('Google opens in a separate tab. Return here after authorization; your setup is preserved.'), 'rb-muted'));
    }
    if (current === 'merchantCenter') {
      card.append(node('h3', t('Choose your Merchant Center')), node('p', t('Select the account containing the products you want RetailerBoost to advertise. You can change it until we start building the Google Ads account. After that, contact support.')));
      if (data.merchantCenterId) card.append(node('p', t('Selected Merchant Center: {0}', data.merchantCenterId), 'rb-muted'));
      card.append(node('p', t('Keep your existing product-feed connection. RetailerBoost does not replace or synchronize your product feed.'), 'rb-muted'));
      card.append(button(t('Reconnect Google'), function () { options.google().catch(notify); }));
      var accounts = node('div'); card.append(accounts);
      card.append(button(t('Load Merchant Center accounts'), async function () {
        if (busy) return; busy = true;
        try { var result = await options.action({ action: 'merchant-centers' }); accounts.replaceChildren();
          var select = field(accounts, t('Merchant Center account'), 'select'); var placeholder = node('option', t('Choose an account')); placeholder.value = ''; select.append(placeholder);
          (result.accounts || []).forEach(function (account) { var option = node('option', (account.name || account.id) + ' (' + account.id + ')'); option.value = account.id; option.disabled = account.status === 'configured' || !Array.isArray(account.scopes) || account.scopes.indexOf('ADMIN') < 0; select.append(option); });
          if (!(result.accounts || []).length) accounts.append(node('p', t('No eligible Merchant Center accounts were found. Check Google account access and your existing product feed.'), 'rb-notice'));
          var use = button(t('Use this account'), function () { if (select.value) void act('merchant-center', { merchantId: select.value }); }); use.disabled = true; select.onchange = function () { use.disabled = !select.value; }; accounts.append(use);
        } catch (e) { notify(e); } finally { busy = false; }
      }));
    }
    if (current === 'country') {
      card.append(node('h3', t('Choose your target country')), node('p', t('Choose the one market where RetailerBoost should start advertising. Your Merchant Center feed and delivery settings must support that country.')));
      var country = field(card, t('Target country'), 'select', ''); var empty = node('option', t('Choose a country')); empty.value = ''; country.append(empty);
      (data.countries || model.countries).forEach(function (item) { var option = node('option', t.region(item.code, item.name)); option.value = item.code; country.append(option); }); country.value = data.targetCountry || '';
      card.append(button(t('Save country'), function () { if (country.value) void act('country', { targetCountry: country.value }); }));
    }
    if (current === 'campaign') {
      card.append(node('h3', t('Choose your campaign')), node('p', t('New to Shopping ads? Choose Full Catalog. Already advertising? Choose selected products to run alongside your existing campaigns.')));
      var campaign = field(card, t('Campaign type'), 'select'); [['full_catalog',t('Full Catalog')],['targeted',t('Selected products')]].forEach(function (item) { var option = node('option', item[1]); option.value = item[0]; campaign.append(option); }); campaign.value = data.campaignType || 'full_catalog';
      var instructions = field(card, t('Products or brands to include or exclude'), 'textarea', data.campaignInstructions || ''); instructions.maxLength = 5000;
      var negatives = field(card, t('Search terms to exclude (one per line)'), 'textarea', (data.negativeKeywords || []).join('\n')); negatives.maxLength = 10000;
      card.append(button(t('Save campaign choices'), function () { void act('campaign', { campaignType: campaign.value, campaignInstructions: instructions.value, negativeKeywords: negatives.value.split(/[,\n]/) }, function () { state.feedOffer = 'pending'; }); }));
    }
    if (data.checks[current] || current === 'billing' && data.checks.commission && data.checks.payments) {
      var next = model.steps.slice(index + 1).find(function (s) { return s.reachable; }); if (next) card.append(button(t('Continue'), function () { redraw(next.key); }));
    }
    card.append(external(t('Eligibility and support'), 'https://www.retailerboost.com/contact'));
  }
  win.RetailerBoostNativeOnboarding = { copy: nativeCopy, render: render, renderFeedInterest: renderFeedInterest };
})(window, document);
