/* =====================================================================
   WolfFlix — Module JS « cœur » (JavaScript Injector)
   - Icônes du site (favicon, écran d'accueil du téléphone)
   - Thème du tableau de bord (Jellyfin n'y charge pas le CSS personnalisé)
   - Repère de la page d'accueil (masque les doublons de la barre du haut)
   - Tuiles « Sagas », « Cycles » et « Favoris » parmi les grandes tuiles de l'accueil
   - Signet de sang sur les affiches en favori
   - « Vu » coché : remet la lecture à zéro et retire la carte de « Continuer »
   - Liens « Sagas » et « Cycles » dans la barre du haut
   - « À suivre » sans limite de temps
   - Charge les modules Sagas & Cycles, Bandes-annonces, Séries, Lecteur et Infos des livres
   - Traînée d'empreintes derrière le curseur (ordinateur uniquement)
   - Inclinaison des affiches vers la souris (ordinateur uniquement)
   Désactiver : décocher le script dans Tableau de bord → JS Injector.
   ===================================================================== */
(function () {
    'use strict';

    if (window.__wolfflixCore) return;
    window.__wolfflixCore = true;

    var VERSION = 'v2.41.5';
    var BASE = 'https://cdn.jsdelivr.net/gh/FenrirRavenswood/wolfflix-theme@' + VERSION + '/';
    var html = document.documentElement;
    var reduitMouvement = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    var sourisPrecise = window.matchMedia('(hover: hover) and (pointer: fine)').matches;

    /* ---------- 1. Icônes du site ---------- */
    function poserIcone(rel, href, sizes) {
        var lien = document.querySelector('link[rel="' + rel + '"]' + (sizes ? '[sizes="' + sizes + '"]' : ''));
        if (!lien) {
            lien = document.createElement('link');
            lien.rel = rel;
            if (sizes) lien.sizes = sizes;
            document.head.appendChild(lien);
        }
        if (lien.href !== href) lien.href = href;
    }

    function icones() {
        document.querySelectorAll('link[rel="icon"], link[rel="shortcut icon"]').forEach(function (l) {
            l.href = BASE + 'assets/icones/favicon.ico';
        });
        poserIcone('icon', BASE + 'assets/icones/favicon.ico');
        poserIcone('apple-touch-icon', BASE + 'assets/icones/apple-touch-icon-180.png');
        var couleur = document.querySelector('meta[name="theme-color"]');
        if (couleur) couleur.content = '#0A0A0C';
    }

    /* ---------- 2. Routes : accueil et tableau de bord ---------- */
    var CSS_TABLEAU = ['css/00-fondations.css', 'css/60-tableau-de-bord.css'];

    function cssTableau(actif) {
        CSS_TABLEAU.forEach(function (chemin, i) {
            var id = 'wf-tableau-css-' + i;
            var lien = document.getElementById(id);
            if (actif && !lien) {
                lien = document.createElement('link');
                lien.id = id;
                lien.rel = 'stylesheet';
                lien.href = BASE + chemin;
                document.head.appendChild(lien);
            } else if (!actif && lien) {
                lien.remove();
            }
        });
    }

    var dernierHash = null;
    function route() {
        var h = location.hash || '';
        if (h !== dernierHash) elements = {};
        dernierHash = h;
        changerDePage(h);
        var tableau = /^#\/(dashboard|metadata|configurationpage)/.test(h);
        var accueil = (h === '' || h === '#/' || /^#\/home(\?|$)/.test(h)) && !/[?&](tab=1|wf=)/.test(h);
        html.classList.toggle('wf-tableau', tableau);
        try { window.dispatchEvent(new CustomEvent('wf-route', { detail: h })); } catch (e) { /* ancien navigateur */ }
        html.classList.toggle('wf-accueil', accueil);
        html.classList.toggle('wf-favoris', /^#\/home\?(?:[^#]*&)?tab=1/.test(h));
        cssTableau(tableau);
    }

    /* ---------- 3. Tuiles « Sagas », « Cycles », « Favoris » sur l'accueil ---------- */
    var TUILES = [
        { cle: 'sagas', href: '#/home?wf=sagas', icone: 'theaters', texte: 'Sagas' },
        { cle: 'cycles', href: '#/home?wf=cycles', icone: 'all_inclusive', texte: 'Cycles' },
        { cle: 'avenir', href: '#/home?wf=avenir', icone: 'event', texte: 'À venir' },
        { cle: 'suivi', href: '#/home?wf=suivi', icone: 'insights', texte: 'Mon suivi' },
        { cle: 'sante', href: '#/home?wf=sante', icone: 'monitor_heart', texte: 'Santé', admin: true },
        { cle: 'favoris', href: '#/home?tab=1', icone: 'favorite', texte: 'Favoris' }
    ];
    function tuiles() {
        if (!html.classList.contains('wf-accueil')) return;
        // « Mes médias » en grandes cartes (réglage d'affichage, souvent sur ordinateur) : pas de tuiles,
        // la barre du haut garde alors ses liens (Sagas, Cycles, À venir, Mon suivi)
        var conteneurs = document.querySelectorAll('.homeLibraryButtonContainer');
        html.classList.toggle('wf-tuiles', Array.prototype.some.call(conteneurs, function (c) { return c.offsetParent !== null; }));
        conteneurs.forEach(function (c) {
            TUILES.forEach(function (t) {
                if (c.querySelector('.wf-tuile-' + t.cle)) return;
                if (t.admin && !html.classList.contains('wf-admin')) return;
                var a = document.createElement('a');
                a.setAttribute('is', 'emby-linkbutton');
                a.href = t.href;
                a.className = 'raised homeLibraryButton emby-button wf-tuile wf-tuile-' + t.cle;
                a.innerHTML = '<span class="material-icons homeLibraryIcon ' + t.icone + '" aria-hidden="true"></span><span class="homeLibraryText">' + t.texte + '</span>';
                c.appendChild(a);
            });
        });
    }

    /* ---------- 3a. Liens « Sagas » et « Cycles » dans la barre du haut ---------- */
    var LIENS_NAV = [
        { cle: 'sagas', href: '#/home?wf=sagas', icone: 'theaters', texte: 'Sagas' },
        { cle: 'cycles', href: '#/home?wf=cycles', icone: 'all_inclusive', texte: 'Cycles' },
        { cle: 'avenir', href: '#/home?wf=avenir', icone: 'event', texte: 'À venir' },
        { cle: 'suivi', href: '#/home?wf=suivi', icone: 'insights', texte: 'Mon suivi' },
        { cle: 'sante', href: '#/home?wf=sante', icone: 'monitor_heart', texte: 'Santé', admin: true }
    ];
    function liensNav() {
        var modele = document.querySelector('.MuiToolbar-root a.MuiButton-root[href$="/home?tab=1"]');
        if (!modele || !modele.parentNode) return;
        var parent = modele.parentNode;
        var h = location.hash || '';
        LIENS_NAV.forEach(function (l) {
            if (l.admin && !html.classList.contains('wf-admin')) return;
            var a = parent.querySelector(':scope > .wf-nav-' + l.cle);
            if (!a) {
                a = modele.cloneNode(true);
                a.classList.add('wf-nav', 'wf-nav-' + l.cle);
                a.classList.remove('MuiButton-colorPrimary', 'MuiButton-textPrimary', 'Mui-selected');
                a.classList.add('MuiButton-colorInherit', 'MuiButton-textInherit');
                a.setAttribute('href', l.href);
                a.removeAttribute('aria-current');
                var icone = a.querySelector('.MuiButton-startIcon');
                Array.prototype.slice.call(a.childNodes).forEach(function (n) { if (n !== icone) a.removeChild(n); });
                if (icone) icone.innerHTML = '<span class="material-icons" aria-hidden="true">' + l.icone + '</span>';
                a.appendChild(document.createTextNode(l.texte));
                parent.appendChild(a);
            } else if (a !== parent.lastElementChild && a.nextElementSibling && !a.nextElementSibling.classList.contains('wf-nav')) {
                parent.appendChild(a);
            }
            a.classList.toggle('wf-nav-actif', h.indexOf('wf=' + l.cle) !== -1);
        });
        // L'ordre : Sagas puis Cycles, toujours à la fin
        var sagas = parent.querySelector(':scope > .wf-nav-sagas');
        var cycles = parent.querySelector(':scope > .wf-nav-cycles');
        if (sagas && cycles && sagas.nextElementSibling !== cycles) parent.insertBefore(sagas, cycles);
    }

    /* ---------- 3b. API Jellyfin (petits utilitaires) ---------- */
    function api() { return window.ApiClient && window.ApiClient.getCurrentUserId && window.ApiClient.getCurrentUserId() ? window.ApiClient : null; }

    /* ---------- 3c. Signet de sang sur les favoris ---------- */
    var favoris = null;          // ensemble des Id en favori
    var favorisCharge = 0;
    function chargerFavoris(force) {
        var a = api();
        if (!a) return;
        if (!force && Date.now() - favorisCharge < 60000) return;
        favorisCharge = Date.now();
        a.getJSON(a.getUrl('Users/' + a.getCurrentUserId() + '/Items', {
            Recursive: true, Filters: 'IsFavorite', Fields: 'ParentId',
            EnableImages: false, EnableUserData: false,
            IncludeItemTypes: 'Movie,Series,Season,Episode,BoxSet,Video,MusicAlbum,Book'
        })).then(function (r) {
            favoris = {};
            (r.Items || []).forEach(function (i) { favoris[i.Id] = true; });
            marquerFavoris(true);
        }).catch(function () { /* hors ligne : on réessaiera */ });
    }
    var versionFavoris = 0;
    function marquerFavoris(tout) {
        if (!favoris) return;
        if (tout) versionFavoris++;
        var v = String(versionFavoris);
        // Seules les cartes nouvelles (ou toutes si la liste a changé) sont examinées
        document.querySelectorAll('.card[data-id]:not([data-wf-fav="' + v + '"])').forEach(function (carte) {
            carte.setAttribute('data-wf-fav', v);
            var est = !!favoris[carte.getAttribute('data-id')];
            var scal = carte.querySelector('.cardScalable');
            if (!scal) return;
            var signet = scal.querySelector(':scope > .wf-signet');
            if (est && !signet) {
                signet = document.createElement('span');
                signet.className = 'wf-signet';
                signet.setAttribute('aria-hidden', 'true');
                signet.innerHTML = '<span class="material-icons favorite"></span>';
                scal.appendChild(signet);
            } else if (!est && signet) {
                signet.remove();
            }
        });
        var m = /[?&]id=([0-9a-f]{32})/i.exec(location.hash);
        var affiche = document.querySelector('.detailImageContainer .card');
        if (m && affiche && affiche.getAttribute('data-id') !== m[1]) {
            affiche.setAttribute('data-id', m[1]);
            affiche.removeAttribute('data-wf-fav');
        }
    }

    /* Sceau « Vu » : la classe est posée une seule fois par indicateur (bien plus léger que :has) */
    function marquerVus() {
        document.querySelectorAll('.playedIndicator:not([data-wf-vu])').forEach(function (ind) {
            ind.setAttribute('data-wf-vu', '');
            var c = ind.closest('.cardImageContainer');
            if (c) c.classList.add('wf-vu');
        });
    }

    /* ---------- 3d. Clics sur « Vu » et « Favori » ---------- */
    function remettreAZero(id) {
        var a = api();
        if (!a) return;
        var corps = JSON.stringify({ PlaybackPositionTicks: 0 });
        a.ajax({
            type: 'POST', contentType: 'application/json', data: corps,
            url: a.getUrl('UserItems/' + id + '/UserData', { userId: a.getCurrentUserId() })
        }).catch(function () {
            return a.ajax({
                type: 'POST', contentType: 'application/json', data: corps,
                url: a.getUrl('Users/' + a.getCurrentUserId() + '/Items/' + id + '/UserData')
            });
        }).catch(function () { /* sans gravité */ });
    }
    function retirerDeContinuer(id) {
        document.querySelectorAll('.itemsContainer[data-monitor*="videoplayback"] .card[data-id="' + id + '"]').forEach(function (c) {
            var sec = c.closest('.verticalSection');
            if (sec && sec.querySelector('a[href*="nextup"]')) return;
            c.classList.add('wf-retrait');
            setTimeout(function () { c.remove(); }, 450);
        });
    }
    function surClic(e) {
        var bouton = e.target.closest && e.target.closest('button[is="emby-playstatebutton"], button[is="emby-ratingbutton"]');
        if (!bouton) return;
        var id = bouton.getAttribute('data-id');
        if (!id) return;
        var lecture = bouton.getAttribute('is') === 'emby-playstatebutton';
        // Le bouton garde le focus après le clic : on le relâche pour que la carte se repose
        setTimeout(function () { if (document.activeElement === bouton) bouton.blur(); }, 0);
        delete elements[id];
        setTimeout(function () {
            if (lecture) {
                if (bouton.classList.contains('playstatebutton-played')) {
                    remettreAZero(id);
                    retirerDeContinuer(id);
                }
            } else {
                var icone = bouton.querySelector('.material-icons');
                var est = !!(icone && icone.classList.contains('ratingbutton-icon-withrating'));
                if (!favoris) favoris = {};
                if (est) favoris[id] = true; else delete favoris[id];
                marquerFavoris(true);
            }
        }, 500);
    }

    /* ---------- 3d bis. « À suivre » sans limite de temps ----------
       Jellyfin retire une série de « À suivre » après 365 jours sans visionnage
       (réglage local à chaque navigateur). On le pousse à 100 ans. */
    function aSuivreSansLimite() {
        var a = api();
        if (!a) return;
        try {
            var cle = a.getCurrentUserId() + '-maxDaysForNextUp';
            if (localStorage.getItem(cle) !== '36500') localStorage.setItem(cle, '36500');
        } catch (e) { /* stockage indisponible */ }
    }

    /* ---------- Diagnostic : montre l'élément réellement touché (téléphone) ----------
       Activé par « testClics: true » dans JS Injector. Chaque appui affiche en haut de l'écran
       l'élément qui reçoit le toucher et ses parents, pour trouver ce qui bloque un clic. */
    var testActif = false;
    function testClics() {
        if (testActif) return;
        testActif = true;
        try { sessionStorage.setItem('wf-test-clics', '1'); } catch (e) { /* navigation privée */ }
        var dernier = '';
        function decrire(el) {
            if (!el || !el.tagName) return '?';
            var st = getComputedStyle(el);
            return el.tagName.toLowerCase() + (el.id ? '#' + el.id : '') +
                (typeof el.className === 'string' && el.className.trim() ? '.' + el.className.trim().split(/\s+/).slice(0, 4).join('.') : '') +
                (st.position !== 'static' ? ' [' + st.position + (st.zIndex !== 'auto' ? ' z' + st.zIndex : '') + ']' : '') +
                (st.pointerEvents === 'none' ? ' [sans clic]' : '');
        }
        document.addEventListener('pointerdown', function (e) {
            var el = document.elementFromPoint(e.clientX, e.clientY);
            var lignes = [];
            for (var n = el, k = 0; n && n !== document.body && k < 7; n = n.parentElement, k++) lignes.push(decrire(n));
            var lien = el && el.closest && el.closest('a[href], [data-action], button, .itemAction');
            var b = document.getElementById('wf-test-clics');
            if (!b) {
                b = document.createElement('pre');
                b.id = 'wf-test-clics';
                b.style.cssText = 'position:fixed;left:0;right:0;top:0;z-index:99999;margin:0;padding:6px 8px;font:11px/1.35 monospace;' +
                    'white-space:pre-wrap;word-break:break-all;color:#fff;background:rgba(120,0,0,.92);pointer-events:none';
                document.body.appendChild(b);
            }
            dernier = 'TEST CLICS WolfFlix ' + VERSION + ' · écran ' + innerWidth + 'x' + innerHeight + '\n' +
                'Touché : ' + lignes.join('\n  dans ') +
                '\nLien / action : ' + (lien ? decrire(lien) + (lien.getAttribute('href') ? ' → ' + lien.getAttribute('href').slice(0, 60) : '') +
                (lien.getAttribute('data-action') ? ' (action ' + lien.getAttribute('data-action') + ')' : '') : 'AUCUN');
            b.textContent = dernier + '\nClic reçu : en attente…';
            var page = location.hash;
            setTimeout(function () {
                if (b.textContent.indexOf('en attente') !== -1) b.textContent = dernier + '\nClic reçu : NON (le toucher n\'a pas donné de clic)';
                if (location.hash !== page) b.textContent += '\nPage changée : oui';
            }, 900);
        }, true);
        document.addEventListener('click', function (e) {
            var b = document.getElementById('wf-test-clics');
            if (!b) return;
            setTimeout(function () {
                b.textContent = dernier + '\nClic reçu : oui sur ' + decrire(e.target) + (e.defaultPrevented ? ' (bloqué par un script)' : '');
            }, 0);
        }, true);
    }
    // Pour l'activer sans toucher au JS Injector : ajouter « wftest » à la fin de l'adresse
    window.addEventListener('hashchange', function () { if (/wftest/.test(location.hash || '')) testClics(); });

    /* ---------- Réseau : deux files d'attente, des demandes annulables ----------
       Un navigateur n'ouvre que 6 connexions à la fois vers le serveur (sans HTTPS / HTTP/2). Si les modules
       en gardent trop, longtemps, les affiches et les pages de Jellyfin attendent leur tour : chargements de
       plusieurs minutes, onglets vides. Toutes les demandes WolfFlix passent donc par deux files :
         · « vite » : 2 demandes à la fois au plus (infos de Jellyfin, mémos, TMDB…) ;
         · « lent » : 1 seule à la fois (sources lentes de l'extension : extras, voix, traductions…).
       Le thème n'occupe ainsi jamais plus de 3 connexions. Une demande liée à une page est VRAIMENT
       coupée (AbortController) quand on quitte cette page, et toute demande a un délai maximal. */
    var VOIES = { vite: { max: 2, n: 0, file: [] }, lent: { max: 1, n: 0, file: [] } };
    var actifs = [];
    var clePageCourante = '';
    function clePage(h) {
        var m = /^#\/details\?(?:[^#]*&)?id=([0-9a-f]{32})/i.exec(h || '');
        if (m) return 'd:' + m[1].toLowerCase();
        return String(h || '').replace(/[?&](serverId|context|tab|startIndex|wftest)=[^&]*/gi, '');
    }
    function abandon() { var e = new Error('abandon'); e.abandon = true; return e; }
    function changerDePage(h) {
        var c = clePage(h);
        if (c === clePageCourante) return;
        clePageCourante = c;
        ['vite', 'lent'].forEach(function (v) {
            VOIES[v].file = VOIES[v].file.filter(function (t) {
                if (t.page === null || t.page === c) return true;
                t.ko(abandon());
                return false;
            });
        });
        actifs.forEach(function (x) { if (x.page !== null && x.page !== c && x.ctrl) x.ctrl.abort(); });
    }
    function entetes(a) {
        var h = { accept: 'application/json' };
        try { if (typeof a.setRequestHeaders === 'function') a.setRequestHeaders(h); } catch (e) { /* ancien client */ }
        if (!h.Authorization && !h.authorization && a.accessToken) h.Authorization = 'MediaBrowser Token="' + a.accessToken() + '"';
        return h;
    }
    function avancer(nom) {
        var v = VOIES[nom];
        while (v.n < v.max && v.file.length) {
            var t = v.file.shift();
            if (t.page !== null && t.page !== clePageCourante) { t.ko(abandon()); continue; }
            v.n++;
            t.lancer(function (voie) { return function () { voie.n--; avancer(nom); }; }(v));
        }
    }
    function enFile(nom, page, lancer) {
        return new Promise(function (ok, ko) {
            VOIES[nom].file.push({ page: page, ok: ok, ko: ko, lancer: function (fin) {
                var p;
                try { p = Promise.resolve(lancer()); } catch (e) { p = Promise.reject(e); }
                p.then(function (r) { fin(); ok(r); }, function (e) { fin(); ko(e); });
            } });
            avancer(nom);
        });
    }
    /* appel('Users/…/Items', {…}, { voie: 'lent', methode: 'POST', corps: {…}, delai: 20000, page: false })
       Réponse : le JSON (null pour 204). Une réponse 202 (« pas encore prêt ») est une erreur avec statut 202. */
    function appel(chemin, q, o) {
        o = o || {};
        var a = api();
        if (!a) return Promise.reject(new Error('hors connexion'));
        var page = o.page === false ? null : clePageCourante;
        return enFile(o.voie === 'lent' ? 'lent' : 'vite', page, function () {
            var ctrl = window.AbortController ? new AbortController() : null;
            var suivi = { ctrl: ctrl, page: page };
            actifs.push(suivi);
            var minuterie = setTimeout(function () { if (ctrl) ctrl.abort(); }, o.delai || 20000);
            var init = { method: o.methode || 'GET', headers: entetes(a), signal: ctrl ? ctrl.signal : undefined };
            if (o.corps !== undefined) {
                init.body = typeof o.corps === 'string' ? o.corps : JSON.stringify(o.corps);
                init.headers['Content-Type'] = 'application/json';
            }
            function fin() { clearTimeout(minuterie); actifs = actifs.filter(function (x) { return x !== suivi; }); }
            return fetch(a.getUrl(chemin, q || {}), init).then(function (r) {
                if (!r.ok || r.status === 202) { var e = new Error('HTTP ' + r.status); e.statut = r.status; throw e; }
                if (r.status === 204) return null;
                return r.text().then(function (t) {
                    if (!t) return null;
                    try { return JSON.parse(t); } catch (e) { return t; }
                });
            }).then(function (d) { fin(); return d; }, function (e) {
                fin();
                if (e && e.name === 'AbortError') throw abandon();
                throw e;
            });
        });
    }
    /* Ancienne file des modules (fonction qui renvoie une promesse) : même voie « vite », mêmes 2 places */
    function requete(fn) {
        return enFile('vite', null, fn);
    }

    /* ---------- Lancer la lecture d'un titre depuis une carte WolfFlix ----------
       Film / épisode : reprise là où on s'était arrêté. Série / saison : l'épisode à suivre.
       La commande passe par le serveur (« jouer maintenant » sur CET appareil), comme une télécommande. */
    function jouer(id) {
        var a = api();
        if (!a) return Promise.reject(new Error('hors connexion'));
        var u = a.getCurrentUserId();
        return a.getItem(u, id).then(function (it) {
            if (it.Type !== 'Series' && it.Type !== 'Season') return it;
            var serie = it.Type === 'Series' ? it.Id : it.SeriesId;
            return a.getJSON(a.getUrl('Shows/NextUp', { UserId: u, SeriesId: serie, Limit: 1, EnableResumable: true, Fields: 'UserData' })).then(function (r) {
                var e = r.Items && r.Items[0];
                // Saison demandée mais l'épisode à suivre est ailleurs : premier épisode non vu de CETTE saison
                if (e && (it.Type === 'Series' || e.SeasonId === it.Id)) return e;
                return a.getJSON(a.getUrl('Users/' + u + '/Items', {
                    ParentId: it.Id, Recursive: true, IncludeItemTypes: 'Episode', IsPlayed: false, IsMissing: false,
                    SortBy: 'ParentIndexNumber,IndexNumber', SortOrder: 'Ascending', Limit: 1, Fields: 'UserData'
                })).then(function (r2) { return (r2.Items && r2.Items[0]) || e || it; });
            });
        }).then(function (cible) {
            var ud = cible.UserData || {};
            var pos = !ud.Played && ud.PlaybackPositionTicks ? ud.PlaybackPositionTicks : 0;
            return a.getJSON(a.getUrl('Sessions', { DeviceId: a.deviceId() })).then(function (l) {
                var sid = l && l[0] && l[0].Id;
                if (!sid) throw new Error('session introuvable');
                var q = { playCommand: 'PlayNow', itemIds: cible.Id };
                if (pos) q.startPositionTicks = pos;
                return a.ajax({ type: 'POST', url: a.getUrl('Sessions/' + sid + '/Playing', q) });
            });
        });
    }
    document.addEventListener('click', function (e) {
        var b = e.target.closest && e.target.closest('.wf-jouer[data-id]');
        if (!b) return;
        e.preventDefault();
        e.stopPropagation();
        if (b.classList.contains('wf-jouer-attente')) return;
        b.classList.add('wf-jouer-attente');
        var id = b.getAttribute('data-id');
        jouer(id).catch(function () {
            // Commande refusée (appareil non pilotable) : on ouvre la fiche, avec son bouton Lecture
            location.hash = '#/details?id=' + id + '&serverId=' + (window.ApiClient && window.ApiClient.serverId ? window.ApiClient.serverId() : '');
        }).then(function () {
            setTimeout(function () { b.classList.remove('wf-jouer-attente'); }, 2500);
        });
    }, true);
    document.addEventListener('keydown', function (e) {
        if ((e.key === 'Enter' || e.key === ' ') && e.target.classList && e.target.classList.contains('wf-jouer')) {
            e.preventDefault();
            e.target.click();
        }
    }, true);

    /* ---------- Affiches bloquées ----------
       Jellyfin cache une affiche (classe lazy-hidden) pendant qu'elle se télécharge et ne la montre
       qu'une fois arrivée. Si le téléchargement échoue (serveur occupé, coupure réseau), elle reste
       invisible pour toujours. Ici, une affiche visible encore bloquée après quelques secondes est
       retéléchargée (3 essais, de plus en plus espacés). */
    var essaisImages = typeof WeakMap === 'function' ? new WeakMap() : null;
    // Au plus 2 réparations en même temps, et seulement après une longue attente : une affiche lente est encore en
    // route, la redemander tôt doublait le travail du serveur (cause des affiches grises qui n'arrivaient jamais)
    var reparationsEnCours = 0;
    function reparerImages() {
        if (!essaisImages || document.hidden) return;
        var maintenant = Date.now();
        var hauteur = window.innerHeight || 800;
        var largeur = window.innerWidth || 1200;
        document.querySelectorAll('.lazy-hidden[data-src], .lazy[data-src]').forEach(function (el) {
            var src = el.getAttribute('data-src');
            if (!src) return;
            var b = el.getBoundingClientRect();
            if (!b.width || b.bottom < -100 || b.top > hauteur + 100 || b.right < -100 || b.left > largeur + 100) return;
            var e = essaisImages.get(el);
            if (!e) { essaisImages.set(el, { vu: maintenant, n: 0, enCours: false }); return; }
            if (e.enCours || e.n >= 2 || reparationsEnCours >= 2 || maintenant - e.vu < 45000 * (e.n + 1)) return;
            e.enCours = true;
            e.n++;
            reparationsEnCours++;
            var img = new Image();
            img.onload = function () {
                e.enCours = false;
                reparationsEnCours--;
                if (el.getAttribute('data-src') !== src) return;   // Jellyfin a fini entre-temps
                if (el.tagName === 'IMG') el.setAttribute('src', src); else el.style.backgroundImage = "url('" + src + "')";
                el.removeAttribute('data-src');
                el.classList.remove('lazy-hidden');
                el.classList.add('lazy-image-fadein-fast');
            };
            img.onerror = function () { e.enCours = false; reparationsEnCours--; e.vu = Date.now(); };
            img.src = src;
        });
        // Cartes WolfFlix (sagas, cycles…) : si le chargement « à la demande » du navigateur ne s'est pas déclenché
        // (vu sur certains navigateurs), l'affiche visible est chargée ici
        document.querySelectorAll('[data-wf-src]').forEach(function (el) {
            var src = el.getAttribute('data-wf-src');
            if (el.hasAttribute('data-wf-charge')) return;   // déjà en route (module Sagas) : pas de doublon
            var b = el.getBoundingClientRect();
            if (!src || !b.width || b.bottom < -100 || b.top > hauteur + 100 || b.right < -100 || b.left > largeur + 100) return;
            var e = essaisImages.get(el);
            if (!e) { essaisImages.set(el, { vu: maintenant, n: 0, enCours: false }); return; }
            if (e.enCours || e.n >= 2 || maintenant - e.vu < 4000 + 20000 * e.n) return;
            e.enCours = true;
            e.n++;
            var img = new Image();
            img.onload = function () {
                e.enCours = false;
                if (el.getAttribute('data-wf-src') !== src) return;
                el.style.backgroundImage = 'url("' + src + '")';
                el.removeAttribute('data-wf-src');
            };
            img.onerror = function () { e.enCours = false; e.vu = Date.now(); };
            img.src = src;
        });
        // Cartes « React » de Jellyfin (onglets des bibliothèques) : <img> restée invisible après un échec
        document.querySelectorAll('.card img[src]').forEach(function (im) {
            if (!im.complete || im.naturalWidth > 0) return;
            var src = im.getAttribute('src');
            if (!src || src.indexOf('/Images/') === -1) return;
            var b = im.getBoundingClientRect();
            if (!b.width || b.bottom < -100 || b.top > hauteur + 100 || b.right < -100 || b.left > largeur + 100) return;
            var e = essaisImages.get(im);
            if (!e) { essaisImages.set(im, { vu: maintenant, n: 0 }); return; }
            if (e.n >= 2 || reparationsEnCours >= 2 || maintenant - e.vu < 8000 * (e.n + 1)) return;
            e.n++;
            e.vu = maintenant;
            im.setAttribute('src', src.replace(/([?&])wfr=\d+/, '$1wfr=' + e.n).replace(/^([^?]*)$/, '$1?wfr=' + e.n) + (/[?&]wfr=/.test(src) || src.indexOf('?') === -1 ? '' : '&wfr=' + e.n));
        });
    }
    setInterval(function () { if (!/^#\/video/.test(location.hash || '')) reparerImages(); }, 3000);

    /* ---------- Rapport des affiches (temporaire, pour trouver les affiches grises) ----------
       Activé en ouvrant une adresse qui contient « wfdiag » (ex. …/web/#/home?wfdiag=1), pour 20 minutes sur cet
       appareil. Toutes les 15 s, l'état des affiches visibles est rangé sur le serveur (mémo « diag-pc » ou
       « diag-tel »), pour être relu depuis un autre appareil. Aucune donnée ne sort du serveur. */
    var diagErreurs = [];
    window.addEventListener('error', function (e) {
        if (diagErreurs.length < 15) diagErreurs.push(String(e.message || (e.target && (e.target.src || e.target.href)) || 'erreur').slice(0, 200));
    }, true);
    var diagTestes = {};
    function diagUrl(el) {
        if (el.tagName === 'IMG') return el.currentSrc || el.getAttribute('src') || '';
        var u = el.getAttribute('data-src') || el.getAttribute('data-wf-src') || (el.getAttribute('data-wf-images') || '').split('|')[0] || '';
        if (!u) { var m = /url\(["']?([^"')]+)/.exec(el.style.backgroundImage || getComputedStyle(el).backgroundImage || ''); u = m ? m[1] : ''; }
        return u;
    }
    function diagTester(u) {
        var t0 = performance.now(), r = { u: u.replace(/api_key=[^&]+/, 'K').slice(-140) };
        var p1 = fetch(u, { credentials: 'same-origin' }).then(function (x) {
            r.statut = x.status; r.type = x.headers.get('content-type'); r.cc = x.headers.get('cache-control');
            return x.blob().then(function (b) { r.taille = b.size; r.msFetch = Math.round(performance.now() - t0); });
        }, function (e) { r.erreurFetch = String(e && e.message || e); r.msFetch = Math.round(performance.now() - t0); });
        var p2 = new Promise(function (ok) {
            var im = new Image(), t1 = performance.now();
            var fin = setTimeout(function () { r.image = 'rien après 30 s'; ok(); }, 30000);
            im.onload = function () { clearTimeout(fin); r.image = 'ok ' + im.naturalWidth + 'x' + im.naturalHeight + ' en ' + Math.round(performance.now() - t1) + ' ms'; ok(); };
            im.onerror = function () { clearTimeout(fin); r.image = 'erreur en ' + Math.round(performance.now() - t1) + ' ms'; ok(); };
            im.src = u;
        });
        return Promise.all([p1, p2]).then(function () { return r; });
    }
    function diagRapport() {
        var fin = 0;
        try { fin = +localStorage.getItem('wf-diag-jusqua') || 0; } catch (e) { fin = 0; }
        if (/wfdiag/.test(location.hash || '')) { fin = Date.now() + 20 * 60000; try { localStorage.setItem('wf-diag-jusqua', String(fin)); } catch (e) { /* rien */ } }
        if (document.hidden || !api()) return;
        var force = Date.now() <= fin;
        var h = window.innerHeight, l = window.innerWidth;
        var vus = [];
        document.querySelectorAll('.cardImageContainer, .card img, .wf-carte [data-wf-src]').forEach(function (e) {
            var b = e.getBoundingClientRect();
            if (!b.width || b.bottom < 0 || b.top > h || b.right < 0 || b.left > l) return;
            vus.push(e);
        });
        var ko = vus.filter(function (e) {
            if (e.tagName === 'IMG') return !(e.complete && e.naturalWidth > 0);
            if (e.querySelector('img')) return false;   // carte React : c'est l'<img> qui compte
            if (e.classList.contains('defaultCardBackground') || e.classList.contains('wf-sans-image')) return false;
            return !(e.style.backgroundImage && e.style.backgroundImage !== 'none' && !e.classList.contains('lazy-hidden'));
        });
        var details = ko.slice(0, 12).map(function (e) {
            var cs = getComputedStyle(e), carte = e.closest('.card');
            return {
                titre: carte ? (carte.innerText || '').split('\n').filter(Boolean)[0] : '', tag: e.tagName, classes: e.className,
                wf: !!(carte && carte.classList.contains('wf-carte')), attr: ['data-src', 'data-wf-src', 'data-wf-charge', 'data-wf-images'].filter(function (a) { return e.hasAttribute(a); }).join(','),
                styleBg: (e.style.backgroundImage || '').slice(0, 60), cssBg: cs.backgroundImage.slice(0, 60), opacite: cs.opacity, visible: cs.visibility, affichage: cs.display,
                taille: Math.round(e.getBoundingClientRect().width) + 'x' + Math.round(e.getBoundingClientRect().height),
                complet: e.tagName === 'IMG' ? e.complete + ' ' + e.naturalWidth : '', url: diagUrl(e).replace(/api_key=[^&]+/, 'K').slice(-140)
            };
        });
        // Sans « wfdiag » : rapport automatique seulement s'il y a des cases grises, une fois par minute au plus,
        // et jamais depuis le navigateur de l'appli Claude (pour ne pas écraser le rapport d'un autre appareil)
        if (!force && (!ko.length || /Claude\//.test(navigator.userAgent) || Date.now() - (diagRapport.dernier || 0) < 60000)) return;
        diagRapport.dernier = Date.now();
        var aTester = ko.map(diagUrl).filter(function (u) { return u && !diagTestes[u]; }).slice(0, 3);
        Promise.all(aTester.map(function (u) { diagTestes[u] = 1; return diagTester(u); })).then(function (tests) {
            var d = {
                quand: new Date().toISOString(), version: VERSION, ua: navigator.userAgent, ecran: l + 'x' + h + ' @' + (window.devicePixelRatio || 1),
                page: (location.hash || '').slice(0, 120), adresse: location.origin, serveur: api().serverAddress ? api().serverAddress() : '',
                visibles: vus.length, grises: ko.length, details: details, tests: tests, erreurs: diagErreurs.slice(), files: { vite: VOIES.vite.n + '/' + VOIES.vite.file.length, lent: VOIES.lent.n + '/' + VOIES.lent.file.length }
            };
            var cle = 'diag-' + (/Mobi|Android/i.test(navigator.userAgent) ? 'tel' : 'pc') + (force ? '' : '-auto');
            var a = api();
            var corps = JSON.stringify({ t: Date.now(), d: d });
            fetch(a.getUrl('WolfFlix/Memo', { cle: cle }), { method: 'POST', headers: (function () { var x = entetes(a); x['Content-Type'] = 'application/json'; return x; })(), body: corps }).catch(function () { /* rien */ });
        });
    }
    setInterval(diagRapport, 15000);
    /* Signe de vie : version du thème et état des 8 premières affiches visibles (toutes les 2 min au plus) */
    function diagSigne() {
        if (document.hidden || !api() || /Claude\//.test(navigator.userAgent) || Date.now() - (diagSigne.dernier || 0) < 30000) return;
        diagSigne.dernier = Date.now();
        var h = window.innerHeight, l = window.innerWidth, liste = [];
        var page = document.getElementById('wf-page');
        var cartesWf = Array.prototype.slice.call(document.querySelectorAll('.wf-carte .cardImageContainer'));
        var autres = page ? [] : Array.prototype.slice.call(document.querySelectorAll('.cardImageContainer'));
        cartesWf.concat(autres).forEach(function (e) {
            if (liste.length >= 10) return;
            if (page && !page.contains(e)) return;   // page WolfFlix ouverte : pas les cartes de l'accueil cachées dessous
            var b = e.getBoundingClientRect();
            if (!b.width || b.bottom < 0 || b.top > h || b.right < 0 || b.left > l) return;
            var im = e.querySelector('img'), cs = getComputedStyle(e), carte = e.closest('.card');
            liste.push({
                titre: carte ? (carte.innerText || '').split('\n').filter(Boolean)[0] : '', wf: !!(carte && carte.classList.contains('wf-carte')),
                classes: e.className.slice(0, 80), styleBg: !!e.style.backgroundImage, cssBg: cs.backgroundImage.slice(0, 50), fond: cs.backgroundColor,
                opacite: cs.opacity + '/' + (carte ? getComputedStyle(carte).opacity : ''), attr: ['data-src', 'data-wf-src', 'data-wf-charge', 'data-wf-images'].filter(function (x) { return e.hasAttribute(x); }).join(','),
                img: im ? (im.complete + ' ' + im.naturalWidth + 'x' + im.naturalHeight + ' op=' + getComputedStyle(im).opacity + ' vis=' + getComputedStyle(im).visibility + ' ' + Math.round(im.getBoundingClientRect().width) + 'x' + Math.round(im.getBoundingClientRect().height) + ' ' + (im.currentSrc || '').slice(-70)) : '',
                taille: Math.round(b.width) + 'x' + Math.round(b.height),
                url: ((/url\(["']?([^"')]+)/.exec(e.style.backgroundImage || '') || [])[1] || e.getAttribute('data-wf-src') || '').slice(-90),
                dessus: (function () { var c = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2); return c ? c.tagName + '.' + String(c.className).slice(0, 60) : ''; })(),
                fondTaille: cs.backgroundSize + ' / ' + cs.backgroundPosition + ' / ' + cs.backgroundRepeat
            });
        });
        var a = api(), x = entetes(a);
        x['Content-Type'] = 'application/json';
        // Ce qu'il y a vraiment à l'écran : quelques points pris au hasard, avec la chaîne des éléments
        var points = [];
        [[0.2, 0.35], [0.5, 0.35], [0.8, 0.35], [0.2, 0.65], [0.5, 0.65], [0.8, 0.65]].forEach(function (pt) {
            var el = document.elementFromPoint(l * pt[0], h * pt[1]), ch = [];
            for (var n = el, k = 0; n && n !== document.body && k < 7; n = n.parentElement, k++) {
                var c2 = getComputedStyle(n);
                ch.push(n.tagName.toLowerCase() + (n.id ? '#' + n.id : '') + '.' + String(n.className || '').split(' ').slice(0, 3).join('.') +
                    (c2.backgroundImage !== 'none' ? ' [img ' + c2.backgroundImage.slice(-45) + ']' : '') + (c2.backgroundColor !== 'rgba(0, 0, 0, 0)' ? ' [fond ' + c2.backgroundColor + ']' : '') +
                    (n.getAttribute && (n.getAttribute('data-wf-src') || n.getAttribute('data-src')) ? ' [attente]' : ''));
            }
            points.push(ch.join(' < '));
        });
        var compte = { wfCarte: document.querySelectorAll('.wf-carte').length, dansPage: page ? page.querySelectorAll('.wf-carte').length : -1, attente: document.querySelectorAll('[data-wf-src]').length, enRoute: document.querySelectorAll('[data-wf-charge]').length, page: page ? page.getAttribute('data-type') + ' ' + Math.round(page.getBoundingClientRect().height) + ' scroll=' + page.scrollTop : 'aucune' };
        var d = { points: points, compte: compte, quand: new Date().toISOString(), version: VERSION, ua: navigator.userAgent, ecran: l + 'x' + h + ' @' + (window.devicePixelRatio || 1), page: (location.hash || '').slice(0, 120), adresse: location.origin, cartes: liste, erreurs: diagErreurs.slice() };
        fetch(a.getUrl('WolfFlix/Memo', { cle: 'diag-' + (/Mobi|Android/i.test(navigator.userAgent) ? 'tel' : 'pc') + '-signe' }), { method: 'POST', headers: x, body: JSON.stringify({ t: Date.now(), d: d }) }).catch(function () { /* rien */ });
    }
    setInterval(diagSigne, 20000);
    setTimeout(diagSigne, 8000);
    setTimeout(diagRapport, 5000);

    /* Hauteur de la barre du haut de Jellyfin (les pages WolfFlix s'ouvrent dessous). Mesurée une fois puis gardée
       jusqu'au prochain changement de taille ou de page : plus de mesure à chaque passage (qui force la mise en page). */
    var hauteurBarre = null;
    function hautEntete() {
        if (hauteurBarre === null) {
            var b = document.querySelector('.MuiAppBar-root');
            if (!b) return '64px';
            hauteurBarre = Math.round(b.getBoundingClientRect().bottom) + 'px';
        }
        return hauteurBarre;
    }
    function oublierBarre() { hauteurBarre = null; }
    window.addEventListener('resize', oublierBarre, { passive: true });
    window.addEventListener('hashchange', oublierBarre);
    window.addEventListener('wf-route', oublierBarre);
    setInterval(oublierBarre, 3000);

    /* ---------- 3e. Module Sagas & Cycles ---------- */
    function chargerModules() {
        window.WolfFlix = {
            VERSION: VERSION,
            BASE: BASE,
            abonner: function (fn) { abonnes.push(fn); planifier(); },
            planifier: planifier,
            element: element,
            oublierElement: function (id) { delete elements[id]; },
            utilisateur: utilisateurCourant,
            quandCalme: quandCalme,
            requete: requete,
            appel: appel,
            jouer: jouer,
            hautEntete: hautEntete
        };
        var config = window.WolfFlixConfig || {};
        var testDemande = false;
        try { testDemande = sessionStorage.getItem('wf-test-clics') === '1'; } catch (e) { /* rien */ }
        if (config.testClics || testDemande || /wftest/.test(location.hash || '')) testClics();
        var modules = [];
        if (config.dock !== false) modules.push('dock');
        if (config.sagas !== false) modules.push('sagas');
        if (config.bandesAnnonces !== false) modules.push('bandes-annonces');
        if (config.series !== false) modules.push('series');
        if (config.fiches !== false) modules.push('fiche');
        if (config.listes !== false) modules.push('listes');
        if (config.passer !== false) modules.push('passer');
        if (config.lecteur !== false) modules.push('lecteur');
        if (config.livresInfos !== false) modules.push('livres-infos');
        if (config.pistes !== false) modules.push('pistes');
        if (config.aVenir !== false) modules.push('avenir');
        if (config.suivi !== false) modules.push('suivi');
        if (config.livresAudio !== false) modules.push('audio');
        if (config.repriseLecture !== false) modules.push('reprise');
        if (config.sante !== false) modules.push('sante');
        modules.forEach(function (nom) {
            var id = 'wf-js-' + nom;
            if (document.getElementById(id)) return;
            var s = document.createElement('script');
            s.id = id;
            s.src = BASE + 'js/wolfflix-' + nom + '.js';
            s.defer = true;
            document.head.appendChild(s);
        });
    }

    /* ---------- Surveillance légère des changements de page ---------- */
    /* ---------- Planificateur partagé (un seul observateur pour tous les modules) ----------
       Les changements de page déclenchent des passages groupés, au plus ~8 fois par
       seconde, pendant les moments calmes du navigateur. */
    var abonnes = [];
    var prevu = false;
    var dernierPassage = 0;
    function passage() {
        prevu = false;
        dernierPassage = Date.now();
        if ((location.hash || '') !== dernierHash) route();
        etats();
        tuiles();
        liensNav();
        marquerVus();
        titresComplets();
        ajusterTitres();
        if (favoris) marquerFavoris(); else chargerFavoris();
        for (var i = 0; i < abonnes.length; i++) {
            try { abonnes[i](); } catch (e) { /* un module en erreur ne bloque pas les autres */ }
        }
    }
    /* États de la page posés en classes sur <html> (au lieu de « html:has(...) » en CSS, qui oblige le
       navigateur à tout recalculer à chaque petit changement de la page) */
    function etats() {
        html.classList.toggle('wf-charge', !!document.querySelector('.docspinner.mdlSpinnerActive'));
        html.classList.toggle('wf-barre-lecture', !!document.querySelector('.nowPlayingBar:not(.hide)'));
        html.classList.toggle('wf-dialogue', !!document.querySelector('.dialogContainer .dialog'));
    }
    /* Titre complet au survol, pour les titres encore trop longs même sur deux lignes */
    function titresComplets() {
        document.querySelectorAll('.cardText-first, .listItemBodyText').forEach(function (t) {
            var texte = (t.textContent || '').trim();
            if (t.getAttribute('data-wf-titre') === texte) return;
            t.setAttribute('data-wf-titre', texte);
            if (texte) t.setAttribute('title', texte); else t.removeAttribute('title');
        });
    }
    /* Titre d'une fiche : une seule ligne, en entier. S'il dépasse, sa taille est réduite
       juste assez pour tenir (jamais en dessous de 13 px). */
    function largeurTexte(t) {
        var r = document.createRange();
        r.selectNodeContents(t);
        return r.getBoundingClientRect().width;
    }
    function ajusterTitres() {
        document.querySelectorAll('.itemDetailPage:not(.hide) .nameContainer .itemName:not(.hide), .itemDetailPage:not(.hide) .nameContainer .parentName:not(.hide)').forEach(function (t) {
            var boite = t.closest('.infoWrapper') || t.closest('.detailRibbon') || t.parentNode;
            var ecran = document.documentElement.clientWidth || window.innerWidth;
            var gauche = t.getBoundingClientRect().left;
            // Place réelle : jusqu'au bord du bandeau, sans jamais dépasser l'écran
            var droite = Math.min(boite.getBoundingClientRect().right, ecran - 10);
            var dispo = Math.floor(droite - gauche);
            if (dispo < 40) return;
            var cle = (t.textContent || '') + '|' + dispo + '|' + ecran;
            if (t.getAttribute('data-wf-ajuste') === cle) return;
            t.style.fontSize = '';
            t.classList.remove('wf-titre-long');
            var taille = parseFloat(getComputedStyle(t).fontSize) || 16;
            var l = largeurTexte(t);
            for (var i = 0; i < 8; i++) {
                if (l <= dispo || taille <= 14) break;
                taille = Math.max(14, Math.floor(taille * dispo / l * 0.97));
                t.style.fontSize = taille + 'px';
                l = largeurTexte(t);
            }
            // Vraiment trop long (téléphone, affiche à côté) : deux lignes plutôt qu'un titre coupé
            if (l > dispo + 1) {
                t.classList.add('wf-titre-long');
                t.style.fontSize = '17px';
            }
            t.setAttribute('data-wf-ajuste', cle);
        });
    }
    window.addEventListener('resize', function () { planifier(); });
    function planifier() {
        if (prevu) return;
        prevu = true;
        // Pendant une vidéo, l'écran change sans cesse (minuteur, barre) : un passage toutes les 2 s suffit
        var ecart = /^#\/video/.test(location.hash || '') ? 2000 : 250;
        var attente = Math.max(0, ecart - (Date.now() - dernierPassage));
        setTimeout(function () { requestAnimationFrame(passage); }, attente);
    }

    /* Cache partagé des éléments Jellyfin (une seule requête par fiche pour tous les modules) */
    var elements = {};
    function element(id) {
        var a = api();
        if (!a) return Promise.reject(new Error('hors connexion'));
        if (!elements[id]) {
            elements[id] = a.getItem(a.getCurrentUserId(), id);
            elements[id].catch(function () { delete elements[id]; });
        }
        return elements[id];
    }
    var utilisateur = null;
    function utilisateurCourant() {
        var a = api();
        if (!a) return Promise.reject(new Error('hors connexion'));
        if (!utilisateur) {
            utilisateur = a.getCurrentUser();
            utilisateur.catch(function () { utilisateur = null; });
        }
        return utilisateur;
    }
    function quandCalme(fn, delai) {
        setTimeout(function () {
            if (window.requestIdleCallback) window.requestIdleCallback(fn, { timeout: 4000 });
            else fn();
        }, delai || 0);
    }

    /* ---------- 4. Traînée d'empreintes derrière le curseur ---------- */
    function traineeEmpreintes() {
        if (!sourisPrecise || reduitMouvement) return;

        var toile = document.createElement('canvas');
        toile.id = 'wf-trainee';
        toile.setAttribute('aria-hidden', 'true');
        toile.style.cssText = 'position:fixed;inset:0;width:100vw;height:100vh;pointer-events:none;z-index:2147483000;';
        document.body.appendChild(toile);
        var ctx = toile.getContext('2d');
        var dpr = 1;

        function taille() {
            dpr = window.devicePixelRatio || 1;
            toile.width = Math.round(window.innerWidth * dpr);
            toile.height = Math.round(window.innerHeight * dpr);
            ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        }
        taille();
        window.addEventListener('resize', taille, { passive: true });

        var pattes = [new Image(), new Image()];
        pattes[0].src = BASE + 'assets/img/patte-1.webp';
        pattes[1].src = BASE + 'assets/img/patte-2.webp';

        var empreintes = [];
        var precedent = null;
        var cumul = 0;
        var cote = 1;
        var boucle = 0;
        var DUREE = 1500;
        var ECART = 30;

        function dessiner() {
            boucle = 0;
            var maintenant = performance.now();
            ctx.clearRect(0, 0, toile.width / dpr, toile.height / dpr);
            empreintes = empreintes.filter(function (p) { return maintenant - p.t < DUREE; });
            for (var i = 0; i < empreintes.length; i++) {
                var p = empreintes[i];
                var img = pattes[p.img];
                if (!img.complete) continue;
                var u = (maintenant - p.t) / DUREE;
                ctx.save();
                ctx.globalAlpha = u < 0.08 ? u / 0.08 : 1 - (u - 0.08) / 0.92;
                ctx.translate(p.x, p.y);
                ctx.rotate(p.a);
                ctx.drawImage(img, -p.s / 2, -p.s / 2, p.s, p.s);
                ctx.restore();
            }
            if (empreintes.length) boucle = requestAnimationFrame(dessiner);
        }

        document.addEventListener('mousemove', function (e) {
            var x = e.clientX, y = e.clientY;
            if (precedent) {
                var dx = x - precedent.x, dy = y - precedent.y;
                cumul += Math.sqrt(dx * dx + dy * dy);
                if (cumul > ECART) {
                    cumul = 0;
                    cote = -cote;
                    var angle = Math.atan2(dy, dx);
                    empreintes.push({
                        x: x + Math.cos(angle + Math.PI / 2) * 7 * cote,
                        y: y + Math.sin(angle + Math.PI / 2) * 7 * cote,
                        a: angle + Math.PI / 2,
                        t: performance.now(),
                        img: cote > 0 ? 0 : 1,
                        s: 15 + Math.random() * 5
                    });
                    if (empreintes.length > 40) empreintes.shift();
                    if (!boucle) boucle = requestAnimationFrame(dessiner);
                }
            }
            precedent = { x: x, y: y };
        }, { passive: true });

        document.addEventListener('mouseleave', function () { precedent = null; }, { passive: true });
    }

    /* ---------- 5. Inclinaison des affiches vers la souris ---------- */
    function inclinaison() {
        if (!sourisPrecise || reduitMouvement) return;
        var carteActive = null;
        var attente = false;
        var dernier = null;

        function appliquer() {
            attente = false;
            if (!dernier) return;
            var e = dernier;
            var scalable = e.target && e.target.closest ? e.target.closest('.card:not(.personCard) .cardScalable') : null;
            var carte = scalable ? scalable.closest('.card') : null;
            if (carteActive && carteActive !== carte) {
                carteActive.style.removeProperty('--wf-rx');
                carteActive.style.removeProperty('--wf-ry');
            }
            carteActive = carte;
            if (!carte) return;
            var r = scalable.getBoundingClientRect();
            var x = (e.clientX - r.left) / r.width - 0.5;
            var y = (e.clientY - r.top) / r.height - 0.5;
            carte.style.setProperty('--wf-ry', (x * 14).toFixed(2) + 'deg');
            carte.style.setProperty('--wf-rx', (-y * 14).toFixed(2) + 'deg');
        }

        document.addEventListener('mousemove', function (e) {
            dernier = e;
            if (!attente) {
                attente = true;
                requestAnimationFrame(appliquer);
            }
        }, { passive: true });
    }

    /* ---------- Démarrage ---------- */
    /* ---------- Accueil sans « flash » ----------
       Jellyfin dessine l'accueil, puis les modules WolfFlix rangent les rangées (à suivre, sagas, reprise…).
       Les rangées restent invisibles jusqu'à ce que tout soit calme (0,6 s sans changement, 2,5 s au plus),
       puis apparaissent d'un coup, déjà dans leur forme finale. */
    var stable = { conteneur: null, obs: null, calme: null, limite: null, hash: null };
    function reveler() {
        clearTimeout(stable.calme);
        clearTimeout(stable.limite);
        if (stable.obs) stable.obs.disconnect();
        if (stable.conteneur) stable.conteneur.classList.add('wf-stable');
        stable.obs = null;
    }
    function surveillerAccueil() {
        if (!html.classList.contains('wf-accueil')) { reveler(); stable.hash = null; return; }
        var c = document.querySelector('.homeSectionsContainer');
        if (!c || c.offsetParent === null) { setTimeout(surveillerAccueil, 120); return; }
        if (stable.conteneur === c && (stable.obs || stable.hash === location.hash)) return;
        reveler();
        stable.hash = location.hash;
        stable.conteneur = c;
        c.classList.remove('wf-stable');
        function attendre() {
            clearTimeout(stable.calme);
            stable.calme = setTimeout(function () { if (c.children.length) reveler(); }, 600);
        }
        stable.obs = new MutationObserver(attendre);
        stable.obs.observe(c, { childList: true, subtree: true });
        attendre();
        stable.limite = setTimeout(reveler, 2500);
    }

    function demarrer() {
        html.classList.add('wf-sans-flash');
        icones();
        route();
        tuiles();
        window.addEventListener('hashchange', function () { route(); planifier(); });
        window.addEventListener('popstate', function () { route(); planifier(); });
        // Jellyfin navigue avec history.pushState, qui ne déclenche pas hashchange
        ['pushState', 'replaceState'].forEach(function (nom) {
            var orig = history[nom];
            if (typeof orig !== 'function') return;
            history[nom] = function () {
                var r = orig.apply(this, arguments);
                route(); planifier();
                return r;
            };
        });
        setInterval(function () { if ((location.hash || '') !== dernierHash) { route(); planifier(); } }, 700);
        new MutationObserver(planifier).observe(document.body, { childList: true, subtree: true });
        traineeEmpreintes();
        inclinaison();
        document.addEventListener('click', surClic, true);
        window.addEventListener('wf-route', function () { chargerFavoris(false); aSuivreSansLimite(); surveillerAccueil(); });
        surveillerAccueil();
        aSuivreSansLimite();
        chargerModules();
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', demarrer);
    } else {
        demarrer();
    }
})();
