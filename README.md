# RetailerBoost plugin source

All executable source is included in this directory under GPL-2.0-or-later.
The JavaScript files are handwritten source, not generated or compiled output.
They are distributed unminified and loaded directly by WordPress.

- `retailerboost.php`: plugin registration, settings and storefront script loading.
- `includes/`: account pairing, WordPress reporting proxy and paid-order delivery.
- `tracking.js`: consent-aware storefront tracking and the legacy browser order path.
- `admin.js`: account-connection polling in WordPress.
- `dashboard.js`: native WordPress merchant reports and billing views.
- `admin.css`: original WordPress admin stylesheet.
- `assets/retailerboost-logo.png`: approved RetailerBoost wordmark artwork.
- `assets/flags/`: unmodified square (1x1) SVG flags from flag-icons 7.5.0, one per
  supported country, with its MIT `LICENSE` and `flags.json` (file hashes).
- `assets/countries/`: approved country Boo artwork for the Countries consent dialog.

No JavaScript libraries, transpilation, bundling or code generation are required.
Edit these files directly. Formatting does not change the executable source.

To package a release, place this entire directory in a ZIP with the top-level
folder named `retailerboost`. For example, from the parent directory:

```sh
zip -r retailerboost.zip retailerboost
```

The internal repository's `scripts/build-woocommerce-plugin.mjs` performs the
same file packaging with JSZip and fixed ZIP timestamps for reproducibility.
It does not transform any JavaScript, CSS or PHP source.


## Onboarding presentation (1.2.0 candidate)

`onboarding.js` and `onboarding.css` are the editable, dependency-free setup renderer. Approved artwork is bundled in `assets/onboarding/`. The dashboard API supplies the lesson text and six-step progress model from `lib/native-commerce/setup-view.ts`; the WordPress installation still proxies every mutation through its existing administrator and nonce checks. Commission acceptance and server-verified Stripe readiness share the Billing step. Google authorization and Merchant Center selection are separate steps.

Run `node scripts/build-woocommerce-plugin.mjs` from the dashboard repository to synchronize the renderer, approved ghost assets and canonical light wordmark before packaging. Source templates live in `integrations/native-commerce/`. Do not edit generated copies in the plugin directory. Older servers without the presentation payload retain the existing setup renderer.

## Countries (1.3.0 candidate)

`countries(data)` in `dashboard.js` renders the shared markets view from the existing
`countries` portal read. Changes use the existing `countries.on` and `countries.off`
actions through `retailerboost_action`, so `manage_options`, the nonce and the server's
copy-version check are unchanged. Text is set with text nodes only. Country codes are
validated before they become a local asset path. A missing flag shows the country code,
and missing Boo artwork is dropped without blocking consent.

The flag files are committed distribution copies; the build checks every file against
`flags.json` and the license hash. They must stay byte-identical to the hosted
`public/assets/flags/square/` set. `build-native-onboarding.mjs` vendors country Boo from
the pinned brand release and records each file in `assets/brand-assets.json`.

Local browser fixture with synthetic data: open
`integrations/woocommerce/tests/countries-fixture.html` (see its header for states).
Asset and helper contract: `node --test integrations/woocommerce/tests/countries.test.mjs`.
