/* =====================================================================
   WolfFlix — Module « Bandes-annonces » (chargé par wolfflix-core.js)
   Bouton « Bande-annonce » sur les fiches :
   - film : bande-annonce du film ;
   - série : bande-annonce de la saison 1 (sinon de la série) ;
   - saison / épisode : bande-annonce de cette saison (sinon de la série).
   Recherche sur TMDB : vidéos françaises d'abord, anglaises ensuite.
   Si YouTube refuse une vidéo (supprimée, privée, intégration interdite),
   le lecteur passe tout seul à la suivante.
   Nécessite une clé API TMDB (v3) : dans les réglages de l'extension WolfFlix (conseillé), ou dans WolfFlixConfig.tmdb.
   Ce produit utilise l'API TMDB mais n'est ni approuvé ni certifié par TMDB.
   ===================================================================== */
(function () {
    'use strict';

    if (window.__wfBandesAnnonces) return;
    window.__wfBandesAnnonces = true;

    var config = window.WolfFlixConfig || {};
    var cle = String(config.tmdb || '').trim();
    if (/COLLE_TA_CLE/.test(cle)) cle = '';

    var html = document.documentElement;
    /* Les clés TMDB et YouTube se mettent dans les réglages de l'extension WolfFlix (elles restent sur
       le serveur, l'extension sert de relais). Une clé collée dans JS Injector marche toujours. */
    var relais = { tmdb: false, youtube: false };
    var pret = null;
    function preparer() {
        if (pret) return pret;
        if (cle) {
            html.classList.add('wf-ba-actif');
            pret = Promise.resolve(true);
            return pret;
        }
        var a = window.ApiClient;
        if (!a || !a.getCurrentUserId || !a.getCurrentUserId()) return Promise.resolve(false);
        pret = a.getJSON(a.getUrl('WolfFlix/Etat')).then(function (e) {
            relais.tmdb = !!(e && e.aVenir && e.aVenir.tmdb);
            relais.youtube = !!(e && e.youtube);
            if (relais.tmdb) html.classList.add('wf-ba-actif');
            return relais.tmdb;
        }).catch(function () {
            // Serveur injoignable : nouvel essai dans une minute (pas à chaque passage, 4 fois par seconde)
            setTimeout(function () { pret = null; }, 60000);
            return false;
        });
        return pret;
    }

    var TMDB = 'https://api.themoviedb.org/3/';
    var cleYoutube = String(config.youtube || '').trim();
    if (/COLLE_TA_CLE/.test(cleYoutube)) cleYoutube = '';
    var trouvees = {};

    function api() {
        var a = window.ApiClient;
        return a && a.getCurrentUserId && a.getCurrentUserId() ? a : null;
    }
    function esc(t) {
        return String(t == null ? '' : t).replace(/[&<>"']/g, function (c) {
            return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
        });
    }
    function tmdb(chemin, params) {
        if (!cle) {
            var a = window.ApiClient, W = window.WolfFlix;
            var q0 = Object.assign({ chemin: chemin }, params || {});
            // Par la file du cœur : demande coupée si on quitte la fiche
            return W && W.appel ? W.appel('WolfFlix/Tmdb', q0, { delai: 20000 }) : a.getJSON(a.getUrl('WolfFlix/Tmdb', q0));
        }
        var q = 'api_key=' + encodeURIComponent(cle);
        Object.keys(params || {}).forEach(function (k) { q += '&' + k + '=' + encodeURIComponent(params[k]); });
        return fetch(TMDB + chemin + '?' + q).then(function (r) {
            if (!r.ok) throw new Error('TMDB ' + r.status);
            return r.json();
        });
    }

    /* ---------- Recherche sur YouTube ----------
       Sans clé : on passe par Invidious (miroirs publics et libres de YouTube qui
       offrent une recherche ouverte). La liste des miroirs en bonne santé est lue sur
       api.invidious.io, et le script essaie le suivant si l'un ne répond pas.
       Avec une clé YouTube Data v3 (facultative) : recherche officielle, plus fiable.
       Les résultats sont gardés 30 jours dans le navigateur. */
    /* État de la dernière recherche YouTube, affiché en bas du lecteur */
    var etatYt = { source: '', message: '' };

    var MIROIRS_SECOURS = ['https://inv.nadeko.net', 'https://invidious.nerdvpn.de', 'https://yewtu.be', 'https://invidious.privacyredirect.com'];

    function avecDelai(u, ms, init) {
        var ctrl = window.AbortController ? new AbortController() : null;
        var t = setTimeout(function () { if (ctrl) ctrl.abort(); }, ms);
        return fetch(u, Object.assign({ signal: ctrl ? ctrl.signal : undefined }, init || {})).then(function (r) {
            clearTimeout(t);
            if (!r.ok) throw new Error('HTTP ' + r.status);
            return r.json();
        }, function (e) { clearTimeout(t); throw e; });
    }

    var miroirs = null;
    function listeMiroirs() {
        if (miroirs) return miroirs;
        var cle = 'wf-invidious-miroirs';
        try {
            var c = JSON.parse(localStorage.getItem(cle));
            if (c && Date.now() - c.t < 86400000 && c.l.length) { miroirs = Promise.resolve(c.l); return miroirs; }
        } catch (e) { /* rien */ }
        miroirs = avecDelai('https://api.invidious.io/instances.json?sort_by=health', 5000).then(function (l) {
            var ok = (l || []).filter(function (x) {
                var i = x[1] || {};
                return i.type === 'https' && i.api === true && i.cors === true && i.uri;
            }).map(function (x) { return x[1].uri.replace(/\/$/, ''); });
            ok = ok.concat(MIROIRS_SECOURS.filter(function (m) { return ok.indexOf(m) === -1; })).slice(0, 8);
            try { localStorage.setItem(cle, JSON.stringify({ t: Date.now(), l: ok })); } catch (e) { /* plein */ }
            return ok;
        }).catch(function () { return MIROIRS_SECOURS.slice(); });
        return miroirs;
    }

    function rechercheInvidious(q) {
        return listeMiroirs().then(function (l) {
            var i = 0;
            function essai() {
                if (i >= l.length) {
                    etatYt = { source: 'Invidious', message: 'aucun miroir ne répond' };
                    return [];
                }
                var base = l[i++];
                return avecDelai(base + '/api/v1/search?type=video&region=FR&q=' + encodeURIComponent(q), 4500).then(function (r) {
                    if (!Array.isArray(r)) throw new Error('réponse inattendue');
                    // Le miroir qui marche passe en tête pour la prochaine fois
                    l.splice(l.indexOf(base), 1);
                    l.unshift(base);
                    try { localStorage.setItem('wf-invidious-miroirs', JSON.stringify({ t: Date.now(), l: l })); } catch (e) { /* plein */ }
                    etatYt = { source: 'Invidious (' + base.replace(/^https?:\/\//, '') + ')', message: 'OK' };
                    return r.filter(function (v) { return v.type === 'video' && v.videoId; })
                        .map(function (v) { return { id: v.videoId, titre: v.title || '' }; });
                }).catch(essai);
            }
            return essai();
        });
    }

    function rechercheRelaisYoutube(q) {
        var a = window.ApiClient, W = window.WolfFlix;
        var dem = W && W.appel ? W.appel('WolfFlix/Youtube', { q: q }, { voie: 'lent', delai: 20000 }) : a.getJSON(a.getUrl('WolfFlix/Youtube', { q: q }));
        return dem.then(function (r) {
            etatYt = { source: 'clé YouTube (extension)', message: 'OK' };
            return (r.items || []).map(function (it) {
                return { id: it.id && it.id.videoId, titre: (it.snippet && it.snippet.title || '').replace(/&#39;/g, "'").replace(/&amp;/g, '&').replace(/&quot;/g, '"') };
            });
        }, function (e) {
            etatYt = { source: 'clé YouTube (extension)', message: 'erreur' };
            throw e;
        });
    }
    function rechercheApiYoutube(q) {
        var u = 'https://www.googleapis.com/youtube/v3/search?part=snippet&type=video&videoEmbeddable=true&maxResults=15' +
            '&relevanceLanguage=fr&regionCode=FR&q=' + encodeURIComponent(q) + '&key=' + encodeURIComponent(cleYoutube);
        var ctrl = window.AbortController ? new AbortController() : null;
        var minut = setTimeout(function () { if (ctrl) ctrl.abort(); }, 6000);
        return fetch(u, { referrerPolicy: 'strict-origin-when-cross-origin', signal: ctrl ? ctrl.signal : undefined }).then(function (rep) {
            clearTimeout(minut);
            return rep.json().catch(function () { return {}; }).then(function (r) {
                if (!rep.ok || r.error) {
                    var m = (r.error && r.error.message) || ('HTTP ' + rep.status);
                    etatYt = { source: 'clé YouTube', message: 'erreur : ' + m };
                    throw new Error(m);
                }
                etatYt = { source: 'clé YouTube', message: 'OK' };
                return r;
            });
        }).then(function (r) {
            return (r.items || []).map(function (it) {
                return { id: it.id && it.id.videoId, titre: (it.snippet && it.snippet.title || '').replace(/&#39;/g, "'").replace(/&amp;/g, '&').replace(/&quot;/g, '"') };
            });
        });
    }

    /* Texte comparable : minuscules, sans accents ni ponctuation */
    function normal(t) {
        return ' ' + String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
            .replace(/&/g, ' et ').replace(/[^a-z0-9]+/g, ' ').replace(/\s+/g, ' ').trim() + ' ';
    }
    /* Le résultat doit vraiment parler de CE titre (et pas d'un autre film/série) */
    function correspond(titreVideo, noms, annee, saison) {
        var t = normal(titreVideo);
        var ok = noms.some(function (n) {
            var x = normal(n).trim();
            return x.length >= 2 && t.indexOf(' ' + x + ' ') !== -1;
        });
        if (!ok) return false;
        // Une autre année bien précise = probablement un remake ou un autre film
        if (annee) {
            var annees = (t.match(/ (19|20)\d\d /g) || []).map(function (y) { return +y.trim(); });
            if (annees.length && !annees.some(function (y) { return Math.abs(y - annee) <= 1; })) return false;
        }
        // Une autre saison bien précise = pas la bonne vidéo
        if (saison) {
            var m = t.match(/ (saison|season|s) ?0?(\d{1,2}) /);
            if (m && +m[2] !== saison) return false;
        }
        return true;
    }

    function rechercheYoutube(q, saison, noms, annee) {
        if (config.rechercheYoutube === false) return Promise.resolve([]);
        noms = (noms || []).filter(function (n) { return n && normal(n).trim().length >= 2; });
        if (!noms.length) return Promise.resolve([]);
        var cleCache = 'wf-yt3-' + q.toLowerCase();
        try {
            var c = JSON.parse(localStorage.getItem(cleCache));
            if (c && Date.now() - c.t < 30 * 86400000) {
                etatYt = { source: 'mémoire du navigateur', message: c.l.length + ' vidéo(s) gardée(s)' };
                return Promise.resolve(c.l);
            }
        } catch (e) { /* rien */ }
        var source = cleYoutube ? rechercheApiYoutube(q).catch(function () { return rechercheInvidious(q); })
            : relais.youtube ? rechercheRelaisYoutube(q).catch(function () { return rechercheInvidious(q); }) : rechercheInvidious(q);
        return source.then(function (brut) {
            var exclus = /r[ée]action|react|review|critique|explained|expliqu|analyse|fan ?made|concept|parodie|recap|r[ée]sum[ée]|th[ée]orie|making|interview|clip|extrait|scene|sc[èe]ne|ending|fin expliqu/i;
            var l = brut.map(function (v) {
                var t = v.titre;
                if (!/bande[- ]?annonce|trailer|teaser/i.test(t) || exclus.test(t)) return null;
                if (!correspond(t, noms, annee, saison)) return null;
                // VOSTFR si c'est écrit ; VF si c'est écrit, OU si le titre emploie le mot français
                // « bande-annonce » (les vraies VF s'appellent souvent juste « Bande-annonce officielle »)
                var langue = /vostfr|vost\b|sous[- ]titr|\bVO\b|version originale/i.test(t) ? 'VOSTFR' :
                    /\bVF\b|version fran[çc]aise|fran[çc]ais|\bFR\b|bande[- ]?annonce/i.test(t) ? 'VF' : null;
                if (!langue) return null;
                var bonneSaison = saison ? new RegExp('(saison|season|\\bS)\\s*0?' + saison + '\\b', 'i').test(t) : false;
                return { cle: v.id, langue: langue, nom: t, portee: bonneSaison ? 'saison' : 'serie', yt: true };
            }).filter(function (v) { return v && v.cle; });
            if (brut.length) {
                try { localStorage.setItem(cleCache, JSON.stringify({ t: Date.now(), l: l })); } catch (e) { /* plein */ }
            }
            return l;
        }).catch(function () { return []; });
    }

    /* Toutes les vidéos utilisables, triées : VF d'abord, bande-annonce > teaser, officielle, récente */
    function candidats(resultats) {
        function score(v) {
            var s = 0;
            if (v.type === 'Trailer') s += 100;
            else if (v.type === 'Teaser') s += 50;
            else return -1;
            if (v.iso_639_1 === 'fr') s += 1000;
            if (v.official) s += 20;
            if (v.size >= 1080) s += 5;
            return s;
        }
        return (resultats || [])
            .filter(function (v) { return v.site === 'YouTube' && v.key && score(v) >= 0; })
            .sort(function (a, b) {
                return score(b) - score(a) || String(b.published_at || '').localeCompare(String(a.published_at || ''));
            })
            .map(function (v) { return { cle: v.key, langue: v.iso_639_1 === 'fr' ? 'VF' : 'VO', nom: v.name }; });
    }
    function videos(chemin, portee) {
        return tmdb(chemin, { language: 'fr-FR', include_video_language: 'fr,en,null' })
            .then(function (r) {
                return candidats(r.results).map(function (v) { v.portee = portee; return v; });
            })
            .catch(function () { return []; });
    }
    /* Toujours la VF d'abord (jusqu'à 10 vidéos), puis la VOSTFR, la VO seulement en dernier */
    function vfDabord(listes) {
        var tout = [].concat.apply([], listes);
        var vus = {};
        tout = tout.filter(function (v) { if (vus[v.cle]) return false; vus[v.cle] = true; return true; });
        var vf = tout.filter(function (v) { return v.langue === 'VF'; }).slice(0, 10);
        var vost = tout.filter(function (v) { return v.langue === 'VOSTFR'; }).slice(0, 3);
        var vo = tout.filter(function (v) { return v.langue === 'VO'; }).slice(0, 5);
        return vf.concat(vost, vo);
    }
    function nbVf(l) { return l.filter(function (v) { return v.langue === 'VF'; }).length; }

    function parExterne(id, source, champ, type) {
        return tmdb('find/' + id, { external_source: source }).then(function (r) {
            var t = r[champ] && r[champ][0];
            return t ? { type: type, id: t.id } : null;
        }).catch(function () { return null; });
    }
    function idTmdb(item) {
        var ids = item.ProviderIds || {};
        if (item.Type === 'Movie') {
            if (ids.Tmdb) return Promise.resolve({ type: 'movie', id: ids.Tmdb });
            if (ids.Imdb) return parExterne(ids.Imdb, 'imdb_id', 'movie_results', 'movie');
            return Promise.resolve(null);
        }
        if (item.Type === 'Series') {
            if (ids.Tmdb) return Promise.resolve({ type: 'tv', id: ids.Tmdb });
            if (ids.Imdb) return parExterne(ids.Imdb, 'imdb_id', 'tv_results', 'tv');
            if (ids.Tvdb) return parExterne(ids.Tvdb, 'tvdb_id', 'tv_results', 'tv');
        }
        return Promise.resolve(null);
    }

    function chercher(item) {
        if (trouvees[item.Id]) return trouvees[item.Id];
        var p;
        if (item.Type === 'Movie') {
            p = idTmdb(item).then(function (c) {
                return c ? videos('movie/' + c.id + '/videos', 'film') : [];
            }).then(function (l) {
                if (nbVf(l) >= 2) return vfDabord([l]);
                var q = item.Name + (item.ProductionYear ? ' ' + item.ProductionYear : '') + ' bande annonce VF';
                return rechercheYoutube(q, 0, [item.Name, item.OriginalTitle], item.ProductionYear).then(function (y) {
                    y.forEach(function (v) { v.portee = 'film'; });
                    return vfDabord([l.filter(function (v) { return v.langue === 'VF'; }), y, l]);
                });
            });
        } else if (item.Type === 'Series' || item.Type === 'Season' || item.Type === 'Episode') {
            var saison = item.Type === 'Series' ? 1 : item.Type === 'Season' ? item.IndexNumber : item.ParentIndexNumber;
            var serie = item.Type === 'Series' ? Promise.resolve(item) : element(item.SeriesId);
            p = serie.then(idTmdb).then(function (c) {
                if (!c) return null;
                var parSaison = saison > 0 ? videos('tv/' + c.id + '/season/' + saison + '/videos', 'saison') : Promise.resolve([]);
                return Promise.all([parSaison, videos('tv/' + c.id + '/videos', 'serie')]);
            }).then(function (r) {
                if (!r) return [];
                var tmdbSaisonVf = r[0].filter(function (v) { return v.langue === 'VF'; });
                var besoinYt = tmdbSaisonVf.length === 0 || nbVf(r[0].concat(r[1])) < 2;
                if (!besoinYt) return vfDabord([r[0], r[1]]);
                return serie.then(function (se) {
                    var q = se.Name + (saison > 0 ? ' saison ' + saison : '') + ' bande annonce VF';
                    return rechercheYoutube(q, saison, [se.Name, se.OriginalTitle], 0);
                }).then(function (y) {
                    var ySaison = y.filter(function (v) { return v.portee === 'saison'; });
                    var yAutres = y.filter(function (v) { return v.portee !== 'saison'; });
                    // Ordre : VF de la saison (TMDB puis YouTube), VF de la série, puis le reste
                    return vfDabord([tmdbSaisonVf, ySaison, r[1].filter(function (v) { return v.langue === 'VF'; }), yAutres, r[0], r[1]]);
                });
            });
        } else {
            p = Promise.resolve([]);
        }
        trouvees[item.Id] = p.then(function (l) { return l.slice(0, 15); }).catch(function () {
            delete trouvees[item.Id];
            return [];
        });
        return trouvees[item.Id];
    }

    /* ---------- API YouTube (pour détecter les vidéos indisponibles) ---------- */
    var apiYt = null;
    function chargerApiYt() {
        if (apiYt) return apiYt;
        apiYt = new Promise(function (ok) {
            if (window.YT && window.YT.Player) { ok(window.YT); return; }
            var avant = window.onYouTubeIframeAPIReady;
            window.onYouTubeIframeAPIReady = function () {
                if (typeof avant === 'function') avant();
                ok(window.YT);
            };
            var s = document.createElement('script');
            s.src = 'https://www.youtube.com/iframe_api';
            s.onerror = function () { ok(null); };
            document.head.appendChild(s);
            setTimeout(function () { ok(window.YT && window.YT.Player ? window.YT : null); }, 6000);
        });
        return apiYt;
    }

    /* ---------- Lecteur WolfFlix ---------- */
    function ouvrir(liste, titre) {
        var index = 0;
        var fond = document.createElement('div');
        fond.className = 'wf-ba-fond';
        fond.innerHTML = '<div class="wf-ba" role="dialog" aria-modal="true" aria-label="Bande-annonce">' +
            '<div class="wf-ba-haut"><div><p class="wf-ba-surtitre"></p>' +
            '<h2 class="wf-ba-titre">' + esc(titre) + '</h2></div>' +
            '<button type="button" class="wf-ba-fermer" aria-label="Fermer"><span class="material-icons close"></span></button></div>' +
            '<div class="wf-ba-video"></div>' +
            '<div class="wf-ba-bas"><p class="wf-ba-mention"><span class="wf-ba-tmdb">TMDB</span> Ce produit utilise l\'API TMDB mais n\'est ni approuvé ni certifié par TMDB.</p>' +
            '<span class="wf-ba-liens"></span></div>' +
            '<p class="wf-ba-diagnostic"></p></div>';
        document.body.appendChild(fond);
        html.classList.add('wf-modale-ouverte');
        var cadre = fond.querySelector('.wf-ba-video');
        var surtitre = fond.querySelector('.wf-ba-surtitre');
        var liens = fond.querySelector('.wf-ba-liens');
        var diag = fond.querySelector('.wf-ba-diagnostic');
        var nbVfListe = liste.filter(function (v) { return v.langue === 'VF'; }).length;
        diag.textContent = nbVfListe + ' VF · ' + (liste.length - nbVfListe) + ' autres trouvées · recherche YouTube : ' +
            (etatYt.source ? etatYt.source + ' — ' + etatYt.message : (cleYoutube ? 'clé présente, pas utilisée (TMDB suffisait ou résultat en mémoire)' : 'pas utilisée (TMDB suffisait ou résultat en mémoire)'));
        var joueur = null;

        function echec() {
            cadre.innerHTML = '<div class="wf-ba-echec"><span class="material-icons videocam_off" aria-hidden="true"></span>' +
                '<p>Aucune bande-annonce lisible ici pour l\'instant.</p>' +
                '<a class="wf-btn wf-btn-sec" target="_blank" rel="noopener" href="https://www.youtube.com/results?search_query=' +
                encodeURIComponent(titre + ' bande annonce VF') + '">Chercher sur YouTube</a></div>';
            surtitre.textContent = 'Bande-annonce';
            liens.innerHTML = '';
        }
        function charger() {
            if (index >= liste.length) { echec(); return; }
            var v = liste[index];
            surtitre.textContent = 'Bande-annonce · ' + v.langue + (v.portee === 'saison' ? ' · saison' : v.portee === 'serie' ? ' · série' : '') +
                (liste.length > 1 ? ' · ' + (index + 1) + '/' + liste.length : '');
            liens.innerHTML = (index + 1 < liste.length ? '<button type="button" class="wf-ba-autre"><span class="material-icons skip_next" aria-hidden="true"></span> Autre vidéo</button>' : '') +
                '<a class="wf-ba-youtube" href="https://www.youtube.com/watch?v=' + encodeURIComponent(v.cle) + '" target="_blank" rel="noopener">' +
                '<span class="material-icons open_in_new" aria-hidden="true"></span> YouTube</a>';
            if (joueur && joueur.destroy) { try { joueur.destroy(); } catch (e) { /* déjà détruit */ } }
            joueur = null;
            cadre.innerHTML = '<iframe id="wf-ba-iframe" src="https://www.youtube-nocookie.com/embed/' + encodeURIComponent(v.cle) +
                '?autoplay=1&rel=0&modestbranding=1&playsinline=1&hl=fr&cc_lang_pref=fr&enablejsapi=1&origin=' + encodeURIComponent(location.origin) +
                '" title="' + esc(v.nom || titre) + '"' +
                // Jellyfin interdit le « referrer » ; YouTube l'exige (erreur 153) : autorisé pour ce lecteur seulement
                ' referrerpolicy="strict-origin-when-cross-origin"' +
                ' allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen></iframe>';
            var iframe = cadre.querySelector('iframe');
            chargerApiYt().then(function (YT) {
                if (!YT || !iframe.isConnected) return;
                try {
                    joueur = new YT.Player(iframe, {
                        events: {
                            onError: function () { index++; charger(); }
                        }
                    });
                } catch (e) { /* lecture sans détection */ }
            });
        }
        function fermer() {
            if (joueur && joueur.destroy) { try { joueur.destroy(); } catch (e) { /* rien */ } }
            fond.remove();
            html.classList.remove('wf-modale-ouverte');
            document.removeEventListener('keydown', clavier, true);
            window.removeEventListener('wf-route', fermer);
        }
        function clavier(e) { if (e.key === 'Escape') { e.stopPropagation(); fermer(); } }
        document.addEventListener('keydown', clavier, true);
        fond.addEventListener('click', function (e) {
            if (e.target === fond || e.target.closest('.wf-ba-fermer')) fermer();
            else if (e.target.closest('.wf-ba-autre')) { index++; charger(); }
        });
        window.addEventListener('wf-route', fermer);
        charger();
    }

    /* ---------- Bouton sur la fiche ---------- */
    var enCours = {};
    var elements = {};
    var sans = {};
    function element(id) {
        var a = api();
        if (window.WolfFlix && window.WolfFlix.element) return window.WolfFlix.element(id);
        if (!elements[id]) {
            elements[id] = a.getItem(a.getCurrentUserId(), id);
            elements[id].catch(function () { delete elements[id]; });
        }
        return elements[id];
    }
    function fiche() {
        var m = /^#\/details\?(?:[^#]*&)?id=([0-9a-f]{32})/i.exec(location.hash || '');
        if (!m || !api()) return;
        var id = m[1];
        var page = document.querySelector('#itemDetailPage:not(.hide)');
        var boutons = page && page.querySelector('.mainDetailButtons');
        if (!boutons || boutons.offsetParent === null) return;
        var existant = boutons.querySelector('.wf-btn-ba');
        if (existant && existant.getAttribute('data-id') === id) return;
        if (existant) existant.remove();
        if (enCours[id] || sans[id]) return;
        enCours[id] = true;
        preparer().then(function (ok) {
            if (!ok) throw new Error('pas de clé TMDB');
            return element(id);
        }).then(function (item) {
            return chercher(item).then(function (liste) {
                if (!liste.length) { sans[id] = true; return; }
                var p = document.querySelector('#itemDetailPage:not(.hide) .mainDetailButtons');
                if (!p || p.querySelector('.wf-btn-ba[data-id="' + id + '"]')) return;
                var b = document.createElement('button');
                b.type = 'button';
                b.className = 'wf-btn-ba';
                b.setAttribute('data-id', id);
                var numSaison = item.Type === 'Series' ? 1 : item.Type === 'Season' ? item.IndexNumber : item.ParentIndexNumber;
                var etiquette = liste[0].portee === 'saison' ? 'Saison ' + numSaison : liste[0].portee === 'serie' ? 'Série' : '';
                b.title = 'Bande-annonce' + (etiquette ? ' — ' + etiquette : '') + ' (' + liste[0].langue + ')';
                b.innerHTML = '<span class="wf-btn-ba-icone"><span class="material-icons play_arrow" aria-hidden="true"></span></span>' +
                    '<span class="wf-btn-ba-texte">Bande-annonce' + (etiquette ? ' <small>' + etiquette + '</small>' : '') + '</span>' +
                    '<span class="wf-btn-ba-langue">' + liste[0].langue + '</span>';
                var nomSerie = item.Type === 'Series' ? item.Name : (item.SeriesName || item.Name);
                var nom = item.Type === 'Movie' ? item.Name : nomSerie + (etiquette ? ' — ' + etiquette : '');
                b.addEventListener('click', function () { ouvrir(liste, nom); });
                var lecture = p.querySelector('.btnPlay:not(.hide), .btnResume:not(.hide)');
                if (lecture && lecture.nextSibling) p.insertBefore(b, lecture.nextSibling);
                else p.appendChild(b);
            });
        }).catch(function () { /* rien */ }).then(function () { delete enCours[id]; });
    }

    var prevu = false;
    function passer() {
        if (window.WolfFlix && window.WolfFlix.planifier) { window.WolfFlix.planifier(); return; }
        if (prevu) return;
        prevu = true;
        requestAnimationFrame(function () { prevu = false; fiche(); });
    }
    window.addEventListener('wf-route', passer);
    if (window.WolfFlix && window.WolfFlix.abonner) window.WolfFlix.abonner(fiche);
    else new MutationObserver(passer).observe(document.body, { childList: true, subtree: true });
    passer();
})();
