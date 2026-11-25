<?php
defined('ABSPATH') || exit;

final class RetailerBoost_Orders {
    const RECOVERY_HOOK = 'retailerboost_reconcile_orders';
    const RECOVERY_OPTION = 'retailerboost_order_recovery';
    const RECOVERY_BATCH = 50;
    public static function init(): void {
        add_action('woocommerce_checkout_create_order', array(__CLASS__, 'capture'), 20);
        add_action('woocommerce_store_api_checkout_update_order_meta', array(__CLASS__, 'capture'), 20);
        add_action('woocommerce_thankyou', array(__CLASS__, 'thankyou'), 30);
        add_action('woocommerce_payment_complete', array(__CLASS__, 'changed'), 30);
        add_action('woocommerce_order_status_changed', array(__CLASS__, 'changed'), 30);
        add_action('woocommerce_order_refunded', array(__CLASS__, 'changed'), 30);
        add_action('retailerboost_send_order', array(__CLASS__, 'send'), 10, 2);
        add_action('init', array(__CLASS__, 'ensure_recovery'), 30);
        add_action(self::RECOVERY_HOOK, array(__CLASS__, 'reconcile'));
        add_filter('cron_schedules', array(__CLASS__, 'cron_schedules'));
        add_filter('woocommerce_order_data_store_cpt_get_orders_query', array(__CLASS__, 'legacy_query'), 10, 2);
    }
    public static function cron_schedules(array $schedules): array {
        $schedules['retailerboost_minute'] = array('interval' => 60, 'display' => __('Every minute (RetailerBoost order recovery)', 'retailerboost'));
        return $schedules;
    }
    public static function ensure_recovery(): void {
        if (!RetailerBoost_Tracking::connected() || !RetailerBoost_Tracking::source()) {
            wp_clear_scheduled_hook(self::RECOVERY_HOOK);
            return;
        }
        if (!wp_next_scheduled(self::RECOVERY_HOOK)) wp_schedule_event(time() + 60, 'retailerboost_minute', self::RECOVERY_HOOK);
    }
    public static function resume(): void {
        if (!RetailerBoost_Tracking::connected() || !RetailerBoost_Tracking::source()) return;
        update_option(self::RECOVERY_OPTION, array('source' => RetailerBoost_Tracking::source(), 'page' => 1), false);
        self::ensure_recovery();
        self::reconcile();
    }
    public static function legacy_query(array $query, array $vars): array {
        if (!empty($vars['retailerboost_source'])) $query['meta_query'][] = array('key' => '_retailerboost_source', 'value' => $vars['retailerboost_source']);
        return $query;
    }
    public static function reconcile(): void {
        $source = RetailerBoost_Tracking::source();
        if (!RetailerBoost_Tracking::connected() || !$source || !function_exists('wc_get_orders')) return;
        $cursor = get_option(self::RECOVERY_OPTION, array());
        $page = ($cursor['source'] ?? '') === $source ? max(1, (int) ($cursor['page'] ?? 1)) : 1;
        // Query captured orders only, including delivered orders whose status changed while inactive.
        $args = array('type' => 'shop_order', 'limit' => self::RECOVERY_BATCH, 'page' => $page, 'orderby' => 'ID', 'order' => 'ASC', 'return' => 'ids');
        if (class_exists('Automattic\\WooCommerce\\Utilities\\OrderUtil') && \Automattic\WooCommerce\Utilities\OrderUtil::custom_orders_table_usage_is_enabled()) {
            $args['meta_query'] = array(array('key' => '_retailerboost_source', 'value' => $source));
        } else {
            $args['retailerboost_source'] = $source;
        }
        try {
            $ids = wc_get_orders($args);
            foreach ($ids as $id) self::changed($id);
            update_option(self::RECOVERY_OPTION, array('source' => $source, 'page' => count($ids) < self::RECOVERY_BATCH ? 1 : $page + 1), false);
        } catch (Throwable $error) {
            // Retain this page for the next cron tick if storage or scheduling is unavailable.
            update_option('retailerboost_order_delivery', array('at' => time(), 'ok' => false), false);
        }
    }
    public static function capture($order): void {
        if (!RetailerBoost_Tracking::connected() || !RetailerBoost_Tracking::source() || !is_object($order) || !method_exists($order, 'update_meta_data')) return;
        $consent = isset($_COOKIE['_rb_consent']) && is_string($_COOKIE['_rb_consent']) ? sanitize_text_field(wp_unslash($_COOKIE['_rb_consent'])) : '';
        $vid = isset($_COOKIE['_rb_vid']) && is_string($_COOKIE['_rb_vid']) ? sanitize_text_field(wp_unslash($_COOKIE['_rb_vid'])) : '';
        if ($consent !== 'yes' || !preg_match('/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/iD', $vid)) return;
        $order->update_meta_data('_retailerboost_vid', $vid);
        $order->update_meta_data('_retailerboost_consent', 'yes');
        $order->update_meta_data('_retailerboost_source', RetailerBoost_Tracking::source());
        // Store API invokes this hook after persistence; classic checkout saves afterward.
        if ($order->get_id()) $order->save_meta_data();
    }
    public static function thankyou($order_id): void {
        if (!RetailerBoost_Tracking::source() || !is_order_received_page()) return;
        $order = wc_get_order(absint($order_id));
        // phpcs:ignore WordPress.Security.NonceVerification.Recommended -- WooCommerce order-key authorization is checked with hash_equals below.
        $key = isset($_GET['key']) && is_string($_GET['key']) ? sanitize_text_field(wp_unslash($_GET['key'])) : '';
        if (!$order || !$order->is_paid() || $key === '' || !hash_equals((string) $order->get_order_key(), $key)) return;
        if (!RetailerBoost_Tracking::connected()) {
            $total = (float) $order->get_total();
            if (!is_finite($total) || $total < 0 || $total > 1000000000) return;
            $payload = array('order' => array('order_id' => (string) $order->get_id(), 'order_number' => (string) $order->get_order_number(), 'order_total_cents' => (int) round($total * 100), 'currency' => (string) $order->get_currency()));
            RetailerBoost_Tracking::queue($payload);
            return;
        }
        if (!$order->get_meta('_retailerboost_vid')) { self::capture($order); $order->save_meta_data(); }
        if (!$order->get_meta('_retailerboost_revision')) self::changed($order_id);
    }
    public static function changed($order_id): void {
        if (!RetailerBoost_Tracking::connected() || !RetailerBoost_Tracking::source()) return;
        $order = wc_get_order(absint($order_id));
        if (!$order || $order->get_meta('_retailerboost_source') !== RetailerBoost_Tracking::source() || !$order->get_meta('_retailerboost_vid') || $order->get_meta('_retailerboost_consent') !== 'yes') return;
        $payload = self::payload($order);
        if (!$payload) return;
        unset($payload['revision']);
        $hash = hash('sha256', wp_json_encode($payload));
        $revision = (int) $order->get_meta('_retailerboost_revision');
        if (!$revision || $order->get_meta('_retailerboost_snapshot_hash') !== $hash) {
            $revision = max($revision + 1, (int) floor(microtime(true) * 1000));
            $order->update_meta_data('_retailerboost_revision', $revision);
            $order->update_meta_data('_retailerboost_snapshot_hash', $hash);
            $order->delete_meta_data('_retailerboost_retry_attempt');
            $order->delete_meta_data('_retailerboost_retry_after');
            $order->save_meta_data();
        }
        if ((int) $order->get_meta('_retailerboost_delivered_revision') < $revision) {
            self::schedule((int) $order_id, (int) $order->get_meta('_retailerboost_retry_attempt'), max(1, (int) $order->get_meta('_retailerboost_retry_after') - time()));
        }
    }
    private static function schedule(int $order_id, int $attempt, int $delay): void {
        $args = array($order_id, $attempt);
        if (function_exists('as_schedule_single_action')) {
            try {
                if (function_exists('as_has_scheduled_action') && as_has_scheduled_action('retailerboost_send_order', $args, 'retailerboost')) return;
                if (as_schedule_single_action(time() + $delay, 'retailerboost_send_order', $args, 'retailerboost', true)) return;
            } catch (Throwable $error) {
                // WP-Cron is independent of the Action Scheduler queue.
            }
        }
        if (!wp_next_scheduled('retailerboost_send_order', $args)) wp_schedule_single_event(time() + $delay, 'retailerboost_send_order', $args);
    }
    public static function payload($order): ?array {
        $date = $order->get_date_paid();
        $vid = (string) $order->get_meta('_retailerboost_vid');
        if (!$date || !preg_match('/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/iD', $vid) || $order->get_meta('_retailerboost_consent') !== 'yes') return null;
        $total = (float) $order->get_total();
        $refund = abs((float) $order->get_total_refunded());
        if (!is_finite($total) || !is_finite($refund) || $total < 0 || $total > 1000000000) return null;
        return array(
            'orderId' => (string) $order->get_id(),
            'orderNumber' => (string) $order->get_order_number(),
            'revision' => (int) $order->get_meta('_retailerboost_revision'),
            'status' => (string) $order->get_status(),
            'totalCents' => (int) round($total * 100),
            'refundedCents' => min((int) round($total * 100), (int) round($refund * 100)),
            'currency' => (string) $order->get_currency(),
            'paidAt' => gmdate('Y-m-d\TH:i:s\Z', $date->getTimestamp()),
            'visitorId' => $vid, 'consent' => true,
        );
    }
    public static function send($order_id, $attempt = 0): void {
        if (!RetailerBoost_Tracking::connected() || !RetailerBoost_Tracking::source()) return;
        $order = wc_get_order(absint($order_id));
        if (!$order || $order->get_meta('_retailerboost_source') !== RetailerBoost_Tracking::source()) return;
        $revision = (int) $order->get_meta('_retailerboost_revision');
        if (!$revision || (int) $order->get_meta('_retailerboost_delivered_revision') >= $revision) return;
        $payload = self::payload($order);
        if (!$payload) return;
        $response = RetailerBoost_Connection::request('POST', 'orders', $payload);
        $code = is_wp_error($response) ? 0 : wp_remote_retrieve_response_code($response);
        if ($code === 200) {
            $body = json_decode(wp_remote_retrieve_body($response), true);
            if (is_array($body) && !empty($body['success'])) {
                $order->update_meta_data('_retailerboost_delivered_revision', $revision);
                $order->delete_meta_data('_retailerboost_delivery_error');
                $order->delete_meta_data('_retailerboost_retry_attempt');
                $order->delete_meta_data('_retailerboost_retry_after');
                $order->save_meta_data();
                update_option('retailerboost_order_delivery', array('at' => time(), 'ok' => true), false);
                return;
            }
        }
        $delay = min(21600, 60 * (2 ** min((int) $attempt, 8)));
        $order->update_meta_data('_retailerboost_delivery_error', $code === 401 ? 'connection_revoked' : 'delivery_pending');
        $order->update_meta_data('_retailerboost_retry_attempt', (int) $attempt + 1);
        $order->update_meta_data('_retailerboost_retry_after', time() + $delay);
        $order->save_meta_data();
        update_option('retailerboost_order_delivery', array('at' => time(), 'ok' => false), false);
        // Keep failed deliveries visible and retry indefinitely with a bounded delay.
        self::schedule((int) $order_id, (int) $attempt + 1, $delay);
    }
    public static function summary(): string {
        $status = get_option('retailerboost_order_delivery', array());
        if (empty($status['at'])) return __('No eligible paid-order delivery has been attempted. Orders need visitor consent captured during checkout.', 'retailerboost');
        return !empty($status['ok']) ? __('The last order update was accepted by RetailerBoost.', 'retailerboost') : __('An order update is pending. Check your connection and WooCommerce Scheduled Actions for delivery retries.', 'retailerboost');
    }
}
