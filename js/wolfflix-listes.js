/* WolfFlix — Listes de favoris (#/home?wf=listes) : « Favoris » (ceux de Jellyfin) + des listes nommées
   (« À voir plus tard »…), rangées sur le serveur (préférences d'affichage de l'utilisateur) et donc
   les mêmes sur tous les appareils.
   Glisser un titre d'une liste à l'autre le DÉPLACE (Ctrl / Cmd en lâchant = copie). Souris : on glisse.
   Téléphone : appui long, puis on glisse. Un clic ouvre la fiche, le bouton ▶ lance la lecture.
   Sur une fiche : bouton « Listes » pour ranger le titre. */
(function () {
    'use strict';
    if (window.WolfFlixListes) return;
    var html = document.documentElement;
    var PREF = 'wolfflix-listes', CLIENT = 'wolfflix';
    var TYPES = 'Movie,Series,Season,Episode,Book,BoxSet,Video,MusicAlbum';

    function api() { return window.ApiClient && window.ApiClient.getCurrentUserId && window.ApiClient.getCurrentUserId() ? window.ApiClient : null; }
    function uid() { var a = api(); return a ? a.getCurrentUserId() : ''; }
    function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
    function lienItem(id) { var a = api(); return '#/details?id=' + id + (a && a.serverId ? '&serverId=' + a.serverId() : ''); }
    function hautEntete() {
        // Gardée par le cœur (pas de nouvelle mesure de la page à chaque passage)
        if (window.WolfFlix && window.WolfFlix.hautEntete) return window.WolfFlix.hautEntete();
        var b = document.querySelector('.MuiAppBar-root');
        return (b ? Math.round(b.getBoundingClientRect().bottom) : 64) + 'px';
    }

    /* ---------- Données ---------- */
    var donnees = null, donneesUser = null;
    function cleLocale() { return 'wf-listes-' + uid(); }
    function charger() {
        if (donnees && donneesUser === uid()) return Promise.resolve(donnees);
        donneesUser = uid();
        var local = null;
        try { local = JSON.parse(localStorage.getItem(cleLocale()) || 'null'); } catch (e) { local = null; }
        var a = api();
        return a.getJSON(a.getUrl('DisplayPreferences/' + PREF, { userId: uid(), client: CLIENT })).then(function (d) {
            var serveur = null;
            try { serveur = d && d.CustomPrefs && d.CustomPrefs.listes ? JSON.parse(d.CustomPrefs.listes) : null; } catch (e) { serveur = null; }
            return serveur && (!local || (serveur.d || 0) >= (local.d || 0)) ? serveur : local;
        }, function () { return local; }).then(function (x) {
            donnees = x && x.listes ? x : { d: 0, listes: [{ id: 'l' + Date.now().toString(36), nom: 'À voir plus tard', items: [] }] };
            return donnees;
        });
    }
    var minuterie = null;
    function enregistrer() {
        donnees.d = Date.now();
        try { localStorage.setItem(cleLocale(), JSON.stringify(donnees)); } catch (e) { /* plein */ }
        clearTimeout(minuterie);
        minuterie = setTimeout(function () {
            var a = api();
            if (!a) return;
            var corps = {
                Id: PREF, Client: CLIENT, SortBy: 'SortName', SortOrder: 'Ascending', RememberIndexing: false, RememberSorting: false,
                ScrollDirection: 'Horizontal', ShowBackdrop: false, ShowSidebar: false, PrimaryImageHeight: 250, PrimaryImageWidth: 250,
                CustomPrefs: { listes: JSON.stringify(donnees) }
            };
            a.ajax({ type: 'POST', contentType: 'application/json', data: JSON.stringify(corps), url: a.getUrl('DisplayPreferences/' + PREF, { userId: uid(), client: CLIENT }) })
                .catch(function () { toast('Liste gardée sur cet appareil : le serveur n’a pas répondu.'); });
        }, 600);
    }
    function liste(id) { return donnees.listes.filter(function (l) { return l.id === id; })[0]; }
    function favori(id, oui) {
        var a = api();
        if (a.updateFavoriteStatus) return a.updateFavoriteStatus(uid(), id, oui);
        return a.ajax({ type: oui ? 'POST' : 'DELETE', url: a.getUrl('Users/' + uid() + '/FavoriteItems/' + id) });
    }
    function lireFavoris() {
        var a = api();
        return a.getJSON(a.getUrl('Users/' + uid() + '/Items', {
            Recursive: true, Filters: 'IsFavorite', IncludeItemTypes: TYPES, SortBy: 'DateCreated', SortOrder: 'Descending',
            Fields: 'ProductionYear,PrimaryImageAspectRatio', EnableImageTypes: 'Primary', ImageTypeLimit: 1
        })).then(function (r) { return r.Items || []; });
    }
    function lireItems(ids) {
        if (!ids.length) return Promise.resolve({});
        var a = api(), paquets = [];
        for (var i = 0; i < ids.length; i += 120) paquets.push(ids.slice(i, i + 120));
        return Promise.all(paquets.map(function (p) {
            return a.getJSON(a.getUrl('Users/' + uid() + '/Items', { Ids: p.join(','), Fields: 'ProductionYear,PrimaryImageAspectRatio', EnableImageTypes: 'Primary', ImageTypeLimit: 1 }));
        })).then(function (rs) {
            var m = {};
            rs.forEach(function (r) { (r.Items || []).forEach(function (i) { m[i.Id] = i; }); });
            return m;
        });
    }

    /* ---------- Page ---------- */
    var page = null, favoris = [], items = {};
    function ouvrir() {
        var ouvert = /^#\/home\?(?:[^#]*&)?wf=listes/.test(location.hash || '');
        var el = document.getElementById('wf-page');
        if (!ouvert) {
            if (el && el.getAttribute('data-type') === 'listes') { el.remove(); html.classList.remove('wf-page-ouverte'); }
            page = null;
            return;
        }
        if (!api()) {
            if (!ouvrir.attente) ouvrir.attente = setTimeout(function () { ouvrir.attente = 0; ouvrir(); }, 400);
            return;
        }
        if (el && el.getAttribute('data-type') === 'listes') return;
        if (el) el.remove();
        el = document.createElement('div');
        el.id = 'wf-page';
        el.setAttribute('data-type', 'listes');
        el.style.setProperty('--wf-haut', hautEntete());
        document.body.appendChild(el);
        html.classList.add('wf-page-ouverte');
        page = el;
        donnees = null;   // relue à chaque ouverture : les changements faits sur un autre appareil apparaissent
        el.innerHTML = '<div class="wf-page-entete padded-left padded-right"><div><p class="wf-page-surtitre">WolfFlix</p><h1 class="wf-page-titre">Mes listes</h1>' +
            '<p class="wf-page-compte">Glisse un titre d’une liste à l’autre pour le déplacer' + (matchMedia('(pointer: coarse)').matches ? ' (appui long, puis glisse)' : ' (Ctrl en lâchant pour le copier)') + '.</p></div>' +
            '<div class="wf-page-outils"><button type="button" class="wf-btn wf-btn-pri wf-li-nouvelle"><span class="material-icons add" aria-hidden="true"></span> Nouvelle liste</button></div></div>' +
            '<div class="wf-li-corps padded-left padded-right"><div class="wf-attente" role="status"><span class="wf-attente-loup" aria-hidden="true"></span><span>Chargement…</span></div></div>';
        brancher(el);
        rafraichir();
    }
    function rafraichir() {
        if (!page) return;
        charger().then(function () {
            var ids = [];
            donnees.listes.forEach(function (l) { ids = ids.concat(l.items); });
            return Promise.all([lireFavoris(), lireItems(ids)]);
        }).then(function (r) {
            favoris = r[0];
            items = r[1];
            favoris.forEach(function (i) { items[i.Id] = i; });
            dessiner();
        }).catch(function () {
            if (page) page.querySelector('.wf-li-corps').innerHTML = '<p class="wf-vide">Impossible de charger les listes.</p>';
        });
    }
    function carte(i) {
        var a = api();
        var tag = i.ImageTags && i.ImageTags.Primary;
        var img = tag ? a.getUrl('Items/' + i.Id + '/Images/Primary', { maxWidth: 260, tag: tag, quality: 85 }) : null;
        var vu = i.UserData && i.UserData.Played;
        var pc = i.UserData && i.UserData.PlayedPercentage;
        return '<a class="wf-li-carte" href="' + lienItem(i.Id) + '" data-id="' + i.Id + '" draggable="false">' +
            '<span class="wf-li-affiche">' + (img ? '<img src="' + esc(img) + '" alt="" loading="lazy" decoding="async" draggable="false">' : '<b>' + esc(i.Name) + '</b>') +
            (vu ? '<span class="wf-li-vu" title="Vu">✓</span>' : '') +
            (pc && !vu ? '<span class="wf-li-pc"><i style="width:' + Math.round(pc) + '%"></i></span>' : '') +
            '<button type="button" class="wf-li-retirer" data-id="' + i.Id + '" aria-label="Retirer ' + esc(i.Name) + ' de la liste" title="Retirer de la liste"><span class="material-icons close" aria-hidden="true"></span></button>' +
            (/^(Movie|Series|Season|Episode|Video)$/.test(i.Type) ? '<button type="button" class="wf-li-jouer" data-id="' + i.Id + '" aria-label="Lire ' + esc(i.Name) + '"><span class="material-icons play_arrow" aria-hidden="true"></span></button>' : '') +
            '</span><b class="wf-li-titre">' + esc(i.Name) + '</b>' +
            '<span class="wf-li-annee">' + esc(i.ProductionYear || '') + (i.Type === 'Series' ? ' · Série' : i.Type === 'Book' ? ' · Livre' : '') + '</span></a>';
    }
    function section(id, nom, liste, perso) {
        return '<section class="wf-li-liste" data-liste="' + id + '">' +
            '<header class="wf-li-tete"><h2>' + (id === 'favoris' ? '<span class="material-icons favorite" aria-hidden="true"></span> ' : '') + esc(nom) + '</h2>' +
            '<span class="wf-li-compte">' + liste.length + ' titre' + (liste.length > 1 ? 's' : '') + '</span>' +
            (perso ? '<button type="button" class="wf-li-outil" data-act="renommer" title="Renommer"><span class="material-icons edit" aria-hidden="true"></span></button>' +
                '<button type="button" class="wf-li-outil" data-act="supprimer" title="Supprimer la liste"><span class="material-icons delete" aria-hidden="true"></span></button>' : '') +
            '</header><div class="wf-li-grille">' + (liste.length ? liste.map(carte).join('') : '<p class="wf-li-vide">Glisse un titre ici.</p>') + '</div></section>';
    }
    function dessiner() {
        if (!page) return;
        var corps = page.querySelector('.wf-li-corps');
        var defile = page.scrollTop;
        corps.innerHTML = section('favoris', 'Favoris', favoris, false) + donnees.listes.map(function (l) {
            return section(l.id, l.nom, l.items.map(function (id) { return items[id]; }).filter(Boolean), true);
        }).join('');
        page.scrollTop = defile;
    }
    function toast(t) {
        var x = document.createElement('div');
        x.className = 'wf-li-toast';
        x.textContent = t;
        document.body.appendChild(x);
        setTimeout(function () { x.classList.add('wf-fin'); }, 2600);
        setTimeout(function () { x.remove(); }, 3100);
    }

    /* ---------- Déplacer / copier ---------- */
    function deplacer(id, source, dest, avantId, copie) {
        var promesses = [];
        var nomDest = dest === 'favoris' ? 'Favoris' : liste(dest).nom;
        if (source === dest) {
            if (dest === 'favoris') return;
            var l = liste(dest);
            l.items = l.items.filter(function (x) { return x !== id; });
            var pos = avantId ? l.items.indexOf(avantId) : -1;
            l.items.splice(pos < 0 ? l.items.length : pos, 0, id);
            enregistrer();
            dessiner();
            return;
        }
        if (dest === 'favoris') {
            if (!favoris.some(function (i) { return i.Id === id; })) { promesses.push(favori(id, true)); favoris.unshift(items[id]); }
        } else {
            var ld = liste(dest);
            if (ld.items.indexOf(id) < 0) {
                var p2 = avantId ? ld.items.indexOf(avantId) : -1;
                ld.items.splice(p2 < 0 ? ld.items.length : p2, 0, id);
            }
        }
        if (!copie) {
            if (source === 'favoris') { promesses.push(favori(id, false)); favoris = favoris.filter(function (i) { return i.Id !== id; }); }
            else { var ls = liste(source); ls.items = ls.items.filter(function (x) { return x !== id; }); }
        }
        enregistrer();
        dessiner();
        toast((copie ? 'Copié' : 'Déplacé') + ' dans « ' + nomDest + ' »');
        Promise.all(promesses).catch(function () { toast('Le favori n’a pas pu être changé sur le serveur.'); rafraichir(); });
    }

    function retirer(id, source) {
        var nom = source === 'favoris' ? 'Favoris' : liste(source).nom;
        if (source === 'favoris') {
            favoris = favoris.filter(function (i) { return i.Id !== id; });
            favori(id, false).catch(function () { toast('Le favori n’a pas pu être retiré sur le serveur.'); rafraichir(); });
        } else {
            var l = liste(source);
            l.items = l.items.filter(function (y) { return y !== id; });
            enregistrer();
        }
        dessiner();
        toast('Retiré de « ' + nom + ' »');
    }

    var glisse = null, sansClic = false;
    function brancher(el) {
        el.addEventListener('click', function (e) {
            if (sansClic) { e.preventDefault(); e.stopPropagation(); sansClic = false; return; }
            var j = e.target.closest('.wf-li-jouer');
            if (j) {
                e.preventDefault();
                e.stopPropagation();
                if (window.WolfFlix && window.WolfFlix.jouer) window.WolfFlix.jouer(j.getAttribute('data-id')).catch(function () { location.hash = lienItem(j.getAttribute('data-id')); });
                else location.hash = lienItem(j.getAttribute('data-id'));
                return;
            }
            var x = e.target.closest('.wf-li-retirer');
            if (x) {
                e.preventDefault();
                e.stopPropagation();
                retirer(x.getAttribute('data-id'), x.closest('[data-liste]').getAttribute('data-liste'));
                return;
            }
            if (e.target.closest('.wf-li-nouvelle')) {
                charger().then(function () {
                    donnees.listes.push({ id: 'l' + Date.now().toString(36), nom: 'Nouvelle liste', items: [] });
                    enregistrer();
                    dessiner();
                    var s = page.querySelectorAll('.wf-li-liste');
                    var der = s[s.length - 1];
                    der.scrollIntoView({ block: 'center' });
                    renommer(der);
                });
                return;
            }
            var o = e.target.closest('.wf-li-outil');
            if (!o) return;
            var sec = o.closest('[data-liste]');
            if (o.getAttribute('data-act') === 'renommer') renommer(sec);
            else if (o.getAttribute('data-act') === 'supprimer') {
                if (o.classList.contains('wf-confirmer')) {
                    donnees.listes = donnees.listes.filter(function (l) { return l.id !== sec.getAttribute('data-liste'); });
                    enregistrer();
                    dessiner();
                } else {
                    o.classList.add('wf-confirmer');
                    o.innerHTML = 'Supprimer ?';
                    setTimeout(function () { if (o.isConnected) { o.classList.remove('wf-confirmer'); o.innerHTML = '<span class="material-icons delete" aria-hidden="true"></span>'; } }, 3500);
                }
            }
        }, true);
        el.addEventListener('contextmenu', function (e) { if (e.target.closest('.wf-li-carte')) e.preventDefault(); });
        el.addEventListener('pointerdown', function (e) {
            var c = e.target.closest('.wf-li-carte');
            if (!c || e.button > 0 || e.target.closest('.wf-li-jouer, .wf-li-retirer')) return;
            glisse = { c: c, id: c.getAttribute('data-id'), source: c.closest('[data-liste]').getAttribute('data-liste'), x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY, actif: false, tactile: e.pointerType !== 'mouse' };
            if (glisse.tactile) {
                glisse.minuterie = setTimeout(function () { if (glisse) demarrer(); }, 380);
            }
        });
    }
    function renommer(sec) {
        var l = liste(sec.getAttribute('data-liste'));
        var h = sec.querySelector('h2');
        h.innerHTML = '<input class="wf-li-nom" maxlength="60" value="' + esc(l.nom) + '" aria-label="Nom de la liste">';
        var i = h.querySelector('input');
        i.focus();
        i.select();
        function fini() { var v = i.value.trim(); if (v) l.nom = v; enregistrer(); dessiner(); }
        i.addEventListener('keydown', function (e) { if (e.key === 'Enter') i.blur(); if (e.key === 'Escape') { i.value = l.nom; i.blur(); } });
        i.addEventListener('blur', fini, { once: true });
    }
    function demarrer() {
        var g = glisse;
        g.actif = true;
        if (navigator.vibrate && g.tactile) try { navigator.vibrate(15); } catch (e) { /* rien */ }
        var r = g.c.getBoundingClientRect();
        g.dx = g.x - r.left;
        g.dy = g.y - r.top;
        var f = g.c.cloneNode(true);
        f.className = 'wf-li-carte wf-li-fantome';
        f.style.width = r.width + 'px';
        document.body.appendChild(f);
        g.f = f;
        g.c.classList.add('wf-li-origine');
        html.classList.add('wf-li-glisse');
        bouger();
        defilerAuto();
    }
    function bouger() {
        var g = glisse;
        g.f.style.transform = 'translate(' + (g.x - g.dx) + 'px,' + (g.y - g.dy) + 'px) rotate(-2deg) scale(1.04)';
        var sous = document.elementFromPoint(g.x, g.y);
        var cible = sous && sous.closest('.wf-li-liste');
        page.querySelectorAll('.wf-li-cible').forEach(function (x) { if (x !== cible) x.classList.remove('wf-li-cible'); });
        page.querySelectorAll('.wf-li-avant').forEach(function (x) { x.classList.remove('wf-li-avant'); });
        if (cible) {
            cible.classList.add('wf-li-cible');
            var av = sous.closest('.wf-li-carte');
            if (av && av !== g.c) av.classList.add('wf-li-avant');
        }
    }
    function defilerAuto() {
        if (!glisse || !glisse.actif || !page) return;
        var y = glisse.y, h = window.innerHeight;
        if (y < 110) page.scrollTop -= Math.ceil((110 - y) / 6);
        else if (y > h - 130) page.scrollTop += Math.ceil((y - (h - 130)) / 6);
        requestAnimationFrame(defilerAuto);
    }
    function finir(e, annule) {
        var g = glisse;
        glisse = null;
        if (!g) return;
        clearTimeout(g.minuterie);
        if (!g.actif) return;
        sansClic = true;
        setTimeout(function () { sansClic = false; }, 400);
        g.f.remove();
        g.c.classList.remove('wf-li-origine');
        html.classList.remove('wf-li-glisse');
        if (!page) return;
        page.querySelectorAll('.wf-li-cible, .wf-li-avant').forEach(function (x) { x.classList.remove('wf-li-cible', 'wf-li-avant'); });
        if (annule) return;
        var sous = document.elementFromPoint(g.x, g.y);
        var cible = sous && sous.closest('.wf-li-liste');
        if (!cible) return;
        var av = sous.closest('.wf-li-carte');
        deplacer(g.id, g.source, cible.getAttribute('data-liste'), av && av !== g.c ? av.getAttribute('data-id') : null, !!(e && (e.ctrlKey || e.metaKey)));
    }
    document.addEventListener('pointermove', function (e) {
        if (!glisse) return;
        glisse.x = e.clientX;
        glisse.y = e.clientY;
        var d = Math.hypot(e.clientX - glisse.x0, e.clientY - glisse.y0);
        if (!glisse.actif) {
            if (glisse.tactile) { if (d > 10) { clearTimeout(glisse.minuterie); glisse = null; } return; }
            if (d < 6) return;
            demarrer();
        }
        bouger();
    }, { passive: true });
    document.addEventListener('pointerup', function (e) { finir(e, false); });
    document.addEventListener('pointercancel', function (e) { finir(e, !glisse || !glisse.actif); });
    // Pendant un glisser au doigt, la page ne défile pas toute seule
    document.addEventListener('touchmove', function (e) { if (glisse && glisse.actif) e.preventDefault(); }, { passive: false });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && glisse) finir(null, true); });

    /* ---------- Sur une fiche : bouton « Listes » ---------- */
    function boutonFiche() {
        var m = /^#\/details\?(?:[^#]*&)?id=([0-9a-f]{32})/i.exec(location.hash || '');
        if (!m || !api()) return;
        var p = document.querySelector('#itemDetailPage:not(.hide)');
        var zone = p && p.querySelector('.mainDetailButtons');
        if (!zone || zone.querySelector('.wf-li-btn[data-id="' + m[1] + '"]')) return;
        var ancien = zone.querySelector('.wf-li-btn');
        if (ancien) ancien.remove();
        var b = document.createElement('button');
        b.type = 'button';
        b.className = 'button-flat detailButton emby-button wf-li-btn';
        b.setAttribute('data-id', m[1]);
        b.title = 'Ranger dans une liste';
        b.innerHTML = '<div class="detailButton-content"><span class="material-icons detailButton-icon playlist_add" aria-hidden="true"></span></div>';
        var coeur = zone.querySelector('.btnUserRating');
        if (coeur && coeur.nextSibling) zone.insertBefore(b, coeur.nextSibling); else zone.appendChild(b);
        b.addEventListener('click', function (e) {
            e.stopPropagation();
            // Le même bouton ferme le menu (le clic de fermeture ne doit pas le rouvrir aussitôt)
            if (Date.now() - (b.__ferme || 0) < 400) return;
            menuFiche(b, m[1]);
        });
    }
    function menuFiche(b, id) {
        var ancien = document.getElementById('wf-li-menu');
        if (ancien) { ancien.remove(); return; }
        Promise.all([charger(), api().getItem(uid(), id)]).then(function (r) {
            var it = r[1];
            var fav = !!(it.UserData && it.UserData.IsFavorite);
            var menu = document.createElement('div');
            menu.id = 'wf-li-menu';
            menu.innerHTML = '<p class="wf-fi-lab">Ranger dans…</p>' +
                '<label><input type="checkbox" data-liste="favoris"' + (fav ? ' checked' : '') + '> Favoris</label>' +
                donnees.listes.map(function (l) { return '<label><input type="checkbox" data-liste="' + l.id + '"' + (l.items.indexOf(id) >= 0 ? ' checked' : '') + '> ' + esc(l.nom) + '</label>'; }).join('') +
                '<a href="#/home?wf=listes">Gérer mes listes</a>';
            document.body.appendChild(menu);
            var rb = b.getBoundingClientRect();
            menu.style.left = Math.max(8, Math.min(window.innerWidth - 248, rb.left)) + 'px';
            // Pas de place dessous (bas de l'écran, téléphone) : le menu s'ouvre au-dessus du bouton
            var hm = menu.offsetHeight;
            menu.style.top = (rb.bottom + 8 + hm > window.innerHeight - 8 && rb.top - 8 - hm > 8 ? rb.top - 8 - hm : rb.bottom + 8) + 'px';
            menu.addEventListener('change', function (e) {
                var c = e.target;
                var lid = c.getAttribute('data-liste');
                if (lid === 'favoris') {
                    Promise.resolve(favori(id, c.checked)).catch(function () {
                        c.checked = !c.checked;
                        toast('Le favori n’a pas pu être changé sur le serveur.');
                    });
                    return;
                }
                var l = liste(lid);
                l.items = l.items.filter(function (x) { return x !== id; });
                if (c.checked) l.items.unshift(id);
                enregistrer();
            });
            setTimeout(function () {
                document.addEventListener('click', function fermer(e) {
                    if (menu.contains(e.target)) return;
                    if (b.contains(e.target)) b.__ferme = Date.now();
                    menu.remove();
                    document.removeEventListener('click', fermer, true);
                }, true);
            }, 0);
        }).catch(function () { toast('Les listes n’ont pas pu être lues.'); });
    }

    function passer() { ouvrir(); boutonFiche(); }
    window.addEventListener('hashchange', function () { var m = document.getElementById('wf-li-menu'); if (m) m.remove(); passer(); });
    window.addEventListener('wf-route', ouvrir);
    if (window.WolfFlix && window.WolfFlix.abonner) window.WolfFlix.abonner(boutonFiche);
    passer();
    window.WolfFlixListes = { rafraichir: rafraichir };
})();
