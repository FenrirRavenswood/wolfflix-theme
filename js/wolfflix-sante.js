/* WolfFlix — « Santé du serveur » (#/home?wf=sante), administrateurs seulement.
   Données : extension WolfFlix 0.7+ (bilan toutes les 6 heures, ou à la demande).
     · alertes : dossiers disparus des bibliothèques (avec la date) ;
     · place sur chaque disque ;
     · à réencoder en priorité (gros fichiers non HEVC) et gain estimé ;
     · affiches manquantes, titres non identifiés, doublons, films sans VF ou à VF à vérifier (écoute : js/wolfflix-ecoute.js), pas en HD ;
     · sous-titres français complets / forcés manquants ou en double, retrait d'une piste sans réencoder (extension 0.10+) ;
     · journal d'activité (0.8+) : lectures en cours et passées, qui transcode et pourquoi ;
     · réglages à vérifier (clés, couvertures des livres…) et gardien des sagas et cycles (0.9+). */
(function () {
    'use strict';
    if (window.__wfSante) return;
    window.__wfSante = true;

    var html = document.documentElement;
    var admin = null;

    function api() {
        var a = window.ApiClient;
        return a && a.getCurrentUserId && a.getCurrentUserId() ? a : null;
    }
    function json(chemin, q) {
        var u = api().getUrl(chemin, q);
        var f = window.WolfFlix && window.WolfFlix.requete;
        return f ? f(function () { return api().getJSON(u); }) : api().getJSON(u);
    }
    function esc(t) {
        return String(t == null ? '' : t).replace(/[&<>"']/g, function (c) {
            return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
        });
    }
    function go(o) {
        if (!o) return '0 Go';
        return o >= 1e12 ? (o / 1e12).toFixed(2).replace('.', ',') + ' To' : Math.round(o / 1e9).toLocaleString('fr-FR') + ' Go';
    }
    function lien(id) {
        var a = api();
        return '#/details?id=' + id + (a && a.serverId ? '&serverId=' + a.serverId() : '');
    }
    function hautEntete() {
        // Gardée par le cœur (pas de nouvelle mesure de la page à chaque passage)
        if (window.WolfFlix && window.WolfFlix.hautEntete) return window.WolfFlix.hautEntete();
        var b = document.querySelector('.MuiAppBar-root');
        return (b ? Math.round(b.getBoundingClientRect().bottom) : 64) + 'px';
    }

    // Lien « Santé » dans la barre et sur l'accueil : seulement pour un administrateur
    var adminDe = null;
    function verifierAdmin() {
        if (!api()) return;
        // Autre compte connecté sans recharger la page : on revérifie (le lien Santé ne doit pas rester affiché)
        var u0 = api().getCurrentUserId();
        if (adminDe !== u0) { adminDe = u0; admin = null; html.classList.remove('wf-admin'); }
        if (admin !== null) return;
        admin = false;
        api().getCurrentUser().then(function (u) {
            if (adminDe !== u0) return;
            admin = !!(u && u.Policy && u.Policy.IsAdministrator);
            html.classList.toggle('wf-admin', admin);
        }).catch(function () { admin = null; });
    }

    /* ---------- Rendu ---------- */
    var ICONES = { Movie: 'movie', Series: 'tv', BoxSet: 'collections_bookmark', Book: 'menu_book' };
    function liste(elements, total, vide, pistes) {
        if (!elements || !elements.length) return '<p class="wf-vide">' + vide + '</p>';
        return '<ul class="wf-sa-liste' + (pistes ? ' wf-sa-liste-pistes' : '') + '">' + elements.map(function (e) {
            return '<li' + (pistes ? ' data-film="' + e.Id + '"' : '') + '><span class="material-icons ' + (ICONES[e.Type] || 'description') + '" aria-hidden="true"></span>' +
                '<a href="' + lien(e.Id) + '">' + esc(e.Nom) + '</a>' +
                (e.Taille ? '<b>' + go(e.Taille) + '</b>' : '') +
                (e.Detail ? '<small>' + esc(e.Detail) + '</small>' : '') +
                (pistes && e.Pistes && e.Pistes.length ? pistesHtml(e, pistes) : '') + '</li>';
        }).join('') + '</ul>' + (total > elements.length ? '<p class="wf-aide">… et ' + (total - elements.length) + ' autres.</p>' : '');
    }

    /* ---------- Pistes (VF, sous-titres) ---------- */
    var LANGUES = { fre: 'français', eng: 'anglais', spa: 'espagnol', ger: 'allemand', ita: 'italien', jpn: 'japonais', kor: 'coréen', chi: 'chinois',
        rus: 'russe', por: 'portugais', dut: 'néerlandais', autre: 'autre langue', vo: 'VO (pas la VF)' };
    var SOURCES = { titre: 'd\'après le titre de la piste', nom: 'd\'après le nom du fichier', deduction: 'déduite (VO notée à côté)', ecoute: 'reconnue à l\'écoute',
        manuel: 'choisie à la main', texte: 'lue dans le texte' };
    var CLASSES = { complet: 'complet', force: 'forcé', sdh: 'sourds et malentendants', '?': 'pas encore analysé' };
    function nomLangue(p) {
        if (!p.Langue) return 'langue non notée';
        return (LANGUES[p.Langue] || p.Langue) + (p.Source && SOURCES[p.Source] ? ' (' + SOURCES[p.Source] + ')' : '');
    }
    function pistesHtml(e, mode) {
        return '<ul class="wf-sa-pistes">' + e.Pistes.map(function (p) {
            var t = mode === 'audio'
                ? 'Piste ' + p.Index + ' · ' + esc(p.Codec || '?') + (p.Canaux ? ' ' + (p.Canaux >= 6 ? (p.Canaux - 1) + '.1' : p.Canaux === 2 ? 'stéréo' : p.Canaux + ' canaux') : '') +
                  ' · <b>' + esc(nomLangue(p)) + '</b>' + (p.Titre ? ' · « ' + esc(p.Titre) + ' »' : '')
                : 'Piste ' + p.Index + ' · ' + esc(p.Codec || '?') + (p.Externe ? ' (fichier à part)' : '') + ' · <b>' + esc(nomLangue(p)) + '</b> · ' +
                  esc(CLASSES[p.Classe] || p.Classe || '?') + (p.Repliques ? ' (' + p.Repliques + ' répliques)' : '') + (p.Titre ? ' · « ' + esc(p.Titre) + ' »' : '');
            var actions = '';
            if (mode === 'audio' && !p.Externe && (!p.Langue || /^(ecoute|deduction|nom|manuel)$/.test(p.Source))) {
                actions = '<button type="button" class="wf-btn wf-btn-sec" data-act="langue" data-id="' + e.Id + '" data-index="' + p.Index + '" data-langue="fre">C\'est la VF</button>' +
                    '<button type="button" class="wf-btn wf-btn-sec" data-act="langue" data-id="' + e.Id + '" data-index="' + p.Index + '" data-langue="vo">C\'est une VO</button>';
            } else if (mode === 'st') {
                actions = '<button type="button" class="wf-btn wf-btn-sec wf-sa-retirer" data-act="retirer" data-id="' + e.Id + '" data-index="' + p.Index + '" data-nom="' + esc(e.Nom) +
                    '" data-desc="' + esc('n° ' + p.Index + ' (' + (p.Codec || '?') + ', ' + nomLangue(p) + ', ' + (CLASSES[p.Classe] || '?') + ')') + '" data-externe="' + (p.Externe ? 1 : 0) + '">' +
                    '<span class="material-icons delete_outline" aria-hidden="true"></span> Retirer</button>';
            }
            return '<li><span>' + t + '</span>' + actions + '</li>';
        }).join('') + '</ul>';
    }
    function bloc(titre, icone, n, contenu, ouvert, classe) {
        return '<details class="wf-sa-bloc' + (classe ? ' ' + classe : '') + '"' + (ouvert ? ' open' : '') + '>' +
            '<summary><span class="material-icons ' + icone + '" aria-hidden="true"></span>' + titre +
            '<span class="wf-sa-n' + (n ? '' : ' wf-sa-zero') + '">' + n + '</span></summary>' + contenu + '</details>';
    }
    function rendu(el, r) {
        var d = r.donnees;
        var corps = el.querySelector('.wf-sa-corps');
        el.querySelector('.wf-page-compte').textContent = r.enCours ? 'Bilan en cours…' :
            d ? 'Dernier bilan : ' + new Date(d.Maj).toLocaleString('fr-FR') : 'Premier bilan en cours…';
        if (!d) { corps.innerHTML = '<p class="wf-vide">Le premier bilan prend une à deux minutes…</p>'; return; }
        var c = d.Compteurs || {};
        var out = '';
        // Alertes
        if (d.Alertes && d.Alertes.length) {
            out += '<section class="wf-sa-alertes"><header><span class="material-icons warning" aria-hidden="true"></span>' +
                '<b>' + d.Alertes.length + (d.Alertes.length > 1 ? ' dossiers ont disparu' : ' dossier a disparu') + ' des bibliothèques</b>' +
                '<button type="button" class="wf-btn wf-btn-sec" data-act="lues">Marquer comme vues</button></header><ul>' +
                d.Alertes.map(function (a) {
                    return '<li><time>' + new Date(a.Date).toLocaleString('fr-FR') + '</time><code>' + esc(a.Chemin) + '</code><small>' + esc(a.Bibliotheque) + '</small></li>';
                }).join('') + '</ul><p class="wf-aide">Contrôle toutes les 6 heures. Un dossier déplacé ou renommé apparaît aussi ici.</p></section>';
        } else {
            out += '<section class="wf-sa-ok"><span class="material-icons verified" aria-hidden="true"></span> Aucun dossier disparu depuis le dernier contrôle.</section>';
        }
        // Disques
        out += '<h2 class="wf-sa-titre">Disques</h2><div class="wf-sa-disques">' + (d.Disques || []).map(function (k) {
            var pris = k.Total - k.Libre;
            var pc = k.Total ? Math.round(pris / k.Total * 100) : 0;
            return '<div class="wf-sa-disque' + (pc >= 90 ? ' wf-sa-plein' : pc >= 80 ? ' wf-sa-presque' : '') + '">' +
                '<div class="wf-sa-disque-tete"><b>' + esc(k.Point) + '</b><span>' + go(k.Libre) + ' libres sur ' + go(k.Total) + '</span></div>' +
                '<div class="wf-sa-jauge"><span style="width:' + pc + '%"></span></div>' +
                '<small>' + pc + ' % utilisés · ' + esc((k.Bibliotheques || []).join(', ')) + '</small></div>';
        }).join('') + '</div>';
        // Compteurs
        out += '<div class="wf-sa-compteurs">' + [['movie', c.films, 'films'], ['tv', c.series, 'séries'], ['video_library', c.episodes, 'épisodes'],
            ['menu_book', c.livres, 'livres'], ['collections_bookmark', c.collections, 'collections']].map(function (x) {
            return '<div><span class="material-icons ' + x[0] + '" aria-hidden="true"></span><b>' + (x[1] || 0).toLocaleString('fr-FR') + '</b><span>' + x[2] + '</span></div>';
        }).join('') + '</div>';
        // Listes
        out += bloc('À réencoder en priorité', 'compress', c.aReencoder || 0,
            '<p class="wf-aide">Films lourds (plus de 1,2 Go par heure) qui ne sont pas encore en HEVC / AV1, les plus gros d\'abord. ' +
            'Gain estimé d\'après tes essais HandBrake (≈ un tiers) : <b>' + go(d.GainEstime) + '</b>.</p>' +
            liste(d.AReencoder, c.aReencoder, 'Rien à réencoder : bravo.'), false);
        out += bloc('Sans affiche', 'hide_image', c.sansAffiche || 0, liste(d.SansAffiche, c.sansAffiche, 'Toutes les fiches ont une affiche.'), false);
        out += bloc('Non identifiés', 'help', c.nonIdentifies || 0,
            '<p class="wf-aide">Films et séries sans identifiant TMDB / IMDb / TVDB : ni notes, ni « À venir », ni sagas possibles. Utilise « Identifier » sur leur fiche.</p>' +
            liste(d.NonIdentifies, c.nonIdentifies, 'Tout est identifié.'), false);
        out += bloc('Doublons', 'content_copy', c.doublons || 0,
            '<p class="wf-aide">Même film ou même série présent plusieurs fois (même identifiant TMDB / IMDb).</p>' +
            liste(d.Doublons, c.doublons, 'Aucun doublon.'), false);
        out += bloc('Films sans VF', 'record_voice_over', c.sansVf || 0,
            '<p class="wf-aide">Aucune piste audio française. La langue est prise dans le fichier, sinon dans le titre de la piste (VFF, VFQ, French…), ' +
            'le nom du fichier (FRENCH, TRUEFRENCH, MULTi…) ou reconnue à l\'écoute.</p>' +
            liste(d.SansVf, c.sansVf, 'Tous les films ont une VF.', 'audio'), false);
        if (d.VfAVerifier) {
            out += bloc('VF à vérifier', 'hearing', c.vfAVerifier || 0,
                '<p class="wf-aide">Pas de VF sûre, mais des pistes audio dont la langue n\'est pas notée dans le fichier. ' +
                'WolfFlix peut les <b>écouter</b> : 4 extraits de 30 secondes par piste, reconnus directement dans ce navigateur (23 Mo à télécharger la première fois). ' +
                'Tu peux aussi trancher à la main.</p>' +
                '<p class="wf-sa-actions"><button type="button" class="wf-btn wf-btn-pri" data-act="ecouter"><span class="material-icons hearing" aria-hidden="true"></span> Écouter les pistes inconnues</button></p>' +
                liste(d.VfAVerifier, c.vfAVerifier, 'Aucune piste à vérifier.', 'audio'), (c.vfAVerifier || 0) > 0);
            out += bloc('Pas en HD', 'hd', c.pasHd || 0,
                '<p class="wf-aide">Films en dessous du 1080p (720p compris), les plus petites définitions d\'abord.</p>' +
                liste(d.PasHd, c.pasHd, 'Tous les films sont en 1080p ou mieux.'), false);
            var attente = c.stEnAttente ? '<p class="wf-aide wf-sa-attente">' + c.stEnAttente + ' film(s) pas encore analysé(s) (répliques comptées, langue lue quand elle n\'est pas notée) : ' +
                'ils n\'apparaissent pas encore ci-dessous. L\'analyse tourne chaque nuit ; <button type="button" class="wf-btn wf-btn-sec" data-act="analyser-st">Analyser maintenant</button></p>' : '';
            var aideSt = '<p class="wf-aide">« Retirer » enlève la piste du fichier <b>sans réencoder</b> : le fichier est recopié tel quel sans cette piste (une à quelques minutes), ' +
                'vérifié, puis remplacé. La langue des pistes audio reconnues est écrite dans le fichier au passage.</p>';
            out += bloc('Sans sous-titres français complets', 'subtitles_off', c.sansStComplet || 0, attente + aideSt +
                liste(d.SansStComplet, c.sansStComplet, 'Tous les films analysés ont des sous-titres complets.', 'st'), false);
            out += bloc('Sans sous-titres français forcés', 'closed_caption_disabled', c.sansStForce || 0,
                '<p class="wf-aide">Les sous-titres forcés traduisent seulement les panneaux et les passages en langue étrangère : beaucoup de films n\'en ont pas besoin.</p>' +
                liste(d.SansStForce, c.sansStForce, 'Tous les films analysés ont des sous-titres forcés.', 'st'), false);
            out += bloc('Sous-titres en double', 'content_copy', c.stEnDouble || 0, aideSt +
                liste(d.StEnDouble, c.stEnDouble, 'Aucun film avec deux pistes complètes ou deux forcées.', 'st'), (c.stEnDouble || 0) > 0);
        }
        corps.innerHTML = out;
    }


    /* ---------- Écoute des pistes sans langue ---------- */
    var ecoute = null;
    function travail(el, html) {
        var z = el.querySelector('.wf-sa-travail');
        z.hidden = !html;
        z.innerHTML = html || '';
        return z;
    }
    function poster(chemin, q) {
        return api().ajax({ type: 'POST', url: api().getUrl(chemin, q) });
    }
    function echantillon(id, index, debut) {
        var u = api().getUrl('WolfFlix/Pistes/Echantillon/' + id, { index: index, debut: Math.round(debut) });
        return fetch(u, { headers: { 'X-Emby-Token': api().accessToken() } }).then(function (r) {
            if (r.status === 204) return null;
            if (!r.ok) throw new Error('extrait : erreur ' + r.status);
            return r.arrayBuffer();
        });
    }
    function chargerScript(chemin, globale) {
        if (window[globale]) return Promise.resolve(window[globale]);
        return new Promise(function (ok, ko) {
            var s = document.createElement('script');
            s.src = ((window.WolfFlix && window.WolfFlix.BASE) || 'https://cdn.jsdelivr.net/gh/FenrirRavenswood/wolfflix-theme@main/') + chemin;
            s.onload = function () { ok(window[globale]); };
            s.onerror = function () { ko(new Error('chargement ' + chemin)); };
            document.head.appendChild(s);
        });
    }
    /* Écoute d'une piste : 4 extraits répartis dans le film (plus 2 si c'est indécis).
       Une langue l'emporte si elle sort en tête d'au moins 2 extraits, avec plus de voix que les autres. */
    function ecouterPiste(moteur, p) {
        var duree = p.Duree > 600 ? p.Duree : 7200;
        var positions = [0.15, 0.35, 0.55, 0.75, 0.25, 0.65];
        var votes = {}, sommes = {}, faits = 0;
        function decision(fin) {
            var tri = Object.keys(votes).sort(function (a, b) { return votes[b] - votes[a] || sommes[b] - sommes[a]; });
            var a = tri[0], b = tri[1];
            if (a && votes[a] >= 2 && (!b || votes[a] > votes[b])) return { langue: a, confiance: sommes[a] / faits };
            return fin ? { langue: '?', confiance: 0 } : null;
        }
        function suivant(i) {
            if (ecoute && ecoute.stop) return Promise.resolve(null);
            if (i >= positions.length) return Promise.resolve(decision(true));
            if (i === 4) { var d = decision(false); if (d) return Promise.resolve(d); }
            return echantillon(p.Id, p.Index, duree * positions[i]).then(function (buf) {
                if (!buf) return suivant(i + 1);
                var pcm = window.WolfFlixEcoute.lireWav(buf);
                if (pcm.length < 16000 * 5) return suivant(i + 1);
                return moteur.langue(pcm).then(function (l) {
                    faits++;
                    l.forEach(function (x) { sommes[x[0]] = (sommes[x[0]] || 0) + x[1]; });
                    if (l[0][1] >= 0.5) votes[l[0][0]] = (votes[l[0][0]] || 0) + 1;
                    return suivant(i + 1);
                });
            });
        }
        return suivant(0);
    }
    function ecouter(el) {
        if (ecoute && !ecoute.fini) return;
        ecoute = { stop: false, fini: false, resultats: [] };
        var etat = ecoute;
        var zone = travail(el, '<p><span class="material-icons hearing" aria-hidden="true"></span> Préparation de l\'écoute…</p>');
        var moteur = null;
        function afficher(texte, n, total) {
            zone.innerHTML = '<header><span class="material-icons hearing" aria-hidden="true"></span><b>Écoute des pistes sans langue</b>' +
                (etat.fini ? '' : '<button type="button" class="wf-btn wf-btn-sec" data-act="arreter-ecoute"><span class="material-icons stop" aria-hidden="true"></span> Arrêter</button>') + '</header>' +
                (total ? '<div class="wf-sa-jauge"><span style="width:' + Math.round(n / total * 100) + '%"></span></div>' : '') +
                '<p>' + texte + '</p>' +
                (etat.resultats.length ? '<ul class="wf-sa-liste wf-sa-liste-pistes">' + etat.resultats.map(function (r) {
                    var l = r.langue === '?' ? 'pas sûr (à trancher à la main)' : (LANGUES[r.code] || r.langue) + ' (' + Math.round(r.confiance * 100) + ' %)';
                    return '<li><span class="material-icons ' + (r.code === 'fre' ? 'check_circle' : 'graphic_eq') + '" aria-hidden="true"></span><a href="' + lien(r.id) + '">' + esc(r.nom) + '</a>' +
                        '<small>piste ' + r.index + ' : ' + esc(l) + '</small>' +
                        (r.code === 'fre' ? '<button type="button" class="wf-btn wf-btn-sec" data-act="ecrire-langues" data-id="' + r.id + '" data-nom="' + esc(r.nom) + '">Écrire « français » dans le fichier</button>' : '') + '</li>';
                }).join('') + '</ul>' : '');
        }
        json('WolfFlix/Pistes/AEcouter').then(function (liste) {
            if (!liste.length) { etat.fini = true; afficher('Aucune piste à écouter : toutes les pistes sans langue ont déjà été écoutées (ou tranchées).'); return; }
            return chargerScript('js/wolfflix-ecoute.js', 'WolfFlixEcoute').then(function () {
                moteur = window.WolfFlixEcoute.creer();
                moteur.surProgres = function (nom, recu, total) {
                    afficher('Téléchargement du modèle d\'écoute (une seule fois) : ' + Math.round(recu / 1e6) + (total ? ' / ' + Math.round(total / 1e6) : '') + ' Mo…');
                };
                return moteur.charger();
            }).then(function () {
                var i = 0;
                function suivant() {
                    if (etat.stop || i >= liste.length) return Promise.resolve();
                    var p = liste[i];
                    afficher('Écoute ' + (i + 1) + ' sur ' + liste.length + ' : <b>' + esc(p.Nom) + '</b>, piste ' + p.Index + '…', i, liste.length);
                    return ecouterPiste(moteur, p).then(function (d) {
                        if (!d) return;
                        var code = d.langue === 'fr' ? 'fre' : d.langue === 'en' ? 'eng' : d.langue;
                        etat.resultats.unshift({ id: p.Id, nom: p.Nom, index: p.Index, langue: d.langue, code: code, confiance: d.confiance });
                        return poster('WolfFlix/Pistes/Langue/' + p.Id, { index: p.Index, langue: d.langue, source: 'ecoute', confiance: d.confiance.toFixed(3) }).catch(function () { /* rien */ });
                    }, function (err) {
                        etat.resultats.unshift({ id: p.Id, nom: p.Nom, index: p.Index, langue: '?', code: '?', confiance: 0, erreur: String(err && err.message || err) });
                    }).then(function () { i++; return suivant(); });
                }
                return suivant();
            }).then(function () {
                etat.fini = true;
                var vf = etat.resultats.filter(function (r) { return r.code === 'fre'; }).length;
                afficher((etat.stop ? 'Écoute arrêtée. ' : 'Écoute terminée. ') + vf + ' VF trouvée(s) sur ' + etat.resultats.length + ' piste(s). Le bilan est mis à jour.');
                if (moteur) moteur.fermer();
                poster('WolfFlix/Sante/Calculer').catch(function () { /* rien */ }).then(function () { setTimeout(function () { charger(el); }, 3000); });
            });
        }).catch(function (err) {
            etat.fini = true;
            if (moteur) moteur.fermer();
            afficher('Écoute impossible : ' + esc(err && err.message || err) + (err && err.status === 404 ? ' (il faut l\'extension WolfFlix 0.10 ou plus récente)' : ''));
        });
    }
    function choisirLangue(el, b) {
        b.disabled = true;
        poster('WolfFlix/Pistes/Langue/' + b.getAttribute('data-id'), { index: b.getAttribute('data-index'), langue: b.getAttribute('data-langue'), source: 'manuel' }).then(function () {
            var li = b.closest('li');
            li.innerHTML = '<span>Piste ' + b.getAttribute('data-index') + ' : <b>' + (b.getAttribute('data-langue') === 'fre' ? 'VF' : 'VO') + '</b> (retenu, visible au prochain bilan)</span>';
        }, function (x) {
            b.disabled = false;
            alert(x && x.status === 404 ? 'Impossible : il faut l\'extension WolfFlix 0.10 ou plus récente.' : 'Le serveur n\'a pas répondu : réessaie dans un instant.');
        });
    }

    /* ---------- Retirer une piste du fichier (sans réencoder) ---------- */
    function retirer(el, b) {
        var externe = b.getAttribute('data-externe') === '1';
        var msg = externe
            ? 'Supprimer le fichier de sous-titres ' + b.getAttribute('data-desc') + ' de « ' + b.getAttribute('data-nom') + ' » ?\n\nLe fichier .srt (ou autre) à côté du film sera supprimé.'
            : 'Retirer la piste de sous-titres ' + b.getAttribute('data-desc') + ' du fichier de « ' + b.getAttribute('data-nom') + ' » ?\n\n' +
              'Le film est recopié sans cette piste, SANS réencodage (image et son identiques, une à quelques minutes), la copie est vérifiée, puis elle remplace l\'ancien fichier. ' +
              'La piste retirée ne peut pas être récupérée.';
        if (!window.confirm(msg)) return;
        modifier(el, b.getAttribute('data-id'), b.getAttribute('data-nom'), b.getAttribute('data-index'), true);
    }
    var suiviModif = null;
    function modifier(el, id, nom, index, langues) {
        var zone = travail(el, '<p><span class="material-icons hourglass_empty" aria-hidden="true"></span> Modification de <b>' + esc(nom) + '</b>…</p>');
        var q = { langues: !!langues };
        if (index !== '') q.retirer = index;
        poster('WolfFlix/Fichier/Modifier/' + id, q).then(function () {
            clearInterval(suiviModif);
            suiviModif = setInterval(function () {
                if (!el.isConnected) { clearInterval(suiviModif); return; }
                json('WolfFlix/Fichier/Etat').then(function (e) {
                    if (e.EnCours) {
                        zone.innerHTML = '<p><span class="material-icons hourglass_empty" aria-hidden="true"></span> <b>' + esc(nom) + '</b> : ' + esc(e.Etape) + '…</p>';
                        return;
                    }
                    clearInterval(suiviModif);
                    if (e.Erreur) {
                        zone.innerHTML = '<p class="wf-sa-grave"><span class="material-icons error_outline" aria-hidden="true"></span> <b>' + esc(nom) + '</b> : ' + esc(e.Erreur) + '</p>';
                        return;
                    }
                    zone.innerHTML = '<p><span class="material-icons check_circle" aria-hidden="true"></span> <b>' + esc(nom) + '</b> : fichier modifié. Jellyfin relit le fichier, le bilan est mis à jour.</p>';
                    setTimeout(function () {
                        poster('WolfFlix/Sante/Calculer').catch(function () { /* rien */ }).then(function () { setTimeout(function () { charger(el); }, 3000); });
                    }, 6000);
                });
            }, 2000);
        }, function (x) {
            zone.innerHTML = '<p class="wf-sa-grave">' + (x && x.status === 409 ? 'Une autre modification est en cours : attends qu\'elle finisse.' :
                x && x.status === 404 ? 'Il faut l\'extension WolfFlix 0.10 ou plus récente.' : 'Modification impossible.') + '</p>';
        });
    }

    /* ---------- Réglages à vérifier ----------
       Ce qui empêche une partie de WolfFlix de bien marcher, avec la correction en un clic quand c'est possible. */
    function versionAuMoins(v, min) {
        var a = String(v || '0').split('.').map(Number), b = min.split('.').map(Number);
        for (var i = 0; i < 3; i++) { if ((a[i] || 0) !== b[i]) return (a[i] || 0) > b[i]; }
        return true;
    }
    function verifications(el) {
        var zone = el.querySelector('.wf-sa-verifs');
        if (!zone) return;
        var config = window.WolfFlixConfig || {};
        Promise.all([
            json('WolfFlix/Etat').catch(function () { return null; }),
            json('Library/VirtualFolders').catch(function () { return []; }),
            derniereVersion()
        ]).then(function (r) {
            var etat = r[0], libs = r[1] || [], derniere = r[2];
            var pbs = [];
            var v = versionsChargees();
            if (derniere && v.js && derniere !== v.js) pbs.push({ g: 1, t: 'Thème WolfFlix ' + v.js + ' : la ' + derniere + ' est sortie', d: 'Change le numéro de version dans Tableau de bord → Général → Code CSS personnalisé ET dans le script JS Injector, puis Ctrl+F5. Tous les comptes et appareils l\'auront.' });
            if (v.css.length && v.js && v.css.indexOf(v.js) === -1) pbs.push({ g: 1, t: 'CSS (' + v.css.join(', ') + ') et JavaScript (' + v.js + ') du thème ne sont pas de la même version', d: 'Les numéros diffèrent entre le Code CSS personnalisé et JS Injector : mets le même partout.' });
            if (!etat) {
                pbs.push({ g: 1, t: 'Extension WolfFlix introuvable', d: 'Sans elle : pas de notes IMDb, d\'« À venir », de suivi, de santé ni de gardien des sagas. Tableau de bord → Extensions → Catalogue → WolfFlix.' });
            } else {
                if (!versionAuMoins(etat.version, '0.9.0')) pbs.push({ g: 1, t: 'Extension WolfFlix ' + etat.version + ' : mise à jour conseillée', d: 'La 0.9 ajoute le gardien des sagas et cycles et corrige les couvertures des livres rangés en sous-dossiers. Tableau de bord → Extensions → Mises à jour, puis redémarrer Jellyfin.' });
                if (!(etat.aVenir && etat.aVenir.tmdb)) pbs.push({ g: 1, t: 'Pas de clé TMDB dans l\'extension', d: '« À venir », « Ce qui manque », les sagas possibles et les bandes-annonces en ont besoin. Tableau de bord → WolfFlix → Clé API TMDB.' });
            }
            var cleJs = String(config.tmdb || '').trim();
            if (cleJs && !/COLLE_TA_CLE/.test(cleJs)) pbs.push({ g: 0, t: 'Clé TMDB visible dans JS Injector', d: 'Tous les comptes peuvent la lire dans le code de la page. Mets-la dans Tableau de bord → WolfFlix, puis remplace-la par \'\' dans le script JS Injector : les bandes-annonces passeront par l\'extension.' });
            libs.forEach(function (b) {
                var o = b.LibraryOptions || {};
                if (b.CollectionType === 'books' && !o.SaveLocalMetadata) {
                    pbs.push({ g: 1, t: 'Livres : les couvertures changées à la main sont remplacées (« ' + b.Name + ' »)', d: 'Jellyfin range ta couverture dans ses propres dossiers, mais à chaque analyse l\'image posée à côté du livre (« nom-poster.jpg » du Bibliothécaire) reprend le dessus. Avec « Enregistrer les illustrations dans les dossiers des médias », ta couverture remplace ce fichier et ne bouge plus. Après la correction, remets une fois les couvertures qui étaient fausses.', corriger: b.ItemId });
                }
                if (o.EnableRealtimeMonitor === false && /movies|tvshows|books/.test(b.CollectionType || '')) {
                    pbs.push({ g: 0, t: 'Surveillance en temps réel coupée (« ' + b.Name + ' »)', d: 'Les fichiers ajoutés ou remplacés n\'apparaissent qu\'à la prochaine analyse planifiée. Gérer la bibliothèque → « Activer la surveillance en temps réel ».' });
                }
            });
            if (!pbs.length) {
                zone.innerHTML = '<section class="wf-sa-ok"><span class="material-icons verified" aria-hidden="true"></span> Réglages de WolfFlix : tout est bon.</section>';
                return;
            }
            zone.innerHTML = '<h2 class="wf-sa-titre">Réglages à vérifier</h2><ul class="wf-sa-verifs-liste">' + pbs.map(function (p) {
                return '<li class="' + (p.g ? 'wf-sa-grave' : '') + '"><span class="material-icons ' + (p.g ? 'error_outline' : 'info') + '" aria-hidden="true"></span><div><b>' + esc(p.t) + '</b><p>' + esc(p.d) + '</p>' +
                    (p.corriger ? '<button type="button" class="wf-btn wf-btn-pri" data-act="corriger-livres" data-lib="' + esc(p.corriger) + '">Corriger</button>' : '') + '</div></li>';
            }).join('') + '</ul>';
        });
    }
    function corrigerLivres(el, b) {
        var id = b.getAttribute('data-lib');
        b.disabled = true;
        json('Library/VirtualFolders').then(function (libs) {
            var lib = (libs || []).filter(function (x) { return x.ItemId === id; })[0];
            if (!lib) throw new Error('bibliothèque introuvable');
            var o = lib.LibraryOptions || {};
            o.SaveLocalMetadata = true;
            return api().ajax({ type: 'POST', url: api().getUrl('Library/VirtualFolders/LibraryOptions'), contentType: 'application/json', data: JSON.stringify({ Id: id, LibraryOptions: o }) });
        }).then(function () { verifications(el); }, function () { b.disabled = false; alert('Correction impossible : fais-le dans Gérer la bibliothèque.'); });
    }

    /* ---------- Test des affiches ----------
       Télécharge les affiches des 40 derniers ajouts comme le ferait l'accueil, en mesurant le temps
       et les erreurs : dit si le souci vient du serveur (lent, erreur, image manquante) ou d'ailleurs. */
    function testerImages(el, b) {
        var zone = el.querySelector('.wf-sa-images-res');
        b.disabled = true;
        zone.innerHTML = '<p class="wf-vide">Test en cours…</p>';
        json('Users/' + api().getCurrentUserId() + '/Items', {
            Recursive: true, IncludeItemTypes: 'Movie,Series,Episode,Book', SortBy: 'DateCreated', SortOrder: 'Descending',
            Limit: 40, Fields: 'PrimaryImageAspectRatio', EnableUserData: false
        }).then(function (r) {
            var items = (r.Items || []).filter(function (i) { return i.ImageTags && i.ImageTags.Primary; });
            var res = [];
            var k = 0;
            function suivant() {
                if (k >= items.length) return Promise.resolve();
                var i = items[k++];
                // Taille différente à chaque test : oblige le serveur à fabriquer l'image (comme pour un nouvel ajout)
                var u = api().getUrl('Items/' + i.Id + '/Images/Primary', { tag: i.ImageTags.Primary, fillHeight: 400 + (Date.now() % 50), quality: 90 });
                var t = performance.now();
                var ctl = window.AbortController ? new AbortController() : null;
                var minut = setTimeout(function () { if (ctl) ctl.abort(); }, 20000);
                return fetch(u, { cache: 'no-store', signal: ctl ? ctl.signal : undefined }).then(function (x) {
                    return x.blob().then(function (bl) { res.push({ i: i, code: x.status, ms: performance.now() - t, taille: bl.size }); });
                }, function () {
                    res.push({ i: i, code: 0, ms: performance.now() - t });
                }).then(function () { clearTimeout(minut); return suivant(); });
            }
            return Promise.all([suivant(), suivant(), suivant()]).then(function () { return res; });
        }).then(function (res) {
            b.disabled = false;
            if (!res.length) { zone.innerHTML = '<p class="wf-vide">Aucun ajout récent avec affiche.</p>'; return; }
            var ok = res.filter(function (x) { return x.code === 200 && x.taille > 0; });
            var ko = res.filter(function (x) { return !(x.code === 200 && x.taille > 0); });
            var temps = ok.map(function (x) { return x.ms; }).sort(function (a, c) { return a - c; });
            var moy = temps.length ? temps.reduce(function (a, c) { return a + c; }, 0) / temps.length : 0;
            var max = temps.length ? temps[temps.length - 1] : 0;
            var codes = {};
            ko.forEach(function (x) { var c = x.code ? 'erreur ' + x.code : 'pas de réponse en 20 s'; codes[c] = (codes[c] || 0) + 1; });
            var conseils = [];
            if (ko.some(function (x) { return x.code === 404; })) conseils.push('Erreur 404 : le fichier de l\'image n\'existe plus sur le serveur (déplacé ou supprimé). Sur la fiche : ⋮ → Actualiser les métadonnées → « Remplacer toutes les images ».');
            if (ko.some(function (x) { return x.code >= 500; })) conseils.push('Erreur 500 : le serveur n\'arrive pas à fabriquer l\'image (fichier abîmé ou format non lu). Le journal de Jellyfin (Tableau de bord → Journaux) donne le détail.');
            if (ko.some(function (x) { return x.code === 0; }) || max > 5000) conseils.push('Images lentes : le serveur fabrique chaque affiche à la bonne taille la première fois (puis la garde en cache). S\'il est très occupé (analyse de bibliothèque, transcodage), elles arrivent en retard. Le journal d\'activité ci-dessous montre les transcodages en cours.');
            if (!ko.length && max <= 5000) conseils.push('Le serveur répond bien : si des affiches restent vides, c\'est plutôt la connexion de l\'appareil (Wi-Fi, données mobiles) ; WolfFlix les retélécharge maintenant tout seul.');
            el.__rapportImages = 'Test des affiches : ' + ok.length + '/' + res.length + ' reçues, moyenne ' + (moy / 1000).toFixed(1) + ' s, max ' + (max / 1000).toFixed(1) + ' s' +
                (ko.length ? ', échecs : ' + Object.keys(codes).map(function (c) { return codes[c] + ' × ' + c; }).join(', ') : '');
            zone.innerHTML = '<div class="wf-sa-resume">' +
                '<div><b>' + ok.length + '/' + res.length + '</b><span>affiches reçues</span></div>' +
                '<div><b>' + (moy / 1000).toFixed(1).replace('.', ',') + ' s</b><span>en moyenne</span></div>' +
                '<div><b>' + (max / 1000).toFixed(1).replace('.', ',') + ' s</b><span>la plus lente</span></div></div>' +
                (ko.length ? '<p><b>Échecs :</b> ' + Object.keys(codes).map(function (c) { return codes[c] + ' × ' + esc(c); }).join(', ') + '</p>' +
                    '<ul class="wf-sa-liste">' + ko.slice(0, 15).map(function (x) {
                        return '<li><span class="material-icons broken_image" aria-hidden="true"></span><a href="' + lien(x.i.Id) + '">' + esc(x.i.SeriesName ? x.i.SeriesName + ' — ' + x.i.Name : x.i.Name) + '</a><small>' + (x.code ? 'erreur ' + x.code : 'pas de réponse') + '</small></li>';
                    }).join('') + '</ul>' : '') +
                conseils.map(function (c) { return '<p class="wf-aide">' + esc(c) + '</p>'; }).join('');
        }, function () { b.disabled = false; zone.innerHTML = '<p class="wf-vide">Test impossible.</p>'; });
    }

    /* ---------- Gardien des sagas et cycles (extension 0.9+) ---------- */
    function gardien(el) {
        var zone = el.querySelector('.wf-sa-gardien');
        if (!zone) return;
        json('WolfFlix/Gardien').then(function (g) {
            var j = g.journal || [], att = g.enAttente || [];
            zone.innerHTML = '<h2 class="wf-sa-titre">Gardien des sagas et cycles</h2>' +
                '<p class="wf-aide">' + (g.actif === false ? 'Désactivé dans les réglages de l\'extension.' :
                    'Remet tout seul dans leurs collections les titres que Jellyfin en sort (fichier réencodé, renommé ou déplacé, saison recréée), à leur place dans l\'ordre. ' +
                    (g.enCours ? 'Vérification en cours…' : g.dernierPassage && g.dernierPassage.indexOf('0001') !== 0 ? 'Dernier passage : ' + new Date(g.dernierPassage).toLocaleString('fr-FR') + '.' : 'Premier passage dans quelques minutes.')) +
                ' <button type="button" class="wf-btn wf-btn-sec" data-act="gardien">Vérifier maintenant</button></p>' +
                bloc('Titres remis', 'healing', j.length, !j.length ? '<p class="wf-vide">Rien à réparer pour l\'instant.</p>' :
                    '<ul class="wf-sa-liste">' + j.map(function (x) {
                        return '<li><span class="material-icons collections_bookmark" aria-hidden="true"></span><a href="' + lien(x.CollectionId) + '">' + esc(x.Collection) + '</a>' +
                            '<b>' + esc(x.Titre) + '</b><small>' + esc(x.Detail) + ' · ' + new Date(x.Date).toLocaleString('fr-FR') + '</small></li>';
                    }).join('') + '</ul>', false) +
                (att.length ? bloc('Pas encore retrouvés', 'hourglass_empty', att.length,
                    '<p class="wf-aide">Sortis de leur collection et introuvables pour l\'instant (fichier en cours de réencodage, disque débranché, titre supprimé). Ils seront remis dès qu\'ils réapparaissent ; oubliés après 4 mois.</p>' +
                    '<ul class="wf-sa-liste">' + att.map(function (x) {
                        return '<li><span class="material-icons hourglass_empty" aria-hidden="true"></span><a href="' + lien(x.collectionId) + '">' + esc(x.collection) + '</a><b>' + esc(x.titre) + '</b><small>absent depuis le ' + new Date(x.depuis).toLocaleDateString('fr-FR') + '</small></li>';
                    }).join('') + '</ul>', false) : '');
        }, function () { zone.innerHTML = ''; });
    }

    /* ---------- Journal d'activité ---------- */
    // Raisons de transcodage de Jellyfin → français, avec la piste à suivre
    var RAISONS = {
        ContainerNotSupported: ['Conteneur non lu par l\'appareil', 'Souvent l\'AVI ou le MKV sur un navigateur : le MKV passe mieux dans l\'application Jellyfin.'],
        VideoCodecNotSupported: ['Codec vidéo non lu par l\'appareil', 'HEVC / AV1 sur un appareil ou un navigateur qui ne le décode pas.'],
        AudioCodecNotSupported: ['Codec audio non lu par l\'appareil', 'DTS, TrueHD ou E-AC3 : seul l\'audio est converti, c\'est léger.'],
        SubtitleCodecNotSupported: ['Sous-titres à incruster dans l\'image', 'PGS / VobSub (images) ou ASS : choisir une piste SRT ou couper les sous-titres évite de recoder la vidéo.'],
        AudioIsExternal: ['Piste audio externe', 'Un fichier audio à côté de la vidéo doit être fusionné.'],
        SecondaryAudioNotSupported: ['Piste audio secondaire refusée', 'L\'appareil ne sait lire que la première piste audio.'],
        VideoProfileNotSupported: ['Profil vidéo non pris en charge', 'Ex. HEVC Main 10 sur un appareil limité au Main.'],
        VideoLevelNotSupported: ['Niveau vidéo trop élevé pour l\'appareil', ''],
        VideoResolutionNotSupported: ['Résolution trop haute pour l\'appareil', '4K sur un écran ou un appareil qui ne la gère pas.'],
        VideoBitDepthNotSupported: ['Vidéo 10 bits non gérée', ''],
        VideoFramerateNotSupported: ['Fréquence d\'images non gérée', ''],
        RefFramesNotSupported: ['Trop d\'images de référence', ''],
        AnamorphicVideoNotSupported: ['Vidéo anamorphique', ''],
        InterlacedVideoNotSupported: ['Vidéo entrelacée', ''],
        AudioChannelsNotSupported: ['Trop de canaux audio', '5.1 / 7.1 ramené en stéréo pour l\'appareil.'],
        AudioProfileNotSupported: ['Profil audio non pris en charge', ''],
        AudioSampleRateNotSupported: ['Fréquence audio non gérée', ''],
        AudioBitDepthNotSupported: ['Profondeur audio non gérée', ''],
        ContainerBitrateExceedsLimit: ['Débit au-dessus de la limite', 'Qualité réglée trop bas dans le lecteur, ou limite de débit à distance de l\'utilisateur (Tableau de bord › Utilisateurs / Lecture › Streaming).'],
        VideoBitrateNotSupported: ['Débit vidéo trop élevé pour l\'appareil', ''],
        AudioBitrateNotSupported: ['Débit audio trop élevé pour l\'appareil', ''],
        UnknownVideoStreamInfo: ['Flux vidéo mal identifié', 'Relancer l\'analyse du fichier peut aider.'],
        UnknownAudioStreamInfo: ['Flux audio mal identifié', ''],
        DirectPlayError: ['Échec de la lecture directe', 'L\'appareil a essayé puis abandonné : Jellyfin a basculé sur le transcodage.'],
        VideoRangeTypeNotSupported: ['HDR / Dolby Vision non géré', 'Converti en SDR (tone mapping), c\'est le plus gourmand.'],
        VideoCodecTagNotSupported: ['Variante du codec vidéo non gérée', 'Ex. Dolby Vision profil 5 ou HEVC « hev1 ».'],
        StreamCountExceedsLimit: ['Trop de pistes dans le fichier', '']
    };
    var METHODES = { DirectPlay: ['Lecture directe', 'wf-sa-direct'], DirectStream: ['Direct (remballé)', 'wf-sa-remballe'], Transcode: ['Transcodé', 'wf-sa-transcode'] };
    function raisons(v) {
        if (!v) return [];
        if (typeof v === 'string') v = v.split(',');
        return v.map(function (x) { return String(x).trim(); }).filter(function (x) { return x && x !== '0'; });
    }
    function raisonFr(r) { return (RAISONS[r] || [r])[0]; }
    function pastilleMethode(m) {
        var x = METHODES[m] || [m || '?', ''];
        return '<span class="wf-sa-methode ' + x[1] + '">' + esc(x[0]) + '</span>';
    }
    function debit(b) { return b ? (b / 1e6).toFixed(1).replace('.', ',') + ' Mb/s' : ''; }
    function duree(min) { return min >= 60 ? Math.floor(min / 60) + ' h ' + String(min % 60).padStart(2, '0') : min + ' min'; }
    function quand(d) {
        var t = new Date(d), auj = new Date();
        var h = t.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
        if (t.toDateString() === auj.toDateString()) return 'Aujourd\'hui ' + h;
        auj.setDate(auj.getDate() - 1);
        if (t.toDateString() === auj.toDateString()) return 'Hier ' + h;
        return t.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' }) + ' ' + h;
    }

    // Lectures en cours (sessions Jellyfin, rafraîchies toutes les 10 s)
    function enCours(el) {
        var zone = el.querySelector('.wf-sa-direct-live');
        if (!zone) return;
        json('Sessions', { ActiveWithinSeconds: 960 }).then(function (ss) {
            var lect = (ss || []).filter(function (s) { return s.NowPlayingItem; });
            if (!lect.length) { zone.innerHTML = '<p class="wf-vide">Personne ne regarde quoi que ce soit en ce moment.</p>'; return; }
            zone.innerHTML = lect.map(function (s) {
                var i = s.NowPlayingItem, t = s.TranscodingInfo, ps = s.PlayState || {};
                var trans = t && (t.IsVideoDirect === false || t.IsAudioDirect === false);
                var m = trans ? 'Transcode' : ps.PlayMethod;
                var titre = i.Type === 'Episode' ? (i.SeriesName || '') + ' — S' + String(i.ParentIndexNumber || 0).padStart(2, '0') + 'E' + String(i.IndexNumber || 0).padStart(2, '0') : i.Name;
                var pc = i.RunTimeTicks ? Math.round((ps.PositionTicks || 0) / i.RunTimeTicks * 100) : 0;
                var rs = trans ? raisons(t.TranscodeReasons) : [];
                return '<div class="wf-sa-live' + (trans ? ' wf-sa-live-trans' : '') + '">' +
                    '<div class="wf-sa-live-tete"><b>' + esc(s.UserName || '?') + '</b>' + pastilleMethode(m) + (ps.IsPaused ? '<span class="wf-sa-pause">en pause</span>' : '') + '</div>' +
                    '<a href="' + lien(i.Id) + '">' + esc(titre) + '</a>' +
                    '<small>' + esc([s.Client, s.DeviceName, s.RemoteEndPoint].filter(Boolean).join(' · ')) + '</small>' +
                    (trans ? '<small class="wf-sa-flux">' + esc([t.IsVideoDirect ? 'vidéo directe' : 'vidéo → ' + (t.VideoCodec || '?').toUpperCase() + (t.Height ? ' ' + t.Height + 'p' : ''),
                        t.IsAudioDirect ? 'audio direct' : 'audio → ' + (t.AudioCodec || '?').toUpperCase() + (t.AudioChannels ? ' ' + t.AudioChannels + ' can.' : ''),
                        debit(t.Bitrate), !t.IsVideoDirect ? (t.HardwareAccelerationType && t.HardwareAccelerationType !== 'none' ? 'GPU ' + t.HardwareAccelerationType : 'processeur') : ''].filter(Boolean).join(' · ')) + '</small>' : '') +
                    (rs.length ? '<ul class="wf-sa-raisons">' + rs.map(function (r) { return '<li>' + esc(raisonFr(r)) + '</li>'; }).join('') + '</ul>' : '') +
                    '<div class="wf-sa-jauge"><span style="width:' + pc + '%"></span></div></div>';
            }).join('');
        }, function () { zone.innerHTML = '<p class="wf-vide">Sessions indisponibles.</p>'; });
    }

    var filtre = { jours: 30, qui: '', trans: false };
    var journalCache = null;
    function rendreJournal(el) {
        var zone = el.querySelector('.wf-sa-histo');
        if (!zone || !journalCache) return;
        var tout = journalCache;
        var gens = {};
        tout.forEach(function (l) { gens[l.Utilisateur] = 1; });
        var sel = el.querySelector('[data-filtre="qui"]');
        if (sel) {
            sel.innerHTML = '<option value="">Tout le monde</option>' + Object.keys(gens).sort().map(function (g) {
                return '<option value="' + esc(g) + '"' + (g === filtre.qui ? ' selected' : '') + '>' + esc(g) + '</option>';
            }).join('');
        }
        var vues = tout.filter(function (l) { return !filtre.qui || l.Utilisateur === filtre.qui; });
        var trans = vues.filter(function (l) { return l.Methode === 'Transcode'; });
        // Résumé : part de transcodage, raisons les plus fréquentes, qui transcode le plus
        var parRaison = {}, parQui = {};
        trans.forEach(function (l) {
            (l.Raisons || []).forEach(function (r) { parRaison[r] = (parRaison[r] || 0) + 1; });
            parQui[l.Utilisateur + ' · ' + (l.Client || l.Appareil)] = (parQui[l.Utilisateur + ' · ' + (l.Client || l.Appareil)] || 0) + 1;
        });
        var top = Object.keys(parRaison).sort(function (a, b) { return parRaison[b] - parRaison[a]; }).slice(0, 5);
        var topQui = Object.keys(parQui).sort(function (a, b) { return parQui[b] - parQui[a]; }).slice(0, 4);
        var pc = vues.length ? Math.round(trans.length / vues.length * 100) : 0;
        var out = '<div class="wf-sa-resume">' +
            '<div><b>' + vues.length + '</b><span>lectures</span></div>' +
            '<div><b>' + trans.length + '</b><span>transcodées (' + pc + ' %)</span></div>' +
            '<div><b>' + duree(vues.reduce(function (s, l) { return s + (l.Minutes || 0); }, 0)) + '</b><span>de visionnage</span></div></div>';
        if (top.length) {
            out += '<div class="wf-sa-pourquoi"><h3>Pourquoi ça transcode</h3><ul>' + top.map(function (r) {
                var x = RAISONS[r] || [r, ''];
                return '<li><b>' + parRaison[r] + '×</b> ' + esc(x[0]) + (x[1] ? '<small>' + esc(x[1]) + '</small>' : '') + '</li>';
            }).join('') + '</ul>' +
                '<h3>Qui transcode le plus</h3><ul>' + topQui.map(function (q) { return '<li><b>' + parQui[q] + '×</b> ' + esc(q) + '</li>'; }).join('') + '</ul></div>';
        }
        var lignes = filtre.trans ? trans : vues;
        out += !lignes.length ? '<p class="wf-vide">Aucune lecture notée sur cette période.</p>' :
            '<ul class="wf-sa-journal">' + lignes.slice(0, 300).map(function (l) {
                var rs = l.Raisons || [];
                return '<li class="' + (l.Methode === 'Transcode' ? 'wf-sa-l-trans' : '') + '">' +
                    '<time>' + quand(l.Debut) + '</time>' +
                    '<div class="wf-sa-l-corps"><div class="wf-sa-l-tete"><b>' + esc(l.Utilisateur) + '</b>' + pastilleMethode(l.Methode) +
                    '<a href="' + lien(l.ItemId) + '">' + esc(l.Titre) + '</a></div>' +
                    '<small>' + esc([l.Client, l.Appareil, l.Ip, duree(l.Minutes || 0) + (l.Fini ? ' · terminé' : '')].filter(Boolean).join(' · ')) + '</small>' +
                    (l.Methode === 'Transcode' ? '<small class="wf-sa-flux">' + esc([l.Video && 'Vidéo : ' + l.Video, l.Audio && 'Audio : ' + l.Audio,
                        l.SousTitres && 'Sous-titres : ' + l.SousTitres, debit(l.Debit), l.Materiel].filter(Boolean).join(' · ')) + '</small>' : '') +
                    (rs.length ? '<ul class="wf-sa-raisons">' + rs.map(function (r) { return '<li>' + esc(raisonFr(r)) + '</li>'; }).join('') + '</ul>' : '') +
                    '</div></li>';
            }).join('') + '</ul>' + (lignes.length > 300 ? '<p class="wf-aide">300 plus récentes affichées sur ' + lignes.length + '.</p>' : '');
        zone.innerHTML = out;
    }
    function chargerJournal(el) {
        var zone = el.querySelector('.wf-sa-histo');
        if (!zone) return;
        json('WolfFlix/Journal', { jours: filtre.jours }).then(function (l) {
            journalCache = l || [];
            rendreJournal(el);
        }, function (x) {
            zone.innerHTML = '<p class="wf-vide">' + (x && x.status === 404 ? 'Le journal demande l\'extension WolfFlix 0.8 ou plus récente.' : 'Journal indisponible.') + '</p>';
        });
    }
    function sectionJournal() {
        return '<section class="wf-sa-jsection padded-left padded-right">' +
            '<h2 class="wf-sa-titre">En cours maintenant</h2><div class="wf-sa-direct-live"><div class="wf-attente" role="status"><span class="wf-attente-loup" aria-hidden="true"></span><span>Chargement…</span></div></div>' +
            '<h2 class="wf-sa-titre">Journal d\'activité</h2>' +
            '<div class="wf-sa-filtres">' +
            '<select data-filtre="jours"><option value="1">24 heures</option><option value="7">7 jours</option><option value="30" selected>30 jours</option><option value="365">1 an</option></select>' +
            '<select data-filtre="qui"><option value="">Tout le monde</option></select>' +
            '<label><input type="checkbox" data-filtre="trans"> Seulement les transcodages</label></div>' +
            '<div class="wf-sa-histo"><div class="wf-attente" role="status"><span class="wf-attente-loup" aria-hidden="true"></span><span>Chargement…</span></div></div>' +
            '<p class="wf-aide">Noté par l\'extension à la fin de chaque lecture (les aperçus de moins d\'une minute en lecture directe sont ignorés). Les 3000 dernières lectures sont gardées.</p></section>';
    }

    /* ---------- Page ---------- */
    var minuterie = null;
    var minuterieLive = null;
    function charger(el) {
        clearTimeout(minuterie);
        json('WolfFlix/Sante').then(function (r) {
            if (!el.isConnected) return;
            rendu(el, r);
            if (r.enCours || !r.donnees) minuterie = setTimeout(function () { charger(el); }, 5000);
        }, function (x) {
            var corps = el.isConnected && el.querySelector('.wf-sa-corps');
            if (!corps) return;
            var code = x && (x.status || (x.response && x.response.status));
            corps.innerHTML = '<p class="wf-vide">' + (code === 403 ? 'Réservé aux administrateurs.'
                : code === 404 ? 'La santé du serveur demande l\'extension WolfFlix 0.7 ou plus récente.'
                    : 'Le serveur ne répond pas pour l\'instant : nouvel essai dans 15 secondes.') + '</p>';
            if (code !== 403 && code !== 404) minuterie = setTimeout(function () { if (el.isConnected) charger(el); }, 15000);
        });
    }
    function page() {
        verifierAdmin();
        var ouvert = /^#\/home\?(?:[^#]*&)?wf=sante/.test(location.hash || '');
        // Page ouverte directement : on attend que Jellyfin soit connecté
        if (ouvert && !api()) {
            // Une seule attente à la fois (sinon chaque changement de la page en ajouterait une)
            if (!page.attente) page.attente = setTimeout(function () { page.attente = 0; page(); }, 400);
            return;
        }
        var el = document.getElementById('wf-page');
        if (!ouvert) {
            if (el && el.getAttribute('data-type') === 'sante') {
                el.remove();
                html.classList.remove('wf-page-ouverte');
                clearTimeout(minuterie);
                clearInterval(minuterieLive);
            }
            return;
        }
        if (el && el.getAttribute('data-type') === 'sante') { el.style.setProperty('--wf-haut', hautEntete()); return; }
        if (el) el.remove();
        el = document.createElement('div');
        el.id = 'wf-page';
        document.body.appendChild(el);
        el.setAttribute('data-type', 'sante');
        el.style.setProperty('--wf-haut', hautEntete());
        html.classList.add('wf-page-ouverte');
        el.innerHTML = '<div class="wf-page-entete padded-left padded-right">' +
            '<div><p class="wf-page-surtitre">Administrateur</p><h1 class="wf-page-titre">Santé du serveur</h1><p class="wf-page-compte">Chargement…</p></div>' +
            '<div class="wf-page-outils"><button type="button" class="wf-btn wf-btn-pri" data-act="bilan"><span class="material-icons refresh" aria-hidden="true"></span> Refaire le bilan</button></div></div>' +
            '<div class="wf-sa-verifs padded-left padded-right"></div>' +
            '<div class="wf-sa-travail padded-left padded-right" hidden></div>' +
            '<div class="wf-sa-corps padded-left padded-right"><div class="wf-attente" role="status"><span class="wf-attente-loup" aria-hidden="true"></span><span>Chargement…</span></div></div>' +
            '<div class="wf-sa-gardien padded-left padded-right"></div>' +
            '<section class="wf-sa-images padded-left padded-right"><h2 class="wf-sa-titre">Test des affiches</h2>' +
            '<p class="wf-aide">Des affiches qui ne s\'affichent pas ? Ce test télécharge celles des 40 derniers ajouts et dit d\'où vient le souci. ' +
            '<button type="button" class="wf-btn wf-btn-sec" data-act="images">Lancer le test</button></p><div class="wf-sa-images-res"></div></section>' + sectionJournal();
        el.addEventListener('change', function (e) {
            var f = e.target.getAttribute && e.target.getAttribute('data-filtre');
            if (f === 'jours') { filtre.jours = +e.target.value; chargerJournal(el); }
            else if (f === 'qui') { filtre.qui = e.target.value; rendreJournal(el); }
            else if (f === 'trans') { filtre.trans = e.target.checked; rendreJournal(el); }
        });
        el.addEventListener('click', function (e) {
            var b = e.target.closest('[data-act]');
            if (!b) return;
            var act = b.getAttribute('data-act');
            if (act === 'bilan') {
                b.disabled = true;
                api().ajax({ type: 'POST', url: api().getUrl('WolfFlix/Sante/Calculer') }).catch(function () { /* rien */ }).then(function () {
                    setTimeout(function () { b.disabled = false; charger(el); chargerJournal(el); }, 1500);
                });
            } else if (act === 'images') {
                testerImages(el, b);
            } else if (act === 'corriger-livres') {
                corrigerLivres(el, b);
            } else if (act === 'gardien') {
                b.disabled = true;
                api().ajax({ type: 'POST', url: api().getUrl('WolfFlix/Gardien/Verifier') }).catch(function () { /* rien */ }).then(function () {
                    setTimeout(function () { gardien(el); }, 4000);
                });
            } else if (act === 'ecouter') {
                ecouter(el);
            } else if (act === 'arreter-ecoute') {
                if (ecoute) ecoute.stop = true;
            } else if (act === 'langue') {
                choisirLangue(el, b);
            } else if (act === 'retirer') {
                retirer(el, b);
            } else if (act === 'ecrire-langues') {
                modifier(el, b.getAttribute('data-id'), b.getAttribute('data-nom'), '', true);
            } else if (act === 'analyser-st') {
                b.disabled = true;
                api().ajax({ type: 'POST', url: api().getUrl('WolfFlix/Pistes/ToutAnalyser') }).catch(function () { /* rien */ }).then(function () {
                    b.textContent = 'Analyse lancée (plusieurs heures pour toute la médiathèque) : refais le bilan plus tard';
                });
            } else if (act === 'lues') {
                b.disabled = true;
                api().ajax({ type: 'POST', url: api().getUrl('WolfFlix/Sante/AlertesLues') }).then(function () { charger(el); }, function () { b.disabled = false; });
            }
        });
        charger(el);
        verifications(el);
        gardien(el);
        chargerJournal(el);
        clearInterval(minuterieLive);
        enCours(el);
        minuterieLive = setInterval(function () {
            if (!el.isConnected) { clearInterval(minuterieLive); return; }
            if (!document.hidden) enCours(el);
        }, 10000);
    }


    /* ---------- Diagnostic (#/home?wf=diagnostic), pour TOUS les comptes ----------
       Sert quand un souci n'arrive que sur un appareil ou un compte : versions du thème réellement
       chargées par CE navigateur, réglages Jellyfin du compte, état des affiches de l'accueil, test réseau. */
    function versionsChargees() {
        var css = {};
        function parcourir(feuille, n) {
            if (!feuille || n > 3) return;
            var m = /wolfflix-theme@(v[\d.]+)/.exec(feuille.href || '');
            if (m) css[m[1]] = true;
            var regles;
            try { regles = feuille.cssRules; } catch (e) { return; }
            for (var i = 0; regles && i < regles.length; i++) {
                if (regles[i].styleSheet) parcourir(regles[i].styleSheet, n + 1);
                else if (regles[i].href) { var m2 = /wolfflix-theme@(v[\d.]+)/.exec(regles[i].href); if (m2) css[m2[1]] = true; }
            }
        }
        for (var i = 0; i < document.styleSheets.length; i++) parcourir(document.styleSheets[i], 0);
        return { js: window.WolfFlix && window.WolfFlix.VERSION, css: Object.keys(css) };
    }
    function derniereVersion() {
        return fetch('https://data.jsdelivr.com/v1/packages/gh/FenrirRavenswood/wolfflix-theme/resolved?specifier=latest')
            .then(function (r) { return r.json(); }).then(function (j) { return j && j.version ? 'v' + j.version : null; }).catch(function () { return null; });
    }
    function etatAffiches() {
        // Seulement les affiches visibles à l'écran : celles plus loin ne sont pas encore demandées, c'est normal
        var racine = document.querySelector('.homeSectionsContainer') || document;
        var h = window.innerHeight, l = window.innerWidth;
        var chargees = 0, attente = 0, echec = 0, total = 0;
        racine.querySelectorAll('.cardImageContainer, .card img').forEach(function (e) {
            var b = e.getBoundingClientRect();
            if (!b.width || b.bottom < 0 || b.top > h || b.right < 0 || b.left > l) return;
            total++;
            if (e.tagName === 'IMG') { if (e.complete && e.naturalWidth > 0) chargees++; else if (e.complete) echec++; else attente++; return; }
            if (e.classList.contains('defaultCardBackground') || e.classList.contains('wf-sans-image')) { chargees++; return; }   // titre sans affiche : normal
            if (e.style.backgroundImage && e.style.backgroundImage !== 'none' && !e.classList.contains('lazy-hidden')) chargees++;
            else if (e.getAttribute('data-src') || e.getAttribute('data-wf-src') || e.getAttribute('data-wf-images') || e.classList.contains('lazy-hidden')) attente++;
            else chargees++;
        });
        return { total: total, chargees: chargees, attente: attente, echec: echec };
    }
    var affichesAccueil = null;
    window.addEventListener('hashchange', function (e) {
        // On note l'état des affiches de la page qu'on quitte (l'accueil) au moment d'ouvrir le diagnostic
        if (/wf=diagnostic/.test(location.hash || '') && !/wf=diagnostic/.test(e.oldURL || '')) affichesAccueil = etatAffiches();
    });
    function pageDiagnostic() {
        var ouvert = /^#\/home\?(?:[^#]*&)?wf=diagnostic/.test(location.hash || '');
        if (ouvert && !api()) {
            if (!pageDiagnostic.attente) pageDiagnostic.attente = setTimeout(function () { pageDiagnostic.attente = 0; pageDiagnostic(); }, 400);
            return;
        }
        var el = document.getElementById('wf-page');
        if (!ouvert) {
            if (el && el.getAttribute('data-type') === 'diagnostic') { el.remove(); html.classList.remove('wf-page-ouverte'); }
            return;
        }
        if (el && el.getAttribute('data-type') === 'diagnostic') return;
        if (el) el.remove();
        if (!affichesAccueil) affichesAccueil = etatAffiches();
        el = document.createElement('div');
        el.id = 'wf-page';
        el.setAttribute('data-type', 'diagnostic');
        el.style.setProperty('--wf-haut', hautEntete());
        document.body.appendChild(el);
        html.classList.add('wf-page-ouverte');
        el.innerHTML = '<div class="wf-page-entete padded-left padded-right"><div><p class="wf-page-surtitre">WolfFlix</p><h1 class="wf-page-titre">Diagnostic</h1>' +
            '<p class="wf-page-compte">Ouvre cette page sur l\'appareil et avec le compte qui ont le souci, puis envoie le rapport.</p></div>' +
            '<div class="wf-page-outils"><button type="button" class="wf-btn wf-btn-pri" data-act="copier-diag"><span class="material-icons content_copy" aria-hidden="true"></span> Copier le rapport</button></div></div>' +
            '<div class="wf-sa-diag padded-left padded-right"><p class="wf-vide">Analyse…</p></div>' +
            '<section class="wf-sa-images padded-left padded-right"><h2 class="wf-sa-titre">Test des affiches</h2>' +
            '<p class="wf-aide">Télécharge les affiches des 40 derniers ajouts depuis cet appareil. <button type="button" class="wf-btn wf-btn-sec" data-act="images">Lancer le test</button></p><div class="wf-sa-images-res"></div></section>';
        var lignes = [];
        var v = versionsChargees();
        var a = affichesAccueil || etatAffiches();
        Promise.all([
            derniereVersion(),
            api().getCurrentUser().catch(function () { return null; }),
            json('DisplayPreferences/usersettings', { userId: api().getCurrentUserId(), client: 'emby' }).catch(function () { return null; })
        ]).then(function (r) {
            var derniere = r[0], u = r[1], prefs = (r[2] && r[2].CustomPrefs) || {};
            var pbs = [];
            if (v.css.length && v.css.indexOf(v.js) === -1) pbs.push('Le CSS du thème (' + v.css.join(', ') + ') et le JavaScript (' + v.js + ') ne sont pas de la même version sur ce navigateur : vide le cache (Ctrl+F5) ; si ça reste, les numéros diffèrent dans Tableau de bord → Général (CSS) et JS Injector.');
            if (!v.css.length) pbs.push('Le CSS du thème n\'est pas chargé sur ce navigateur (bloqueur de pub, cache, ou import manquant).');
            if (derniere && v.js && derniere !== v.js) pbs.push('Une version plus récente du thème existe (' + derniere + ') : change le numéro dans le CSS et dans JS Injector.');
            if (a.attente + a.echec > 0) pbs.push((a.attente + a.echec) + ' affiche(s) visible(s) à l\'écran n\'étai(en)t pas affichée(s) au moment d\'ouvrir cette page (sur ' + a.total + ').');
            var conn = navigator.connection || {};
            var infos = [
                ['Thème chargé', 'JS ' + (v.js || '?') + ' · CSS ' + (v.css.join(', ') || 'aucun') + (derniere ? ' · dernière ' + derniere : '')],
                ['Compte', (u ? u.Name : '?') + (u && u.Policy && u.Policy.IsAdministrator ? ' (administrateur)' : '')],
                ['Navigateur', navigator.userAgent.replace(/^Mozilla\/5\.0 /, '').slice(0, 160)],
                ['Écran', innerWidth + ' × ' + innerHeight + ' · densité ' + (window.devicePixelRatio || 1) + ' · mise en page ' + ((document.documentElement.className.match(/layout-\w+/) || ['?'])[0])],
                ['Connexion', (conn.effectiveType || '?') + (conn.saveData ? ' · économie de données' : '') + (conn.downlink ? ' · ' + conn.downlink + ' Mb/s' : '') + (navigator.deviceMemory ? ' · mémoire ' + navigator.deviceMemory + ' Go' : '')],
                ['Réglages Jellyfin du compte', 'thème ' + (prefs.appTheme || prefs.theme || 'par défaut') + ' · flou d\'aperçu ' + (prefs.blurhash === 'false' ? 'non' : 'oui') + ' · fondu rapide ' + (prefs.fastFadein === 'false' ? 'non' : 'oui') + ' · images de fond ' + (prefs.enableBackdrops === 'true' ? 'oui' : 'non')],
                ['Affiches visibles sur l\'accueil', a.total + ' à l\'écran · ' + a.chargees + ' affichées · ' + a.attente + ' pas encore arrivées · ' + a.echec + ' en échec']
            ];
            lignes = infos.map(function (x) { return x[0] + ' : ' + x[1]; }).concat(pbs.map(function (p) { return '⚠ ' + p; }));
            el.__lignes = lignes;
            el.querySelector('.wf-sa-diag').innerHTML = (pbs.length ? '<ul class="wf-sa-verifs-liste">' + pbs.map(function (p) {
                return '<li class="wf-sa-grave"><span class="material-icons error_outline" aria-hidden="true"></span><div><p>' + esc(p) + '</p></div></li>';
            }).join('') + '</ul>' : '<section class="wf-sa-ok"><span class="material-icons verified" aria-hidden="true"></span> Rien d\'anormal sur ce navigateur.</section>') +
                '<dl class="wf-sa-diag-liste">' + infos.map(function (x) { return '<dt>' + esc(x[0]) + '</dt><dd>' + esc(x[1]) + '</dd>'; }).join('') + '</dl>';
        });
        el.addEventListener('click', function (e) {
            var b = e.target.closest('[data-act]');
            if (!b) return;
            if (b.getAttribute('data-act') === 'images') testerImages(el, b);
            if (b.getAttribute('data-act') === 'copier-diag') {
                var t = 'Diagnostic WolfFlix — ' + new Date().toLocaleString('fr-FR') + '\n' + (el.__lignes || []).join('\n') + (el.__rapportImages ? '\n' + el.__rapportImages : '');
                (navigator.clipboard ? navigator.clipboard.writeText(t) : Promise.reject()).then(function () {
                    b.innerHTML = '<span class="material-icons done" aria-hidden="true"></span> Copié';
                }, function () { window.prompt('Copie ce rapport :', t); });
            }
        });
    }
    window.addEventListener('wf-route', pageDiagnostic);
    window.addEventListener('hashchange', pageDiagnostic);

    window.addEventListener('resize', function () {
        var el = document.getElementById('wf-page');
        if (el && el.getAttribute('data-type') === 'sante') el.style.setProperty('--wf-haut', hautEntete());
    }, { passive: true });
    window.addEventListener('wf-route', page);
    window.addEventListener('hashchange', page);
    if (window.WolfFlix && window.WolfFlix.abonner) window.WolfFlix.abonner(verifierAdmin);
    page();
    pageDiagnostic();
})();
