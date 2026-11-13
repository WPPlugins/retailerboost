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
