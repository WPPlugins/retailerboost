<?php
defined('ABSPATH') || exit;
final class RetailerBoost_Portal {
    public static function init(): void {
        add_action('wp_ajax_retailerboost_payment_setup', array(__CLASS__, 'payment_setup'));
        add_action('wp_ajax_retailerboost_portal', array(__CLASS__, 'read'));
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
    public static function read(): void {
        if (!current_user_can('manage_woocommerce')) wp_send_json_error(array('message' => __('You do not have permission to view this store.', 'retailerboost')), 403);
        check_ajax_referer('retailerboost_portal', 'nonce');
        $view = isset($_POST['view']) && is_string($_POST['view']) ? sanitize_key(wp_unslash($_POST['view'])) : 'overview';
        if (!in_array($view, array('overview', 'orders', 'insights', 'products', 'countries', 'billing', 'setup'), true)) wp_send_json_error(array('message' => __('Invalid view.', 'retailerboost')), 400);
        $query = array('view' => $view);
        foreach (array('from','to') as $key) {
            $value = isset($_POST[$key]) && is_string($_POST[$key]) ? sanitize_text_field(wp_unslash($_POST[$key])) : '';
            if ($value !== '' && !preg_match('/^\d{4}-\d{2}-\d{2}$/D', $value)) wp_send_json_error(array('message' => __('Invalid date.', 'retailerboost')), 400);
            if ($value !== '') $query[$key] = $value;
        }
        $query['page'] = isset($_POST['page']) ? min(10000, max(1, absint($_POST['page']))) : 1;
        $response = RetailerBoost_Connection::request('GET', 'portal?' . http_build_query($query));
        if (is_wp_error($response)) wp_send_json_error(array('message' => __('RetailerBoost could not be reached. Please refresh.', 'retailerboost')), 503);
        $body = json_decode(wp_remote_retrieve_body($response), true);
        if (wp_remote_retrieve_response_code($response) !== 200 || !is_array($body)) {
            wp_send_json_error(array('message' => __('This information is temporarily unavailable. Check your store connection and refresh.', 'retailerboost')), 503);
        }
        wp_send_json_success($body);
    }
}
