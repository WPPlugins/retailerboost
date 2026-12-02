<?php
/**
 * Plugin Name: RetailerBoost
 * Plugin URI: https://www.retailerboost.com/platforms/woocommerce
 * Description: Connect your WooCommerce store to RetailerBoost. We fund and manage Google Shopping ads; you pay commission on attributed sales.
 * Version: 1.6.1
 * Author: RetailerBoost
 * Author URI: https://www.retailerboost.com
 * License: GPL-2.0-or-later
 * Requires at least: 6.4
 * Requires PHP: 7.4
 * Requires Plugins: woocommerce
 * WC requires at least: 8.3
 * WC tested up to: 11.3
 * Text Domain: retailerboost
 * Domain Path: /languages
 */
defined('ABSPATH') || exit;
require_once __DIR__ . '/includes/class-retailerboost-connection.php';
require_once __DIR__ . '/includes/class-retailerboost-orders.php';
require_once __DIR__ . '/includes/class-retailerboost-portal.php';

final class RetailerBoost_Tracking {
    const VERSION = '1.6.1';
    const OPTION = 'retailerboost_tracking';
    private static $internal_save = false;
    public static function save(array $settings): void {
        self::$internal_save = true;
        update_option(self::OPTION, $settings, false);
        self::$internal_save = false;
    }

    public static function init(): void {
        add_action('init', static function (): void {
            load_plugin_textdomain('retailerboost', false, dirname(plugin_basename(__FILE__)) . '/languages');
        });
        add_action('before_woocommerce_init', static function (): void {
            if (class_exists('Automattic\\WooCommerce\\Utilities\\FeaturesUtil')) {
                \Automattic\WooCommerce\Utilities\FeaturesUtil::declare_compatibility('custom_order_tables', __FILE__, true);
            }
        });
        add_action('admin_menu', array(__CLASS__, 'menu'));
        add_action('admin_init', array(__CLASS__, 'settings'));
        add_action('wp_enqueue_scripts', array(__CLASS__, 'enqueue'));
        add_action('admin_enqueue_scripts', static function ($hook): void {
            if ($hook !== 'woocommerce_page_retailerboost') return;
            wp_enqueue_script('retailerboost-admin', plugins_url('admin.js', __FILE__), array(), self::VERSION, true);
            wp_localize_script('retailerboost-admin', 'retailerBoostAdmin', array('url' => admin_url('admin-ajax.php'), 'nonce' => wp_create_nonce('retailerboost_poll'), 'portalNonce' => wp_create_nonce('retailerboost_portal'), 'canManagePayments' => current_user_can('manage_options'), 'consentApiAvailable' => function_exists('wp_has_consent'), 'consentMode' => self::options()['consent_mode'] ?? 'api', 'nativeLocalization' => self::onboarding_localization(), 'initialView' => self::setup_complete() ? 'overview' : 'setup', 'onboardingAssetBase' => plugins_url('assets/onboarding/', __FILE__), 'flagAssetBase' => plugins_url('assets/flags/', __FILE__), 'countryAssetBase' => plugins_url('assets/countries/', __FILE__), 'logoUrl' => plugins_url('assets/retailerboost-logo.png', __FILE__)));
            wp_enqueue_script('retailerboost-onboarding', plugins_url('onboarding.js', __FILE__), array('retailerboost-admin'), self::VERSION, true);
            wp_enqueue_style('retailerboost-onboarding', plugins_url('onboarding.css', __FILE__), array(), self::VERSION);
            wp_enqueue_script('retailerboost-dashboard', plugins_url('dashboard.js', __FILE__), array('retailerboost-admin', 'retailerboost-onboarding'), self::VERSION, true);
            wp_enqueue_style('retailerboost-dashboard', plugins_url('admin.css', __FILE__), array(), self::VERSION);
        });
        RetailerBoost_Connection::init();
        RetailerBoost_Orders::init();
        RetailerBoost_Portal::init();
    }
    public static function options(): array {
        $options = get_option(self::OPTION, array());
        return is_array($options) ? $options : array();
    }
    public static function menu(): void {
        add_submenu_page('woocommerce', 'RetailerBoost', 'RetailerBoost', 'manage_woocommerce', 'retailerboost', array(__CLASS__, 'page'));
    }
    public static function settings(): void {
        register_setting(self::OPTION, self::OPTION, array('type' => 'array', 'sanitize_callback' => array(__CLASS__, 'sanitize'), 'show_in_rest' => false));
    }
    public static function sanitize($input): array {
        if (self::$internal_save) return is_array($input) ? $input : array();
        $old = self::options();
        $input = is_array($input) ? $input : array();
        // Credentials and Source ID are only written by the verified server connection.
        $old['enabled'] = !empty($old['source_id']) && isset($input['enabled']) && $input['enabled'] === '1';
        $old['consent_mode'] = isset($input['consent_mode']) && $input['consent_mode'] === 'not_required' ? 'not_required' : 'api';
        return $old;
    }
    public static function connected(): bool {
        $settings = self::options();
        return empty($settings['connection_disabled']) && !empty($settings['source_id']) && !empty($settings['secret']) && !empty($settings['connected_installation']) && ($settings['connected_site_url'] ?? '') === home_url('/');
    }
    private static function onboarding_localization(): ?array {
        $locale = strtolower(str_replace('_', '-', get_user_locale()));
        if (!preg_match('/^[a-z]{2,3}(?:-[a-z]{2})?$/D', $locale)) return null;
        foreach (array_unique(array($locale, explode('-', $locale)[0])) as $candidate) {
            $file = __DIR__ . '/languages/native-onboarding-' . $candidate . '.json';
            if (!is_readable($file)) continue;
            $catalog = json_decode((string) file_get_contents($file), true);
            if (is_array($catalog) && isset($catalog['locale'], $catalog['messages'])) return $catalog;
        }
        return null;
    }
    private static function setup_complete(): bool {
        $checks = self::options()['checks'] ?? array();
        foreach (array('expectations', 'google', 'merchantCenter', 'country', 'campaign', 'commission', 'payments', 'tracking', 'orders') as $key) {
            if (empty($checks[$key])) return false;
        }
        return true;
    }
    public static function source(): string {
        $settings = self::options();
        if (!empty($settings['secret']) && !self::connected()) return '';
        return !empty($settings['enabled']) && !empty($settings['source_id']) && preg_match('/^[a-zA-Z0-9_-]{10,80}$/D', $settings['source_id']) ? $settings['source_id'] : '';
    }
    public static function active(): bool {
        return !is_admin() && class_exists('WooCommerce') && self::source() !== '' && (bool) apply_filters('retailerboost_tracking_allowed', true);
    }
    public static function page(): void {
        if (!current_user_can('manage_woocommerce')) return;
        $settings = self::options();
        $connected = self::connected();
        $legacy = !$connected && empty($settings['secret']) && !empty($settings['source_id']);
        $error = get_transient('retailerboost_admin_error');
        ?>
        <div class="wrap">
            <h1>RetailerBoost</h1>
            <p><?php esc_html_e('We fund and manage Google Shopping ads for your products. No retainer, monthly fee or setup fee. You pay an agreed commission on orders tracked to our ads.', 'retailerboost'); ?></p>
            <?php if ($error) : ?><div class="notice notice-error"><p><?php echo esc_html($error); ?></p></div><?php endif; ?>
            <?php if ($connected) : ?><div id="retailerboost-dashboard"></div><?php endif; ?>
            <?php if (!current_user_can('manage_options')) { echo '</div>'; return; } ?>
            <?php settings_errors(self::OPTION); ?>
            <?php if ($legacy) : ?><div class="notice notice-warning"><p><?php esc_html_e('Your existing tracking ID has been retained. Connect this store to upgrade the tracking pilot to the full plugin. Approve the account that already owns your store to keep its history. Until connected, the plugin keeps the previous thank-you-page conversion method and does not start a second order queue.', 'retailerboost'); ?></p></div><?php endif; ?>
            <?php if (!$connected) : ?>
                <h2><?php esc_html_e('Connect your store', 'retailerboost'); ?></h2>
                <p><?php esc_html_e('Connect this WordPress store, then sign in or create your RetailerBoost account. You will approve the connection in RetailerBoost. No code or tracking ID is required.', 'retailerboost'); ?></p>
                <?php self::action_form('retailerboost_connect', __('Connect RetailerBoost', 'retailerboost')); ?>
                <?php if (!empty($settings['secret'])) self::action_form('retailerboost_disconnect', __('Retry disconnect', 'retailerboost')); ?>
                <?php if (!empty($settings['installation_id'])) self::action_form('retailerboost_check', __('Check connection', 'retailerboost')); ?>
            <?php else : ?>
                <details id="retailerboost-connection-settings">
                <summary><?php esc_html_e('Tracking, consent and connection settings', 'retailerboost'); ?></summary>
                <?php if (current_user_can('manage_options')) : ?>
                <form action="options.php" method="post">
                    <?php settings_fields(self::OPTION); ?>
                    <h2><?php esc_html_e('Tracking and consent', 'retailerboost'); ?></h2>
                    <p><?php esc_html_e('Remove any older RetailerBoost snippets before enabling this plugin. Clear your page and CDN caches after changing these settings.', 'retailerboost'); ?></p>
                    <p><label><input type="checkbox" name="retailerboost_tracking[enabled]" value="1" <?php checked(!empty($settings['enabled'])); ?> /> <?php esc_html_e('Enable storefront attribution and paid-order tracking', 'retailerboost'); ?></label></p>
                    <p><label for="retailerboost-consent"><?php esc_html_e('Consent configuration', 'retailerboost'); ?></label></p>
                    <select id="retailerboost-consent" name="retailerboost_tracking[consent_mode]">
                        <option value="api" <?php selected($settings['consent_mode'] ?? 'api', 'api'); ?>><?php esc_html_e('Wait for marketing and statistics consent through the WordPress Consent API', 'retailerboost'); ?></option>
                        <option value="not_required" <?php selected($settings['consent_mode'] ?? 'api', 'not_required'); ?>><?php esc_html_e('My store does not require prior consent for this tracking', 'retailerboost'); ?></option>
                    </select>
                    <p><?php esc_html_e('The default sends nothing until the WordPress Consent API grants both permissions. Connect your consent manager to that API. Select the second option only after checking the requirements that apply to your store.', 'retailerboost'); ?></p>
                    <?php submit_button(__('Save tracking settings', 'retailerboost')); ?>
                </form>
                <?php self::action_form('retailerboost_check', __('Refresh connection status', 'retailerboost')); ?>
                <?php else : ?>
                <p><?php esc_html_e('A WordPress administrator can change tracking, consent and connection settings.', 'retailerboost'); ?></p>
                <?php endif; ?>
                <h2><?php esc_html_e('Order delivery', 'retailerboost'); ?></h2>
                <p><?php echo esc_html(RetailerBoost_Orders::summary()); ?></p>
                <?php self::action_form('retailerboost_disconnect', __('Disconnect store and disable tracking', 'retailerboost')); ?>
                </details>
            <?php endif; ?>
            <p><?php esc_html_e('The plugin sends consented visitor identifiers, page paths and advertising attribution parameters. Paid-order updates include order ID, number, amount, currency, payment time and refund totals. Customer names, email addresses, billing addresses and payment details are not sent.', 'retailerboost'); ?></p>
            <p><a href="https://www.retailerboost.com/privacy"><?php esc_html_e('Privacy policy', 'retailerboost'); ?></a> | <a href="https://www.retailerboost.com/terms"><?php esc_html_e('Service terms', 'retailerboost'); ?></a> | <a href="mailto:support@retailerboost.com"><?php esc_html_e('Contact support', 'retailerboost'); ?></a></p>
        </div>
        <?php
    }
    private static function action_form(string $action, string $label): void {
        if (!current_user_can('manage_options')) return;
        ?><form action="<?php echo esc_url(admin_url('admin-post.php')); ?>" method="post" <?php if ($action === 'retailerboost_connect') echo 'target="_blank" rel="noopener noreferrer"'; ?> style="display:inline-block;margin:0 8px 12px 0">
            <input type="hidden" name="action" value="<?php echo esc_attr($action); ?>" />
            <?php wp_nonce_field($action); submit_button($label, 'secondary', 'submit', false); ?>
        </form><?php
    }
    public static function enqueue(): void {
        if (!self::active()) return;
        $settings = self::options();
        $dependencies = wp_script_is('wp-consent-api', 'registered') ? array('wp-consent-api') : array();
        wp_enqueue_script('retailerboost-tracking', plugins_url('tracking.js', __FILE__), $dependencies, self::VERSION, false);
        $config = array('sourceId' => self::source(), 'consentMode' => $settings['consent_mode'] ?? 'api', 'legacyMode' => !self::connected());
        wp_add_inline_script('retailerboost-tracking', 'window.retailerBoostConfig=' . wp_json_encode($config, JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT) . ';', 'before');
        self::events();
    }
    public static function queue(array $payload): void {
        if (!self::active()) return;
        // Footer placement also collects legacy orders rendered after the document head.
        if (!wp_script_is('retailerboost-events', 'registered')) {
            wp_register_script('retailerboost-events', false, array('retailerboost-tracking'), self::VERSION, true);
        }
        wp_enqueue_script('retailerboost-events');
        wp_add_inline_script('retailerboost-events', 'window.retailerBoostQueue=window.retailerBoostQueue||[];window.retailerBoostQueue.push(' . wp_json_encode($payload, JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT) . ');if(window.retailerBoostFlush){window.retailerBoostFlush();}', 'after');
    }
    public static function events(): void {
        if (!self::active()) return;
        $events = array('page_viewed');
        if (is_product()) $events[] = 'product_viewed';
        if (is_shop() || is_product_category() || is_product_tag()) $events[] = 'collection_viewed';
        if (is_cart()) $events[] = 'cart_viewed';
        if (is_checkout() && !is_order_received_page()) $events[] = 'checkout_started';
        self::queue(array('events' => $events));
    }
}
register_deactivation_hook(__FILE__, array('RetailerBoost_Connection', 'deactivate'));
RetailerBoost_Tracking::init();
