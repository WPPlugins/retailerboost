=== RetailerBoost ===
Contributors: retailerboost
Tags: woocommerce, google shopping, conversion tracking, analytics
Requires at least: 6.4
Tested up to: 7.1
Requires PHP: 7.4
Stable tag: 1.6.1
License: GPL-2.0-or-later
License URI: https://www.gnu.org/licenses/gpl-2.0.html

Connect WooCommerce to RetailerBoost. We fund and manage Google Shopping ads. Track performance, orders and commission billing in WordPress.

== Description ==

RetailerBoost creates and manages Google Shopping ads for online stores. We pay the ad spend. Merchants pay an agreed commission on orders attributed to our ads. There is no retainer, monthly fee or setup fee.

https://www.youtube.com/watch?v=DGOMYpgqJps

This is the official plugin from RetailerBoost, a 30m.com company. The service operator is identified at https://www.retailerboost.com/terms and https://www.retailerboost.com/privacy.

This free plugin connects your WooCommerce store to the RetailerBoost service. A RetailerBoost account, store eligibility checks and completed campaign setup are required. Connecting the plugin does not immediately launch advertising.

= Connect from WordPress or your existing RetailerBoost account =

Click Connect RetailerBoost, then sign in or create an account and verify your email. The connection verifies control of your WordPress site. Your existing store is reused when it belongs to the signed-in account; otherwise RetailerBoost creates a new store. The tracking ID is configured automatically. You do not paste code, API keys or a Source ID.

The plugin becomes active after the verified connection. Storefront tracking waits for your consent configuration. Review the separate Google connection, commission, card setup and tracking verification checks before campaigns can begin.

= Your RetailerBoost dashboard inside WordPress =

View attributed orders and revenue, commission, ad impressions and clicks, daily performance, campaign insights, product information, available country information, Stripe invoices and setup status. These views use the same RetailerBoost merchant services as our dashboard. Complete guided setup, choose your Merchant Center account, country and campaign, confirm your commission, manage available product and country permissions, and add your Stripe card inside the WordPress flow. Google authorization and Stripe card entry use their own secure pages. Account-level settings remain in the RetailerBoost dashboard.

= Save your card without an invoice =

Direct merchants add their payment card through a Stripe-hosted setup page. Card details go to Stripe, not your WordPress site or this plugin. No invoice or immediate charge is needed to save a card. RetailerBoost verifies payment setup on the server before direct campaigns can go live. Commission billing uses Stripe; this plugin does not use Shopify usage billing.

= Tracking and paid orders =

The plugin adds its bundled tracking code to WooCommerce storefront pages. It reports consented page, product, collection, cart and checkout activity. Only advertising attribution parameters are included in page URLs; other query values, such as order keys and email addresses, are excluded.

Classic and Blocks checkout attach a consented visitor identifier to the WooCommerce order. Paid-order delivery uses WooCommerce payment/status hooks and a retryable queue. The thank-you page is also wired as a recovery path after a paid order is verified against its order key. Customers do not need to return from their payment provider for a captured checkout's later payment to be reported.

Partial refunds, cancellations and order status changes are sent as revisions of the original order. No second browser conversion is sent for a securely connected store. RetailerBoost uses the latest authenticated order state for its dashboard revenue and commission calculations. The plugin does not automatically correct historical Stripe invoices or conversions already uploaded to Google. Contact RetailerBoost support if an earlier invoice or Google conversion needs a refund adjustment.

= Compatibility =

Requires WooCommerce 8.3 or later, WordPress 6.4 or later and PHP 7.4 or later. Automated tests cover classic and Blocks checkout, legacy order storage and High-Performance Order Storage (HPOS), payment completion, delivery retries, partial refunds, cancellation and consent handling.

The published test matrix covers WooCommerce 8.3.1, 9.9.5, 10.4.3 and 11.3.0; WordPress 6.4, 6.8, 6.9 and 7.1; and PHP 7.4, 8.2, 8.3, 8.4 and 8.5. This is a tested range, not a claim that every historical version, third-party extension, payment gateway or custom checkout has been tested. Custom/headless checkouts must implement the relevant WooCommerce checkout hooks and consented visitor capture.

A usable Google Merchant Center product feed is required. This plugin does not replace or synchronize your product feed. Keep your existing product-feed connection. If you need one, Google for WooCommerce is an option; check its own current WordPress and WooCommerce requirements.

= Consent =

The default sends no storefront tracking requests until the WordPress Consent API grants both marketing and statistics consent. Connect your consent manager to that API. Without a compatible API, the default remains blocked. An administrator can explicitly choose the no-prior-consent mode only after reviewing the requirements that apply to the store. When a consent API is present, its decisions are respected in either mode.

An installed but unconfigured Consent API does not authorize tracking in the default mode. Explicit service-level denial for retailerboost overrides category grants. A cookie consent plugin must configure the Consent API; installing the API alone is insufficient.

Revoking consent removes the plugin's visitor/consent cookies and prevents subsequent tracking requests. Orders with no consented visitor captured during checkout are not reported as attributed conversions. Tracking identifiers and consent state use secure, first-party cookies for up to 30 days. No tracking requests are made before the store is connected and tracking is active, except the compatibility path for an existing manual-ID pilot installation described below.

== Installation ==

1. Install and activate WooCommerce and this plugin.
2. Open WooCommerce > RetailerBoost and click Connect RetailerBoost.
3. Sign in or create a RetailerBoost account, verify your email and approve the store connection.
4. Return to the WordPress tab. It detects the approved connection automatically. Check connection is available if automatic detection times out.
5. Remove older RetailerBoost snippets, review consent settings and clear page/CDN caches.
6. Complete Google connection, commission confirmation, card setup and the separate received-event/order checks.
7. After campaign choices are saved, an optional product feed check offers two choices: Yes or Skip for now. Skip for now keeps the offer available in Opportunities. Yes requests a preview; applying any changes to Google requires a separate approval.

== External services ==

RetailerBoost is the account, campaign management, reporting and commission service used by this plugin. It requires registration and commercial acceptance. The WordPress plugin is free; the service charges an agreed commission on attributed sales.

* https://dashboard.retailerboost.com/api/woocommerce/ - store ownership verification, account connection, setup status, dashboard data, payment-setup link creation and authenticated order updates. Connection requests are made after an administrator clicks Connect. Background order requests occur for connected, enabled stores after consented checkout activity and paid-order/status changes. Reconnect and a bounded WP-Cron recovery scan restore missing jobs and detect missed updates for previously captured orders. Background recovery requires working WordPress cron; it never creates a visitor ID or consent for an old order.
* https://s1.rbrun.com/api/visit and /api/heartbeat - consented storefront activity. The service receives a random visitor identifier, tracking Source ID, page path, approved advertising attribution parameters and event name. Requests include ordinary network metadata such as IP address and browser user agent.
* Paid-order requests to RetailerBoost include order ID/number, amount in cents, currency, paid time, status, refund total and the consented visitor identifier. They exclude customer names, email addresses, billing/shipping addresses, order keys and payment-card data. Avoid personal information in custom order numbers or page paths.
* Stripe hosts card setup and invoice payment pages opened from the service. No Stripe JavaScript or payment-card fields are loaded into the WordPress admin by this plugin.

RetailerBoost terms: https://www.retailerboost.com/terms
RetailerBoost privacy: https://www.retailerboost.com/privacy
Stripe privacy: https://stripe.com/privacy

The public WordPress REST connection-proof endpoint exposes only a short-lived hash of an administrator-initiated connection challenge. It exposes no store credential, customer data or payment data. The secret credential stays server-side, is scoped to the store and is revoked on disconnect.

== Frequently Asked Questions ==

= Do I need an existing RetailerBoost account? =
No. Create and verify an account after clicking Connect in WordPress. An existing account can connect the same store without creating a second history.

= What happens to version 0.1.0? =
This is an upgrade of the same plugin, not a second installation. The previous manual Source ID is retained. Connect the store to upgrade it securely and keep the existing RetailerBoost store history. Until connected, an enabled manual-ID installation retains its thank-you-page conversion path, subject to the consent settings. The server queue replaces that path after connection. Do not run older theme/Code Snippets copies alongside the plugin.

= Will saving a card start advertising or charge me? =
No immediate charge is made by the card-setup flow. Campaigns require the full setup and eligibility checks. Your agreed commission applies to attributed sales.

= What happens when I disconnect or deactivate? =
Tracking is disabled locally. The plugin requests remote credential revocation and a campaign hold. A failed remote disconnect is shown for retry. Existing missing-tracking safeguards remain in effect; reconnecting does not automatically resume held campaigns. Clear page/CDN caches after disconnecting or deactivating.

= Can I remove my data? =
Disconnect first, then delete the plugin. Account, reporting and billing data held by RetailerBoost follows the service privacy and retention policy. Contact support@retailerboost.com for account/data requests.

== Screenshots ==

1. Guided setup inside WordPress, with Google Merchant Center, country, commission and Stripe checks. Example store.
2. Stripe payment setup and commission billing in WordPress. Card entry opens securely at Stripe. Example store.
3. Performance, attributed sales, orders and commission inside WordPress. Illustrative example data, not actual merchant results.

== Source code ==

The complete, editable source is included in this plugin. dashboard.js, admin.js and tracking.js are the original JavaScript source files, loaded directly without minification, compilation or third-party JavaScript libraries. admin.css is the original stylesheet. PHP source is in retailerboost.php and includes/. See README.md in the plugin directory for the file map and packaging instructions. No build tool is required to edit or run the plugin.

Country flags in assets/flags/ are unmodified square artwork from flag-icons 7.5.0 (https://github.com/lipis/flag-icons), used under the MIT License included beside them.

== Changelog ==

= 1.6.1 =

* Open attributed and assisted orders directly from the Overview counts, using the same dates.
* Expand an assisted order to view its journey and see why it carries no charge.

= 1.6.0 =

* View assisted orders in Overview and Orders. You pay no commission on orders placed more than 24 hours after the most recent RetailerBoost ad click.

= 1.5.0 =

* Add Settings to the Products tab: how product details are added, and which details are added or asked for, including GTIN and MPN.
* Switching a detail back on while product optimization is on is agreed to in place, without turning it off.
* Every settings change shows what will happen before it is saved.

= 1.4.0 =

* Add a Results tab once product details RetailerBoost added are live on Google: what was added, Google's status for those products, and their impressions, clicks and orders before and since.
* Show the product report on Opportunities for stores that have not turned on product optimization, and say how many products the suggestions cover when they are a sample.
* Remove the question about checking the product feed: the check now runs once setup is complete.

= 1.3.7 =

* Use the WordPress profile language for funding reports, including metric explanations and readiness checks.

= 1.3.6 =

* Use the WordPress profile language in campaign insights and available help.

= 1.3.5 =

* Use the WordPress profile language for commission billing, payment card status, invoices, and referrals.

= 1.3.4 =

* Use the WordPress profile language for navigation, performance reports, and attributed orders in 15 additional languages.
* Format chart dates, order totals, and order filters for the selected language.

= 1.3.3 =

* Use the WordPress profile language in the setup wizard and product feed check.
* Clarify campaign outcomes and confirm when commission applies.

= 1.3.2 =

* Added Ukrainian copy for the WordPress connection and tracking settings. The plugin follows the language set in the administrator's WordPress profile.

= 1.3.1 =
* Simpler onboarding layout for the optional product feed question.

= 1.3.0 =
* Countries shows each country you advertise in as a round flag, with one link to results by country.
* Ready countries appear with their flags while a country slot is free.
* Each country that is not ready shows product approvals, delivery, currency and language as separate checks.
* Turning on a country asks in a dialog with that country's artwork and a confirmation checkbox.
* Turning off and retrying a country stop are in Manage countries.

= 1.2.3 =
* Simplify the optional product feed check to Yes or Skip for now.

= 1.2.2 =
* Request an optional Google Shopping product feed check during setup or from Opportunities.

= 1.2.1 =
* Recover missing paid-order jobs and status/refund updates after a verified reconnect or cron scan.
* Preserve the checkout's saved visitor, consent and source during recovery.
* Fall back to WP-Cron if Action Scheduler cannot save a job, preserving retry delays.
* Avoid resending unchanged acknowledged snapshots and clear all delivery jobs on deactivation.

= 1.2.0 =
* Four-part introduction covering the service, campaign outcomes, funding and eligibility.
* Six named setup steps with completed/current states and navigation back to completed steps.
* Approved RetailerBoost ghost artwork and a light wordmark on dark backgrounds.
* Commission confirmation and Stripe card setup before Google, account, country and campaign choices.
* Keep tracking/consent verification separate from merchant setup choices.

= 1.1.0 =
* Guided onboarding in WordPress with Google sign-in, Merchant Center selection, target country, campaign preferences and commission confirmation.
* Stripe card setup returns to the WordPress flow without requiring a dashboard sign-in.
* Native product and country consent with shared eligibility, version and audit checks.
* Sales chart, date presets, order search, scoped attribution journeys and CSV export.
* Product reports, downloads and history, Merchant Center returns tools, funding and referrals.
* Recover interrupted setup checks without silently repeating Google operations.
* Respect configured consent and service-specific tracking denial.
* Keyboard navigation and contextual help.
* Preserve store scope, administrator-only changes, nonce checks and existing tracking behavior.

= 1.0.1 =
* Use WordPress script registration and inline-script APIs for storefront events and the legacy order confirmation path.
* Include formatted JavaScript source and source-code documentation in the plugin package.

= 1.0.0 =
* Secure store/account connection with automatic tracking ID setup.
* WordPress dashboard for performance, orders, insights, product information, billing and setup.
* Stripe-hosted card setup without an invoice or immediate charge.
* Bundled consent-aware storefront tracking with URL query minimization.
* Paid-order queue for classic/Blocks checkout, HPOS and delayed payments, plus refund/status revisions.
* Upgrade path from the manual-ID tracking pilot.

= 0.1.0 =
* Initial assisted-pilot tracking connector.
