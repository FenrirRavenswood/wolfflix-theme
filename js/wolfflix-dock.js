/* WolfFlix — Dock de navigation : le sceau au centre, les onglets autour.
   Ordinateur : dock flottant en haut, centré, avec toutes les pages (icônes seules si l'écran est étroit).
   Téléphone : dock en bas (3 + 3) ; « Plus » ouvre un panneau avec le reste.
   Gère aussi le voile d'encre entre deux pages. */
(function () {
    'use strict';
    if (window.WolfFlixDock) return;
    var html = document.documentElement;
    var BASE = (window.WolfFlix && window.WolfFlix.BASE) || 'https://cdn.jsdelivr.net/gh/FenrirRavenswood/wolfflix-theme@main/';

    var I = {
        accueil: 'M3.5 11 12 4l8.5 7M5.5 9.5V20h4.5v-5.5h4V20h4.5V9.5',
        films: 'M3 5.5h18v13H3zM3 9.5h18M6.5 5.5l2 4M11.5 5.5l2 4M16.5 5.5l2 4',
        series: 'M3 6h18v12H3zM8.5 21h7M9 2.5l3 3.5 3-3.5',
        livres: 'M4 5.5C7 4.5 9.5 4.7 12 6.5c2.5-1.8 5-2 8-1V19c-3-1-5.5-.8-8 1-2.5-1.8-5-2-8-1zM12 6.5V20',
        sagas: 'M4 4h4.5v16H4zM9.8 4h4.5v16H9.8zM15.8 5l3.6-1 3.2 15-3.6 1z',
        cycles: 'M20 12a8 8 0 1 1-2.3-5.6M20.5 3.5v4h-4',
        favoris: 'M12 20s-7.5-4.6-7.5-10.3A4.2 4.2 0 0 1 12 7.2a4.2 4.2 0 0 1 7.5 2.5C19.5 15.4 12 20 12 20z',
        avenir: 'M3.5 5h17v15h-17zM3.5 9.5h17M8 3v4M16 3v4',
        suivi: 'M4 19l5-6 4 3 7-9M15 7h5v5',
        sante: 'M3 12h4l2-5 4 10 2-5h6',
        chercher: 'M5 11a6 6 0 1 0 12 0a6 6 0 1 0-12 0M20 20l-4.5-4.5',
        profil: 'M8 8a4 4 0 1 0 8 0a4 4 0 1 0-8 0M4 21c1.5-4.5 4.5-6.5 8-6.5s6.5 2 8 6.5',
        plus: 'M5 12h.01M12 12h.01M19 12h.01',
        biblio: 'M4 4h16v16H4zM4 9h16M9 9v11',
        reglages: 'M12 8.5a3.5 3.5 0 1 0 0 7a3.5 3.5 0 1 0 0-7M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M5.3 18.7l2.1-2.1M16.6 7.4l2.1-2.1',
        diagnostic: 'M10 3h4M12 3v5M7 8h10l-1 13H8z'
    };
    function icone(d) {
        return '<svg class="wf-dk-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="' + d + '"/></svg>';
    }
    function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
    function api() { return window.ApiClient && window.ApiClient.getCurrentUserId && window.ApiClient.getCurrentUserId() ? window.ApiClient : null; }

    var biblios = null;        // bibliothèques de l'utilisateur
    var dock = null, panneau = null, mobile = null;
    var modePc = 'complet';    // ordinateur : 'complet' (icône + nom), 'compact' (icônes seules), 'plus' (écran étroit)

    /* Ordinateur : la barre affiche tout si la place le permet (l'avatar et les boutons Jellyfin restent à droite) */
    function choisirModePc() {
        if (mobile || !biblios) return modePc;
        var bibs = biblios.filter(function (v) { return v.CollectionType !== 'playlists' && v.CollectionType !== 'boxsets'; }).length;
        var n = 1 + bibs + 5;
        var cote = Math.ceil(n / 2) + (html.classList.contains('wf-admin') ? 1 : 0);
        var place = window.innerWidth - 2 * 250;
        if (2 * cote * 70 + 86 + 28 <= place) return 'complet';
        if (2 * cote * 48 + 70 + 28 <= place) return 'compact';
        return 'plus';
    }

    /* Mise en page « moderne » de Jellyfin 12 (barre MUI) ou ancienne (desktop-legacy, mobile-legacy, tv) */
    function miseEnPageModerne() {
        var l = '';
        try { l = localStorage.getItem('layout') || ''; } catch (e) { /* stockage indisponible */ }
        if (/legacy|^tv$/.test(l)) return false;
        return !!document.querySelector('.MuiAppBar-root') || !l || l === 'auto' || l === 'modern' || l === 'desktop' || l === 'mobile';
    }
    /* Mêmes adresses que Jellyfin 12.4 (appRouter.getRouteUrl). L'ancienne page « list » demande l'identifiant du
       serveur : sans lui, elle restait en chargement pour toujours (onglet Livres vide sur téléphone). */
    function lienBiblio(v) {
        var t = v.CollectionType || '';
        var moderne = miseEnPageModerne();
        var srv = window.ApiClient && window.ApiClient.serverId ? window.ApiClient.serverId() : (v.ServerId || '');
        if (t === 'movies') return '#/movies?topParentId=' + v.Id + '&collectionType=movies';
        if (t === 'tvshows') return '#/tv?topParentId=' + v.Id + '&collectionType=tvshows';
        if (t === 'music') return '#/music?topParentId=' + v.Id + '&collectionType=music';
        if (t === 'livetv') return '#/livetv';
        if (t === 'homevideos') return '#/homevideos?topParentId=' + v.Id;
        if (moderne) {
            if (t === 'books') return '#/books?topParentId=' + v.Id + '&collectionType=books';
            if (t === 'musicvideos') return '#/musicvideos?topParentId=' + v.Id + '&collectionType=musicvideos';
            if (!t) return '#/mixed?topParentId=' + v.Id + '&collectionType=mixed';
        }
        return '#/list?parentId=' + v.Id + '&serverId=' + srv;
    }
    function premier(type) {
        if (!biblios) return null;
        for (var i = 0; i < biblios.length; i++) if (biblios[i].CollectionType === type) return biblios[i];
        return null;
    }
    function entrees() {
        var films = premier('movies'), series = premier('tvshows'), livres = premier('books');
        var admin = html.classList.contains('wf-admin');
        var e = {
            accueil: { cle: 'accueil', nom: 'Accueil', href: '#/home', ico: I.accueil },
            films: films && { cle: 'films', nom: 'Films', href: lienBiblio(films), ico: I.films, id: films.Id },
            series: series && { cle: 'series', nom: 'Séries', href: lienBiblio(series), ico: I.series, id: series.Id },
            livres: livres && { cle: 'livres', nom: 'Livres', href: lienBiblio(livres), ico: I.livres, id: livres.Id },
            sagas: { cle: 'sagas', nom: 'Sagas', href: '#/home?wf=sagas', ico: I.sagas },
            cycles: { cle: 'cycles', nom: 'Cycles', href: '#/home?wf=cycles', ico: I.cycles },
            favoris: { cle: 'listes', nom: 'Favoris', href: '#/home?wf=listes', ico: I.favoris },
            avenir: { cle: 'avenir', nom: 'À venir', href: '#/home?wf=avenir', ico: I.avenir },
            suivi: { cle: 'suivi', nom: 'Mon suivi', href: '#/home?wf=suivi', ico: I.suivi },
            sante: admin && { cle: 'sante', nom: 'Santé', href: '#/home?wf=sante', ico: I.sante },
            chercher: { cle: 'chercher', nom: 'Chercher', href: '#/search', ico: I.chercher },
            profil: { cle: 'profil', nom: 'Profil', href: '#/mypreferencesmenu', ico: I.profil },
            tableau: admin && { cle: 'tableau', nom: 'Tableau de bord', href: '#/dashboard', ico: I.reglages }
        };
        // Les autres bibliothèques (ex. une 2ᵉ bibliothèque de films) vont dans « Plus »
        var autres = (biblios || []).filter(function (v) { return v !== films && v !== series && v !== livres && v.CollectionType !== 'playlists' && v.CollectionType !== 'boxsets'; })
            .map(function (v) { return { cle: 'b' + v.Id, nom: v.Name, href: lienBiblio(v), ico: I.biblio, id: v.Id }; });
        var gauche, droite, reste;
        if (mobile || modePc === 'plus') {
            gauche = mobile ? [e.accueil, e.films, e.series] : [e.accueil, e.films, e.series, e.livres];
            droite = mobile ? [e.livres || e.sagas, e.favoris] : [e.sagas, e.cycles, e.favoris];
            reste = mobile ? [e.livres ? e.sagas : null, e.cycles, e.avenir, e.suivi, e.sante, e.chercher, e.profil, e.tableau]
                : [e.avenir, e.suivi, e.sante, e.profil, e.tableau];
        } else {
            // Ordinateur : tout est dans la barre, sans « Plus » (le profil et le tableau de bord sont sous l'avatar)
            var bibs = (biblios || []).filter(function (v) { return v.CollectionType !== 'playlists' && v.CollectionType !== 'boxsets'; })
                .map(function (v) {
                    if (v === films) return e.films;
                    if (v === series) return e.series;
                    if (v === livres) return e.livres;
                    return { cle: 'b' + v.Id, nom: v.Name, href: lienBiblio(v), ico: v.CollectionType === 'tvshows' ? I.series : v.CollectionType === 'movies' ? I.films : I.biblio, id: v.Id };
                });
            // Partagés en deux moitiés égales autour du blason ; l'onglet Santé (administrateurs) s'ajoute à droite,
            // pour que la barre des autres comptes reste équilibrée
            var tout = [e.accueil].concat(bibs, [e.sagas, e.cycles, e.favoris, e.avenir, e.suivi]).filter(Boolean);
            var milieu = Math.ceil(tout.length / 2);
            if (e.sante) tout.push(e.sante);
            return { gauche: tout.slice(0, milieu), droite: tout.slice(milieu), reste: [], toutes: true };
        }
        // Une bibliothèque absente laisse sa place
        gauche = gauche.filter(Boolean);
        droite = droite.filter(Boolean);
        reste = autres.concat(reste.filter(Boolean));
        return { gauche: gauche, droite: droite, reste: reste };
    }

    function lien(x) {
        return '<a class="wf-dk-lien" href="' + x.href + '" data-cle="' + x.cle + '" title="' + esc(x.nom) + '"' + (x.id ? ' data-id="' + x.id + '"' : '') + '>' + icone(x.ico) + '<span>' + esc(x.nom) + '</span></a>';
    }
    function construire() {
        var e = entrees();
        if (!dock) {
            dock = document.createElement('nav');
            dock.id = 'wf-dock';
            dock.setAttribute('aria-label', 'Navigation WolfFlix');
            document.body.appendChild(dock);
            dock.addEventListener('click', function (ev) {
                var b = ev.target.closest('[data-act="plus"]');
                if (b) { ev.preventDefault(); basculerPanneau(); return; }
                fermerPanneau();
            });
        }
        dock.classList.toggle('wf-dk-bas', !!mobile);
        dock.classList.toggle('wf-dk-haut', !mobile);
        dock.classList.toggle('wf-dk-compact', !mobile && modePc === 'compact');
        dock.innerHTML = '<div class="wf-dk-barre">' +
            '<div class="wf-dk-cote">' + e.gauche.map(lien).join('') + '</div>' +
            // Le sceau est DANS l'espace entre les deux moitiés : il reste entre elles même si elles sont inégales
            // (onglet Santé des administrateurs ajouté à droite)
            '<span class="wf-dk-place"><a class="wf-dk-sceau" href="#/home" aria-label="WolfFlix, accueil"><img src="' + BASE + 'assets/img/blason-256.webp" alt="" width="128" height="127" decoding="async"></a></span>' +
            '<div class="wf-dk-cote">' + e.droite.map(lien).join('') +
            (e.toutes ? '' : '<button type="button" class="wf-dk-lien" data-act="plus" aria-haspopup="true" aria-expanded="false">' + icone(I.plus) + '<span>Plus</span></button>') + '</div>' +
            '</div>';
        if (!panneau) {
            panneau = document.createElement('div');
            panneau.id = 'wf-dk-panneau';
            panneau.hidden = true;
            document.body.appendChild(panneau);
            panneau.addEventListener('click', function (ev) {
                if (ev.target === panneau || ev.target.closest('a')) fermerPanneau();
            });
        }
        panneau.classList.toggle('wf-dk-bas', !!mobile);
        panneau.innerHTML = '<div class="wf-dk-feuille" role="menu">' + e.reste.map(function (x) {
            return '<a role="menuitem" class="wf-dk-case" href="' + x.href + '" data-cle="' + x.cle + '">' + icone(x.ico) + '<span>' + esc(x.nom) + '</span></a>';
        }).join('') + '</div>';
        actif();
    }
    function basculerPanneau() {
        if (!panneau) return;
        if (panneau.hidden) {
            panneau.hidden = false;
            requestAnimationFrame(function () { panneau.classList.add('wf-ouvert'); });
        } else fermerPanneau();
        var b = dock.querySelector('[data-act="plus"]');
        if (b) b.setAttribute('aria-expanded', String(!panneau.hidden));
    }
    function fermerPanneau() {
        if (!panneau || panneau.hidden) return;
        panneau.classList.remove('wf-ouvert');
        setTimeout(function () { if (!panneau.classList.contains('wf-ouvert')) panneau.hidden = true; }, 200);
        var b = dock && dock.querySelector('[data-act="plus"]');
        if (b) b.setAttribute('aria-expanded', 'false');
    }
    document.addEventListener('keydown', function (ev) { if (ev.key === 'Escape') fermerPanneau(); });

    /* Onglet actif d'après l'adresse */
    function actif() {
        if (!dock) return;
        var h = location.hash || '#/home';
        var cle = null;
        var wf = /[?&]wf=([a-z]+)/.exec(h);
        var par = /[?&](?:topParentId|parentId)=([0-9a-f]+)/i.exec(h);
        if (wf) cle = wf[1];
        else if (/^#\/home\?(?:[^#]*&)?tab=1/.test(h)) cle = 'listes';
        else if (/^#\/(home|)(\?|$)/.test(h) || h === '#/') cle = 'accueil';
        else if (/^#\/search/.test(h)) cle = 'chercher';
        dock.querySelectorAll('.wf-dk-lien').forEach(function (a) {
            var oui = (cle && a.getAttribute('data-cle') === cle) || (par && a.getAttribute('data-id') === par[1]);
            a.classList.toggle('wf-actif', !!oui);
            if (oui) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
        });
        // Une page du panneau « Plus » allume le bouton Plus
        var plus = dock.querySelector('[data-act="plus"]');
        if (plus) {
            var dansPlus = panneau && Array.prototype.some.call(panneau.querySelectorAll('.wf-dk-case'), function (a) {
                return (cle && a.getAttribute('data-cle') === cle) || (par && a.getAttribute('data-cle') === 'b' + par[1]);
            });
            plus.classList.toggle('wf-actif', !!dansPlus);
        }
    }

    /* Le dock se cache là où il gênerait : vidéo, liseuse, connexion, tableau de bord */
    function visible() {
        var h = location.hash || '';
        var cacher = /^#\/(video|login|selectserver|addserver|wizard|startup|forgotpassword|dashboard|configurationpage|dashboardgeneral|users|useredit|networking|devices|plugins|scheduledtasks|metadata|encodingsettings|librarysetup|livetvstatus|log)/.test(h) ||
            !!document.getElementById('wf-lecteur') || !!document.fullscreenElement || html.classList.contains('wf-tableau') || !api();
        html.classList.toggle('wf-dock', !cacher);
        html.classList.toggle('wf-dock-bas', !cacher && !!mobile);
        html.classList.toggle('wf-dock-haut', !cacher && !mobile);
        if (cacher) fermerPanneau();
    }

    /* Ordinateur : le dock se réduit quand on descend dans la page, revient quand on remonte */
    var dernierY = 0;
    function defilement(ev) {
        if (!dock) return;
        var cible = ev && ev.target && ev.target !== document ? ev.target : document.scrollingElement;
        // Une rangée d'affiches qui défile de côté n'est pas la page : ignorée
        if (cible && cible !== document.scrollingElement && cible.scrollHeight - cible.clientHeight < 60) return;
        var y = cible && cible.scrollTop != null ? cible.scrollTop : window.scrollY;
        if (y > 80 && y > dernierY + 4) dock.classList.add('wf-reduit');
        else if (y < dernierY - 4 || y < 40) dock.classList.remove('wf-reduit');
        dernierY = y;
    }
    document.addEventListener('scroll', defilement, { capture: true, passive: true });

    /* Voile d'encre entre deux pages (sauf si l'appareil demande moins d'animations) */
    var cheminPrecedent = null;
    function voile() {
        var h = location.hash || '';
        var chemin = h.replace(/[?&](tab|wfr)=[^&]*/g, '');
        if (cheminPrecedent === null || chemin === cheminPrecedent || /^#\/video/.test(h)) { cheminPrecedent = chemin; return; }
        cheminPrecedent = chemin;
        if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
        var v = document.getElementById('wf-voile');
        if (v) v.remove();
        v = document.createElement('div');
        v.id = 'wf-voile';
        v.setAttribute('aria-hidden', 'true');
        document.body.appendChild(v);
        setTimeout(function () { if (v.parentNode) v.remove(); }, 700);
    }

    function majMode() {
        var m = window.matchMedia('(max-width: 800px)').matches;
        var changer = m !== mobile;
        mobile = m;
        var mp = choisirModePc();
        if (mp !== modePc) { modePc = mp; changer = true; }
        if (changer && biblios) construire();
    }
    var chargement = false, prochainEssai = 0;
    function charger() {
        var a = api();
        if (!a || biblios || chargement || Date.now() < prochainEssai) return;
        chargement = true;
        a.getJSON(a.getUrl('Users/' + a.getCurrentUserId() + '/Views')).then(function (r) {
            chargement = false;
            biblios = (r && r.Items) || [];
            modePc = choisirModePc();
            construire();
            visible();
        }, function () {
            // Serveur injoignable : nouvel essai dans 5 s (une seule demande à la fois)
            chargement = false;
            prochainEssai = Date.now() + 5000;
        });
    }
    /* « Mes médias » fait double emploi avec la barre (le CSS le cache aussi) */
    function masquerMesMedias() {
        if (!html.classList.contains('wf-dock')) return;
        document.querySelectorAll('.homeSectionsContainer .homeLibraryButtonContainer').forEach(function (c) {
            var s = c.closest('.verticalSection') || c.parentNode;
            if (s && !s.classList.contains('wf-masque-medias')) s.classList.add('wf-masque-medias');
        });
    }
    function surNavigation() {
        majMode();
        charger();
        visible();
        actif();
        fermerPanneau();
        voile();
        setTimeout(masquerMesMedias, 300);
    }
    window.addEventListener('hashchange', surNavigation);
    window.addEventListener('resize', function () { majMode(); visible(); }, { passive: true });
    document.addEventListener('fullscreenchange', visible);
    // La liseuse s'ouvre et se ferme sans changer d'adresse ; l'utilisateur peut aussi changer (admin ou non)
    var utilisateur = null, admin = null;
    function surveiller() {
        var a = api();
        var u = a ? a.getCurrentUserId() : null;
        if (u !== utilisateur) { utilisateur = u; biblios = null; }
        var ad = html.classList.contains('wf-admin');
        if (ad !== admin) { admin = ad; modePc = choisirModePc(); if (biblios) construire(); }
        if (!biblios) charger();
        visible();
        masquerMesMedias();
    }
    // Appelé à chaque changement de la page (un seul observateur partagé, dans le cœur) ; sinon toutes les 1,5 s
    if (window.WolfFlix && window.WolfFlix.abonner) {
        window.WolfFlix.abonner(surveiller);
        setInterval(surveiller, 5000);
    } else setInterval(surveiller, 1500);
    majMode();
    surNavigation();

    window.WolfFlixDock = { actualiser: function () { biblios = null; charger(); } };
})();
