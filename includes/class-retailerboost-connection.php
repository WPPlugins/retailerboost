<?php
defined('ABSPATH') || exit;

final class RetailerBoost_Connection {
    const API = 'https://dashboard.retailerboost.com/api/woocommerce/';
    public static function init(): void {
        foreach (array('connect', 'check', 'disconnect') as $action) {
            add_action('admin_post_retailerboost_' . $action, array(__CLASS__, $action));
        }
        add_action('wp_ajax_retailerboost_poll', array(__CLASS__, 'poll'));
        add_action('rest_api_init', static function (): void {
            register_rest_route('retailerboost/v1', '/connection-proof', array(
                'methods' => 'GET', 'callback' => array(__CLASS__, 'proof'), 'permission_callback' => '__return_true',
            ));
        });
    }
    public static function proof() {
        $options = RetailerBoost_Tracking::options();
        if (empty($options['pending_secret']) || empty($options['pending_until']) || time() >= (int) $options['pending_until']) {
            return new WP_Error('expired', __('No pending connection.', 'retailerboost'), array('status' => 404));
        }
        $response = new WP_REST_Response(array('challenge' => hash('sha256', $options['pending_secret']), 'currency' => get_woocommerce_currency()));
        $response->header('Cache-Control', 'no-store, private');
        return $response;
    }
    private static function guard(string $action): void {
        if (!current_user_can('manage_options')) wp_die(esc_html__('You do not have permission to manage this connection.', 'retailerboost'));
        check_admin_referer('retailerboost_' . $action);
    }
    private static function back(string $error = ''): void {
        if ($error !== '') set_transient('retailerboost_admin_error', $error, 120);
        else delete_transient('retailerboost_admin_error');
        wp_safe_redirect(admin_url('admin.php?page=retailerboost'));
        exit;
    }
    public static function connect(): void {
        self::guard('connect');
        if (!class_exists('WooCommerce') || !is_ssl() || wp_parse_url(home_url(), PHP_URL_SCHEME) !== 'https') {
            self::back(__('WooCommerce and a public HTTPS store are required.', 'retailerboost'));
        }
        $options = RetailerBoost_Tracking::options();
        $options['pending_secret'] = bin2hex(random_bytes(32));
        $options['pending_until'] = time() + 1800;
        $options['pending_site_url'] = home_url('/');
        RetailerBoost_Tracking::save($options);
        $response = wp_remote_post(self::API . 'installations', array(
            'timeout' => 55, 'redirection' => 0,
            'headers' => array('Content-Type' => 'application/json'),
            'body' => wp_json_encode(array('siteUrl' => home_url('/'), 'secret' => $options['pending_secret'], 'pluginVersion' => RetailerBoost_Tracking::VERSION)),
        ));
        if (is_wp_error($response) || wp_remote_retrieve_response_code($response) !== 200) self::back(__('Unable to start the connection. Check public HTTPS and WordPress REST API access, then try again.', 'retailerboost'));
        $body = json_decode(wp_remote_retrieve_body($response), true);
        if (!is_array($body) || empty($body['id']) || !preg_match('/^[a-f0-9-]{36}$/D', $body['id'])) self::back(__('Invalid connection response. Please try again.', 'retailerboost'));
        $options['installation_id'] = $body['id'];
        RetailerBoost_Tracking::save($options);
        // The destination is fixed, never a remotely supplied redirect URL.
        wp_redirect('https://dashboard.retailerboost.com/connect/woocommerce?installation=' . rawurlencode($body['id'])); // phpcs:ignore WordPress.Security.SafeRedirect.wp_redirect_wp_redirect -- Fixed RetailerBoost origin.
        exit;
    }
    public static function request(string $method, string $path, ?array $body = null, bool $pending = false) {
        $options = RetailerBoost_Tracking::options();
        $secret = $pending ? ($options['pending_secret'] ?? '') : ($options['secret'] ?? '');
        $installation = $pending ? ($options['installation_id'] ?? '') : ($options['connected_installation'] ?? '');
        $expected_site = $pending ? ($options['pending_site_url'] ?? '') : ($options['connected_site_url'] ?? '');
        if ($expected_site !== home_url('/')) return new WP_Error('site_changed', __('Store address changed. Connect this store again.', 'retailerboost'));
        if (!$secret || !$installation) return new WP_Error('not_connected', __('Store is not connected.', 'retailerboost'));
        $args = array('method' => $method, 'timeout' => 55, 'redirection' => 0, 'headers' => array(
            'Authorization' => 'Bearer ' . $secret, 'X-RetailerBoost-Installation' => $installation, 'X-RetailerBoost-Site' => home_url('/'), 'Content-Type' => 'application/json',
        ));
        if ($body !== null) $args['body'] = wp_json_encode($body);
        return wp_remote_request(self::API . $path, $args);
    }
    public static function sync(): bool {
        $options = RetailerBoost_Tracking::options();
        $pending = !empty($options['pending_secret']);
        $response = self::request('GET', 'connection', null, $pending);
        if (is_wp_error($response)) return false;
        if (wp_remote_retrieve_response_code($response) === 401 && !$pending) { $options['connection_disabled'] = true; $options['enabled'] = false; RetailerBoost_Tracking::save($options); }
        if (wp_remote_retrieve_response_code($response) !== 200) return false;
        $body = json_decode(wp_remote_retrieve_body($response), true);
        if (!is_array($body) || ($body['status'] ?? '') !== 'connected' || empty($body['sourceId']) || !preg_match('/^[a-zA-Z0-9_-]{10,80}$/D', $body['sourceId'])) return false;
        $expected_url = 'https://dashboard.retailerboost.com/' . $body['sourceId'] . '/setup';
        if (($body['setupUrl'] ?? '') !== $expected_url) return false;
        if ($pending) {
            $options['secret'] = $options['pending_secret'];
            $options['connected_installation'] = $options['installation_id'];
            $options['connected_site_url'] = $options['pending_site_url'];
            unset($options['pending_secret'], $options['pending_until'], $options['connection_disabled']);
        }
        $options['source_id'] = $body['sourceId'];
        $options['setup_url'] = $expected_url;
        $options['checks'] = is_array($body['checks'] ?? null) ? array_map('boolval', $body['checks']) : array();
        $options['enabled'] = $pending ? true : !empty($options['enabled']);
        RetailerBoost_Tracking::save($options);
        if ($pending) RetailerBoost_Orders::resume();
        else RetailerBoost_Orders::ensure_recovery();
        return true;
    }
    public static function poll(): void {
        if (!current_user_can('manage_options')) wp_send_json_error(array('message' => 'Forbidden'), 403);
        check_ajax_referer('retailerboost_poll', 'nonce');
        $options = RetailerBoost_Tracking::options();
        if (empty($options['pending_secret'])) wp_send_json_success(array('connected' => RetailerBoost_Tracking::connected()));
        wp_send_json_success(array('connected' => self::sync()));
    }
    public static function check(): void {
        self::guard('check');
        if (!self::sync()) self::back(__('Approve the connection in RetailerBoost, then try again. If it expired, click Connect again.', 'retailerboost'));
        self::back();
    }
    public static function disconnect(): void {
        self::guard('disconnect');
        $options = RetailerBoost_Tracking::options();
        $options['enabled'] = false;
        $options['connection_disabled'] = true;
        RetailerBoost_Tracking::save($options);
        wp_clear_scheduled_hook(RetailerBoost_Orders::RECOVERY_HOOK);
        $response = self::request('DELETE', 'connection');
        if (is_wp_error($response) || !in_array(wp_remote_retrieve_response_code($response), array(200, 401), true)) {
            self::back(__('Tracking is disabled locally. The remote disconnect failed; try Disconnect again to revoke the connection.', 'retailerboost'));
        }
        RetailerBoost_Tracking::save(array('enabled' => false, 'consent_mode' => 'api'));
        self::back();
    }
    public static function deactivate(): void {
        $options = RetailerBoost_Tracking::options();
        $options['enabled'] = false;
        $options['connection_disabled'] = true;
        RetailerBoost_Tracking::save($options);
        if (!empty($options['secret'])) self::request('DELETE', 'connection');
        if (function_exists('as_unschedule_all_actions')) as_unschedule_all_actions('retailerboost_send_order');
        wp_unschedule_hook('retailerboost_send_order');
        wp_clear_scheduled_hook(RetailerBoost_Orders::RECOVERY_HOOK);
    }
}
