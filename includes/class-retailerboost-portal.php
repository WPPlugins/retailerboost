<?php
defined('ABSPATH') || exit;
final class RetailerBoost_Portal {
    public static function init(): void {
        add_action('wp_ajax_retailerboost_payment_setup', array(__CLASS__, 'payment_setup'));
        add_action('wp_ajax_retailerboost_portal', array(__CLASS__, 'read'));
        add_action('wp_ajax_retailerboost_action', array(__CLASS__, 'action'));
        add_action('wp_ajax_retailerboost_onboarding', array(__CLASS__, 'onboarding'));
        add_action('wp_ajax_retailerboost_discovery_get', array(__CLASS__, 'discovery_get'));
        add_action('wp_ajax_retailerboost_discovery_save', array(__CLASS__, 'discovery_save'));
    }
    public static function discovery_get(): void {
        if (!current_user_can('manage_woocommerce')) wp_send_json_error(array('message' => __('You do not have permission to view this store.', 'retailerboost')), 403);
        check_ajax_referer('retailerboost_portal', 'nonce');
        $response = RetailerBoost_Connection::request('GET', 'discovery-source');
        if (is_wp_error($response)) wp_send_json_error(array('message' => __('Discovery status is unavailable.', 'retailerboost')), 503);
        $status = wp_remote_retrieve_response_code($response);
        $body = json_decode(wp_remote_retrieve_body($response), true);
        if ($status !== 200 || !is_array($body)) wp_send_json_error(array('message' => __('Discovery status is unavailable.', 'retailerboost')), $status ?: 503);
        wp_send_json_success(array('ok' => true, 'recorded' => !empty($body['recorded'])));
    }
    public static function discovery_save(): void {
        if (!current_user_can('manage_woocommerce')) wp_send_json_error(array('message' => __('You do not have permission to view this store.', 'retailerboost')), 403);
        check_ajax_referer('retailerboost_portal', 'nonce');
        // phpcs:ignore WordPress.Security.ValidatedSanitizedInput.InputNotSanitized -- Bounded JSON is decoded and strictly allowlisted below.
        $raw = isset($_POST['payload']) && is_string($_POST['payload']) ? wp_unslash($_POST['payload']) : '';
        if (strlen($raw) > 2048) wp_send_json_error(array('message' => __('Request is too large.', 'retailerboost')), 400);
        $decoded = json_decode($raw, true);
        if (!is_array($decoded) || ($decoded['version'] ?? null) !== 'store-discovery-v1') wp_send_json_error(array('message' => __('Invalid request.', 'retailerboost')), 400);
        $source = array_key_exists('source', $decoded) ? $decoded['source'] : false;
        $assistant = array_key_exists('assistant', $decoded) ? $decoded['assistant'] : false;
        if (($source !== null && !is_string($source)) || ($assistant !== null && !is_string($assistant))) wp_send_json_error(array('message' => __('Invalid request.', 'retailerboost')), 400);
        $payload = array('version' => 'store-discovery-v1', 'source' => $source, 'assistant' => $assistant);
        $response = RetailerBoost_Connection::request('POST', 'discovery-source', $payload);
        if (is_wp_error($response)) wp_send_json_error(array('message' => __('RetailerBoost could not be reached. Please try again.', 'retailerboost')), 503);
        $status = wp_remote_retrieve_response_code($response);
        $body = json_decode(wp_remote_retrieve_body($response), true);
        if ($status < 200 || $status >= 300 || !is_array($body)) {
            wp_send_json_error(array('message' => is_array($body) && isset($body['error']) && is_string($body['error']) ? $body['error'] : __('Unable to save response.', 'retailerboost')), $status ?: 503);
        }
        wp_send_json_success($body);
    }
    public static function payment_setup(): void {
        if (!current_user_can('manage_options')) wp_send_json_error(array('message' => __('Only a store administrator can change payment details.', 'retailerboost')), 403);
        check_ajax_referer('retailerboost_portal', 'nonce');
        $response = RetailerBoost_Connection::request('POST', 'payment-setup', array());
        if (is_wp_error($response) || wp_remote_retrieve_response_code($response) !== 200) wp_send_json_error(array('message' => __('Card setup could not be started. Please refresh and try again.', 'retailerboost')), 503);
        $body = json_decode(wp_remote_retrieve_body($response), true);
        $url = is_array($body) && isset($body['url']) ? $body['url'] : '';
        if (!is_string($url) || strpos($url, 'https://checkout.stripe.com/') !== 0) wp_send_json_error(array('message' => __('Invalid payment setup response.', 'retailerboost')), 503);
        wp_send_json_success(array('url' => $url));
    }
    public static function action(): void {
        self::proxy('actions');
    }
    public static function onboarding(): void {
        self::proxy('onboarding');
    }
    private static function proxy(string $endpoint): void {
        if (!current_user_can('manage_woocommerce')) wp_send_json_error(array('message' => __('You do not have permission to view this store.', 'retailerboost')), 403);
        check_ajax_referer('retailerboost_portal', 'nonce');
        // phpcs:ignore WordPress.Security.ValidatedSanitizedInput.InputNotSanitized -- Bounded JSON is decoded below; the scoped service validates each allowlisted action and its fields.
        $raw = isset($_POST['payload']) && is_string($_POST['payload']) ? wp_unslash($_POST['payload']) : '';
        if (strlen($raw) > 20000) wp_send_json_error(array('message' => __('Request is too large.', 'retailerboost')), 400);
        $payload = json_decode($raw, true);
        if (!is_array($payload) || !isset($payload['action']) || !is_string($payload['action'])) wp_send_json_error(array('message' => __('Invalid request.', 'retailerboost')), 400);
        $read_actions = array('products.items', 'products.changes', 'products.results', 'products.history', 'products.download');
        if (($endpoint !== 'actions' || !in_array($payload['action'], $read_actions, true)) && !current_user_can('manage_options')) wp_send_json_error(array('message' => __('Only a store administrator can change RetailerBoost settings.', 'retailerboost')), 403);
        $response = RetailerBoost_Connection::request('POST', $endpoint, $payload);
        if (is_wp_error($response)) wp_send_json_error(array('message' => __('RetailerBoost could not be reached. Please refresh.', 'retailerboost')), 503);
        $status = wp_remote_retrieve_response_code($response);
        if ($endpoint === 'actions' && $payload['action'] === 'products.download' && $status === 200) {
            $type = wp_remote_retrieve_header($response, 'content-type');
            $disposition = wp_remote_retrieve_header($response, 'content-disposition');
            $file = wp_remote_retrieve_body($response);
            if (!is_string($type) || !preg_match('/^(application\/(pdf|zip|octet-stream|json)|text\/(csv|tab-separated-values|plain))(;|$)/i', $type) || !is_string($disposition) || !preg_match('/^attachment; filename="([a-zA-Z0-9._-]+)"$/D', $disposition) || strlen($file) > 25000000) wp_send_json_error(array('message' => __('This download is unavailable. Open the report in RetailerBoost for help.', 'retailerboost')), 503);
            nocache_headers();
            header('Content-Type: ' . $type);
            header('Content-Disposition: ' . $disposition);
            header('X-Content-Type-Options: nosniff');
            // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- Verified non-HTML attachment, not document markup.
            echo $file;
            exit;
        }
        $body = json_decode(wp_remote_retrieve_body($response), true);
        if (!is_array($body)) wp_send_json_error(array('message' => __('Invalid response. Please refresh.', 'retailerboost')), 503);
        if ($status < 200 || $status >= 300) wp_send_json_error(array('message' => isset($body['error']) && is_string($body['error']) ? $body['error'] : __('Unable to complete this action.', 'retailerboost')), $status);
        wp_send_json_success($body);
    }
    public static function read(): void {
        if (!current_user_can('manage_woocommerce')) wp_send_json_error(array('message' => __('You do not have permission to view this store.', 'retailerboost')), 403);
        check_ajax_referer('retailerboost_portal', 'nonce');
        $view = isset($_POST['view']) && is_string($_POST['view']) ? sanitize_key(wp_unslash($_POST['view'])) : 'overview';
        if (!in_array($view, array('overview', 'orders', 'insights', 'opportunities', 'products', 'results', 'countries', 'billing', 'setup', 'merchant-center', 'referrals', 'journey', 'funding'), true)) wp_send_json_error(array('message' => __('Invalid view.', 'retailerboost')), 400);
        $query = array('view' => $view);
        if (in_array($view, array('orders', 'journey'), true) && isset($_POST['attribution']) && $_POST['attribution'] === 'assisted') {
            $query['attribution'] = 'assisted';
            if ($view === 'orders' && isset($_POST['limit']) && $_POST['limit'] === '1') $query['limit'] = '1';
        }
        foreach (array('from','to') as $key) {
            $value = isset($_POST[$key]) && is_string($_POST[$key]) ? sanitize_text_field(wp_unslash($_POST[$key])) : '';
            if ($value !== '' && !preg_match('/^\d{4}-\d{2}-\d{2}$/D', $value)) wp_send_json_error(array('message' => __('Invalid date.', 'retailerboost')), 400);
            if ($value !== '') $query[$key] = $value;
        }
        if (isset($_POST['search']) && is_string($_POST['search'])) $query['search'] = substr(sanitize_text_field(wp_unslash($_POST['search'])), 0, 100);
        if (isset($_POST['orderId']) && is_string($_POST['orderId'])) $query['orderId'] = substr(sanitize_text_field(wp_unslash($_POST['orderId'])), 0, 100);
        if (isset($_POST['export']) && $_POST['export'] === '1') $query['export'] = '1';
        $query['page'] = isset($_POST['page']) ? min(10000, max(1, absint($_POST['page']))) : 1;
        $response = RetailerBoost_Connection::request('GET', 'portal?' . http_build_query($query));
        if (is_wp_error($response)) wp_send_json_error(array('message' => __('RetailerBoost could not be reached. Please refresh.', 'retailerboost')), 503);
        $body = json_decode(wp_remote_retrieve_body($response), true);
        if (wp_remote_retrieve_response_code($response) === 401) {
            $options = RetailerBoost_Tracking::options();
            $options['enabled'] = false;
            $options['connection_disabled'] = true;
            RetailerBoost_Tracking::save($options);
            wp_send_json_error(array('message' => __('This connection is no longer active. Reload this page and reconnect your store.', 'retailerboost')), 401);
        }
        if (wp_remote_retrieve_response_code($response) !== 200 || !is_array($body)) {
            wp_send_json_error(array('message' => __('This information is temporarily unavailable. Check your store connection and refresh.', 'retailerboost')), 503);
        }
        if ($view === 'setup' && isset($body['checks']) && is_array($body['checks'])) {
            $options = RetailerBoost_Tracking::options();
            $checks = isset($options['checks']) && is_array($options['checks']) ? $options['checks'] : array();
            foreach (array('expectations', 'google', 'merchantCenter', 'country', 'campaign', 'commission', 'payments', 'tracking', 'orders') as $key) {
                if (isset($body['checks'][$key]) && is_bool($body['checks'][$key])) $checks[$key] = $body['checks'][$key];
            }
            if (($options['checks'] ?? array()) !== $checks) {
                $options['checks'] = $checks;
                RetailerBoost_Tracking::save($options);
            }
        }
        wp_send_json_success($body);
    }
}
