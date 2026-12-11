<?php
// api.php : toutes les opérations du site passent par ce fichier.
// Le site envoie des requêtes JSON ; ce fichier parle à MySQL (requêtes préparées).
session_set_cookie_params(array('httponly' => true, 'samesite' => 'Lax'));
session_start();
header('Content-Type: application/json; charset=utf-8');
header('X-Content-Type-Options: nosniff');
require __DIR__ . '/../config/database.php';

function out($data, $code = 200) {
    http_response_code($code);
    echo json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_PARTIAL_OUTPUT_ON_ERROR);
    exit;
}

try {
    $db = new PDO('mysql:host=' . DB_HOST . ';dbname=' . DB_NAME . ';charset=utf8mb4', DB_USER, DB_PASS, array(
        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
    ));
} catch (Exception $e) {
    out(array('err' => 'Connexion à la base impossible. Vérifiez que MySQL est démarré dans XAMPP et le fichier config.php.'), 500);
}

function q($sql, $p = array()) {
    global $db;
    $s = $db->prepare($sql);
    $s->execute($p);
    return $s;
}
function g($a, $k) { return (is_array($a) && isset($a[$k])) ? $a[$k] : null; }
function nul($v) {
    if (is_string($v)) $v = trim($v);
    return ($v === '' || $v === null) ? null : $v;
}
function cid($n) {
    $r = q('SELECT id FROM classes WHERE nom = ?', array($n))->fetch();
    if (!$r) throw new Exception('Classe introuvable : ' . $n);
    return $r['id'];
}
function mid($n) {
    $r = q('SELECT id FROM matieres WHERE nom = ?', array($n))->fetch();
    if (!$r) throw new Exception('Matière introuvable : ' . $n);
    return $r['id'];
}
function mid_or_null($n) { return nul($n) === null ? null : mid($n); }
function elv($r) {
    return array(
        'id' => (int) $r['id'], 'nom' => $r['nom'], 'cl' => $r['cl'],
        'mat' => $r['matricule'] === null ? '' : $r['matricule'],
        'sx' => $r['sexe'] === null ? '' : $r['sexe'],
        'dn' => $r['date_naissance'] === null ? '' : $r['date_naissance'],
        'ln' => $r['lieu_naissance'] === null ? '' : $r['lieu_naissance'],
        'pa' => $r['parent'] === null ? '' : $r['parent'],
        'tel' => $r['telephone'] === null ? '' : $r['telephone'],
        'ad' => $r['adresse'] === null ? '' : $r['adresse'],
        'ph' => $r['photo'] === null ? '' : $r['photo'],
    );
}

$in = json_decode(file_get_contents('php://input'), true);
if (!is_array($in)) $in = array();
$a = isset($in['a']) ? $in['a'] : 'status';
if (empty($_SESSION['csrf'])) $_SESSION['csrf'] = bin2hex(random_bytes(16));
$nb = (int) q('SELECT COUNT(*) c FROM utilisateurs')->fetch()['c'];

// ---------- Connexion ----------
if ($a === 'status') {
    out(array('setup' => $nb === 0, 'user' => isset($_SESSION['u']) ? $_SESSION['u'] : null, 'csrf' => $_SESSION['csrf']));
}
if ($a === 'setup') {
    if ($nb > 0) out(array('err' => 'Un compte existe déjà.'), 403);
    $nom = trim((string) g($in, 'nom')); $idf = trim((string) g($in, 'id')); $pw = (string) g($in, 'pw');
    if ($nom === '' || $idf === '' || strlen($pw) < 8) out(array('err' => 'Nom, identifiant et mot de passe (8 caractères minimum) sont obligatoires.'), 400);
    q('INSERT INTO utilisateurs (nom, identifiant, mot_de_passe) VALUES (?,?,?)', array($nom, $idf, password_hash($pw, PASSWORD_DEFAULT)));
    $uid = (int) $db->lastInsertId();
    session_regenerate_id(true);
    $_SESSION['u'] = $nom; $_SESSION['uid'] = $uid; $_SESSION['csrf'] = bin2hex(random_bytes(16));
    out(array('user' => $nom, 'csrf' => $_SESSION['csrf']));
}
if ($a === 'login') {
    $r = q('SELECT id, nom, mot_de_passe FROM utilisateurs WHERE identifiant = ?', array(trim((string) g($in, 'id'))))->fetch();
    if (!$r || !password_verify((string) g($in, 'pw'), $r['mot_de_passe'])) {
        usleep(600000);
        out(array('err' => 'Identifiant ou mot de passe incorrect.'), 401);
    }
    session_regenerate_id(true);
    $_SESSION['u'] = $r['nom']; $_SESSION['uid'] = (int) $r['id']; $_SESSION['csrf'] = bin2hex(random_bytes(16));
    out(array('user' => $r['nom'], 'csrf' => $_SESSION['csrf']));
}

// ---------- Tout le reste exige d'être connecté ----------
if (empty($_SESSION['u'])) out(array('err' => 'auth'), 401);
$tok = isset($_SERVER['HTTP_X_CSRF']) ? $_SERVER['HTTP_X_CSRF'] : '';
if (!hash_equals($_SESSION['csrf'], $tok)) out(array('err' => 'Session expirée, rechargez la page.'), 403);

if ($a === 'logout') {
    $_SESSION = array();
    session_destroy();
    out(array('ok' => 1));
}

if ($a === 'adduser') {
    $nom = trim((string) g($in, 'nom')); $idf = trim((string) g($in, 'id')); $pw = (string) g($in, 'pw');
    if ($nom === '' || $idf === '' || strlen($pw) < 8) out(array('err' => 'Nom, identifiant et mot de passe (8 caractères minimum) sont obligatoires.'), 400);
    try {
        q('INSERT INTO utilisateurs (nom, identifiant, mot_de_passe) VALUES (?,?,?)', array($nom, $idf, password_hash($pw, PASSWORD_DEFAULT)));
    } catch (Exception $e) {
        out(array('err' => 'Cet identifiant existe déjà.'), 400);
    }
    out(array('ok' => 1));
}
if ($a === 'deluser') {
    $id = (int) g($in, 'id');
    if ($id === (int) $_SESSION['uid']) out(array('err' => 'Vous ne pouvez pas supprimer votre propre compte.'), 400);
    q('DELETE FROM utilisateurs WHERE id = ?', array($id));
    out(array('ok' => 1));
}

// ---------- Chargement de toutes les données ----------
if ($a === 'load') {
    $F = array('cfg' => array(), 'classes' => array(), 'mat' => array(), 'mc' => array(), 'eleves' => array(),
        'ens' => array(), 'aff' => array(), 'paie' => array(), 'notes' => array(), 'abs' => array(),
        'appel' => array(), 'dec' => array(), 'cren' => array(), 'edt' => array());

    foreach (q('SELECT cle, valeur FROM parametres') as $r) $F['cfg'][$r['cle']] = $r['valeur'];
    foreach (q('SELECT id, nom, frais FROM classes WHERE supprime_le IS NULL ORDER BY id') as $r)
        $F['classes'][$r['id']] = array('nom' => $r['nom'], 'frais' => (int) $r['frais']);
    foreach (q('SELECT nom FROM matieres WHERE supprime_le IS NULL ORDER BY id') as $r) $F['mat'][$r['nom']] = 1;
    foreach (q('SELECT c.nom cn, m.nom mn, cm.coefficient co FROM classe_matieres cm
                JOIN classes c ON c.id = cm.classe_id JOIN matieres m ON m.id = cm.matiere_id
                WHERE c.supprime_le IS NULL AND m.supprime_le IS NULL ORDER BY c.id, m.id') as $r)
        $F['mc'][$r['cn'] . '|' . $r['mn']] = (float) $r['co'];
    foreach (q('SELECT e.*, c.nom cl FROM eleves e JOIN classes c ON c.id = e.classe_id
                WHERE e.supprime_le IS NULL AND c.supprime_le IS NULL') as $r)
        $F['eleves'][$r['id']] = elv($r);
    foreach (q('SELECT e.id, e.nom, e.telephone, m.nom mat FROM enseignants e
                LEFT JOIN matieres m ON m.id = e.matiere_id WHERE e.supprime_le IS NULL ORDER BY e.nom') as $r)
        $F['ens'][$r['id']] = array('nom' => $r['nom'], 'mat' => $r['mat'] === null ? '' : $r['mat'], 'tel' => $r['telephone'] === null ? '' : $r['telephone']);
    foreach (q('SELECT a.enseignant_id e, c.nom c FROM affectations a
                JOIN classes c ON c.id = a.classe_id JOIN enseignants t ON t.id = a.enseignant_id
                WHERE c.supprime_le IS NULL AND t.supprime_le IS NULL') as $r)
        $F['aff'][$r['e'] . '|' . $r['c']] = 1;
    foreach (q('SELECT * FROM paiements WHERE supprime_le IS NULL ORDER BY id') as $r)
        $F['paie'][$r['id']] = array('id' => (int) $r['id'], 'el' => (int) $r['eleve_id'], 'm' => (int) $r['montant'],
            'mode' => $r['mode'], 'ref' => $r['reference'] === null ? '' : $r['reference'], 'd' => $r['date_paiement']);
    foreach (q('SELECT n.eleve_id, m.nom mn, n.trimestre, n.type, n.valeur FROM notes n JOIN matieres m ON m.id = n.matiere_id') as $r)
        $F['notes'][$r['eleve_id'] . '|' . $r['mn'] . '|' . $r['trimestre'] . '|' . ($r['type'] === 'examen' ? 'e' : 'c')] = (float) $r['valeur'];
    foreach (q('SELECT eleve_id, date_jour, type, motif FROM absences') as $r)
        $F['abs'][$r['date_jour'] . '|' . $r['eleve_id']] = array('t' => $r['type'] === 'retard' ? 'R' : 'A', 'm' => $r['motif']);
    foreach (q('SELECT c.nom, a.date_jour FROM appels a JOIN classes c ON c.id = a.classe_id WHERE c.supprime_le IS NULL') as $r)
        $F['appel'][$r['date_jour'] . '|' . $r['nom']] = 1;
    foreach (q('SELECT eleve_id, decision FROM decisions') as $r) $F['dec'][$r['eleve_id']] = $r['decision'];
    foreach (q('SELECT c.nom, k.ordre, k.libelle FROM creneaux k JOIN classes c ON c.id = k.classe_id WHERE c.supprime_le IS NULL') as $r)
        $F['cren'][$r['nom'] . '|' . $r['ordre']] = $r['libelle'];
    foreach (q('SELECT c.nom cn, e.jour, e.creneau, m.nom mn FROM emploi_du_temps e
                JOIN classes c ON c.id = e.classe_id JOIN matieres m ON m.id = e.matiere_id WHERE c.supprime_le IS NULL') as $r)
        $F['edt'][$r['cn'] . '|' . $r['jour'] . '|' . $r['creneau']] = $r['mn'];

    // Corbeille : tout ce qui a été supprimé mais pas encore effacé définitivement
    $T = array();
    foreach (q('SELECT e.*, c.nom cl FROM eleves e JOIN classes c ON c.id = e.classe_id WHERE e.supprime_le IS NOT NULL') as $r)
        $T[] = array('k' => 'eleves', 'id' => (int) $r['id'], 'at' => $r['supprime_le'], 'lbl' => $r['nom'], 'o' => elv($r));
    foreach (q('SELECT e.id, e.nom, e.telephone, m.nom mat, e.supprime_le FROM enseignants e
                LEFT JOIN matieres m ON m.id = e.matiere_id WHERE e.supprime_le IS NOT NULL') as $r) {
        $cl = array();
        foreach (q('SELECT c.nom FROM affectations a JOIN classes c ON c.id = a.classe_id WHERE a.enseignant_id = ?', array($r['id'])) as $x) $cl[] = $x['nom'];
        $T[] = array('k' => 'ens', 'id' => (int) $r['id'], 'at' => $r['supprime_le'], 'lbl' => $r['nom'],
            'o' => array('id' => (int) $r['id'], 'nom' => $r['nom'], 'mat' => $r['mat'] === null ? '' : $r['mat'], 'tel' => $r['telephone'] === null ? '' : $r['telephone'], 'cl' => $cl));
    }
    foreach (q('SELECT p.*, e.nom en FROM paiements p JOIN eleves e ON e.id = p.eleve_id WHERE p.supprime_le IS NOT NULL') as $r)
        $T[] = array('k' => 'paie', 'id' => (int) $r['id'], 'at' => $r['supprime_le'], 'lbl' => $r['en'] . ' – ' . $r['montant'] . ' FCFA',
            'o' => array('id' => (int) $r['id'], 'el' => (int) $r['eleve_id'], 'm' => (int) $r['montant'], 'mode' => $r['mode'],
                'ref' => $r['reference'] === null ? '' : $r['reference'], 'd' => $r['date_paiement']));
    foreach (q('SELECT id, nom, frais, supprime_le FROM classes WHERE supprime_le IS NOT NULL') as $r) {
        $mc = array(); $sl = array(); $ec = array();
        foreach (q('SELECT m.nom, cm.coefficient FROM classe_matieres cm JOIN matieres m ON m.id = cm.matiere_id
                    WHERE cm.classe_id = ? AND m.supprime_le IS NULL ORDER BY m.id', array($r['id'])) as $x) $mc[$x['nom']] = (float) $x['coefficient'];
        foreach (q('SELECT ordre, libelle FROM creneaux WHERE classe_id = ? ORDER BY ordre', array($r['id'])) as $x) $sl[] = $x['libelle'];
        foreach (q('SELECT e.jour, e.creneau, m.nom FROM emploi_du_temps e JOIN matieres m ON m.id = e.matiere_id WHERE e.classe_id = ?', array($r['id'])) as $x)
            $ec[$x['jour'] . '|' . $x['creneau']] = $x['nom'];
        $T[] = array('k' => 'classes', 'id' => (int) $r['id'], 'at' => $r['supprime_le'], 'lbl' => $r['nom'],
            'o' => array('c' => array('id' => (int) $r['id'], 'nom' => $r['nom'], 'frais' => (int) $r['frais']), 'mc' => $mc, 'edt' => array('sl' => $sl, 'c' => $ec)));
    }
    foreach (q('SELECT id, nom, supprime_le FROM matieres WHERE supprime_le IS NOT NULL') as $r) {
        $co = array();
        foreach (q('SELECT c.nom, cm.coefficient FROM classe_matieres cm JOIN classes c ON c.id = cm.classe_id
                    WHERE cm.matiere_id = ? AND c.supprime_le IS NULL ORDER BY c.id', array($r['id'])) as $x) $co[$x['nom']] = (float) $x['coefficient'];
        $T[] = array('k' => 'mat', 'id' => $r['nom'], 'at' => $r['supprime_le'], 'lbl' => $r['nom'], 'o' => array('nom' => $r['nom'], 'coefs' => $co));
    }
    usort($T, function ($x, $y) { return strcmp($y['at'], $x['at']); });

    $users = q('SELECT id, nom, identifiant FROM utilisateurs ORDER BY id')->fetchAll();
    out(array('F' => $F, 'trash' => $T, 'users' => $users, 'me' => (int) $_SESSION['uid']));
}

// ---------- Enregistrement des modifications ----------
$ORDRE = array('cfg', 'classes', 'mat', 'mc', 'eleves', 'ens', 'aff', 'paie', 'notes', 'abs', 'appel', 'dec', 'cren', 'edt');

function appliquer($t, $op, $k, $v) {
    $set = ($op === 'set');
    switch ($t) {
    case 'cfg':
        if ($set) q('INSERT INTO parametres (cle, valeur) VALUES (?,?) ON DUPLICATE KEY UPDATE valeur = VALUES(valeur)', array($k, (string) $v));
        else q('DELETE FROM parametres WHERE cle = ?', array($k));
        break;
    case 'classes':
        if ($set) q('INSERT INTO classes (id, nom, frais) VALUES (?,?,?) ON DUPLICATE KEY UPDATE nom = VALUES(nom), frais = VALUES(frais), supprime_le = NULL',
            array($k, g($v, 'nom'), (int) g($v, 'frais')));
        else q('UPDATE classes SET supprime_le = NOW() WHERE id = ?', array($k));
        break;
    case 'mat':
        if ($set) q('INSERT INTO matieres (nom) VALUES (?) ON DUPLICATE KEY UPDATE supprime_le = NULL', array($k));
        else q('UPDATE matieres SET supprime_le = NOW() WHERE nom = ?', array($k));
        break;
    case 'mc':
        list($c, $m) = explode('|', $k, 2);
        if ($set) q('INSERT INTO classe_matieres (classe_id, matiere_id, coefficient) VALUES (?,?,?) ON DUPLICATE KEY UPDATE coefficient = VALUES(coefficient)',
            array(cid($c), mid($m), (float) $v));
        else q('DELETE cm FROM classe_matieres cm JOIN classes c ON c.id = cm.classe_id JOIN matieres m ON m.id = cm.matiere_id
                WHERE c.nom = ? AND m.nom = ? AND c.supprime_le IS NULL AND m.supprime_le IS NULL', array($c, $m));
        break;
    case 'eleves':
        if ($set) q('INSERT INTO eleves (id, matricule, nom, sexe, date_naissance, lieu_naissance, parent, telephone, adresse, photo, classe_id)
                     VALUES (?,?,?,?,?,?,?,?,?,?,?) ON DUPLICATE KEY UPDATE matricule = VALUES(matricule), nom = VALUES(nom), sexe = VALUES(sexe),
                     date_naissance = VALUES(date_naissance), lieu_naissance = VALUES(lieu_naissance), parent = VALUES(parent),
                     telephone = VALUES(telephone), adresse = VALUES(adresse), photo = VALUES(photo), classe_id = VALUES(classe_id), supprime_le = NULL',
            array($k, nul(g($v, 'mat')), g($v, 'nom'), nul(g($v, 'sx')), nul(g($v, 'dn')), nul(g($v, 'ln')), nul(g($v, 'pa')),
                nul(g($v, 'tel')), nul(g($v, 'ad')), nul(g($v, 'ph')), cid(g($v, 'cl'))));
        else q('UPDATE eleves SET supprime_le = NOW() WHERE id = ?', array($k));
        break;
    case 'ens':
        if ($set) q('INSERT INTO enseignants (id, nom, telephone, matiere_id) VALUES (?,?,?,?)
                     ON DUPLICATE KEY UPDATE nom = VALUES(nom), telephone = VALUES(telephone), matiere_id = VALUES(matiere_id), supprime_le = NULL',
            array($k, g($v, 'nom'), nul(g($v, 'tel')), mid_or_null(g($v, 'mat'))));
        else q('UPDATE enseignants SET supprime_le = NOW() WHERE id = ?', array($k));
        break;
    case 'aff':
        list($e, $c) = explode('|', $k, 2);
        if ($set) q('INSERT IGNORE INTO affectations (enseignant_id, classe_id) VALUES (?,?)', array($e, cid($c)));
        else q('DELETE a FROM affectations a JOIN classes c ON c.id = a.classe_id JOIN enseignants t ON t.id = a.enseignant_id
                WHERE a.enseignant_id = ? AND c.nom = ? AND c.supprime_le IS NULL AND t.supprime_le IS NULL', array($e, $c));
        break;
    case 'paie':
        if ($set) q('INSERT INTO paiements (id, eleve_id, montant, mode, reference, date_paiement) VALUES (?,?,?,?,?,?)
                     ON DUPLICATE KEY UPDATE montant = VALUES(montant), mode = VALUES(mode), reference = VALUES(reference),
                     date_paiement = VALUES(date_paiement), supprime_le = NULL',
            array($k, g($v, 'el'), (int) g($v, 'm'), g($v, 'mode'), nul(g($v, 'ref')), g($v, 'd')));
        else q('UPDATE paiements SET supprime_le = NOW() WHERE id = ?', array($k));
        break;
    case 'notes':
        $p = explode('|', $k);
        if (count($p) !== 4) throw new Exception('Clé de note invalide');
        $type = ($p[3] === 'e') ? 'examen' : 'classe';
        if ($set) q('INSERT INTO notes (eleve_id, matiere_id, trimestre, type, valeur) VALUES (?,?,?,?,?) ON DUPLICATE KEY UPDATE valeur = VALUES(valeur)',
            array($p[0], mid($p[1]), (int) $p[2], $type, (float) $v));
        else q('DELETE FROM notes WHERE eleve_id = ? AND matiere_id = ? AND trimestre = ? AND type = ?', array($p[0], mid($p[1]), (int) $p[2], $type));
        break;
    case 'abs':
        list($d, $e) = explode('|', $k, 2);
        if ($set) {
            $m = g($v, 'm');
            q('INSERT INTO absences (eleve_id, date_jour, type, motif) VALUES (?,?,?,?) ON DUPLICATE KEY UPDATE type = VALUES(type), motif = VALUES(motif)',
                array($e, $d, g($v, 't') === 'R' ? 'retard' : 'absence', $m ? $m : 'Sans motif connu'));
        } else q('DELETE FROM absences WHERE eleve_id = ? AND date_jour = ?', array($e, $d));
        break;
    case 'appel':
        list($d, $c) = explode('|', $k, 2);
        if ($set) q('INSERT IGNORE INTO appels (classe_id, date_jour) VALUES (?,?)', array(cid($c), $d));
        else q('DELETE ap FROM appels ap JOIN classes c ON c.id = ap.classe_id WHERE ap.date_jour = ? AND c.nom = ?', array($d, $c));
        break;
    case 'dec':
        if ($set) q('INSERT INTO decisions (eleve_id, decision) VALUES (?,?) ON DUPLICATE KEY UPDATE decision = VALUES(decision)',
            array($k, $v === 'Redouble' ? 'Redouble' : 'Admis'));
        else q('DELETE FROM decisions WHERE eleve_id = ?', array($k));
        break;
    case 'cren':
        list($c, $o) = explode('|', $k, 2);
        if ($set) q('INSERT INTO creneaux (classe_id, ordre, libelle) VALUES (?,?,?) ON DUPLICATE KEY UPDATE libelle = VALUES(libelle)',
            array(cid($c), (int) $o, (string) $v));
        else q('DELETE k FROM creneaux k JOIN classes c ON c.id = k.classe_id WHERE c.nom = ? AND k.ordre = ? AND c.supprime_le IS NULL', array($c, (int) $o));
        break;
    case 'edt':
        $p = explode('|', $k);
        if (count($p) !== 3) throw new Exception('Clé d\'emploi du temps invalide');
        if ($set) q('INSERT INTO emploi_du_temps (classe_id, jour, creneau, matiere_id) VALUES (?,?,?,?) ON DUPLICATE KEY UPDATE matiere_id = VALUES(matiere_id)',
            array(cid($p[0]), (int) $p[1], (int) $p[2], mid($v)));
        else q('DELETE e FROM emploi_du_temps e JOIN classes c ON c.id = e.classe_id WHERE c.nom = ? AND e.jour = ? AND e.creneau = ? AND c.supprime_le IS NULL',
            array($p[0], (int) $p[1], (int) $p[2]));
        break;
    }
}

if ($a === 'sync') {
    $ops = (isset($in['ops']) && is_array($in['ops'])) ? $in['ops'] : array();
    foreach ($ops as $o) {
        if (!isset($o['t']) || !in_array($o['t'], $ORDRE, true) || !isset($o['k']) || !isset($o['op'])) out(array('err' => 'Opération invalide.'), 400);
    }
    usort($ops, function ($x, $y) use ($ORDRE) {
        return array_search($x['t'], $ORDRE) - array_search($y['t'], $ORDRE);
    });
    try {
        $db->beginTransaction();
        foreach ($ops as $o) appliquer($o['t'], $o['op'], (string) $o['k'], isset($o['v']) ? $o['v'] : null);
        $db->commit();
        out(array('ok' => 1));
    } catch (Exception $e) {
        if ($db->inTransaction()) $db->rollBack();
        if ($e->getCode() == 23000) out(array('err' => 'Valeur en double (matricule, nom de classe ou de matière déjà utilisé, y compris dans la corbeille).'), 400);
        out(array('err' => 'Erreur d\'enregistrement : ' . $e->getMessage()), 400);
    }
}

// ---------- Suppression définitive (depuis la corbeille) ----------
if ($a === 'purge') {
    $map = array('eleves' => array('eleves', 'id'), 'ens' => array('enseignants', 'id'), 'paie' => array('paiements', 'id'),
        'classes' => array('classes', 'id'), 'mat' => array('matieres', 'nom'));
    $k = (string) g($in, 'k');
    if (!isset($map[$k])) out(array('err' => 'Type inconnu.'), 400);
    try {
        q('DELETE FROM ' . $map[$k][0] . ' WHERE ' . $map[$k][1] . ' = ? AND supprime_le IS NOT NULL', array(g($in, 'id')));
        out(array('ok' => 1));
    } catch (Exception $e) {
        out(array('err' => 'Suppression définitive impossible : des éléments y sont encore liés (par exemple des élèves dans cette classe).'), 400);
    }
}

out(array('err' => 'Action inconnue.'), 400);