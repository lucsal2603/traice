<?php
/**
 * TrAIce GEO — logica comune in PHP (stesso comportamento di tag/src/core.mjs).
 * Nessuna dipendenza da WordPress: si può testare da riga di comando.
 */

if (!defined('TRAICE_GEO_VERSION')) {
    define('TRAICE_GEO_VERSION', '1.0.0');
}

function traice_geo_normalize_path($p) {
    $path = (string) ($p === null || $p === '' ? '/' : $p);
    $path = explode('#', $path)[0];
    $path = explode('?', $path)[0];
    if ($path === '' || $path[0] !== '/') {
        $path = '/' . $path;
    }
    $path = preg_replace('#/{2,}#', '/', $path);
    if (strlen($path) > 1) {
        $path = rtrim($path, '/');
        if ($path === '') {
            $path = '/';
        }
    }
    return strtolower($path);
}

function traice_geo_match_path($pattern, $path) {
    $target = traice_geo_normalize_path($path);
    $pats = is_array($pattern) ? $pattern : array($pattern);
    foreach ($pats as $raw) {
        if ($raw === '*') {
            return true;
        }
        $pat = traice_geo_normalize_path($raw);
        if (strpos($pat, '*') === false) {
            if ($pat === $target) {
                return true;
            }
            continue;
        }
        $parts = array_map(function ($s) { return preg_quote($s, '#'); }, explode('*', $pat));
        if (preg_match('#^' . implode('.*', $parts) . '$#', $target)) {
            return true;
        }
        if (substr($pat, -2) === '/*') {
            $baseP = substr($pat, 0, -2);
            if ($target === ($baseP === '' ? '/' : $baseP)) {
                return true;
            }
        }
    }
    return false;
}

function traice_geo_domain_allowed($config, $hostname) {
    $host = preg_replace('/^www\./', '', strtolower((string) $hostname));
    $list = isset($config['domains']) && is_array($config['domains']) ? $config['domains'] : array();
    foreach ($list as $d) {
        $dom = preg_replace('/^www\./', '', strtolower((string) $d));
        if ($host === $dom || substr($host, -strlen('.' . $dom)) === '.' . $dom) {
            return true;
        }
    }
    return false;
}

function traice_geo_esc($s) {
    return htmlspecialchars((string) $s, ENT_QUOTES | ENT_HTML5, 'UTF-8');
}

function traice_geo_json_for_script($data) {
    return json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT);
}

function traice_geo_meta_attr($key) {
    return preg_match('/^(og|article|product|profile|book):/', $key) ? 'property' : 'name';
}

function traice_geo_faq_html($faq, $title = '') {
    $out = '<section class="traice-faq">';
    if ($title !== '' && $title !== null) {
        $out .= '<h2>' . traice_geo_esc($title) . '</h2>';
    }
    foreach ($faq as $f) {
        $out .= '<h3>' . traice_geo_esc($f['q']) . '</h3><p>' . traice_geo_esc($f['a']) . '</p>';
    }
    return $out . '</section>';
}

function traice_geo_resolve($config, $path) {
    $out = array('title' => null, 'meta' => array(), 'jsonld' => array(), 'blocks' => array(), 'replace' => array(), 'faq' => array(), 'faqBlock' => null);
    if (!is_array($config) || !isset($config['version']) || (int) $config['version'] !== 1) {
        return $out;
    }
    $layers = array(isset($config['global']) && is_array($config['global']) ? $config['global'] : array());
    if (isset($config['pages']) && is_array($config['pages'])) {
        foreach ($config['pages'] as $p) {
            if (is_array($p) && traice_geo_match_path(isset($p['match']) ? $p['match'] : '', $path)) {
                $layers[] = $p;
            }
        }
    }
    foreach ($layers as $l) {
        if (isset($l['title']) && is_string($l['title']) && trim($l['title']) !== '') {
            $out['title'] = trim($l['title']);
        }
        if (isset($l['meta']) && is_array($l['meta'])) {
            foreach ($l['meta'] as $k => $v) {
                if (is_string($v)) {
                    $out['meta'][strtolower($k)] = $v;
                }
            }
        }
        foreach (array('jsonld', 'blocks', 'replace', 'faq') as $key) {
            if (isset($l[$key]) && is_array($l[$key])) {
                foreach ($l[$key] as $item) {
                    if (!is_array($item)) continue;
                    if ($key === 'blocks' && (empty($item['id']) || empty($item['target']))) continue;
                    if ($key === 'replace' && empty($item['selector'])) continue;
                    if ($key === 'faq' && (empty($item['q']) || empty($item['a']))) continue;
                    $out[$key][] = $item;
                }
            }
        }
        if (isset($l['faqBlock']['target'])) {
            $out['faqBlock'] = $l['faqBlock'];
        }
    }
    if ($out['faq']) {
        $entities = array();
        foreach ($out['faq'] as $f) {
            $entities[] = array('@type' => 'Question', 'name' => $f['q'], 'acceptedAnswer' => array('@type' => 'Answer', 'text' => $f['a']));
        }
        $out['jsonld'][] = array('@context' => 'https://schema.org', '@type' => 'FAQPage', 'mainEntity' => $entities);
        if ($out['faqBlock']) {
            $out['blocks'][] = array(
                'id' => 'traice-faq',
                'target' => $out['faqBlock']['target'],
                'position' => isset($out['faqBlock']['position']) ? $out['faqBlock']['position'] : 'beforeend',
                'html' => traice_geo_faq_html($out['faq'], isset($out['faqBlock']['title']) ? $out['faqBlock']['title'] : ''),
            );
        }
    }
    $ld = array();
    foreach (array_values($out['jsonld']) as $i => $j) {
        $ld[] = array('id' => 'traice-ld-' . $i, 'data' => $j);
    }
    $out['jsonld'] = $ld;
    return $out;
}

/** Pulizia HTML: stessi tag e attributi ammessi del tag JavaScript. */
function traice_geo_sanitize_html($input) {
    $allowed = array_flip(array('p', 'h2', 'h3', 'h4', 'ul', 'ol', 'li', 'strong', 'em', 'b', 'i', 'a', 'br', 'section', 'div', 'span', 'blockquote', 'small', 'dl', 'dt', 'dd'));
    $drop = array_flip(array('script', 'style', 'iframe', 'object', 'embed', 'noscript', 'template', 'svg', 'math', 'textarea', 'select', 'title'));
    $html = (string) $input;
    $re = '/<!--.*?-->|<(\/?)([a-zA-Z][a-zA-Z0-9-]*)((?:[^>"\']|"[^"]*"|\'[^\']*\')*)>/s';
    preg_match_all($re, $html, $matches, PREG_OFFSET_CAPTURE | PREG_SET_ORDER);
    $out = '';
    $last = 0;
    $skip = null;
    $open = array();
    $text = function ($t) { return str_replace(array('<', '>'), array('&lt;', '&gt;'), $t); };
    foreach ($matches as $m) {
        $full = $m[0][0];
        $pos = $m[0][1];
        if ($skip === null) {
            $out .= $text(substr($html, $last, $pos - $last));
        }
        $last = $pos + strlen($full);
        if (strpos($full, '<!--') === 0) continue;
        $closing = $m[1][0] === '/';
        $name = strtolower($m[2][0]);
        $rawAttrs = isset($m[3]) ? $m[3][0] : '';
        if ($skip !== null) {
            if ($closing && $name === $skip) $skip = null;
            continue;
        }
        if (isset($drop[$name])) {
            if (!$closing && !preg_match('/\/\s*$/', $rawAttrs)) $skip = $name;
            continue;
        }
        if (!isset($allowed[$name])) continue;
        if ($closing) {
            $idx = array_search($name, array_reverse($open, true), true);
            if ($idx === false) continue;
            while (count($open) > $idx) {
                $out .= '</' . array_pop($open) . '>';
            }
            continue;
        }
        $attrs = '';
        $href = '';
        preg_match_all('/([a-zA-Z_:][a-zA-Z0-9_:.-]*)\s*(?:=\s*("([^"]*)"|\'([^\']*)\'|([^\s"\'>]+)))?/', $rawAttrs, $am, PREG_SET_ORDER);
        foreach ($am as $a) {
            $an = strtolower($a[1]);
            $av = isset($a[3]) && $a[3] !== '' ? $a[3] : (isset($a[4]) && $a[4] !== '' ? $a[4] : (isset($a[5]) ? $a[5] : ''));
            if ($an === 'class' || $an === 'id') {
                $attrs .= ' ' . $an . '="' . traice_geo_esc($av) . '"';
            } elseif ($name === 'a' && $an === 'href' && preg_match('/^(https?:|mailto:|tel:|\/|#|\.\.?\/)/i', trim($av))) {
                $href = trim($av);
                $attrs .= ' href="' . traice_geo_esc($href) . '"';
            } elseif ($name === 'a' && $an === 'title') {
                $attrs .= ' title="' . traice_geo_esc($av) . '"';
            }
        }
        if ($name === 'a' && preg_match('/^https?:/i', $href)) {
            $attrs .= ' rel="noopener"';
        }
        $out .= '<' . $name . $attrs . '>';
        if ($name !== 'br') {
            $open[] = $name;
        }
    }
    if ($skip === null) {
        $out .= $text(substr($html, $last));
    }
    while ($open) {
        $out .= '</' . array_pop($open) . '>';
    }
    return $out;
}

function traice_geo_head_html($r) {
    $html = '<meta name="traice-geo" content="wordpress ' . TRAICE_GEO_VERSION . '" data-traice="marker">';
    foreach ($r['meta'] as $k => $v) {
        $html .= '<meta ' . traice_geo_meta_attr($k) . '="' . traice_geo_esc($k) . '" content="' . traice_geo_esc($v) . '" data-traice="meta">';
    }
    foreach ($r['jsonld'] as $j) {
        $html .= '<script type="application/ld+json" data-traice="' . traice_geo_esc($j['id']) . '">' . traice_geo_json_for_script($j['data']) . '</script>';
    }
    return $html;
}

/**
 * Applica la configurazione all'HTML completo della pagina (lato server).
 * - titolo e meta: sostituiti nel <head>
 * - dati strutturati: aggiunti prima di </head>
 * - blocchi: inseriti per selettori semplici (main, body, article, footer, #id, .classe);
 *   gli altri li inserisce il tag JavaScript, che non crea doppioni.
 */
function traice_geo_apply_html($html, $r) {
    if (stripos($html, '</head>') === false) {
        return $html;
    }
    if ($r['title'] !== null) {
        // $ e \ nel titolo non devono essere letti come riferimenti della regex
        $title = '<title>' . traice_geo_esc($r['title']) . '</title>';
        $count = 0;
        $html = preg_replace_callback('#<title\b[^>]*>.*?</title>#is', function () use ($title) { return $title; }, $html, 1, $count);
        if (!$count) {
            $html = preg_replace_callback('#</head>#i', function () use ($title) { return $title . '</head>'; }, $html, 1);
        }
    }
    foreach (array_keys($r['meta']) as $k) {
        $attr = traice_geo_meta_attr($k);
        $html = preg_replace('#<meta\b[^>]*\b' . $attr . '\s*=\s*["\']' . preg_quote($k, '#') . '["\'][^>]*>\s*#i', '', $html);
    }
    $head = traice_geo_head_html($r);
    $html = preg_replace_callback('#</head>#i', function () use ($head) { return $head . '</head>'; }, $html, 1);

    foreach ($r['blocks'] as $b) {
        $html = traice_geo_insert_block($html, $b);
    }
    return $html;
}

function traice_geo_insert_block($html, $b) {
    $target = trim((string) $b['target']);
    $position = isset($b['position']) ? $b['position'] : 'beforeend';
    $block = '<div class="traice-block" data-traice-block="' . traice_geo_esc($b['id']) . '">' . traice_geo_sanitize_html(isset($b['html']) ? $b['html'] : '') . '</div>';
    // selettori semplici: tag, #id, .classe, tag#id, tag.classe
    if (!preg_match('/^([a-z][a-z0-9-]*)?(?:#([A-Za-z0-9_-]+)|\.([A-Za-z0-9_-]+))?$/', $target, $sel) || $target === '') {
        return $html;
    }
    $tag = isset($sel[1]) && $sel[1] !== '' ? $sel[1] : '[a-z][a-z0-9-]*';
    if (!empty($sel[2])) {
        $attr = '\bid\s*=\s*["\']' . preg_quote($sel[2], '#') . '["\']';
    } elseif (!empty($sel[3])) {
        $attr = '\bclass\s*=\s*["\'][^"\']*\b' . preg_quote($sel[3], '#') . '\b[^"\']*["\']';
    } else {
        $attr = '';
    }
    $openRe = '#<(' . $tag . ')\b(?=[^>]*' . $attr . ')[^>]*>#i';
    if (!preg_match($openRe, $html, $om, PREG_OFFSET_CAPTURE)) {
        return $html;
    }
    $openStart = $om[0][1];
    $openEnd = $openStart + strlen($om[0][0]);
    $tagName = strtolower($om[1][0]);
    if ($position === 'beforebegin') {
        return substr($html, 0, $openStart) . $block . substr($html, $openStart);
    }
    if ($position === 'afterbegin') {
        return substr($html, 0, $openEnd) . $block . substr($html, $openEnd);
    }
    // beforeend / afterend: solo per elementi che non si annidano
    if (!in_array($tagName, array('body', 'main', 'footer', 'header', 'article', 'aside', 'nav'), true)) {
        return $html;
    }
    $close = stripos($html, '</' . $tagName . '>', $openEnd);
    if ($close === false) {
        return $html;
    }
    if ($position === 'afterend') {
        $after = $close + strlen('</' . $tagName . '>');
        return substr($html, 0, $after) . $block . substr($html, $after);
    }
    return substr($html, 0, $close) . $block . substr($html, $close);
}
