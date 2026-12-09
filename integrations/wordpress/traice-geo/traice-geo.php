<?php
/**
 * Plugin Name:       TrAIce GEO
 * Description:       Collega il sito a TrAIce: titoli, meta, dati strutturati, FAQ e llms.txt vengono gestiti da remoto e inseriti direttamente nell'HTML, leggibili da tutti gli assistenti AI.
 * Version:           1.1.0
 * Requires at least: 5.8
 * Requires PHP:      7.4
 * Author:            TrAIce
 * License:           GPL-2.0-or-later
 * Text Domain:       traice-geo
 */

if (!defined('ABSPATH')) {
    exit;
}

require_once __DIR__ . '/includes/core.php';

const TRAICE_GEO_DEFAULT_CONFIG = 'https://traice.it/tag/sites/{site}.json';
const TRAICE_GEO_DEFAULT_TAG = 'https://traice.it/tag/traice.js';
const TRAICE_GEO_CACHE = 300; // secondi

/* ---------- Impostazioni ---------- */

function traice_geo_option($key, $default = '') {
    $opts = get_option('traice_geo', array());
    return isset($opts[$key]) && $opts[$key] !== '' ? $opts[$key] : $default;
}

add_action('admin_menu', function () {
    add_options_page('TrAIce GEO', 'TrAIce GEO', 'manage_options', 'traice-geo', 'traice_geo_settings_page');
});

add_action('admin_init', function () {
    register_setting('traice_geo', 'traice_geo', array(
        'type' => 'array',
        'sanitize_callback' => function ($in) {
            $site = isset($in['site']) ? strtolower(preg_replace('/[^a-z0-9-]/i', '', $in['site'])) : '';
            delete_transient('traice_geo_config');
            return array(
                'site' => substr($site, 0, 64),
                'config_url' => isset($in['config_url']) ? esc_url_raw(trim($in['config_url'])) : '',
                'tag_url' => isset($in['tag_url']) ? esc_url_raw(trim($in['tag_url'])) : '',
                'load_tag' => !empty($in['load_tag']) ? '1' : '0',
            );
        },
    ));
});

function traice_geo_settings_page() {
    if (!current_user_can('manage_options')) {
        return;
    }
    $cfg = traice_geo_config();
    $status = $cfg ? sprintf('Collegato. Configurazione aggiornata il %s.', esc_html(isset($cfg['updatedAt']) ? $cfg['updatedAt'] : 'n.d.')) : 'Nessuna configurazione caricata: controlla l\'id del sito.';
    ?>
    <div class="wrap">
        <h1>TrAIce GEO</h1>
        <p><?php echo esc_html($status); ?></p>
        <form method="post" action="options.php">
            <?php settings_fields('traice_geo'); ?>
            <table class="form-table" role="presentation">
                <tr><th scope="row"><label for="traice-site">Id del sito</label></th>
                    <td><input id="traice-site" name="traice_geo[site]" type="text" class="regular-text" value="<?php echo esc_attr(traice_geo_option('site')); ?>" placeholder="es. hotel-rossi">
                    <p class="description">Te lo fornisce TrAIce.</p></td></tr>
                <tr><th scope="row"><label for="traice-cfg">URL configurazione</label></th>
                    <td><input id="traice-cfg" name="traice_geo[config_url]" type="url" class="regular-text" value="<?php echo esc_attr(traice_geo_option('config_url')); ?>" placeholder="<?php echo esc_attr(TRAICE_GEO_DEFAULT_CONFIG); ?>">
                    <p class="description">Lascia vuoto per usare quello predefinito.</p></td></tr>
                <tr><th scope="row">Tag JavaScript</th>
                    <td><label><input name="traice_geo[load_tag]" type="checkbox" value="1" <?php checked(traice_geo_option('load_tag', '1'), '1'); ?>> Carica anche il tag per le modifiche che richiedono il browser</label></td></tr>
            </table>
            <?php submit_button('Salva'); ?>
        </form>
    </div>
    <?php
}

/* ---------- Configurazione remota con cache ---------- */

function traice_geo_config() {
    $site = traice_geo_option('site');
    if ($site === '') {
        return null;
    }
    $cached = get_transient('traice_geo_config');
    if (is_array($cached)) {
        return $cached;
    }
    $url = str_replace('{site}', rawurlencode($site), traice_geo_option('config_url', TRAICE_GEO_DEFAULT_CONFIG));
    $res = wp_remote_get($url, array('timeout' => 3, 'headers' => array('Accept' => 'application/json')));
    $cfg = null;
    if (!is_wp_error($res) && wp_remote_retrieve_response_code($res) === 200) {
        $cfg = json_decode(wp_remote_retrieve_body($res), true);
    }
    if (is_array($cfg) && isset($cfg['version']) && (int) $cfg['version'] === 1 && (empty($cfg['site']) || $cfg['site'] === $site)) {
        set_transient('traice_geo_config', $cfg, TRAICE_GEO_CACHE);
        if (get_option('traice_geo_last_good') !== $cfg) {
            update_option('traice_geo_last_good', $cfg, false);
            traice_geo_purge_cache(); // configurazione nuova: le pagine salvate dai plugin di cache vanno rifatte
        }
        return $cfg;
    }
    // se il server non risponde usa l'ultima configurazione valida, per un minuto
    $last = get_option('traice_geo_last_good');
    if (is_array($last)) {
        set_transient('traice_geo_config', $last, 60);
        return $last;
    }
    return null;
}

/* ---------- Plugin di cache (9/12/2026, primo caso Facility Service con WP Rocket) ----------
   Il tecnico del cliente non deve toccare niente: il tag non viene ritardato, differito né minificato
   (deve partire anche per Google, senza aspettare un clic), e la cache si svuota da sola quando cambia
   la configurazione, quando si salva l'id e quando si disattiva il plugin. */

function traice_geo_purge_cache() {
    if (function_exists('rocket_clean_domain')) {
        rocket_clean_domain(); // WP Rocket
    }
    if (function_exists('w3tc_flush_all')) {
        w3tc_flush_all(); // W3 Total Cache
    }
    if (function_exists('wp_cache_clear_cache')) {
        wp_cache_clear_cache(); // WP Super Cache
    }
    do_action('litespeed_purge_all'); // LiteSpeed Cache
}

function traice_geo_exclude_tag($list) {
    $list = is_array($list) ? $list : array();
    $list[] = 'traice.it/tag/traice.js';
    return $list;
}
add_filter('rocket_delay_js_exclusions', 'traice_geo_exclude_tag');
add_filter('rocket_exclude_defer_js', 'traice_geo_exclude_tag');
add_filter('rocket_exclude_js', 'traice_geo_exclude_tag');
add_filter('rocket_minify_excluded_external_js', function ($domains) {
    $domains = is_array($domains) ? $domains : array();
    $domains[] = 'traice.it';
    return $domains;
});

// ogni cinque minuti si guarda se la configurazione è cambiata, anche se le pagine arrivano tutte dalla cache
add_filter('cron_schedules', function ($schedules) {
    $schedules['traice_geo_5min'] = array('interval' => TRAICE_GEO_CACHE, 'display' => 'TrAIce GEO, ogni 5 minuti');
    return $schedules;
});
add_action('traice_geo_check', function () {
    delete_transient('traice_geo_config');
    traice_geo_config();
});
add_action('init', function () {
    if (!wp_next_scheduled('traice_geo_check')) {
        wp_schedule_event(time() + 60, 'traice_geo_5min', 'traice_geo_check');
    }
});
register_deactivation_hook(__FILE__, function () {
    wp_clear_scheduled_hook('traice_geo_check');
    delete_transient('traice_geo_config');
    delete_option('traice_geo_last_good');
    traice_geo_purge_cache(); // il sito torna subito com'era, anche nelle pagine in cache
});

function traice_geo_active_config($check_feed = true) {
    if (is_admin() || wp_doing_ajax() || (defined('REST_REQUEST') && REST_REQUEST)) {
        return null;
    }
    // is_feed() funziona solo dopo che WordPress ha letto la richiesta: non va usato su "init"
    if ($check_feed && did_action('wp') && is_feed()) {
        return null;
    }
    $cfg = traice_geo_config();
    $host = isset($_SERVER['HTTP_HOST']) ? sanitize_text_field(wp_unslash($_SERVER['HTTP_HOST'])) : '';
    return $cfg && traice_geo_domain_allowed($cfg, preg_replace('/:\d+$/', '', $host)) ? $cfg : null;
}

function traice_geo_request_path() {
    $uri = isset($_SERVER['REQUEST_URI']) ? wp_unslash($_SERVER['REQUEST_URI']) : '/';
    return traice_geo_normalize_path(wp_parse_url($uri, PHP_URL_PATH));
}

/* ---------- /llms.txt ---------- */

add_action('init', function () {
    if (traice_geo_request_path() !== '/llms.txt') {
        return;
    }
    $cfg = traice_geo_active_config(false);
    if (!$cfg || empty($cfg['global']['llms']) || !is_string($cfg['global']['llms'])) {
        return;
    }
    status_header(200);
    header('Content-Type: text/markdown; charset=utf-8');
    header('Cache-Control: public, max-age=300');
    echo $cfg['global']['llms']; // phpcs:ignore WordPress.Security.EscapeOutput -- testo semplice, non HTML
    exit;
}, 0);

/* ---------- Modifiche all'HTML della pagina ---------- */

add_action('template_redirect', function () {
    $cfg = traice_geo_active_config();
    if (!$cfg) {
        return;
    }
    $resolved = traice_geo_resolve($cfg, traice_geo_request_path());
    ob_start(function ($html) use ($resolved) {
        return traice_geo_apply_html($html, $resolved);
    });
}, 0);

add_action('wp_head', function () {
    if (!traice_geo_active_config() || traice_geo_option('load_tag', '1') !== '1') {
        return;
    }
    $custom = traice_geo_option('config_url');
    printf(
        '<script src="%s" data-site="%s"%s async></script>' . "\n",
        esc_url(traice_geo_option('tag_url', TRAICE_GEO_DEFAULT_TAG)),
        esc_attr(traice_geo_option('site')),
        $custom ? ' data-config="' . esc_url(str_replace('{site}', rawurlencode(traice_geo_option('site')), $custom)) . '"' : ''
    );
}, 99);
