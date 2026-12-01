<?php
// Test della logica PHP del plugin WordPress (senza WordPress). Uso: php tests/php/core_test.php
require __DIR__ . '/../../integrations/wordpress/traice-geo/includes/core.php';

$fails = 0;
function check($cond, $msg) {
    global $fails;
    if (!$cond) { $fails++; fwrite(STDERR, "FALLITO: $msg\n"); }
}

$cfg = json_decode(file_get_contents(__DIR__ . '/../../tag/sites/demo.json'), true);

// percorsi
check(traice_geo_normalize_path('/Camere/') === '/camere', 'normalize');
check(traice_geo_match_path('/camere/*', '/camere/doppia'), 'jolly');
check(traice_geo_match_path('/camere/*', '/camere'), 'jolly base');
check(!traice_geo_match_path('/camere/*', '/camerette'), 'jolly falso');
check(traice_geo_match_path(array('/', '/x'), '/'), 'home');

// domini
check(traice_geo_domain_allowed($cfg, 'www.esempio.it'), 'www');
check(!traice_geo_domain_allowed($cfg, 'esempio.it.truffa.com'), 'dominio truffa');

// resolve uguale al JavaScript
$r = traice_geo_resolve($cfg, '/');
check(strpos($r['title'], 'Palazzo Vieri') === 0, 'titolo');
check($r['jsonld'][0]['data']['@type'] === 'Hotel' && $r['jsonld'][1]['data']['@type'] === 'FAQPage', 'jsonld');
check($r['jsonld'][1]['id'] === 'traice-ld-1', 'id jsonld');
$r2 = traice_geo_resolve($cfg, '/camere/superior');
check($r2['title'] === null && strpos($r2['meta']['description'], 'Le 14 camere') === 0, 'pagina interna');

// pulizia HTML uguale al JavaScript
check(traice_geo_sanitize_html('<p onclick="x()">a</p><script>alert(1)</script>') === '<p>a</p>', 'script');
check(traice_geo_sanitize_html('<a href="javascript:alert(1)">x</a>') === '<a>x</a>', 'javascript:');
check(traice_geo_sanitize_html('<a href="https://esempio.it">x</a>') === '<a href="https://esempio.it" rel="noopener">x</a>', 'link');
check(traice_geo_sanitize_html('<p>aperto') === '<p>aperto</p>', 'chiusura');
check(traice_geo_sanitize_html('1 < 2') === '1 &lt; 2', 'testo');

// JSON nel tag script
$j = traice_geo_json_for_script(array('a' => '</script>'));
check(strpos($j, '<') === false, 'json sicuro');

// HTML completo
$html = '<!DOCTYPE html><html><head><title>Hotel</title><meta name="description" content="Benvenuti"></head><body><main><h1>Benvenuti</h1><section id="intro"><p>Centro.</p></section></main></body></html>';
$out = traice_geo_apply_html($html, $r);
check(strpos($out, '<title>Palazzo Vieri | Hotel boutique') !== false, 'titolo html');
check(strpos($out, 'content="Benvenuti"') === false, 'vecchia descrizione tolta');
check(substr_count($out, 'name="description"') === 1, 'una sola descrizione');
check(strpos($out, 'data-traice="traice-ld-1"') !== false, 'jsonld html');
check(strpos($out, '<section id="intro"><div class="traice-block" data-traice-block="intro-geo">') === false, 'beforeend su #id lasciato al tag');
check(preg_match('#data-traice-block="traice-faq">.*</div></main>#s', $out) === 1, 'faq prima di </main>');

// blocco afterbegin su #id
$out2 = traice_geo_insert_block($html, array('id' => 't', 'target' => '#intro', 'position' => 'afterbegin', 'html' => '<p>x</p>'));
check(strpos($out2, '<section id="intro"><div class="traice-block" data-traice-block="t"><p>x</p></div><p>Centro.</p>') !== false, 'afterbegin #id');

// $ e \ nei testi non rompono la sostituzione
$r3 = $r; $r3['meta'] = array('description' => 'Prezzi da $100 \\1');
$out3 = traice_geo_apply_html($html, $r3);
check(strpos($out3, 'content="Prezzi da $100 \\1"') !== false, 'dollaro e backslash');

// $ e \ nel titolo
$r4 = $r; $r4['title'] = 'Camere da $120 \\1';
$out4 = traice_geo_apply_html($html, $r4);
check(strpos($out4, '<title>Camere da $120 \\1</title>') !== false, 'titolo con dollaro');
$out5 = traice_geo_apply_html('<html><head></head><body></body></html>', $r4);
check(strpos($out5, '<title>Camere da $120 \\1</title>') !== false, 'titolo aggiunto con dollaro');

if ($fails) { echo "FALLITI: $fails\n"; exit(1); }
echo "OK\n";
