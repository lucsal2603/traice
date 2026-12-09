<?php
/* Test del plugin WordPress intero dentro un WordPress finto, con un WP Rocket finto.
   Uso: php tests/php/plugin_test.php [cartella del plugin] [--vero]
   Con --vero scarica la configurazione vera da traice.it (tag/sites/facility-service.json). */
define('ABSPATH', '/');
$GLOBALS['hooks'] = array();
$GLOBALS['filters'] = array();
$GLOBALS['opts'] = array();
$GLOBALS['tr'] = array();
$GLOBALS['admin'] = false;
$GLOBALS['done'] = array();
$GLOBALS['cron'] = array();
$GLOBALS['svuotata'] = 0;
$GLOBALS['remote'] = array();
$GLOBALS['vero'] = in_array('--vero', $argv, true);

function add_action($h, $cb, $p = 10) { $GLOBALS['hooks'][$h][] = $cb; }
function do_action($h) { $GLOBALS['done'][$h] = 1; foreach ($GLOBALS['hooks'][$h] ?? array() as $cb) $cb(); }
function did_action($h) { return !empty($GLOBALS['done'][$h]); }
function add_filter($h, $cb) { $GLOBALS['filters'][$h][] = $cb; }
function apply_filters($h, $v) { foreach ($GLOBALS['filters'][$h] ?? array() as $cb) $v = $cb($v); return $v; }
function register_deactivation_hook($f, $cb) { $GLOBALS['disattiva'] = $cb; }
function wp_next_scheduled($h) { return $GLOBALS['cron'][$h] ?? false; }
function wp_schedule_event($t, $rec, $h) { $GLOBALS['cron'][$h] = $rec; }
function wp_clear_scheduled_hook($h) { unset($GLOBALS['cron'][$h]); }
function add_options_page() {}
function register_setting($g, $n, $a) { $GLOBALS['sanitize'] = $a['sanitize_callback']; }
function get_option($k, $d = false) { return $GLOBALS['opts'][$k] ?? $d; }
function update_option($k, $v) { $GLOBALS['opts'][$k] = $v; }
function delete_option($k) { unset($GLOBALS['opts'][$k]); }
function get_transient($k) { return $GLOBALS['tr'][$k] ?? false; }
function set_transient($k, $v) { $GLOBALS['tr'][$k] = $v; }
function delete_transient($k) { unset($GLOBALS['tr'][$k]); }
function current_user_can() { return true; }
function is_admin() { return $GLOBALS['admin']; }
function wp_doing_ajax() { return false; }
function is_feed() { return false; }
function settings_fields() {}
function submit_button() {}
function checked($a, $b) { if ($a == $b) echo ' checked'; }
function esc_html($s) { return htmlspecialchars((string) $s, ENT_QUOTES); }
function esc_attr($s) { return htmlspecialchars((string) $s, ENT_QUOTES); }
function esc_url($s) { return htmlspecialchars((string) $s, ENT_QUOTES); }
function esc_url_raw($s) { return $s; }
function sanitize_text_field($s) { return trim($s); }
function wp_unslash($s) { return $s; }
function wp_parse_url($u, $c = -1) { return parse_url($u, $c); }
function is_wp_error($r) { return $r === null; }
function wp_remote_get($url) {
    $GLOBALS['scaricato'] = $url;
    if (!$GLOBALS['vero']) {
        return isset($GLOBALS['remote'][$url]) ? array('code' => 200, 'body' => $GLOBALS['remote'][$url]) : array('code' => 404, 'body' => '');
    }
    $ch = curl_init($url);
    curl_setopt_array($ch, array(CURLOPT_RETURNTRANSFER => true, CURLOPT_TIMEOUT => 10));
    if (is_file('/root/.ccr/ca-bundle.crt')) curl_setopt($ch, CURLOPT_CAINFO, '/root/.ccr/ca-bundle.crt');
    $body = curl_exec($ch);
    return $body === false ? null : array('code' => curl_getinfo($ch, CURLINFO_HTTP_CODE), 'body' => $body);
}
function wp_remote_retrieve_response_code($r) { return $r['code']; }
function wp_remote_retrieve_body($r) { return $r['body']; }
function status_header() {}
function rocket_clean_domain() { $GLOBALS['svuotata']++; } // il WP Rocket finto

$dir = isset($argv[1]) && $argv[1] !== '--vero' ? $argv[1] : __DIR__ . '/../../integrations/wordpress/traice-geo';
require $dir . '/traice-geo.php';

$fails = 0;
function check($cond, $msg) { global $fails; if (!$cond) { $fails++; fwrite(STDERR, "FALLITO: $msg\n"); } }

$url = 'https://traice.it/tag/sites/facility-service.json';
$cfg = array('version' => 1, 'site' => 'facility-service', 'updatedAt' => '2026-12-09', 'domains' => array('facilityservice.mi.it', 'www.facilityservice.mi.it'), 'global' => new stdClass(), 'pages' => array());
$GLOBALS['remote'][$url] = json_encode($cfg);

do_action('init');
do_action('admin_init');
check(($GLOBALS['cron']['traice_geo_check'] ?? '') === 'traice_geo_5min', 'controllo ogni 5 minuti programmato');
check(apply_filters('cron_schedules', array())['traice_geo_5min']['interval'] === 300, 'intervallo di 5 minuti');

// il tecnico salva l'id (con uno spazio in più)
$GLOBALS['opts']['traice_geo'] = ($GLOBALS['sanitize'])(array('site' => ' facility-service ', 'config_url' => '', 'tag_url' => '', 'load_tag' => '1'));
check($GLOBALS['opts']['traice_geo']['site'] === 'facility-service', 'id salvato');

// la pagina delle impostazioni dice «Collegato» e la cache si svuota la prima volta
$GLOBALS['admin'] = true;
ob_start(); traice_geo_settings_page(); $pagina = ob_get_clean();
check(strpos($pagina, 'Collegato.') !== false, 'pagina impostazioni: Collegato');
check($GLOBALS['scaricato'] === $url, 'configurazione dal suo indirizzo');
check(strpos($pagina, 'checked') !== false, 'casella del tag spuntata');
check($GLOBALS['svuotata'] === 1, 'cache svuotata al collegamento');
$GLOBALS['admin'] = false;

// il tag nell'head, con e senza www; un altro dominio no
foreach (array('www.facilityservice.mi.it', 'facilityservice.mi.it') as $host) {
    $_SERVER['HTTP_HOST'] = $host; $_SERVER['REQUEST_URI'] = '/';
    ob_start(); do_action('wp_head'); $head = trim(ob_get_clean());
    check($head === '<script src="https://traice.it/tag/traice.js" data-site="facility-service" async></script>', "tag nell'head su $host");
}
$_SERVER['HTTP_HOST'] = 'altrosito.it';
ob_start(); do_action('wp_head'); $head = trim(ob_get_clean());
check($head === '', 'altro dominio senza tag');

// WP Rocket non ritarda, non differisce e non minifica il tag
foreach (array('rocket_delay_js_exclusions', 'rocket_exclude_defer_js', 'rocket_exclude_js') as $f) {
    check(in_array('traice.it/tag/traice.js', apply_filters($f, array('altro.js')), true), "escluso da $f");
}
check(in_array('traice.it', apply_filters('rocket_minify_excluded_external_js', array()), true), 'dominio escluso dalla minificazione');

if (!$GLOBALS['vero']) {
    // stessa configurazione: la cache non si svuota di nuovo
    do_action('traice_geo_check');
    check($GLOBALS['svuotata'] === 1, 'niente svuotamento se non cambia nulla');
    // configurazione cambiata: il controllo dei 5 minuti svuota la cache
    $cfg['updatedAt'] = '2026-12-10';
    $cfg['pages'] = array(array('match' => '/', 'title' => 'Nuovo titolo'));
    $GLOBALS['remote'][$url] = json_encode($cfg);
    do_action('traice_geo_check');
    check($GLOBALS['svuotata'] === 2, 'cache svuotata quando cambia la configurazione');
    // la modifica arriva nell'HTML della pagina
    $_SERVER['HTTP_HOST'] = 'www.facilityservice.mi.it'; $_SERVER['REQUEST_URI'] = '/';
    $html = traice_geo_apply_html('<html><head><title>Vecchio</title></head><body></body></html>', traice_geo_resolve(traice_geo_config(), traice_geo_request_path()));
    check(strpos($html, '<title>Nuovo titolo</title>') !== false, 'titolo cambiato nella pagina');
    // server di TrAIce giù: resta l'ultima configurazione buona, nessuno svuotamento
    unset($GLOBALS['remote'][$url]);
    do_action('traice_geo_check');
    check(traice_geo_config()['updatedAt'] === '2026-12-10' && $GLOBALS['svuotata'] === 2, 'server giù: ultima configurazione');
}

// disattivato: cache svuotata e controllo tolto
($GLOBALS['disattiva'])();
check(!isset($GLOBALS['cron']['traice_geo_check']), 'controllo tolto alla disattivazione');
check($GLOBALS['svuotata'] >= 2, 'cache svuotata alla disattivazione');

echo $fails ? "ERRORI: $fails\n" : "OK\n";
exit($fails ? 1 : 0);
