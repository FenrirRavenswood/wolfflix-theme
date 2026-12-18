/* WolfFlix — Fiches immersives (films et séries) et fiche acteur.
   Fiche : teinte propre à l'œuvre (couleurs de l'image de fond + genre), logo officiel,
   images du film fondues dans le décor, distribution COMPLÈTE (TMDB + Jellyfin, photos manquantes
   cherchées sur TMDB puis Wikidata), équipe, fiche technique (TMDB + Wikidata), anecdotes
   (Wikipédia français, sinon anglais) avec les spoilers floutés.
   Fiche acteur : #/home?wf=acteur&tmdb=ID — biographie, dates, filmographie (dans WolfFlix / vu / manquant).
   TMDB passe par l'extension WolfFlix (la clé reste sur le serveur). Wikipédia et Wikidata sont lus
   directement (sources libres, sans clé). */
(function () {
    'use strict';
    if (window.WolfFlixFiche) return;
    var html = document.documentElement;
    var IMG = 'https://image.tmdb.org/t/p/';

    function api() { return window.ApiClient && window.ApiClient.getCurrentUserId && window.ApiClient.getCurrentUserId() ? window.ApiClient : null; }
    function uid() { var a = api(); return a ? a.getCurrentUserId() : ''; }
    /* Toute demande abandonnée au bout de 25 s : une source lente ne bloque plus la fiche */
    function delai(p, ms) {
        return new Promise(function (ok, ko) {
            var t = setTimeout(function () { ko(new Error('délai dépassé')); }, ms);
            p.then(function (v) { clearTimeout(t); ok(v); }, function (e) { clearTimeout(t); ko(e); });
        });
    }
    /* Toutes les demandes au serveur passent par les files du cœur : 3 connexions au plus pour tout le thème,
       et elles sont vraiment coupées quand on quitte la fiche (avant : elles continuaient et bloquaient le
       téléphone plusieurs minutes). Secours si le cœur est d'une ancienne version : l'ancien chemin. */
    function appel(chemin, params, o) {
        o = o || {};
        var W = window.WolfFlix;
        if (W && W.appel) return W.appel(chemin, params || {}, o);
        var a = api();
        if (o.methode === 'POST') {
            return delai(a.ajax({ type: 'POST', url: a.getUrl(chemin, params || {}), data: JSON.stringify(o.corps), contentType: 'application/json', dataType: 'json' }), o.delai || 25000);
        }
        return delai(a.getJSON(a.getUrl(chemin, params || {})), o.delai || 25000);
    }
    function json(chemin, params, o) { return appel(chemin, params, o); }
    function poster(chemin, corps, ms) { return appel(chemin, {}, { methode: 'POST', corps: corps, delai: ms || 25000, voie: 'lent' }); }
    function attendre(ms) { return new Promise(function (ok) { setTimeout(ok, ms); }); }
    function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
    function lienItem(id) { var a = api(); return '#/details?id=' + id + (a && a.serverId ? '&serverId=' + a.serverId() : ''); }
    /* Nom ou titre comparable : sans accents latins ni ponctuation, mais en gardant TOUTES les écritures
       (thaï, coréen, japonais…), sinon deux noms étrangers deviennent « vides » et se confondent */
    function norm(s) { return String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^\p{L}\p{N}\p{M}]+/gu, ' ').trim(); }
    function unique(t) { var vu = {}; return t.filter(function (x) { if (!x || vu[x]) return false; vu[x] = 1; return true; }); }

    /* ---------- Sources (avec mémoire) ---------- */
    var memoire = {};
    function une(cle, fabrique) {
        if (!memoire[cle]) memoire[cle] = fabrique().catch(function (e) { delete memoire[cle]; throw e; });
        return memoire[cle];
    }
    function tmdb(chemin, params) {
        return une('t|' + chemin + '|' + JSON.stringify(params || {}), function () {
            return json('WolfFlix/Tmdb', Object.assign({ chemin: chemin }, params || {}));
        });
    }
    function web(url) {
        return une('w|' + url, function () {
            var ctrl = window.AbortController ? new AbortController() : null;
            var t = ctrl ? setTimeout(function () { ctrl.abort(); }, 12000) : null;
            return fetch(url, { credentials: 'omit', signal: ctrl ? ctrl.signal : undefined }).then(function (r) {
                clearTimeout(t);
                if (!r.ok) throw new Error(r.status);
                return r.json();
            }, function (e) { clearTimeout(t); throw e; });
        });
    }
    function wikiApi(langue, params) {
        var q = Object.keys(params).map(function (k) { return k + '=' + encodeURIComponent(params[k]); }).join('&');
        return web('https://' + langue + '.wikipedia.org/w/api.php?format=json&origin=*&' + q);
    }
    function wikidata(ids, props) {
        return web('https://www.wikidata.org/w/api.php?action=wbgetentities&format=json&origin=*&languages=fr|en&sitefilter=frwiki|enwiki&props=' +
            encodeURIComponent(props) + '&ids=' + encodeURIComponent(ids.join('|')));
    }
    function sparql(q) { return web('https://query.wikidata.org/sparql?format=json&query=' + encodeURIComponent(q)); }

    /* Résultats déjà préparés (anecdotes, infos, voix) : gardés 7 jours dans le navigateur ET 30 jours sur
       le serveur (extension 0.17), pour que la fiche s'ouvre tout de suite partout, pour tous les comptes */
    /* Les mémos demandés au même moment partent en UNE demande (extension 0.23 : WolfFlix/Memos) au lieu
       d'une demande chacun ; avec une extension plus ancienne, un par un comme avant. */
    var memosAnciens = false;
    var lotLecture = null;
    function frais(d) { return !!(d && d.t && Date.now() - d.t < 30 * 864e5); }
    function depot(cle) {
        var local = lireDepot(cle);
        if (local) return Promise.resolve(local);
        if (memosAnciens) return depotSeul(cle);
        if (!lotLecture) { lotLecture = {}; setTimeout(lireLot, 30); }
        if (!lotLecture[cle]) {
            var f = {};
            f.p = new Promise(function (ok) { f.ok = ok; });
            lotLecture[cle] = f;
        }
        return lotLecture[cle].p;
    }
    function lireLot() {
        var lot = lotLecture;
        lotLecture = null;
        var cles = Object.keys(lot);
        for (var i = 0; i < cles.length; i += 20) lirePaquet(lot, cles.slice(i, i + 20));
    }
    function lirePaquet(lot, cles) {
        json('WolfFlix/Memos', { cles: cles.join('|') }, { delai: 8000 }).then(function (r) {
            cles.forEach(function (c) {
                var d = r && r[c];
                if (frais(d)) { ecrireDepotLocal(c, d.d); lot[c].ok(d.d); } else lot[c].ok(null);
            });
        }, function (e) {
            if (e && e.statut === 404) memosAnciens = true;
            cles.forEach(function (c) { lot[c].ok(memosAnciens ? depotSeul(c) : null); });
        });
    }
    function depotSeul(cle) {
        return json('WolfFlix/Memo', { cle: cle }, { delai: 6000 }).then(function (d) {
            if (frais(d)) { ecrireDepotLocal(cle, d.d); return d.d; }
            return null;
        }).catch(function () { return null; });
    }
    var lotEcriture = null;
    function garder(cle, d) {
        ecrireDepotLocal(cle, d);
        if (!api()) return;
        if (!lotEcriture) { lotEcriture = {}; setTimeout(ecrireLot, 500); }
        lotEcriture[cle] = { t: Date.now(), d: d };
    }
    function ecrireLot() {
        var lot = lotEcriture;
        lotEcriture = null;
        var cles = Object.keys(lot);
        // Pas coupé si on quitte la page : ce qui a été trouvé sert ensuite à tous les appareils
        function unParUn() {
            cles.forEach(function (c) { appel('WolfFlix/Memo', { cle: c }, { methode: 'POST', corps: lot[c], page: false, delai: 15000 }).catch(function () { /* tant pis */ }); });
        }
        if (memosAnciens) { unParUn(); return; }
        appel('WolfFlix/Memos', {}, { methode: 'POST', corps: lot, page: false, delai: 20000 }).catch(function (e) {
            if (e && (e.statut === 404 || e.statut === 405)) { memosAnciens = true; unParUn(); }
        });
    }
    /* Résultats déjà préparés : gardés 7 jours dans le navigateur */
    var DUREE = 7 * 864e5;
    function lireDepot(cle) {
        try {
            var v = JSON.parse(localStorage.getItem('wf-fiche:' + cle) || 'null');
            return v && Date.now() - v.t < DUREE ? v.d : null;
        } catch (e) { return null; }
    }
    function ecrireDepot(cle, d) { garder(cle, d); }
    function ecrireDepotLocal(cle, d) {
        var texte = JSON.stringify({ t: Date.now(), d: d });
        try { localStorage.setItem('wf-fiche:' + cle, texte); } catch (e) {
            // Plus de place : on oublie les anciennes fiches
            try {
                Object.keys(localStorage).forEach(function (k) { if (k.indexOf('wf-fiche:') === 0) localStorage.removeItem(k); });
                localStorage.setItem('wf-fiche:' + cle, texte);
            } catch (e2) { /* tant pis */ }
        }
    }

    /* ---------- Bibliothèque : titres du serveur (pour « dans WolfFlix », « vu ») ----------
       Rangée par identifiant TMDB ET par titre + année (titre français et titre original), pour reconnaître
       aussi les films sans identifiant TMDB. Gardée dans le navigateur : la fiche acteur s'ouvre tout de suite,
       la liste est rafraîchie en arrière-plan. */
    var biblio = null, biblioUser = null, biblioQuand = 0;
    function cleBiblio() { return 'wf-biblio-' + uid(); }
    function construireIndex(items) {
        var m = { movie: {}, tv: {}, titres: {} };
        items.forEach(function (i) {
            var u = i.UserData || {};
            var x = [i.Id, u.Played ? 1 : 0, Math.round(u.PlayedPercentage || 0), (i.ImageTags && i.ImageTags.Primary) || ''];
            var type = i.Type === 'Series' ? 'tv' : 'movie';
            var t = i.ProviderIds && (i.ProviderIds.Tmdb || i.ProviderIds.tmdb);
            if (t) m[type][t] = x;
            [i.Name, i.OriginalTitle].forEach(function (n) {
                if (n && i.ProductionYear) m.titres[type + '|' + norm(n) + '|' + i.ProductionYear] = x;
            });
        });
        return m;
    }
    function bibliotheque() {
        if (biblio && biblioUser === uid() && Date.now() - biblioQuand < 10 * 60000) return biblio;
        biblioUser = uid();
        biblioQuand = Date.now();
        var frais = json('Users/' + uid() + '/Items', {
            Recursive: true, IncludeItemTypes: 'Movie,Series', Fields: 'ProviderIds,OriginalTitle,ProductionYear',
            EnableImageTypes: 'Primary', ImageTypeLimit: 1
        }).then(function (r) {
            var m = construireIndex(r.Items || []);
            try { localStorage.setItem(cleBiblio(), JSON.stringify({ t: Date.now(), m: m })); } catch (e) { /* plein */ }
            return m;
        });
        var garde = null;
        try { garde = JSON.parse(localStorage.getItem(cleBiblio()) || 'null'); } catch (e) { garde = null; }
        if (garde && garde.m && Date.now() - garde.t < 86400000) {
            frais.then(function (m) { biblio = Promise.resolve(m); }).catch(function () { /* on garde l'ancienne */ });
            biblio = Promise.resolve(garde.m);
        } else {
            biblio = frais.catch(function () { biblio = null; return { movie: {}, tv: {}, titres: {} }; });
        }
        return biblio;
    }
    /* Un titre de filmographie est-il sur le serveur ? (identifiant TMDB, sinon titre + année ±1) */
    function trouver(bib, o) {
        var x = bib[o.type][o.id];
        if (x) return x;
        var an = parseInt((o.date || '').slice(0, 4), 10);
        if (!an) return null;
        var noms = [o.titre, o.original].filter(Boolean).map(norm);
        for (var i = 0; i < noms.length; i++) {
            for (var d = 0; d <= 1; d++) {
                x = bib.titres[o.type + '|' + noms[i] + '|' + (an + d)] || bib.titres[o.type + '|' + noms[i] + '|' + (an - d)];
                if (x) return x;
            }
        }
        return null;
    }

    /* ---------- Ambiance : teinte de l'œuvre ---------- */
    var GENRES = [
        [/horreur|horror|epouvante/, 'horreur', '#B3202B'],
        [/science fiction|science-fiction|sci-fi/, 'sf', '#3A9BD9'],
        [/fantastique|fantasy|merveilleux/, 'fantasy', '#D69A3A'],
        [/guerre|war/, 'guerre', '#8C8A5A'],
        [/western/, 'western', '#C27B3E'],
        [/animation/, 'animation', '#3FB0D9'],
        [/thriller|suspense|mystere|mystery/, 'thriller', '#8E3FB3'],
        [/crime|policier|criminel/, 'crime', '#B52B37'],
        [/romance|romantique/, 'romance', '#D0507A'],
        [/comedie|comedy/, 'comedie', '#E0A83E'],
        [/action/, 'action', '#D2562E'],
        [/aventure|adventure/, 'aventure', '#D69A3A'],
        [/histoire|history|historique/, 'histoire', '#B8955E'],
        [/musique|music|musical/, 'musique', '#A24FD0'],
        [/famil/, 'famille', '#5DB070'],
        [/documentaire|documentary/, 'documentaire', '#8494A6'],
        [/drame|drama/, 'drame', '#A0566E']
    ];
    function genreDe(item) {
        var g = (item.Genres || []).map(norm).join(' | ');
        for (var i = 0; i < GENRES.length; i++) if (GENRES[i][0].test(g)) return GENRES[i];
        return null;
    }
    function hexVersHsl(h) {
        var r = parseInt(h.substr(1, 2), 16) / 255, g = parseInt(h.substr(3, 2), 16) / 255, b = parseInt(h.substr(5, 2), 16) / 255;
        return rgbVersHsl(r * 255, g * 255, b * 255);
    }
    function rgbVersHsl(r, g, b) {
        r /= 255; g /= 255; b /= 255;
        var max = Math.max(r, g, b), min = Math.min(r, g, b), h = 0, s = 0, l = (max + min) / 2;
        if (max !== min) {
            var d = max - min;
            s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
            h = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
            h *= 60;
        }
        return [h, s, l];
    }
    /* Couleur dominante (vive) d'une petite image du serveur : même origine, donc lisible */
    function couleurImage(url) {
        return new Promise(function (ok) {
            var img = new Image();
            img.onload = function () {
                try {
                    var c = document.createElement('canvas');
                    c.width = 48; c.height = 27;
                    var x = c.getContext('2d', { willReadFrequently: true });
                    x.drawImage(img, 0, 0, 48, 27);
                    var d = x.getImageData(0, 0, 48, 27).data;
                    var seaux = {};
                    for (var i = 0; i < d.length; i += 4) {
                        var hsl = rgbVersHsl(d[i], d[i + 1], d[i + 2]);
                        if (hsl[1] < 0.25 || hsl[2] < 0.12 || hsl[2] > 0.88) continue;
                        var k = Math.round(hsl[0] / 20) % 18;
                        var poids = hsl[1] * (1 - Math.abs(hsl[2] - 0.5));
                        seaux[k] = seaux[k] || { p: 0, h: 0, n: 0 };
                        seaux[k].p += poids; seaux[k].h += hsl[0] * poids; seaux[k].n++;
                    }
                    var mieux = null;
                    Object.keys(seaux).forEach(function (k) { if (!mieux || seaux[k].p > mieux.p) mieux = seaux[k]; });
                    ok(mieux && mieux.n > 25 ? { h: mieux.h / mieux.p } : null);
                } catch (e) { ok(null); }
            };
            img.onerror = function () { ok(null); };
            img.src = url;
        });
    }
    function poserTeinte(el, h) {
        el.style.setProperty('--wf-teinte', 'hsl(' + Math.round(h) + ' 62% 52%)');
        el.style.setProperty('--wf-teinte-claire', 'hsl(' + Math.round(h) + ' 75% 68%)');
        el.style.setProperty('--wf-teinte-sombre', 'hsl(' + Math.round(h) + ' 60% 24%)');
        el.style.setProperty('--wf-teinte-voile', 'hsl(' + Math.round(h) + ' 65% 40% / 0.22)');
    }
    function ambiance(page, item) {
        var g = genreDe(item);
        page.setAttribute('data-wf-genre', g ? g[1] : 'autre');
        if (g) poserTeinte(page, hexVersHsl(g[2])[0]);
        var a = api();
        var type = item.BackdropImageTags && item.BackdropImageTags.length ? 'Backdrop/0' : 'Primary';
        var tag = type === 'Primary' ? item.ImageTags && item.ImageTags.Primary : item.BackdropImageTags[0];
        if (!tag) return;
        couleurImage(a.getUrl('Items/' + item.Id + '/Images/' + type, { maxWidth: 96, tag: tag, quality: 60 })).then(function (c) {
            if (!c) return;
            var h = c.h;
            // Une touche du genre : la teinte de l'image se rapproche un peu de celle du genre
            if (g) {
                var hg = hexVersHsl(g[2])[0];
                var diff = ((hg - h + 540) % 360) - 180;
                h = (h + diff * 0.25 + 360) % 360;
            }
            if (page.isConnected) poserTeinte(page, h);
        });
    }

    /* ---------- Spoilers ---------- */
    var SPOIL = /\b(la fin du film|fin du film|la fin de la serie|fin de la serie|fin alternative|denouement|scene finale|derniere scene|derniere sequence|epilogue|meurt|meurent|mourir|mort de|deces de|est tue|est tuee|sont tues|se suicide|revele que|revelation|rebondissement|twist|veritable identite|identite secrete|ending|dies|death of|is killed|plot twist|final scene|spoiler)\b/;
    function estSpoil(texte, section) { return SPOIL.test(norm(texte)) || /fin alternative|alternate ending|ending/.test(norm(section)); }

    /* ---------- Wikipédia : anecdotes de production ---------- */
    /* Sections qui parlent des acteurs (choix des interprètes, préparation, tournage avec eux) : on n'en fait pas
       des « Le saviez-vous ? » généraux, mais leurs paragraphes sourcés qui nomment un acteur vont sur sa carte */
    var SECTIONS_ACTEURS = {
        fr: /casting|choix des|attribution des roles|distribution|selection|recrutement|interpretation|interpretes|acteurs|comediens|preparation|tournage|production|anecdot|autour du film|autour de la serie|genese|developpement/,
        en: /casting|cast|performance|role|filming|production|development|pre production|background|trivia/
    };
    var SECTIONS = {
        fr: { ok: /anecdot|autour du film|autour de la serie|production|tournage|genese|developpement|conception|ecriture|scenario|musique|bande originale|effets (speciaux|visuels)|decors|costumes|maquillage|clins? d oeil|references culturelles|erreurs|post production|box office|projet|realisation|creation/,
            non: /synopsis|resume|intrigue|fiche technique|distribution|casting|attribution|choix des|notes|liens externes|voir aussi|bibliographie|critique|accueil critique|episodes|personnages|saisons|diffusion|sortie|exploitation/ },
        en: { ok: /production|development|filming|casting|pre production|post production|music|soundtrack|score|visual effects|special effects|design|writing|trivia|conception|box office|origins|background/,
            non: /plot|synopsis|cast|reception|critical|references|external links|see also|notes|accolades|episodes|characters|release|marketing/ }
    };
    /* Lit une page Wikipédia : anecdotes SOURCÉES (paragraphes avec au moins une référence) des sections
       de production, et, en français, les voix françaises de la section « Distribution »
       (« Leonardo DiCaprio (VF : Damien Witecka ; VQ : …) : Dom Cobb »). */
    function lireWiki(langue, titre) {
        return wikiApi(langue, { action: 'parse', page: titre, prop: 'text', redirects: 1, disableeditsection: 1, disabletoc: 1 }).then(function (r) {
            var h = r && r.parse && r.parse.text && r.parse.text['*'];
            var vide = { anecdotes: [], voix: {} };
            if (!h) return vide;
            var doc = new DOMParser().parseFromString(h, 'text/html');
            var racine = doc.querySelector('.mw-parser-output') || doc.body;
            racine.querySelectorAll('style, table, figure, .thumb, .infobox, .navbox, .bandeau, .mw-editsection, .noprint, .hatnote, .mw-empty-elt, .homonymie').forEach(function (x) { x.remove(); });
            var regles = SECTIONS[langue];
            var titres = [], section = '', garde = false, distrib = false, sortie = [], voix = {}, ordre = [], casting = [], parActeurs = false;
            function texte(m) {
                var c = m.cloneNode(true);
                c.querySelectorAll('sup, .reference, .citation').forEach(function (x) { x.remove(); });
                return c.textContent.replace(/\[\d+\]|\[réf\.[^\]]*\]|\[note \d+\]|\[citation needed\]/g, '').replace(/\s+/g, ' ').trim();
            }
            Array.prototype.forEach.call(racine.children, function (n) {
                var tete = n.matches('h2,h3,h4') ? n : n.matches('.mw-heading') ? n.querySelector('h2,h3,h4') : null;
                if (tete) {
                    var niveau = +tete.tagName.charAt(1);
                    titres[niveau] = tete.textContent.trim();
                    titres.length = niveau + 1;
                    section = titres[niveau];
                    var chaine = titres.filter(Boolean).map(norm).join(' / ');
                    garde = regles.ok.test(chaine) && !regles.non.test(norm(section)) && !regles.non.test(norm(titres[2] || ''));
                    distrib = langue === 'fr' && /distribution|acteurs|interpretes|voix|doublage|personnages|casting/.test(chaine) && !/technique|attribution|choix/.test(chaine);
                    parActeurs = SECTIONS_ACTEURS[langue].test(chaine) && !/synopsis|resume|intrigue|liens externes|voir aussi|notes|references|bibliographie/.test(norm(section));
                    return;
                }
                // Paragraphes sourcés des sections sur les acteurs (pas les lignes de la liste des rôles)
                if (parActeurs && casting.length < 60) {
                    (n.matches('p') ? [n] : n.matches('ul,ol') ? Array.prototype.slice.call(n.querySelectorAll(':scope > li')) : []).forEach(function (m) {
                        if (!m.querySelector('sup.reference, .reference')) return;
                        var t = texte(m);
                        if (t.length < (m.tagName === 'LI' ? 90 : 60)) return;
                        casting.push({ texte: t, section: section, spoil: estSpoil(t, section), source: langue === 'en' ? 'Wikipédia (anglais), traduit' : 'Wikipédia', verifie: true });
                    });
                }
                var morceaux = n.matches('p') ? [n] : n.matches('ul,ol') ? Array.prototype.slice.call(n.querySelectorAll(':scope > li')) : [];
                if (distrib) {
                    var lis = n.matches('ul,ol') ? Array.prototype.slice.call(n.querySelectorAll('li')) : [];
                    lis.forEach(function (m) {
                        var c = m.cloneNode(true);
                        c.querySelectorAll('ul, ol, sup, .reference').forEach(function (x) { x.remove(); });
                        var t = c.textContent.replace(/\[[^\]]*\]/g, '').replace(/\s+/g, ' ').trim();
                        if (t.length < 3 || t.length > 400) return;
                        var vf = /V\.?\s?F\.?(?:\s?[A-Za-zÀ-ÿ.]*)?\s*:\s*([^;)\]]+)/.exec(t);
                        var tete = t.split('(')[0];
                        var acteur, role = '';
                        if (/\s:\s/.test(tete)) { acteur = tete.split(/\s:\s/)[0]; role = tete.split(/\s:\s/).slice(1).join(' : '); }
                        else {
                            acteur = tete;
                            var apres = /\)\s*(?::|—|–)\s*(.+)$/.exec(t);
                            role = apres ? apres[1] : '';
                        }
                        acteur = acteur.replace(/[:—–-]\s*$/, '').trim();
                        var nom = norm(acteur);
                        if (nom.length < 3 || acteur.split(' ').length > 6) return;
                        var vfTexte = vf ? vf[1].replace(/\s+/g, ' ').replace(/\s*(?:,|\bet\b)\s*$/, '').trim() : '';
                        if (/^(non |pas |inconnu|\?)/i.test(vfTexte)) vfTexte = '';
                        if (!voix[nom]) ordre.push(nom);
                        voix[nom] = { nom: acteur, vf: vfTexte || (voix[nom] && voix[nom].vf) || '', role: role.replace(/\s*\(.*$/, '').trim() };
                    });
                }
                if (!garde) return;
                morceaux.forEach(function (m) {
                    if (!m.querySelector('sup.reference, .reference')) return;   // pas de source : on ne le garde pas
                    var t = texte(m);
                    if (t.length < 70) return;
                    sortie.push({ texte: t, section: section, spoil: estSpoil(t, section), source: langue === 'en' ? 'Wikipédia (anglais), traduit' : 'Wikipédia', verifie: true });
                });
            });
            voix._ordre = ordre;
            return { anecdotes: sortie.slice(0, 30), voix: voix, casting: casting };
        }).catch(function () { return { anecdotes: [], voix: {}, casting: [] }; });
    }

    /* Traduction en français (extension WolfFlix) ; null si impossible : on ne montre alors pas l'anglais */
    function traduire(textes) {
        if (!textes.length) return Promise.resolve([]);
        return poster('WolfFlix/Traduire', { textes: textes }, 30000)
            .then(function (r) {
                var t = r && r.textes;
                return t && t.length === textes.length ? t.map(function (x, i) { return x && x !== textes[i] ? x : null; }) : textes.map(function () { return null; });
            }, function () { return textes.map(function () { return null; }); });
    }
    function anecdotesAllocine(id, serie) {
        if (!id) return Promise.resolve([]);
        return json('WolfFlix/Allocine', { id: id, serie: !!serie }, { voie: 'lent', delai: 25000 }).then(function (r) {
            var bruit = /synopsis|regarder|news|acteurs et actrices|infos? techniques?|si vous aimez|casting complet|vod|dvd|blu.?ray|bande.?annonce|critique|spectateurs|presse|seances/;
            var queue = /\s*(Les secrets de tournage des films|Secrets de tournage des films|Trailers des films|Bandes?-annonces des films|Toutes les actus|Back to Top|Actus Tournages|Les films les plus populaires|Prochainement au cin[ée]ma).*$/i;
            return ((r && r.anecdotes) || []).map(function (a) { return { titre: a.titre, texte: String(a.texte || '').replace(queue, '').trim() }; })
                .filter(function (a) { return !bruit.test(norm(a.titre)) && a.texte.length >= 40 && a.texte.length <= 1500; }).map(function (a) {
                return { texte: a.texte, section: a.titre, spoil: estSpoil(a.texte + ' ' + a.titre, ''), source: 'AlloCiné — secrets de tournage', verifie: true };
            });
        }).catch(function () { return []; });
    }
    function cleTexte(t) { return norm(t).slice(0, 70); }

    /* ---------- Wikidata : lieux de tournage, d'après, récompenses, image d'une personne ---------- */
    function infosWikidata(qid) {
        if (!qid) return Promise.resolve(null);
        return wikidata([qid], 'sitelinks|claims').then(function (r) {
            var e = r && r.entities && r.entities[qid];
            if (!e) return null;
            function valeurs(p) {
                return ((e.claims || {})[p] || []).filter(function (c) { return c.rank !== 'deprecated'; })
                    .map(function (c) { return c.mainsnak && c.mainsnak.datavalue && c.mainsnak.datavalue.value; }).filter(Boolean);
            }
            function ids(p) { return valeurs(p).map(function (v) { return v.id; }).filter(Boolean); }
            function nombre(p) {
                var v = valeurs(p)[0];
                return v && v.amount ? { n: Math.abs(parseFloat(v.amount)), unite: String(v.unit || '').split('/').pop() } : null;
            }
            var lieux = ids('P915').slice(0, 6), apres = ids('P144').slice(0, 3), prix = ids('P166'), noms = ids('P1411');
            var action = ids('P840').slice(0, 4), avant = ids('P155').slice(0, 2), apresSuite = ids('P156').slice(0, 2);
            var liens = e.sitelinks || {};
            var date = valeurs('P577').map(function (v) { return v.time; }).filter(Boolean).sort()[0];
            var res = {
                fr: liens.frwiki && liens.frwiki.title, en: liens.enwiki && liens.enwiki.title,
                allocine: valeurs('P1265')[0] || valeurs('P1267')[0] || null,
                budget: nombre('P2130'), recettes: nombre('P2142'), duree: nombre('P2047'),
                annee: date ? parseInt(date.replace(/^\+/, '').slice(0, 4), 10) : null,
                lieux: [], apres: [], prix: prix.length, nominations: noms.length, prixNoms: [], action: [], precede: [], suivi: []
            };
            var tous = unique(lieux.concat(apres, prix.slice(0, 4), action, avant, apresSuite));
            if (!tous.length) return res;
            return wikidata(tous, 'labels').then(function (l) {
                var anglais = [];
                function nom(id) {
                    var x = l.entities && l.entities[id];
                    if (!x || !x.labels) return null;
                    if (x.labels.fr) return x.labels.fr.value;
                    if (x.labels.en) { anglais.push(x.labels.en.value); return { en: x.labels.en.value }; }
                    return null;
                }
                res.lieux = lieux.map(nom).filter(Boolean);
                res.apres = apres.map(nom).filter(Boolean);
                res.prixNoms = prix.slice(0, 4).map(nom).filter(Boolean);
                res.action = action.map(nom).filter(Boolean);
                res.precede = avant.map(nom).filter(Boolean);
                res.suivi = apresSuite.map(nom).filter(Boolean);
                // Noms seulement en anglais : traduits, sinon laissés de côté
                return traduire(anglais).then(function (tr) {
                    function fr(x) { if (typeof x === 'string') return x; var i = anglais.indexOf(x.en); return i >= 0 ? tr[i] : null; }
                    res.lieux = res.lieux.map(fr).filter(Boolean);
                    res.apres = res.apres.map(fr).filter(Boolean);
                    res.prixNoms = res.prixNoms.map(fr).filter(Boolean);
                    res.action = res.action.map(fr).filter(Boolean);
                    res.precede = res.precede.map(fr).filter(Boolean);
                    res.suivi = res.suivi.map(fr).filter(Boolean);
                    return res;
                });
            }, function () { return res; });
        }).catch(function () { return null; });
    }
    /* Photos manquantes : Wikidata (identifiant TMDB de la personne, P4985 → image P18) */
    function photosWikidata(idsTmdb) {
        if (!idsTmdb.length) return Promise.resolve({});
        var q = 'SELECT ?t ?img WHERE { VALUES ?t { ' + idsTmdb.map(function (i) { return '"' + i + '"'; }).join(' ') + ' } ?p wdt:P4985 ?t; wdt:P18 ?img. }';
        return sparql(q).then(function (r) {
            var m = {};
            ((r && r.results && r.results.bindings) || []).forEach(function (b) {
                var f = b.img.value.split('/').pop();
                m[b.t.value] = 'https://commons.wikimedia.org/wiki/Special:FilePath/' + f + '?width=300';
            });
            return m;
        }).catch(function () { return {}; });
    }


    /* Photos encore manquantes : l'image de l'article Wikipédia (français, puis anglais) du même nom,
       seulement si l'article parle bien d'un acteur, d'une actrice, d'un comédien… */
    var METIER = { fr: /acteur|actrice|comedien|comedienne|doubl|chanteu|humoriste|realisat|mannequin|animat|cascadeu|danseu|personnalite|presentat/, en: /actor|actress|comedian|singer|voice|director|model|personality|stunt|dancer|presenter/ };
    function photosWikipedia(nomsCherches) {
        var res = {};
        function lot(langue, liste) {
            if (!liste.length) return Promise.resolve();
            var paquets = [];
            for (var i = 0; i < liste.length; i += 45) paquets.push(liste.slice(i, i + 45));
            return Promise.all(paquets.map(function (pq) {
                return wikiApi(langue, { action: 'query', titles: pq.join('|'), prop: 'pageimages|description', pithumbsize: 300, redirects: 1 }).then(function (r) {
                    var q = r && r.query;
                    if (!q || !q.pages) return;
                    var vers = {};
                    (q.normalized || []).concat(q.redirects || []).forEach(function (x) { vers[x.to] = (vers[x.from] || x.from); });
                    Object.keys(q.pages).forEach(function (k) {
                        var pg = q.pages[k];
                        if (!pg.thumbnail || !METIER[langue].test(norm(pg.description || ''))) return;
                        var origine = pg.title, n = 0;
                        while (vers[origine] && n++ < 3) origine = vers[origine];
                        if (norm(origine)) res[norm(origine)] = pg.thumbnail.source;
                    });
                });
            })).catch(function () { /* rien */ });
        }
        return lot('fr', nomsCherches).then(function () {
            return lot('en', nomsCherches.filter(function (n) { return !res[norm(n)]; }));
        }).then(function () { return res; });
    }

    /* Identifiant Wikidata d'une œuvre, tout de suite, grâce aux identifiants IMDb / TMDB de Jellyfin */
    function qidDepuisItem(item, type) {
        var p = item.ProviderIds || {};
        var imdb = p.Imdb || p.imdb, tm = p.Tmdb || p.tmdb;
        var parts = [];
        if (imdb && /^tt\d+$/.test(imdb)) parts.push('{ ?f wdt:P345 "' + imdb + '" }');
        if (tm && /^\d+$/.test(tm)) parts.push('{ ?f wdt:' + (type === 'tv' ? 'P4983' : 'P4947') + ' "' + tm + '" }');
        if (!parts.length) return Promise.resolve(null);
        return sparql('SELECT ?f WHERE { ' + parts.join(' UNION ') + ' } LIMIT 1').then(function (r) {
            var b = r && r.results && r.results.bindings && r.results.bindings[0];
            return b ? b.f.value.split('/').pop() : null;
        }).catch(function () { return null; });
    }

    /* Voix françaises déduites puis VÉRIFIÉES : l'article Wikipédia de l'acteur nomme ses voix françaises
       habituelles ; on garde celle dont l'article cite bien CE film ou CETTE série (lien vers son article). */
    function limiter(taches, n) {
        var i = 0, res = [];
        function suivant() {
            if (i >= taches.length) return Promise.resolve();
            var k = i++;
            return taches[k]().then(function (v) { res[k] = v; }, function () { res[k] = null; }).then(suivant);
        }
        var go = [];
        for (var j = 0; j < Math.min(n, taches.length); j++) go.push(suivant());
        return Promise.all(go).then(function () { return res; });
    }
    function voixHabituelles(titreActeur) {
        return wikiApi('fr', { action: 'parse', page: titreActeur, prop: 'sections', redirects: 1 }).then(function (r) {
            var secs = (r && r.parse && r.parse.sections) || [];
            var s = secs.filter(function (x) { return /voix (francophones|francaises|en francais)|doublage francophone|voix francaise/.test(norm(x.line)); })[0];
            if (!s) return [];
            return wikiApi('fr', { action: 'parse', page: titreActeur, prop: 'text', section: s.index, redirects: 1, disableeditsection: 1 }).then(function (r2) {
                var h = r2 && r2.parse && r2.parse.text && r2.parse.text['*'];
                if (!h) return [];
                var doc = new DOMParser().parseFromString(h, 'text/html');
                doc.querySelectorAll('sup, .reference, style').forEach(function (z) { z.remove(); });
                var quebec = false, noms = [];
                var w = doc.createTreeWalker(doc.body, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
                var n;
                while ((n = w.nextNode())) {
                    if (n.nodeType === 3) {
                        var t = norm(n.nodeValue);
                        if (/quebec|quebecois|canada/.test(t)) quebec = true;
                        else if (/\bfrance\b|version francaise|\bvf\b/.test(t)) quebec = false;
                    } else if (n.tagName === 'A' && !quebec) {
                        var ti = n.getAttribute('title');
                        if (ti && ti.indexOf(':') < 0 && !/doublage|version|france|quebec|film|serie/i.test(ti) && noms.indexOf(ti) < 0) noms.push(ti);
                    }
                }
                return noms.slice(0, 4);
            });
        }).catch(function () { return []; });
    }
    function voixDeduites(acteurs, titreOeuvre) {
        var cibles = acteurs.filter(function (a) { return a.tmdb && !a.vf; }).slice(0, 16);
        if (!titreOeuvre || !cibles.length) return Promise.resolve({});
        var q = 'SELECT ?t ?nom WHERE { VALUES ?t { ' + cibles.map(function (c) { return '"' + c.tmdb + '"'; }).join(' ') + ' } ?p wdt:P4985 ?t . ' +
            '?a schema:about ?p ; schema:isPartOf <https://fr.wikipedia.org/> ; schema:name ?nom . }';
        return sparql(q).then(function (r) {
            var titres = {};
            ((r && r.results && r.results.bindings) || []).forEach(function (b) { titres[b.t.value] = b.nom.value; });
            var ids = Object.keys(titres);
            return limiter(ids.map(function (id) { return function () { return voixHabituelles(titres[id]); }; }), 5).then(function (listes) {
                var candidats = unique([].concat.apply([], listes.filter(Boolean)));
                if (!candidats.length) return {};
                var paquets = [];
                for (var i = 0; i < candidats.length; i += 45) paquets.push(candidats.slice(i, i + 45));
                return Promise.all(paquets.map(function (pq) {
                    return wikiApi('fr', { action: 'query', titles: pq.join('|'), prop: 'links', pltitles: titreOeuvre, pllimit: 'max', redirects: 1 }).then(function (r2) {
                        var q2 = r2 && r2.query, ok = {};
                        if (!q2 || !q2.pages) return ok;
                        var vers = {};
                        (q2.normalized || []).concat(q2.redirects || []).forEach(function (x) { vers[x.to] = (vers[x.from] || x.from); });
                        Object.keys(q2.pages).forEach(function (k) {
                            var pg = q2.pages[k];
                            if (!pg.links || !pg.links.length) return;
                            var o = pg.title, n = 0;
                            while (vers[o] && n++ < 3) o = vers[o];
                            ok[o] = pg.title;
                        });
                        return ok;
                    }).catch(function () { return {}; });
                })).then(function (oks) {
                    var confirme = Object.assign.apply(null, [{}].concat(oks));
                    var res = {};
                    ids.forEach(function (id, i) {
                        var l = listes[i] || [];
                        for (var j = 0; j < l.length; j++) {
                            if (confirme[l[j]]) { res[id] = confirme[l[j]].replace(/\s*\([^)]*\)\s*$/, ''); break; }
                        }
                    });
                    return res;
                });
            });
        }).catch(function () { return {}; });
    }

    /* ---------- Formats ---------- */
    var noms = {};
    function nomPays(c) { try { noms.p = noms.p || new Intl.DisplayNames(['fr'], { type: 'region' }); return noms.p.of(c); } catch (e) { return c; } }
    function nomLangue(c) { try { noms.l = noms.l || new Intl.DisplayNames(['fr'], { type: 'language' }); var n = noms.l.of(c); return n.charAt(0).toUpperCase() + n.slice(1); } catch (e) { return c; } }
    function argent(n) { return n ? new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'USD', maximumFractionDigits: 0, notation: n >= 1e6 ? 'compact' : 'standard' }).format(n) : ''; }
    function dateFr(d) { if (!d) return ''; var x = new Date(d); return isNaN(x) ? '' : x.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }); }
    function roman(n) { return ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII'][n] || String(n); }
    function initiales(n) { return String(n || '?').split(/\s+/).map(function (m) { return m.charAt(0); }).slice(0, 2).join('').toUpperCase(); }

    var GRIFFE = '<svg class="wf-fi-griffe" viewBox="0 0 160 12" aria-hidden="true"><path d="M2 6C50 1 110 1 158 4" stroke="currentColor" stroke-width="1.8" fill="none" stroke-linecap="round"/><path d="M26 10C70 7 115 7 146 8" stroke="currentColor" stroke-width="1.1" fill="none" stroke-linecap="round" opacity=".55"/></svg>';

    /* ---------- Fiche d'un film ou d'une série ---------- */
    function pageFiche() {
        var p = document.querySelector('#itemDetailPage:not(.hide)');
        return p && p.offsetParent !== null ? p : null;
    }
    var itemsCache = {};
    function lireItem(id) {
        if (!itemsCache[id]) itemsCache[id] = json('Users/' + uid() + '/Items/' + id).catch(function (e) { delete itemsCache[id]; throw e; });
        return itemsCache[id];
    }
    function idTmdb(item) {
        var p = item.ProviderIds || {};
        var t = p.Tmdb || p.tmdb;
        var type = item.Type === 'Series' ? 'tv' : 'movie';
        if (t) return Promise.resolve(t);
        var imdb = p.Imdb || p.imdb, tvdb = p.Tvdb || p.tvdb;
        var src = imdb ? ['find/' + imdb, 'imdb_id'] : tvdb ? ['find/' + tvdb, 'tvdb_id'] : null;
        if (!src) return Promise.resolve(null);
        return tmdb(src[0], { external_source: src[1] }).then(function (r) {
            var x = r && (type === 'tv' ? r.tv_results : r.movie_results);
            return x && x[0] ? String(x[0].id) : null;
        }).catch(function () { return null; });
    }
    function donneesTmdb(type, id) {
        return tmdb(type + '/' + id, {
            language: 'fr-FR',
            append_to_response: (type === 'tv' ? 'aggregate_credits,content_ratings' : 'credits,release_dates') + ',images,external_ids,keywords',
            include_image_language: 'fr,en,null'
        });
    }

    var enCours = null;
    function fiche() {
        if (!api()) return;
        var m = /^#\/details\?(?:[^#]*&)?id=([0-9a-f]{32})/i.exec(location.hash || '');
        if (!m) return;
        var page = pageFiche();
        if (!page) return;
        var id = m[1];
        if (page.getAttribute('data-wf-fiche') === id && (!page.classList.contains('wf-fi') || page.querySelector('#wf-fiche[data-id="' + id + '"]'))) return;
        if (enCours === id) return;
        enCours = id;
        lireItem(id).then(function (item) {
            enCours = null;
            var p = pageFiche();
            if (!p || !new RegExp('id=' + id, 'i').test(location.hash)) return;
            // La page de Jellyfin sert à toutes les fiches : on retire ce qui venait de la précédente
            nettoyer(p);
            p.setAttribute('data-wf-fiche', id);
            if (item.Type === 'Person') { versActeur(item); return; }
            if (item.Type !== 'Movie' && item.Type !== 'Series') return;
            p.classList.add('wf-fi');
            ambiance(p, item);
            construire(p, item);
        }, function () { enCours = null; });
    }
    function nettoyer(p) {
        p.classList.remove('wf-fi', 'wf-fi-distrib', 'wf-fi-logo');
        p.removeAttribute('data-wf-genre');
        ['--wf-teinte', '--wf-teinte-claire', '--wf-teinte-sombre', '--wf-teinte-voile'].forEach(function (v) { p.style.removeProperty(v); });
        p.querySelectorAll('#wf-fiche, .wf-fi-logo-img').forEach(function (x) { x.remove(); });
        var z = p.querySelector('.detailLogo.wf-fi-logo-tmdb');
        if (z) { z.classList.remove('wf-fi-logo-tmdb'); z.classList.add('hide'); z.style.backgroundImage = ''; }
    }

    /* Logo : Jellyfin l'affiche déjà sur l'image de fond (ordinateur) ; s'il n'en a pas, celui de TMDB prend sa place */
    function logo(p, item, donnees) {
        if (item.ImageTags && item.ImageTags.Logo) return;
        var l = donnees && donnees.images && donnees.images.logos || [];
        if (!l.length) return;
        var choix = l.filter(function (x) { return x.iso_639_1 === 'fr'; })[0] || l.filter(function (x) { return x.iso_639_1 === 'en'; })[0] || l[0];
        var zone = p.querySelector('.detailLogo');
        if (!zone || !zone.classList.contains('hide')) return;
        zone.style.backgroundImage = 'url("' + IMG + 'w500' + choix.file_path + '")';
        zone.classList.remove('hide');
        zone.classList.add('wf-fi-logo-tmdb');
    }

    /* ---------- Construction de la fiche ----------
       Chaque section est une barre « à déplier », fermée au départ. Tout de suite : TMDB et les mémos déjà
       préparés par l'extension (une seule demande). Le reste (Wikipédia, AlloCiné, extras, traductions…) ne se
       rassemble que si on ouvre une section, ou si la fiche reste ouverte quelques secondes, une source lente à
       la fois, et s'arrête dès qu'on quitte la fiche. */
    var SECTIONS_FICHE = ['distrib', 'acteurs', 'equipe', 'anecdotes'];
    function construire(p, item) {
        var type = item.Type === 'Series' ? 'tv' : 'movie';
        var bloc = document.createElement('div');
        bloc.id = 'wf-fiche';
        bloc.setAttribute('data-id', item.Id);
        bloc.innerHTML = '<div class="wf-fi-corps"><div class="wf-fi-squelette" role="status" aria-label="Chargement de la fiche">' +
            new Array(4).join('<span class="wf-sq wf-sq-barre"></span>') + '</div></div>';
        var hote = p.querySelector('.detailPageSecondaryContainer');
        if (!hote) return;
        var saisons = hote.querySelector('#childrenCollapsible');
        if (item.Type === 'Series' && saisons && saisons.nextSibling) hote.insertBefore(bloc, saisons.nextSibling);
        else hote.insertBefore(bloc, hote.firstChild);
        var x = { p: p, item: item, type: type, bloc: bloc, d: null, cast: null, m: {}, t: {}, rendu: {}, ouverts: {}, ex: undefined };
        x.vivant = function () { return bloc.isConnected; };

        var CLES = ['f6', 'ac1', 'ex1', 'ro1', 'ph1', 'vf4', 'vf5'];
        var memosP = Promise.all(CLES.map(function (c) { return depot(c + ':' + item.Id); })).then(function (l) {
            CLES.forEach(function (c, i) { x.m[c] = l[i]; });
        });
        var tmdbP = idTmdb(item).then(function (t) {
            x.tmdbId = t;
            if (!t) return null;
            return donneesTmdb(type, t).catch(function () { return null; });
        });
        Promise.all([tmdbP, memosP]).then(function (r) {
            if (!x.vivant()) return;
            x.d = r[0];
            if (x.d) logo(p, item, x.d);
            x.cast = distribution(item, x.d, type);
            appliquerMemos(x);
            remplir(x);
            // Mémos complets : le contenu des sections est connu sans rien demander
            if (x.m.f6 && x.m.ac1) contenus(x);
            if (x.m.ex1) x.ex = x.m.ex1;
            // La fiche reste ouverte : on complète en arrière-plan
            setTimeout(function () { if (x.vivant()) preparer(x); }, 4000);
        });
    }

    /* Une tâche n'est lancée qu'une fois par fiche (et relancée si elle a échoué) */
    function tache(x, nom, fn) {
        if (!x.t[nom]) x.t[nom] = Promise.resolve().then(fn).catch(function () { delete x.t[nom]; return null; });
        return x.t[nom];
    }
    function qidDe(x) {
        return tache(x, 'qid', function () {
            return qidDepuisItem(x.item, x.type).then(function (q) { return q || (x.d && x.d.external_ids && x.d.external_ids.wikidata_id) || null; });
        });
    }
    function wdDe(x) {
        return tache(x, 'wd', function () { return x.m.f6 ? x.m.f6.wd : qidDe(x).then(infosWikidata); }).then(function (wd) { if (wd) x.wdVal = wd; return wd; });
    }
    function wikiFrDe(x) {
        return tache(x, 'wikiFr', function () {
            if (x.m.f6) return { anecdotes: x.m.f6.anecWiki || [], voix: x.m.f6.voix || {} };
            return wdDe(x).then(function (wd) { return wd && wd.fr ? lireWiki('fr', wd.fr) : { anecdotes: [], voix: {}, casting: [] }; });
        });
    }
    function wikiEnDe(x) {
        return tache(x, 'wikiEn', function () {
            return wdDe(x).then(function (wd) { return wd && wd.en ? lireWiki('en', wd.en) : { anecdotes: [], voix: {}, casting: [] }; });
        });
    }
    function alloDe(x) {
        return tache(x, 'allo', function () {
            return x.m.f6 ? x.m.f6.anecAllo || [] : wdDe(x).then(function (wd) { return anecdotesAllocine(wd && wd.allocine, x.type === 'tv'); });
        });
    }
    function castWdDe(x) { return tache(x, 'castWd', function () { return x.m.f6 ? x.m.f6.casting || [] : qidDe(x).then(castWikidata); }); }
    function anecdotesDe(x) {
        return tache(x, 'anec', function () {
            if (x.m.f6) return x.m.f6.anecdotes || [];
            return Promise.all([alloDe(x), wikiFrDe(x), wdDe(x)]).then(function (r) {
                var liste = (r[0] || []).concat(r[1].anecdotes || []);
                var wd = r[2];
                if (liste.length >= 6 || !wd || !wd.en) return liste;
                // Peu d'anecdotes en français : celles de Wikipédia en anglais, traduites
                return wikiEnDe(x).then(function (en) {
                    var choix = en.anecdotes.slice(0, Math.max(0, 16 - liste.length));
                    return traduire(choix.map(function (a) { return a.texte; }).concat(choix.map(function (a) { return a.section; }))).then(function (tr) {
                        choix.forEach(function (a, i) {
                            if (!tr[i]) return;   // pas de traduction : on ne montre pas l'anglais
                            liste.push({ texte: tr[i], section: tr[choix.length + i] || 'Production', spoil: a.spoil || estSpoil(tr[i], ''), source: a.source, verifie: true });
                        });
                        return liste;
                    });
                });
            }).then(function (l) {
                var vus = [];
                var res = l.filter(function (a) { if (doublon(a.texte, vus)) return false; vus.push(empreinte(a.texte)); return true; }).slice(0, 40);
                // Fiche rassemblée : gardée pour tous les appareils
                Promise.all([wdDe(x), wikiFrDe(x), alloDe(x), castWdDe(x)]).then(function (q) {
                    garder('f6:' + x.item.Id, { wd: q[0], anecWiki: q[1].anecdotes, voix: q[1].voix, anecAllo: q[2], casting: q[3], anecdotes: res });
                });
                return res;
            });
        });
    }
    function acteursDe(x) {
        return tache(x, 'ac', function () {
            if (x.m.ac1) return x.m.ac1;
            return Promise.all([wdDe(x), wikiFrDe(x), alloDe(x), anecdotesDe(x)]).then(function (r) {
                var wd = r[0];
                var frP = r[1].casting ? Promise.resolve(r[1]) : wd && wd.fr ? lireWiki('fr', wd.fr) : Promise.resolve({ casting: [] });
                return Promise.all([frP, wikiEnDe(x)]).then(function (w) {
                    return acteursDuFilm(x.cast, (r[2] || []).concat(r[3] || [], w[0].casting || []), w[1].casting || []);
                });
            }).then(function (res) { garder('ac1:' + x.item.Id, res); return res; });
        });
    }
    /* Sources supplémentaires lues par l'extension (IMDb, articles, Cinecdote, AlloDoublage, Planète Jeunesse) :
       déjà préparées par la tâche « Préparer les fiches », sinon demandées par petites attentes de 4 s
       (l'extension continue de chercher seule) plutôt qu'une connexion bloquée une minute et demie */
    function extrasDe(x) {
        return tache(x, 'ex', function () {
            if (x.m.ex1) return x.m.ex1;
            var id = x.item.Id, essais = 0;
            function essayer() {
                if (!x.vivant()) return null;
                return json('WolfFlix/Extras/' + id, { attente: 4 }, { voie: 'lent', delai: 12000 }).then(function (d) {
                    if (d && (d.anec || d.acteurs || d.vf)) { ecrireDepotLocal('ex1:' + id, d); return d; }
                    return null;
                }, function (e) {
                    if (e && (e.statut === 202 || e.abandon) && ++essais < 6 && x.vivant()) return attendre(20000).then(essayer);
                    return null;
                });
            }
            return essayer();
        }).then(function (ex) {
            if (x.ex !== ex) { x.ex = ex || null; if (x.vivant()) contenus(x); }
            return ex;
        });
    }
    function fusionActeurs(a, b) {
        var r = {};
        [a || {}, b || {}].forEach(function (o) {
            Object.keys(o).forEach(function (k) {
                var l = r[k] || (r[k] = []);
                (o[k] || []).forEach(function (t) {
                    if (l.length < 8 && !l.some(function (y) { return cleTexte(y.texte) === cleTexte(t.texte); })) l.push(t);
                });
            });
        });
        return r;
    }

    /* ---------- Une information n'apparaît qu'UNE fois ----------
       Deux textes sont « les mêmes » s'ils partagent l'essentiel de leurs mots importants (même anecdote reprise
       par AlloCiné, Cinecdote, IMDb traduit, Wikipédia…). Un texte qui parle d'un acteur va sous cet acteur
       (le premier nommé dans la distribution) et n'est pas répété dans « Le saviez-vous ? ». */
    var MOTS_VIDES = { dans: 1, avec: 1, pour: 1, mais: 1, plus: 1, tout: 1, tous: 1, toute: 1, toutes: 1, cette: 1, celui: 1, celle: 1, leur: 1, leurs: 1,
        elle: 1, elles: 1, sont: 1, etait: 1, etaient: 1, avait: 1, avaient: 1, film: 1, films: 1, serie: 1, that: 1, with: 1, this: 1, from: 1, have: 1,
        were: 1, which: 1, their: 1, about: 1, after: 1, before: 1, when: 1, also: 1, been: 1, into: 1, while: 1, apres: 1, avant: 1, comme: 1,
        aussi: 1, lors: 1, deux: 1, entre: 1, dont: 1, ainsi: 1, encore: 1, sous: 1, sans: 1, chez: 1, vers: 1, tres: 1, fait: 1, faire: 1, quand: 1,
        meme: 1, autre: 1, autres: 1, avoir: 1, etre: 1, selon: 1, depuis: 1, pendant: 1, notamment: 1 };
    function empreinte(t) {
        var m = {};
        norm(t).split(' ').forEach(function (w) {
            w = w.replace(/[sx]$/, '');
            if (w.length >= 4 && !MOTS_VIDES[w]) m[w.slice(0, 6)] = 1;
        });
        return Object.keys(m);
    }
    function semblables(a, b) {
        if (!a.length || !b.length) return false;
        var s = {};
        a.forEach(function (w) { s[w] = 1; });
        var c = b.filter(function (w) { return s[w]; }).length;
        return (c >= 4 && c / Math.min(a.length, b.length) >= 0.6) || c / (a.length + b.length - c) >= 0.5;
    }
    function doublon(texte, empreintes) {
        var e = empreinte(texte);
        return empreintes.some(function (x) { return semblables(e, x); });
    }
    function repartir(x, anec, parActeur, ex) {
        var noms = nomsCherches(x.cast);
        var tous = fusionActeurs(parActeur, ex && ex.acteurs);
        var montres = [], res = {};
        noms.forEach(function (n) {
            (tous[n.cle] || []).forEach(function (t) {
                // Le texte doit vraiment nommer CET acteur (pas « Oliver Stone » pour Emma Stone) ; les répliques
                // cultes d'IMDb sont rangées par personnage, elles
                if (t.section !== 'Réplique culte' && !cites(t.texte, [n]).length) return;
                if ((res[n.cle] || []).length >= 6 || doublon(t.texte, montres)) return;
                montres.push(empreinte(t.texte));
                (res[n.cle] = res[n.cle] || []).push(t);
            });
        });
        var liste = [];
        (anec || []).concat((ex && ex.anec) || []).forEach(function (a) {
            if (!a || !a.texte || doublon(a.texte, montres)) return;
            montres.push(empreinte(a.texte));
            liste.push(a);
        });
        return { anec: liste.slice(0, 60), acteurs: res };
    }
    /* Contenu des sections « Les acteurs » et « Le saviez-vous ? » (recalculé quand les extras arrivent) */
    function contenus(x) {
        return Promise.all([anecdotesDe(x), acteursDe(x)]).then(function (r) {
            if (!x.vivant()) return;
            x.contenu = repartir(x, r[0] || [], r[1] || {}, x.ex);
            var nAc = Object.keys(x.contenu.acteurs).length, nAn = x.contenu.anec.length;
            var fini = x.ex !== undefined;
            etatSection(x, 'acteurs', nAc ? nAc + ' acteur' + (nAc > 1 ? 's' : '') : '', !nAc && fini);
            etatSection(x, 'anecdotes', nAn ? nAn + ' anecdote' + (nAn > 1 ? 's' : '') : '', !nAn && fini);
            if (x.rendu.acteurs) acteursDansLeFilm(x.bloc, x.cast, x.contenu.acteurs);
            if (x.rendu.anecdotes) anecdotes(x, nAn ? x.contenu.anec : []);
        });
    }

    /* Ce qui est déjà préparé par l'extension s'applique tout de suite à la distribution (sans rien demander) */
    function appliquerMemos(x) {
        var cast = x.cast, m = x.m;
        if (m.ro1) cast.acteurs.forEach(function (c) { var t = m.ro1[roleFr(c.role)]; if (t && !c.roleFr) c.roleFr = t; });
        if (m.ph1) poserPhotos(x.bloc, cast, m.ph1.t || {}, m.ph1.n || {});
        if (m.f6) completerDistribution(x.bloc, cast, m.f6.casting || [], m.f6.voix || {});
        if (m.f6) voixFrancaises(x.bloc, cast, m.f6.voix || {});
        if (m.vf4) {
            var v4 = {};
            cast.acteurs.forEach(function (c) { if (c.tmdb && m.vf4[c.tmdb] && !c.vf) v4[norm(c.nom)] = { vf: m.vf4[c.tmdb], role: '' }; });
            voixFrancaises(x.bloc, cast, v4);
        }
        if (m.vf5) {
            var v5 = {};
            Object.keys(m.vf5).forEach(function (k) { v5[k] = { vf: m.vf5[k], role: '' }; });
            voixFrancaises(x.bloc, cast, v5);
        }
        if (m.ex1 && m.ex1.vf) {
            var v6 = {};
            Object.keys(m.ex1.vf).forEach(function (k) { v6[k] = { vf: m.ex1.vf[k], role: '' }; });
            voixFrancaises(x.bloc, cast, v6);
        }
    }

    /* Distribution ouverte : rôles en français, acteurs manquants, photos et voix françaises */
    function enrichirDistribution(x) {
        return tache(x, 'distrib', function () {
            var bloc = x.bloc, cast = x.cast, item = x.item, d = x.d;
            rolesEnFrancais(bloc, cast, item.Id);
            var suite = Promise.all([wikiFrDe(x), castWdDe(x)]).then(function (r) {
                if (!x.vivant()) return;
                completerDistribution(bloc, cast, r[1] || [], r[0].voix || {});
                voixFrancaises(bloc, cast, r[0].voix || {});
                compterDistribution(x);
                return x.type === 'tv' ? castTvmaze(bloc, cast, item, d) : null;
            }).then(function () {
                if (!x.vivant()) return;
                compterDistribution(x);
                photosManquantes(bloc, cast, item.Id);
            });
            var vf = wdDe(x).then(function (wd) {
                if (!x.vivant()) return;
                return Promise.all([voixVerifiees(bloc, cast, wd && wd.fr, item.Id), voixWikiDoublage(bloc, cast, item, d)]);
            });
            var ex = extrasDe(x).then(function (e) {
                if (!e || !e.vf || !x.vivant()) return;
                var voix = {};
                Object.keys(e.vf).forEach(function (k) { voix[k] = { vf: e.vf[k], role: '' }; });
                voixFrancaises(bloc, cast, voix);
            });
            return Promise.all([suite, vf, ex]);
        });
    }
    function compterDistribution(x) {
        var n = x.cast.acteurs.length;
        etatSection(x, 'distrib', n + ' acteur' + (n > 1 ? 's' : ''), !n);
        var tout = x.bloc.querySelector('.wf-fi-tout');
        if (tout) tout.textContent = 'Toute la distribution (' + n + ')';
    }

    /* Arrière-plan : la fiche reste ouverte, on prépare les sections (une source lente à la fois) */
    function preparer(x) {
        contenus(x).then(function () {
            if (!x.vivant()) return null;
            return extrasDe(x);
        }).then(function () {
            if (!x.vivant()) return null;
            return infosTechniques(x);
        }).catch(function () { /* rien */ });
    }

    /* ---------- Les acteurs dans ce film ----------
       Les anecdotes (AlloCiné, Wikipédia français et anglais) qui NOMMENT un acteur de la distribution vont sur
       sa carte : choix pour le rôle, préparation, tournage, relations entre acteurs… Un texte qui cite 4 acteurs
       ou plus (simple liste de la distribution) n'est pas gardé. */
    function nomsCherches(cast) {
        var acteurs = cast.acteurs.slice(0, 40);
        var derniers = {};
        acteurs.forEach(function (a) { var t = norm(a.nom).split(' '); var d = t[t.length - 1]; derniers[d] = (derniers[d] || 0) + 1; });
        return acteurs.map(function (a) {
            var n = norm(a.nom), t = n.split(' '), d = t[t.length - 1];
            // Le nom de famille seul (« Pitt », « Depardieu ») s'il est assez long et propre à un seul acteur
            var famille = t.length > 1 && d.length >= 5 && derniers[d] === 1 ? d : null;
            return { cle: n, a: a, formes: famille ? [n, famille] : [n], famille: famille, prenom: t.length > 1 ? t[0] : null };
        }).filter(function (x) { return x.cle.length >= 4; });
    }
    /* Acteurs vraiment nommés dans un texte. Le nom de famille seul ne compte pas s'il suit un autre prénom
       (« Oliver Stone » n'est pas Emma Stone) */
    function cites(texte, noms) {
        var t = ' ' + norm(texte) + ' ';
        var mots = null;
        return noms.filter(function (x) {
            if (t.indexOf(' ' + x.cle + ' ') !== -1) return true;
            if (!x.famille || t.indexOf(' ' + x.famille + ' ') === -1) return false;
            mots = mots || (String(texte).match(/[\p{L}\p{M}'’-]+/gu) || []);
            for (var i = 0; i < mots.length; i++) {
                if (norm(mots[i]) !== x.famille) continue;
                var avant = mots[i - 1] || '';
                var nAvant = norm(avant);
                // précédé d'un mot en minuscule (« avec Stone »), du prénom, ou rien : c'est bien l'acteur
                if (!avant || nAvant === x.prenom || !/^\p{Lu}/u.test(avant) || /^(m|mr|mme|mlle|monsieur|madame|sir|dame|selon|pour|avec|quand|lorsque|si|et|mais|puis|alors|ensuite|then|and|but|when)$/.test(nAvant)) return true;
            }
            return false;
        });
    }
    function acteursDuFilm(cast, francais, anglais) {
        var noms = nomsCherches(cast);
        var res = {};
        function ajouter(t, qui) {
            if (!qui.length || qui.length >= 4) return;
            qui.forEach(function (q) {
                var l = res[q.cle] = res[q.cle] || [];
                if (l.length < 5 && !l.some(function (y) { return cleTexte(y.texte) === cleTexte(t.texte); })) l.push({ texte: t.texte, section: t.section, source: t.source, spoil: !!t.spoil });
            });
        }
        francais.forEach(function (t) { ajouter(t, cites(t.texte, noms)); });
        // Anglais : seulement les paragraphes qui nomment un acteur, traduits
        var choix = anglais.filter(function (t) { var q = cites(t.texte, noms); return q.length && q.length < 4; }).slice(0, 24);
        if (!choix.length) return Promise.resolve(res);
        return traduire(choix.map(function (t) { return t.texte; })).then(function (tr) {
            choix.forEach(function (t, i) {
                if (!tr[i]) return;
                ajouter({ texte: tr[i], section: 'Casting', source: t.source, spoil: t.spoil || estSpoil(tr[i], '') }, cites(t.texte, noms));
            });
            return res;
        });
    }
    function acteursDansLeFilm(bloc, cast, res) {
        var sec = bloc.querySelector('#wf-fi-acteurs');
        if (!sec || !res) return;
        var noms = nomsCherches(cast).filter(function (x) { return res[x.cle] && res[x.cle].length; });
        var liste = sec.querySelector('.wf-fi-ad-liste');
        if (!noms.length) { liste.innerHTML = '<p class="wf-fi-vide">Rien de vérifié sur les acteurs de ce titre pour l’instant.</p>'; return; }
        liste.innerHTML = noms.map(function (x) {
            var a = x.a;
            // Le nom de l'acteur ressort en gras dans le texte
            var re = new RegExp('(' + [a.nom].concat(x.famille ? [a.nom.split(' ').pop()] : []).map(function (f) { return esc(f).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }).join('|') + ')', 'g');
            return '<div class="wf-fi-ad">' +
                '<a class="wf-fi-ad-qui" href="' + lienPersonne(a) + '"><span class="wf-fi-mini">' + (a.photo ? '<img src="' + esc(a.photo) + '" alt="" loading="lazy" decoding="async">' : '<b>' + esc(initiales(a.nom)) + '</b>') + '</span>' +
                '<span><b>' + esc(a.nom) + '</b>' + (a.roleFr || a.role ? '<small>' + esc(a.roleFr || roleFr(a.role)) + '</small>' : '') + '</span></a>' +
                '<div class="wf-fi-ad-textes">' + res[x.cle].map(function (t) {
                    var citation = t.section === 'Réplique culte';
                    return '<article class="wf-fi-carte' + (t.spoil ? ' wf-fi-spoil' : '') + (citation ? ' wf-fi-replique' : '') + '">' +
                        (citation ? '<span class="wf-fi-lab">Réplique culte</span>' : '') + '<p>' + esc(t.texte).replace(re, '<b>$1</b>') + '</p>' +
                        '<button type="button" class="wf-fi-suite" hidden>Lire la suite</button>' +
                        '<small><span class="wf-fi-ok" title="Information sourcée">✓</span> ' + esc(t.source) + '</small>' +
                        (t.spoil ? '<button type="button" class="wf-fi-voile"><b>Attention, risque de spoil</b><span>Touche pour lire</span></button>' : '') + '</article>';
                }).join('') + '</div></div>';
        }).join('');
        suites(sec);
    }

    /* Rôles TMDB en anglais (« Train Attendant », « Survivor »…) : traduits en français */
    var ANGLAIS = /\b(the|of|and|with|man|woman|girl|boy|guy|lady|soldier|survivor|infected|attendant|captain|team|suit|father|mother|son|daughter|wife|husband|friend|doctor|nurse|police|officer|guard|driver|student|teacher|manager|worker|zombie|passenger|old|young|chief|general|colonel|reporter|customer|staff|member|leader|boss|agent|security|resident|local|guest|maid|criminal|rebel|force|unit|operations|head|director|cop|detective|uncredited|voice|himself|herself|embarrassing|youth|earphones|baseball|mountaineering|homeless|pregnant|conductor|controller|operator|army|military|special|hospital|company|player|fan|kid|child|children|crowd|bystander|villager|waiter|waitress|bartender|singer|dancer|thug|henchman|prisoner|scientist|pilot|king|queen|prince|princess|lord|sir|mr|mrs|miss)\b/i;
    function rolesEnFrancais(bloc, cast, id) {
        var aTraduire = unique(cast.acteurs.map(function (c) { return c.roleFr ? '' : roleFr(c.role); }).filter(function (r) { return r && ANGLAIS.test(r); })).slice(0, 60);
        if (!aTraduire.length) return;
        // Préparés à l'avance par l'extension (tâche « Préparer les fiches »), sinon traduits maintenant
        depot('ro1:' + id).then(function (deja) {
            var reste = deja ? aTraduire.filter(function (r) { return !deja[r]; }) : aTraduire;
            if (!reste.length) return deja;
            return traduire(reste).then(function (tr) {
                var m = Object.assign({}, deja || {});
                reste.forEach(function (r, i) { if (tr[i]) m[r] = tr[i]; });
                garder('ro1:' + id, m);
                return m;
            });
        }).then(function (m) {
            m = m || {};
            cast.acteurs.forEach(function (c) { var t = m[roleFr(c.role)]; if (t && !c.roleFr) c.roleFr = t; });
            if (!bloc.isConnected) return;
            bloc.querySelectorAll('.wf-fi-acteur[data-nom]').forEach(function (el) {
                var c = cast.parNom[el.getAttribute('data-nom')], r = el.querySelector('.wf-fi-role');
                if (c && c.roleFr && r) r.textContent = c.roleFr;
            });
        });
    }

    /* Photos manquantes : Wikidata (par identifiant TMDB), puis image de l'article Wikipédia du même nom */
    function poserPhotos(bloc, cast, parTmdb, parNom) {
        cast.acteurs.forEach(function (c) {
            if (c.photo) return;
            c.photo = (c.tmdb && parTmdb[c.tmdb]) || (norm(c.nom) && parNom[norm(c.nom)]) || null;
        });
        bloc.querySelectorAll('.wf-fi-acteur[data-nom]').forEach(function (el) {
            var c = cast.parNom[el.getAttribute('data-nom')];
            var port = el.querySelector('.wf-fi-portrait');
            if (c && c.photo && port && !port.querySelector('img')) port.innerHTML = '<img src="' + esc(c.photo) + '" alt="" loading="lazy" decoding="async">';
        });
    }
    function photosManquantes(bloc, cast, id) {
        // Préparées à l'avance par l'extension (tâche « Préparer les fiches ») : tout de suite
        depot('ph1:' + id).then(function (deja) {
            if (deja) { poserPhotos(bloc, cast, deja.t || {}, deja.n || {}); return; }
            var ids = cast.acteurs.filter(function (c) { return !c.photo && c.tmdb; }).slice(0, 80).map(function (c) { return c.tmdb; });
            photosWikidata(ids).then(function (ph) {
                poserPhotos(bloc, cast, ph, {});
                var noms = cast.acteurs.filter(function (c) { return !c.photo; }).slice(0, 90).map(function (c) { return c.nom; });
                return photosWikipedia(noms).then(function (pn) {
                    garder('ph1:' + id, { t: ph, n: pn });
                    if (bloc.isConnected) poserPhotos(bloc, cast, {}, pn);
                });
            });
        });
    }
    /* Voix françaises vérifiées par l'article Wikipédia du comédien de doublage */
    function voixVerifiees(bloc, cast, titreOeuvre, id) {
        var cle = 'vf4:' + id;
        return depot(cle).then(function (deja) {
            return deja || voixDeduites(cast.acteurs, titreOeuvre).then(function (m) { garder(cle, m); return m; });
        }).then(function (m) {
            if (!bloc.isConnected || !m) return;
            var voix = {};
            cast.acteurs.forEach(function (c) { if (c.tmdb && m[c.tmdb] && !c.vf) voix[norm(c.nom)] = { vf: m[c.tmdb], role: '' }; });
            if (Object.keys(voix).length) voixFrancaises(bloc, cast, voix);
        });
    }
    /* Wiki Doublage francophone (extension WolfFlix), en UNE demande pour tous les acteurs principaux */
    function voixWikiDoublage(bloc, cast, item, d) {
        var cle = 'vf5:' + item.Id;
        var titres = unique([item.Name, d && (d.original_title || d.original_name), d && (d.title || d.name)].filter(Boolean));
        var annee = item.ProductionYear || (d && parseInt((d.release_date || d.first_air_date || '').slice(0, 4), 10)) || null;
        return depot(cle).then(function (deja) {
            if (deja) return deja;
            var noms = cast.acteurs.slice(0, 16).map(function (c) { return c.nom; }).filter(function (n) { return /[a-z]/i.test(n); });
            if (!noms.length || !titres.length) return {};
            return poster('WolfFlix/VoixLot', { acteurs: noms, titres: titres.slice(0, 4), annee: annee }, 30000).then(function (r) {
                var m = {};
                Object.keys((r && r.voix) || {}).forEach(function (k) { m[norm(k)] = r.voix[k]; });
                garder(cle, m);
                return m;
            }, function () { return {}; });
        }).then(function (m) {
            if (!bloc.isConnected || !m) return;
            var voix = {};
            Object.keys(m).forEach(function (k) { voix[k] = { vf: m[k], role: '' }; });
            if (Object.keys(voix).length) voixFrancaises(bloc, cast, voix);
        });
    }

    /* Séries : distribution et photos de TVmaze (gratuit, sans clé) */
    function castTvmaze(bloc, cast, item, d) {
        var imdb = (item.ProviderIds && (item.ProviderIds.Imdb || item.ProviderIds.imdb)) || (d && d.external_ids && d.external_ids.imdb_id);
        if (!imdb) return Promise.resolve();
        return web('https://api.tvmaze.com/lookup/shows?imdb=' + encodeURIComponent(imdb)).then(function (sh) {
            return sh && sh.id ? web('https://api.tvmaze.com/shows/' + sh.id + '/cast') : [];
        }).then(function (l) {
            if (!bloc.isConnected) return;
            var casting = (l || []).map(function (c) {
                return { nom: c.person && c.person.name, photo: c.person && c.person.image && (c.person.image.medium || c.person.image.original), role: c.character && c.character.name };
            }).filter(function (c) { return c.nom; });
            completerDistribution(bloc, cast, casting, {});
            var parNom = {};
            casting.forEach(function (c) { var x = trouverActeur(cast, c); if (x && !x.photo && c.photo) parNom[norm(x.nom)] = c.photo; });
            poserPhotos(bloc, cast, {}, parNom);
        }).catch(function () { /* TVmaze ne connaît pas la série */ });
    }

    /* Distribution de Wikidata (P161, avec identifiant TMDB et photo) */
    function castWikidata(qid) {
        if (!qid) return Promise.resolve([]);
        var q = 'SELECT ?p ?pLabel ?tmdb ?img WHERE { wd:' + qid + ' wdt:P161 ?p . OPTIONAL { ?p wdt:P4985 ?tmdb } OPTIONAL { ?p wdt:P18 ?img } ' +
            'SERVICE wikibase:label { bd:serviceParam wikibase:language "fr,en". } }';
        return sparql(q).then(function (r) {
            var vus = {};
            return ((r && r.results && r.results.bindings) || []).map(function (b) {
                return { nom: b.pLabel && b.pLabel.value, tmdb: b.tmdb && b.tmdb.value, photo: b.img ? 'https://commons.wikimedia.org/wiki/Special:FilePath/' + b.img.value.split('/').pop() + '?width=300' : null };
            }).filter(function (x) { if (!x.nom || /^Q\d+$/.test(x.nom) || vus[norm(x.nom)]) return false; vus[norm(x.nom)] = 1; return true; });
        }).catch(function () { return []; });
    }

    /* ---------- Même personne sous deux noms ? ----------
       « Don Lee » (TMDB) et « Ma Dong-seok » (Wikidata) : même identifiant TMDB.
       « Jung Yu-mi » / « Jung Yoo-mi » : même nom à la transcription près (distance d'écriture).
       « Sang-hwa » / « Sang-hwa, le mari de… » : même rôle. */
    function compact(s) { return norm(s).replace(/\s+/g, ''); }
    function distance(a, b) {
        if (Math.abs(a.length - b.length) > 3) return 99;
        var v = [];
        for (var j = 0; j <= b.length; j++) v[j] = j;
        for (var i = 1; i <= a.length; i++) {
            var prec = v[0];
            v[0] = i;
            for (var k = 1; k <= b.length; k++) {
                var t = v[k];
                v[k] = Math.min(v[k] + 1, v[k - 1] + 1, prec + (a.charAt(i - 1) === b.charAt(k - 1) ? 0 : 1));
                prec = t;
            }
        }
        return v[b.length];
    }
    function memeNom(a, b) {
        var x = compact(a), y = compact(b);
        if (!x || !y) return false;
        if (x === y) return true;
        // Prénom et nom inversés (« Lee Byung-hun » / « Byung-hun Lee »)
        var tx = norm(a).split(' ').sort().join(''), ty = norm(b).split(' ').sort().join('');
        if (tx === ty) return true;
        return x.charAt(0) === y.charAt(0) && x.length >= 6 && distance(x, y) <= Math.ceil(Math.min(x.length, y.length) * 0.25);
    }
    function cleRole(r) { return compact(String(r || '').split(/,| \(|\s[:—–-]\s|\//)[0]); }
    function trouverActeur(cast, c) {
        if (c.tmdb) {
            var t = cast.acteurs.filter(function (x) { return x.tmdb === String(c.tmdb); })[0];
            if (t) return t;
        }
        var exact = cast.parNom[norm(c.nom)];
        if (exact) return exact;
        var proche = cast.acteurs.filter(function (x) { return memeNom(x.nom, c.nom); });
        if (proche.length === 1) return proche[0];
        var r = cleRole(c.role);
        if (r.length >= 4) {
            var meme = cast.acteurs.filter(function (x) { return cleRole(x.role) === r || cleRole(x.roleFr) === r; });
            if (meme.length === 1) return meme[0];
        }
        return null;
    }

    /* Acteurs absents de TMDB : ajoutés depuis Wikidata, Wikipédia et TVmaze — sans doublon */
    function completerDistribution(bloc, cast, casting, voix) {
        var sec = bloc.querySelector('#wf-fi-distribution');
        if (!sec) return;
        var nouveaux = [];
        var tmdbConnu = cast.acteurs.filter(function (x) { return x.tmdb; }).length;
        function ajouter(c, sur) {
            var deja = trouverActeur(cast, c);
            if (deja) {
                if (!deja.photo && c.photo) deja.photo = c.photo;
                if (!deja.tmdb && c.tmdb) deja.tmdb = c.tmdb;
                if (!deja.roleFr && c.roleFr) deja.roleFr = c.roleFr;
                cast.parNom[norm(c.nom)] = deja;   // l'autre nom mène à la même personne
                return;
            }
            // Une personne sans identifiant TMDB n'est ajoutée que si TMDB connaît peu la distribution :
            // sinon c'est presque toujours la même personne écrite autrement
            if (!sur && tmdbConnu >= 10) return;
            var x = { nom: c.nom, tmdb: c.tmdb, photo: c.photo, role: c.role || '', roleFr: c.roleFr };
            cast.parNom[norm(c.nom)] = x; cast.acteurs.push(x); nouveaux.push(x);
        }
        casting.forEach(function (c) { ajouter(c, !!c.tmdb); });
        (voix._ordre || []).forEach(function (k) {
            var v = voix[k];
            ajouter({ nom: v.nom, role: v.role, roleFr: v.role }, false);
        });
        if (!nouveaux.length) return;
        var compte = sec.querySelector('.wf-fi-compte');
        if (compte) compte.textContent = cast.acteurs.length + ' acteurs';
        var grille = sec.querySelector('.wf-fi-grille');
        if (!grille) return;   // section pas encore ouverte : tout le monde y sera dessiné d'un coup
        var tout = sec.querySelector('.wf-fi-tout');
        if (tout) tout.textContent = 'Toute la distribution (' + cast.acteurs.length + ')';
        else grille.insertAdjacentHTML('beforeend', nouveaux.map(function (x) { return portrait(x); }).join(''));
    }

    /* Voix françaises : rôle en français et bouton « Voix françaises » */
    function voixFrancaises(bloc, cast, voix) {
        var sec = bloc.querySelector('#wf-fi-distribution');
        if (!sec) return;
        Object.keys(voix).forEach(function (k) {
            if (k === '_ordre') return;
            var v = voix[k];
            var c = trouverActeur(cast, { nom: v.nom || k, role: v.role });
            if (!c) return;
            if (v.role && v.role.length < 80 && !c.roleFr) c.roleFr = v.role;
            if (v.vf && !c.vf) c.vf = v.vf;
        });
        var n = cast.acteurs.filter(function (c) { return c.vf; }).length;
        sec.querySelectorAll('.wf-fi-acteur[data-nom]').forEach(function (el) {
            var c = cast.parNom[el.getAttribute('data-nom')];
            if (!c) return;
            var r = el.querySelector('.wf-fi-role');
            if (c.roleFr && r) r.textContent = c.roleFr;
            if (c.vf && !el.querySelector('.wf-fi-vf')) el.insertAdjacentHTML('beforeend', blocVoix(c.vf));
        });
        if (!n) return;
        var tete = sec.querySelector('.wf-fi-outils');
        var deja = tete && tete.querySelector('.wf-fi-btn-vf');
        if (deja) deja.textContent = 'Voix françaises (' + n + ')';
        if (tete && !deja) {
            tete.insertAdjacentHTML('beforeend', '<button type="button" class="wf-fi-onglet wf-fi-btn-vf" aria-pressed="false">Voix françaises (' + n + ')</button>');
            tete.querySelector('.wf-fi-btn-vf').addEventListener('click', function (e) {
                var on = sec.classList.toggle('wf-fi-avec-vf');
                e.currentTarget.setAttribute('aria-pressed', String(on));
                e.currentTarget.classList.toggle('wf-actif', on);
                // Les acteurs doublés passent devant quand on affiche les voix
                if (on) {
                    var g = sec.querySelector('.wf-fi-grille');
                    Array.prototype.slice.call(g.querySelectorAll('.wf-fi-acteur')).filter(function (x) { return !x.querySelector('.wf-fi-vf'); }).forEach(function (x) { g.appendChild(x); });
                }
            });
        }
    }

    function distribution(item, d, type) {
        var a = api();
        var gens = (item.People || []);
        var parNom = {};
        gens.forEach(function (g) { parNom[norm(g.Name)] = g; });
        var acteurs = [], vus = {};
        var credits = d ? (type === 'tv' ? d.aggregate_credits : d.credits) : null;
        function photoJf(g) { return g && g.PrimaryImageTag ? a.getUrl('Items/' + g.Id + '/Images/Primary', { maxWidth: 260, tag: g.PrimaryImageTag, quality: 85 }) : null; }
        var parId = {};
        ((credits && credits.cast) || []).forEach(function (c) {
            var g = parNom[norm(c.name)];
            var role = type === 'tv' ? (c.roles || []).map(function (r) { return r.character; }).filter(Boolean).slice(0, 2).join(' / ') : c.character;
            var ep = type === 'tv' ? c.total_episode_count : 0;
            // Un acteur qui joue deux rôles est listé deux fois par TMDB : une seule carte, avec ses deux rôles
            var deja = parId[c.id];
            if (deja) {
                if (role && deja.role.split(' / ').indexOf(role) === -1) deja.role = deja.role ? deja.role + ' / ' + role : role;
                return;
            }
            parId[c.id] = {
                nom: c.name, role: role || (g && g.Role) || '', tmdb: String(c.id), jf: g && g.Id, ep: ep,
                photo: photoJf(g) || (c.profile_path ? IMG + 'w185' + c.profile_path : null)
            };
            acteurs.push(parId[c.id]);
            vus[norm(c.name)] = 1;
        });
        // Les acteurs connus de Jellyfin mais pas de TMDB sont gardés. Un nom écrit autrement (alphabet thaï,
        // coréen…) mais avec le même rôle est la même personne : sa photo Jellyfin sert, sans doublon.
        var parRole = {};
        acteurs.forEach(function (a) { var r = norm(a.role); if (r) (parRole[r] = parRole[r] || []).push(a); });
        gens.forEach(function (g) {
            if ((g.Type === 'Actor' || g.Type === 'GuestStar') && !vus[norm(g.Name)]) {
                var proches = acteurs.filter(function (x) { return x.tmdb && memeNom(x.nom, g.Name); });
                var memes = proches.length === 1 ? proches : parRole[norm(g.Role)];
                if (memes && memes.length === 1) {
                    if (!memes[0].jf) memes[0].jf = g.Id;
                    if (!memes[0].photo) memes[0].photo = photoJf(g);
                    vus[norm(g.Name)] = 1;
                    return;
                }
                acteurs.push({ nom: g.Name, role: g.Role || '', jf: g.Id, photo: photoJf(g) });
                vus[norm(g.Name)] = 1;
            }
        });
        // Équipe
        var JOBS = [
            ['Réalisation', /^(Director)$/], ['Création', /^(Creator)$/], ['Scénario', /^(Screenplay|Writer|Teleplay|Story|Author)$/],
            ['D’après', /^(Novel|Characters|Original Story|Comic Book|Book)$/], ['Musique', /^(Original Music Composer|Music|Composer)$/],
            ['Photographie', /^(Director of Photography|Cinematography)$/], ['Montage', /^(Editor)$/], ['Production', /^(Producer)$/],
            ['Décors', /^(Production Design)$/], ['Costumes', /^(Costume Design)$/], ['Effets visuels', /^(Visual Effects Supervisor)$/], ['Casting', /^(Casting)$/]
        ];
        var equipe = JOBS.map(function (j) { return { titre: j[0], gens: [] }; });
        var crew = (credits && credits.crew) || [];
        crew.forEach(function (c) {
            var jobs = type === 'tv' ? (c.jobs || []).map(function (x) { return x.job; }) : [c.job];
            jobs.forEach(function (job) {
                JOBS.forEach(function (j, i) {
                    if (j[1].test(job) && equipe[i].gens.length < (i === 7 ? 4 : 3) && !equipe[i].gens.some(function (x) { return x.tmdb === String(c.id); })) {
                        var g = parNom[norm(c.name)];
                        equipe[i].gens.push({ nom: c.name, tmdb: String(c.id), jf: g && g.Id, photo: photoJf(g) || (c.profile_path ? IMG + 'w185' + c.profile_path : null) });
                    }
                });
            });
        });
        if (type === 'tv' && d && d.created_by) {
            equipe[1].gens = d.created_by.map(function (c) { return { nom: c.name, tmdb: String(c.id), photo: c.profile_path ? IMG + 'w185' + c.profile_path : null }; });
        }
        if (!crew.length) {
            gens.forEach(function (g) {
                var i = g.Type === 'Director' ? 0 : g.Type === 'Writer' ? 2 : g.Type === 'Producer' ? 7 : g.Type === 'Composer' ? 4 : -1;
                if (i >= 0 && equipe[i].gens.length < 3) equipe[i].gens.push({ nom: g.Name, jf: g.Id, photo: photoJf(g) });
            });
        }
        var index = {};
        acteurs.forEach(function (c) { index[norm(c.nom)] = c; });
        return { acteurs: acteurs, parNom: index, equipe: equipe.filter(function (e) { return e.gens.length; }) };
    }

    function lienPersonne(x) {
        if (x.tmdb) return '#/home?wf=acteur&tmdb=' + x.tmdb + (x.jf ? '&jf=' + x.jf : '');
        return '#/home?wf=acteur&nom=' + encodeURIComponent(x.nom) + (x.jf ? '&jf=' + x.jf : '');
    }
    function lienVoix(vf) {
        // « Damien Witecka et Marie Dupont » : un lien par comédien
        return vf.split(/\s*(?:,|\bet\b|\/)\s*/).filter(function (n) { return n.length > 2; }).map(function (n) {
            return '<a href="#/home?wf=acteur&nom=' + encodeURIComponent(n) + '">' + esc(n) + '</a>';
        }).join(' et ');
    }
    function blocVoix(vf) { return '<span class="wf-fi-vf"><i>VF</i> ' + lienVoix(vf) + '</span>'; }
    function portrait(x, grand) {
        return '<div class="wf-fi-acteur' + (grand ? ' wf-fi-grand' : '') + '" data-nom="' + esc(norm(x.nom)) + '"><a class="wf-fi-lien" href="' + lienPersonne(x) + '">' +
            '<span class="wf-fi-anneau"><span class="wf-fi-portrait"' + (x.tmdb ? ' data-tmdb="' + x.tmdb + '"' : '') + '>' +
            (x.photo ? '<img src="' + esc(x.photo) + '" alt="" loading="lazy" decoding="async">' : '<b>' + esc(initiales(x.nom)) + '</b>') +
            '</span><i class="wf-fi-clou" aria-hidden="true"></i></span>' +
            '<b class="wf-fi-nom">' + esc(x.nom) + '</b>' +
            (x.roleFr || x.role ? '<span class="wf-fi-role">' + esc(x.roleFr || roleFr(x.role)) + '</span>' : '') +
            (x.ep ? '<span class="wf-fi-ep">' + x.ep + ' épisode' + (x.ep > 1 ? 's' : '') + '</span>' : '') + '</a>' +
            (x.vf ? blocVoix(x.vf) : '') + '</div>';
    }

    /* Petits mots anglais des rôles TMDB */
    function roleFr(r) {
        return String(r || '').replace(/\(voice\)/gi, '(voix)').replace(/\(uncredited\)/gi, '(non crédité)').replace(/\(archive footage\)/gi, '(images d’archive)')
            .replace(/^(himself|herself|self)$/i, 'Lui-même').replace(/^narrator$/i, 'Narrateur').replace(/^additional voices?$/i, 'Voix additionnelles');
    }

    var MONTRES = 24;
    var ATTENTE = '<div class="wf-attente"><span class="wf-attente-loup"></span><span>Chargement</span></div>';
    /* Les sections : une barre par section, fermée ; le contenu n'est dessiné qu'à la première ouverture */
    function remplir(x) {
        var item = x.item, cast = x.cast;
        var serie = item.Type === 'Series';
        var titres = {
            distrib: 'Distribution', acteurs: serie ? 'Les acteurs dans cette série' : 'Les acteurs dans ce film',
            equipe: serie ? 'Création et équipe' : 'Équipe du film', anecdotes: 'Le saviez-vous ?',
        };
        var montrer = {
            distrib: cast.acteurs.length > 0, acteurs: cast.acteurs.length > 0, equipe: cast.equipe.length > 0, anecdotes: true };
        var ids = { distrib: 'wf-fi-distribution', acteurs: 'wf-fi-acteurs', equipe: 'wf-fi-equipe', anecdotes: 'wf-fi-anecdotes' };
        var corps = x.bloc.querySelector('.wf-fi-corps');
        // Fiche technique : toujours affichée, en premier, sans numéro
        corps.innerHTML = '<section class="wf-fi-fixe" id="wf-fi-technique"><header class="wf-fi-tete"><h2>' + (serie ? 'Production et diffusion' : 'Fiche technique') + '</h2>' + GRIFFE + '</header>' +
            '<div class="wf-fi-infos">' + (x.techHtml || ATTENTE) + '</div><div class="wf-fi-palmares" hidden></div></section>' + SECTIONS_FICHE.filter(function (c) { return montrer[c]; }).map(function (c) {
            return '<section class="wf-fi-section wf-fi-s-' + c + '" id="' + ids[c] + '" data-cle="' + c + '">' +
                '<button type="button" class="wf-fi-ouvrir" aria-expanded="false" aria-controls="' + ids[c] + '-contenu">' +
                '<span class="wf-fi-num"></span><span class="wf-fi-titre">' + esc(titres[c]) + '</span>' +
                '<span class="wf-fi-compte"></span><span class="material-icons expand_more wf-fi-chevron" aria-hidden="true"></span></button>' +
                '<div class="wf-fi-contenu" id="' + ids[c] + '-contenu" hidden></div></section>';
        }).join('');
        numeroter(x);
        infosTechniques(x);
        if (cast.acteurs.length) { x.p.classList.add('wf-fi-distrib'); compterDistribution(x); }
        if (cast.equipe.length) {
            var ne = cast.equipe.reduce(function (s, e) { return s + e.gens.length; }, 0);
            etatSection(x, 'equipe', ne + ' personne' + (ne > 1 ? 's' : ''));
        }
        corps.addEventListener('click', function (e) {
            var b = e.target.closest('.wf-fi-ouvrir');
            if (b) { basculer(x, b.closest('.wf-fi-section')); return; }
            var v = e.target.closest('.wf-fi-voile');
            if (v) { v.closest('.wf-fi-carte').classList.remove('wf-fi-spoil'); v.remove(); return; }
            var s = e.target.closest('.wf-fi-suite');
            if (s) { s.closest('.wf-fi-carte').classList.add('wf-fi-ouverte'); s.remove(); return; }
            var t = e.target.closest('.wf-fi-tout');
            if (t) {
                var g = corps.querySelector('.wf-fi-grille');
                var deja = {};
                g.querySelectorAll('.wf-fi-acteur[data-nom]').forEach(function (el) { deja[el.getAttribute('data-nom')] = 1; });
                g.insertAdjacentHTML('beforeend', cast.acteurs.filter(function (a) { return !deja[norm(a.nom)]; }).map(function (a) { return portrait(a); }).join(''));
                t.remove();
            }
        });
    }
    function numeroter(x) {
        var n = 0;
        x.bloc.querySelectorAll('.wf-fi-section').forEach(function (s) { if (!s.hidden) s.querySelector('.wf-fi-num').textContent = roman(++n); });
    }
    /* Compte affiché sur la barre ; une section vide pour de bon disparaît (sauf si on la regarde) */
    function etatSection(x, cle, compte, vide) {
        var sec = x.bloc.querySelector('.wf-fi-section[data-cle="' + cle + '"]');
        if (!sec) return;
        var c = sec.querySelector('.wf-fi-compte');
        if (c && compte !== undefined) c.textContent = compte;
        var cacher = !!vide && !x.ouverts[cle];
        if (sec.hidden !== cacher) { sec.hidden = cacher; numeroter(x); }
    }
    function basculer(x, sec) {
        var cle = sec.getAttribute('data-cle');
        var b = sec.querySelector('.wf-fi-ouvrir'), c = sec.querySelector('.wf-fi-contenu');
        var ouvrir = b.getAttribute('aria-expanded') !== 'true';
        b.setAttribute('aria-expanded', String(ouvrir));
        c.hidden = !ouvrir;
        sec.classList.toggle('wf-ouvert', ouvrir);
        x.ouverts[cle] = ouvrir;
        if (ouvrir && !x.rendu[cle]) { x.rendu[cle] = true; dessiner(x, cle, c); }
        if (ouvrir) suites(sec);
    }
    function dessiner(x, cle, c) {
        var cast = x.cast, item = x.item, serie = item.Type === 'Series';
        if (cle === 'distrib') {
            c.innerHTML = scene(0) + '<div class="wf-fi-outils"></div>' +
                '<div class="wf-fi-grille">' + cast.acteurs.map(function (a, i) { return i < MONTRES ? portrait(a) : ''; }).join('') + '</div>' +
                (cast.acteurs.length > MONTRES ? '<button type="button" class="wf-btn wf-btn-sec wf-fi-tout">Toute la distribution (' + cast.acteurs.length + ')</button>' : '');
            voixFrancaises(x.bloc, cast, {});
            enrichirDistribution(x);
        } else if (cle === 'acteurs') {
            c.innerHTML = '<p class="wf-fi-credit">Ce que racontent AlloCiné, Wikipédia, IMDb et la presse sur chaque acteur dans ' + (serie ? 'cette série' : 'ce film') +
                ' : choix pour le rôle, préparation, tournage, coulisses.</p><div class="wf-fi-ad-liste">' + ATTENTE + '</div>';
            if (x.contenu) acteursDansLeFilm(x.bloc, cast, x.contenu.acteurs);
            contenus(x);
            extrasDe(x);
        } else if (cle === 'equipe') {
            c.innerHTML = '<div class="wf-fi-equipe">' + cast.equipe.map(function (e) {
                return '<div class="wf-fi-metier"><span class="wf-fi-lab">' + esc(e.titre) + '</span>' + e.gens.map(function (g) {
                    return '<a class="wf-fi-membre" href="' + lienPersonne(g) + '"><span class="wf-fi-mini">' + (g.photo ? '<img src="' + esc(g.photo) + '" alt="" loading="lazy" decoding="async">' : '<b>' + esc(initiales(g.nom)) + '</b>') + '</span>' + esc(g.nom) + '</a>';
                }).join('') + '</div>';
            }).join('') + '</div>';
        } else if (cle === 'anecdotes') {
            c.innerHTML = scene(1) + '<div class="wf-fi-anec">' + ATTENTE + '</div>';
            if (x.contenu) anecdotes(x, x.contenu.anec);
            contenus(x);
            extrasDe(x);
        }
        decor(x, c);
    }
    function infosTechniques(x) {
        return tache(x, 'tech', function () {
            return wdDe(x).then(function (wd) { return technique(x.item, x.d, x.type, wd); });
        }).then(function (h) {
            if (!x.vivant()) return;
            x.techHtml = h || '<p class="wf-fi-vide">Pas d’informations vérifiées pour ce titre.</p>';
            var z = x.bloc.querySelector('#wf-fi-technique .wf-fi-infos');
            if (z) z.innerHTML = x.techHtml;
            return palmaresDe(x);
        }).then(function (pm) {
            var zp = x.vivant() && x.bloc.querySelector('#wf-fi-technique .wf-fi-palmares');
            if (zp && pm && (pm.g.length || pm.n.length)) { zp.innerHTML = palmaresHtml(pm); zp.hidden = false; }
        });
    }
    /* Récompenses détaillées (Wikidata) : prix et nominations du film, et ceux reçus par l'équipe POUR ce film */
    function palmaresDe(x) {
        return tache(x, 'palmares', function () {
            var cle = 'rc1:' + x.item.Id;
            return depot(cle).then(function (m) {
                if (m) return m;
                return qidDe(x).then(lirePalmares).then(function (r) { if (r) garder(cle, r); return r; });
            });
        });
    }
    function lirePalmares(q) {
        if (!q || !/^Q\d+$/.test(q)) return null;
        var Q = 'wd:' + q;
        var qui = 'OPTIONAL { ?s pq:P1346|pq:P2453 ?qui } ';
        var req = 'SELECT ?t ?pfr ?pen ?an ?qfr ?qen WHERE { ' +
            '{ BIND("g" AS ?t) ' + Q + ' p:P166 ?s . ?s ps:P166 ?prix . ' + qui + '} UNION ' +
            '{ BIND("g" AS ?t) ?qui p:P166 ?s . ?s ps:P166 ?prix ; pq:P1686 ' + Q + ' . } UNION ' +
            '{ BIND("n" AS ?t) ' + Q + ' p:P1411 ?s . ?s ps:P1411 ?prix . ' + qui + '} UNION ' +
            '{ BIND("n" AS ?t) ?qui p:P1411 ?s . ?s ps:P1411 ?prix ; pq:P1686 ' + Q + ' . } ' +
            'OPTIONAL { ?s pq:P585 ?d } BIND(YEAR(?d) AS ?an) ' +
            'OPTIONAL { ?prix rdfs:label ?pfr FILTER(LANG(?pfr) = "fr") } OPTIONAL { ?prix rdfs:label ?pen FILTER(LANG(?pen) = "en") } ' +
            'OPTIONAL { ?qui rdfs:label ?qfr FILTER(LANG(?qfr) = "fr") } OPTIONAL { ?qui rdfs:label ?qen FILTER(LANG(?qen) = "en") } } LIMIT 500';
        return sparql(req).then(function (r) {
            var lignes = ((r && r.results && r.results.bindings) || []).map(function (b) {
                function v(k) { return b[k] ? b[k].value : ''; }
                return { g: v('t') === 'g', fr: v('pfr'), en: v('pen'), an: v('an') ? +v('an') : null, qui: v('qfr') || v('qen') };
            }).filter(function (l) { return l.fr || l.en; });
            var anglais = unique(lignes.filter(function (l) { return !l.fr; }).map(function (l) { return l.en; })).slice(0, 40);
            return traduire(anglais).then(function (tr) {
                var vus = {}, gagnes = {};
                var res = { g: [], n: [] };
                lignes.forEach(function (l) {
                    var i = anglais.indexOf(l.en);
                    var prix = l.fr || (i >= 0 ? tr[i] : null);
                    if (!prix) return;
                    prix = prix.charAt(0).toUpperCase() + prix.slice(1);
                    var k = norm(prix) + '|' + norm(l.qui);
                    if (l.g) gagnes[k] = 1;
                    var kk = (l.g ? 'g' : 'n') + k + '|' + (l.an || '');
                    if (vus[kk]) return;
                    vus[kk] = 1;
                    (l.g ? res.g : res.n).push({ prix: prix, qui: l.qui, an: l.an, k: k });
                });
                // Une nomination qui a été gagnée n'apparaît qu'une fois, dans les prix
                res.n = res.n.filter(function (e) { return !gagnes[e.k]; });
                function ordre(a2, b2) { return (a2.an || 9999) - (b2.an || 9999) || a2.prix.localeCompare(b2.prix); }
                res.g.sort(ordre); res.n.sort(ordre);
                res.g = res.g.slice(0, 80).map(function (e) { return { prix: e.prix, qui: e.qui, an: e.an }; });
                res.n = res.n.slice(0, 120).map(function (e) { return { prix: e.prix, qui: e.qui, an: e.an }; });
                return res;
            });
        }).catch(function () { return null; });
    }
    function palmaresHtml(pm) {
        function li(e) {
            var plus = [e.qui, e.an].filter(Boolean).join(' · ');
            return '<li><b>' + esc(e.prix) + '</b>' + (plus ? '<small>' + esc(plus) + '</small>' : '') + '</li>';
        }
        return (pm.g.length ? '<h3 class="wf-fi-lab">Récompenses (' + pm.g.length + ')</h3><ul class="wf-fi-prix wf-fi-gagne">' + pm.g.map(li).join('') + '</ul>' : '') +
            (pm.n.length ? '<details class="wf-fi-nomin"' + (pm.g.length ? '' : ' open') + '><summary>Nominations (' + pm.n.length + ')</summary><ul class="wf-fi-prix">' + pm.n.map(li).join('') + '</ul></details>' : '') +
            '<small class="wf-fi-credit">Source : Wikidata (prix du film et prix reçus par l’équipe pour ce film).</small>';
    }
    /* Images du film fondues dans le décor des sections ouvertes (pas de galerie) */
    function decor(x, racine) {
        var d = x.d;
        var fonds = d && d.images && d.images.backdrops ? d.images.backdrops.filter(function (b) { return !b.iso_639_1; }) : [];
        if (fonds.length < 4 && d && d.images && d.images.backdrops) fonds = d.images.backdrops;
        fonds = fonds.slice(1, 4);
        var petit = window.matchMedia('(max-width: 800px)').matches;
        racine.querySelectorAll('.wf-fi-scene').forEach(function (s) {
            var i = +(/wf-fi-scene-(\d)/.exec(s.className) || [0, 0])[1];
            var f = fonds[i % Math.max(1, fonds.length)];
            if (!f || petit) { s.remove(); return; }   // téléphone : pas d'image de décor (plus léger)
            var u = IMG + 'w1280' + f.file_path;
            var img = new Image();
            img.onload = function () { s.style.backgroundImage = 'url("' + u + '")'; s.classList.add('wf-vu'); };
            img.src = u;
        });
    }
    function scene(i) { return '<div class="wf-fi-scene wf-fi-scene-' + i + '" aria-hidden="true"></div>'; }

    function sourcesAnecdotes(liste) {
        var noms = unique(liste.map(function (a) { return String(a.source || '').replace(/\s*\((anglais|traduit)[^)]*\).*$/, '').replace(/\s*—.*$/, '').replace(/,\s*traduit$/, '').trim(); }));
        return esc(noms.join(', ') || 'AlloCiné, Wikipédia');
    }
    function anecdotes(x, liste) {
        var sec = x.bloc.querySelector('#wf-fi-anecdotes');
        var zone = sec && sec.querySelector('.wf-fi-anec');
        if (!zone) return;
        if (!liste.length) { zone.innerHTML = x.ex === undefined ? ATTENTE : '<p class="wf-fi-vide">Aucune anecdote vérifiée pour ce titre.</p>'; return; }
        var wd = (x.m.f6 && x.m.f6.wd) || x.wdVal || {};
        var source = wd.fr ? 'https://fr.wikipedia.org/wiki/' + encodeURIComponent(wd.fr.replace(/ /g, '_')) : wd.en ? 'https://en.wikipedia.org/wiki/' + encodeURIComponent(wd.en.replace(/ /g, '_')) : null;
        zone.innerHTML = liste.map(function (a) {
            return '<article class="wf-fi-carte' + (a.spoil ? ' wf-fi-spoil' : '') + '">' +
                '<span class="wf-fi-lab">' + esc(a.section) + '</span>' +
                '<p>' + esc(a.texte) + '</p>' +
                '<button type="button" class="wf-fi-suite" hidden>Lire la suite</button>' +
                '<small>' + (a.verifie !== false ? '<span class="wf-fi-ok" title="Information sourcée">✓</span> ' : '') + esc(a.source) + '</small>' +
                (a.spoil ? '<button type="button" class="wf-fi-voile"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 12s3.6-6.5 10-6.5S22 12 22 12s-3.6 6.5-10 6.5S2 12 2 12zM12 9a3 3 0 1 0 0 6a3 3 0 1 0 0-6M4 4l16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg><b>Attention, risque de spoil</b><span>Touche pour lire l’anecdote</span></button>' : '') +
                '</article>';
        }).join('') + '<p class="wf-fi-credit">Sources : ' + sourcesAnecdotes(liste) +
            (source ? ' (<a href="' + esc(source) + '" target="_blank" rel="noopener">article Wikipédia</a>, licence CC BY-SA)' : '') +
            '. Chaque information n’apparaît qu’une fois : celles qui parlent d’un acteur sont dans « Les acteurs ». Les textes anglais sont traduits.</p>';
        suites(sec);
    }

    /* « Lire la suite » seulement quand le texte est vraiment coupé (mesuré une fois affiché) */
    function suites(racine) {
        function mesurer() {
            racine.querySelectorAll('.wf-fi-carte:not(.wf-fi-ouverte)').forEach(function (c) {
                var p = c.querySelector('p'), b = c.querySelector('.wf-fi-suite');
                if (!p || !b) return;
                b.hidden = !(p.scrollHeight > p.clientHeight + 2);
            });
        }
        requestAnimationFrame(function () { requestAnimationFrame(mesurer); });
        setTimeout(mesurer, 800);   // polices chargées entre-temps
    }

    /* Fiche technique : TMDB et Wikidata comparés ; ✓ quand les deux sources sont d'accord */
    function technique(item, d, type, wd) {
        var lignes = [];
        // v : valeur ; ok : true (confirmé par 2 sources), false (sources en désaccord), undefined (une seule source)
        function l(k, v, ok, autre) { if (v && String(v).trim()) lignes.push({ k: k, v: v, ok: ok, autre: autre }); }
        function proche(x, y, marge) { return x && y ? Math.abs(x - y) / Math.max(x, y) <= marge : undefined; }
        var usd = wd && function (q) { return q && /Q4917$/.test(q.unite) ? q.n : null; };   // Wikidata : montant en dollars américains
        l('Titre original', d ? (d.original_title || d.original_name) : item.OriginalTitle);
        if (d) {
            if (type === 'movie') {
                var fr = (d.release_dates && d.release_dates.results || []).filter(function (r) { return r.iso_3166_1 === 'FR'; })[0];
                var sortie = fr && (fr.release_dates.filter(function (x) { return x.type === 3; })[0] || fr.release_dates[0]);
                l('Sortie en France', sortie ? dateFr(sortie.release_date) : '');
                var numerique = fr && fr.release_dates.filter(function (x) { return x.type === 4; })[0];
                l('Sortie en numérique (France)', numerique ? dateFr(numerique.release_date) : '');
                var cert = fr && fr.release_dates.map(function (x) { return x.certification; }).filter(Boolean)[0];
                l('Classification (France)', cert ? ({ U: 'Tous publics', TP: 'Tous publics', 10: 'Déconseillé aux moins de 10 ans', 12: 'Interdit aux moins de 12 ans', 16: 'Interdit aux moins de 16 ans', 18: 'Interdit aux moins de 18 ans' }[String(cert).replace(/^-/, '')] || cert) : '');
                var an = d.release_date ? +d.release_date.slice(0, 4) : null;
                l('Sortie', dateFr(d.release_date), wd && wd.annee && an ? wd.annee === an : undefined, wd && wd.annee && an && wd.annee !== an ? 'Wikidata : ' + wd.annee : '');
                var dw = wd && wd.duree && /Q7727$/.test(wd.duree.unite) ? wd.duree.n : null;   // minutes
                l('Durée', d.runtime ? Math.floor(d.runtime / 60) + ' h ' + String(d.runtime % 60).padStart(2, '0') : '', dw && d.runtime ? Math.abs(dw - d.runtime) <= 4 : undefined, dw && d.runtime && Math.abs(dw - d.runtime) > 4 ? 'Wikidata : ' + Math.round(dw) + ' min' : '');
            } else {
                l('Première diffusion', dateFr(d.first_air_date));
                l('Dernière diffusion', dateFr(d.last_air_date));
                l('Saisons', d.number_of_seasons ? d.number_of_seasons + ' saison' + (d.number_of_seasons > 1 ? 's' : '') + ' · ' + d.number_of_episodes + ' épisodes' : '');
                l('Statut', { 'Returning Series': 'En cours', Ended: 'Terminée', Canceled: 'Annulée', 'In Production': 'En production', Planned: 'Prévue' }[d.status] || '');
                l('Chaîne', (d.networks || []).map(function (x) { return x.name; }).slice(0, 3).join(', '));
                l('Créée par', (d.created_by || []).map(function (x) { return x.name; }).slice(0, 4).join(', '));
                var ep = (d.episode_run_time || []).filter(Boolean);
                l('Durée d’un épisode', ep.length ? 'environ ' + Math.round(ep.reduce(function (a2, b2) { return a2 + b2; }, 0) / ep.length) + ' min' : '');
                var der = d.last_episode_to_air, proch = d.next_episode_to_air;
                l('Dernier épisode diffusé', der ? 'S' + der.season_number + ' É' + der.episode_number + (der.air_date ? ' · ' + dateFr(der.air_date) : '') : '');
                l('Prochain épisode', proch && proch.air_date ? 'S' + proch.season_number + ' É' + proch.episode_number + ' · ' + dateFr(proch.air_date) : '');
            }
            l('Pays', (d.production_countries || []).map(function (c) { return nomPays(c.iso_3166_1); }).join(', '));
            l('Langue originale', d.original_language ? nomLangue(d.original_language) : '');
            l('Langues parlées', unique((d.spoken_languages || []).map(function (x) { return nomLangue(x.iso_639_1); })).slice(0, 6).join(', '));
            l('Sociétés', (d.production_companies || []).map(function (c) { return c.name; }).slice(0, 4).join(', '));
            if (d.belongs_to_collection) l('Saga', d.belongs_to_collection.name);
            var bw = usd && usd(wd.budget), rw = usd && usd(wd.recettes);
            l('Budget', argent(d.budget || bw), d.budget && bw ? proche(d.budget, bw, 0.12) : undefined, d.budget && bw && !proche(d.budget, bw, 0.12) ? 'Wikidata : ' + argent(bw) : '');
            var bud = d.budget || bw, rec = d.revenue || rw;
            if (bud && rec && type === 'movie') l('Rentabilité', rec >= bud ? 'les recettes font ' + (rec / bud).toFixed(1).replace('.', ',') + ' fois le budget' : 'les recettes n’ont pas couvert le budget (' + Math.round(rec / bud * 100) + ' %)');
            l('Recettes mondiales', argent(d.revenue || rw), d.revenue && rw ? proche(d.revenue, rw, 0.15) : undefined, d.revenue && rw && !proche(d.revenue, rw, 0.15) ? 'Wikidata : ' + argent(rw) : '');
        } else {
            l('Studios', (item.Studios || []).map(function (x) { return x.Name; }).join(', '));
        }
        if (wd) {
            l('D’après', wd.apres.join(', '));
            l('Lieux de tournage', wd.lieux.join(', '));
            l('Lieu de l’action', (wd.action || []).join(', '));
            l('Précédé de', (wd.precede || []).join(', '));
            l('Suivi de', (wd.suivi || []).join(', '));
        }
        // Le fichier sur le serveur : image, taille, pistes audio et sous-titres
        var src = (item.MediaSources || [])[0];
        if (src) {
            var flux = src.MediaStreams || [];
            var v = flux.filter(function (f) { return f.Type === 'Video'; })[0];
            if (v) {
                var w = v.Width || 0;
                var def = w >= 3800 ? '4K' : w >= 1900 ? '1080p' : w >= 1260 ? '720p' : v.Height ? v.Height + 'p' : '';
                var hdr = v.VideoRangeType && !/^SDR/i.test(v.VideoRangeType) ? v.VideoRangeType.replace('DOVI', 'Dolby Vision') : '';
                l('Fichier', [def, String(v.Codec || '').toUpperCase().replace('H264', 'H.264').replace('HEVC', 'HEVC (H.265)'), hdr, src.Size ? (src.Size / 1073741824).toFixed(1).replace('.', ',') + ' Go' : ''].filter(Boolean).join(' · '));
            }
            function piste(f) { return String(f.DisplayTitle || f.Title || f.Language || '').replace(/\s*-\s*(Par défaut|Default|Défaut)\b/gi, '').trim(); }
            l('Pistes audio', flux.filter(function (f) { return f.Type === 'Audio'; }).map(piste).filter(Boolean).join(' · '));
            l('Sous-titres', unique(flux.filter(function (f) { return f.Type === 'Subtitle'; }).map(piste).filter(Boolean)).join(' · '));
        }
        // OMDb (clé facultative dans l'extension) : notes de la critique, récompenses, box-office américain
        var imdb = (item.ProviderIds && (item.ProviderIds.Imdb || item.ProviderIds.imdb)) || (d && d.external_ids && d.external_ids.imdb_id);
        var omdbP = imdb ? json('WolfFlix/Omdb', { imdb: imdb }, { delai: 15000 }).catch(function () { return null; }) : Promise.resolve(null);
        return omdbP.then(function (o) {
            if (!o || o.Response === 'False') return null;
            var notes = [];
            if (o.imdbRating && o.imdbRating !== 'N/A') notes.push('IMDb ' + o.imdbRating.replace('.', ',') + '/10' + (o.imdbVotes && o.imdbVotes !== 'N/A' ? ' (' + o.imdbVotes.replace(/,/g, ' ') + ' votes)' : ''));
            (o.Ratings || []).forEach(function (r) {
                if (/Rotten/.test(r.Source)) notes.push('Rotten Tomatoes ' + r.Value);
                if (/Metacritic/.test(r.Source)) notes.push('Metacritic ' + r.Value.replace('/100', '/100'));
            });
            l('Notes de la critique', notes.join(' · '));
            if (o.BoxOffice && o.BoxOffice !== 'N/A') l('Box-office (États-Unis)', o.BoxOffice.replace(/,/g, ' ').replace('$', '') + ' $');
            return o.Awards && o.Awards !== 'N/A' ? traduire([o.Awards]).then(function (t) { if (t[0]) l('Palmarès', t[0]); }) : null;
        }).then(function () {
        if (!lignes.length) return '';
        // Mots-clés TMDB (en anglais) : traduits, sinon pas affichés
        var mots = d && d.keywords ? (d.keywords.keywords || d.keywords.results || []).slice(0, 14).map(function (k) { return k.name; }) : [];
        return traduire(mots).then(function (tr) {
            var motsFr = unique(tr.filter(Boolean).map(function (m) { return m.charAt(0).toUpperCase() + m.slice(1); }));
            var confirme = lignes.some(function (x) { return x.ok === true; });
            return '<div class="wf-fi-cadre"><dl>' + lignes.map(function (x) {
                return '<div><dt>' + esc(x.k) + '</dt><dd>' + esc(x.v) +
                    (x.ok === true ? ' <span class="wf-fi-ok" title="Confirmé par deux sources (TMDB et Wikidata)">✓</span>' : '') +
                    (x.ok === false ? ' <span class="wf-fi-doute" title="Les sources ne sont pas d’accord">⚠</span><small class="wf-fi-autre">' + esc(x.autre) + '</small>' : '') +
                    '</dd></div>';
            }).join('') + '</dl>' +
                '<small>Sources : TMDB, Wikidata, OMDb' + (confirme ? ' · <span class="wf-fi-ok">✓</span> confirmé par les deux' : '') + '</small></div>' +
                (motsFr.length ? '<div class="wf-fi-mots">' + motsFr.map(function (m) { return '<span>' + esc(m) + '</span>'; }).join('') + '</div>' : '');
        });
        });
    }

    /* ---------- Fiche acteur ---------- */
    function versActeur(item) {
        var t = item.ProviderIds && (item.ProviderIds.Tmdb || item.ProviderIds.tmdb);
        if (t) location.replace('#/home?wf=acteur&tmdb=' + t + '&jf=' + item.Id);
    }
    function hautEntete() {
        // Gardée par le cœur (pas de nouvelle mesure de la page à chaque passage)
        if (window.WolfFlix && window.WolfFlix.hautEntete) return window.WolfFlix.hautEntete();
        var b = document.querySelector('.MuiAppBar-root');
        return (b ? Math.round(b.getBoundingClientRect().bottom) : 64) + 'px';
    }
    function pageActeur() {
        var h = location.hash || '';
        var ouvert = /^#\/home\?(?:[^#]*&)?wf=acteur/.test(h);
        var el = document.getElementById('wf-page');
        if (!ouvert) {
            if (el && el.getAttribute('data-type') === 'acteur') { el.remove(); html.classList.remove('wf-page-ouverte'); }
            return;
        }
        var tm = /[?&]tmdb=(\d+)/.exec(h), jf = /[?&]jf=([0-9a-z]+)/i.exec(h), nm = /[?&]nom=([^&]+)/.exec(h);
        var nom = nm ? decodeURIComponent(nm[1]) : '';
        var cle = (tm ? tm[1] : '') + '|' + (jf ? jf[1] : '') + '|' + nom;
        if (el && el.getAttribute('data-type') === 'acteur' && el.getAttribute('data-cle') === cle) return;
        if (el) el.remove();
        el = document.createElement('div');
        el.id = 'wf-page';
        el.setAttribute('data-type', 'acteur');
        el.setAttribute('data-cle', cle);
        el.style.setProperty('--wf-haut', hautEntete());
        document.body.appendChild(el);
        html.classList.add('wf-page-ouverte');
        el.innerHTML = '<div class="wf-ac"><div class="wf-ac-squelette padded-left padded-right"><span class="wf-fi-anneau wf-ac-anneau"><span class="wf-fi-portrait"></span></span><div><p class="wf-page-surtitre">Fiche</p><h1 class="wf-page-titre">' + esc(nom || 'Chargement…') + '</h1></div></div></div>';
        // Connue seulement par son nom (comédien de doublage…) : recherche sur TMDB
        var idP = tm ? Promise.resolve(tm[1]) : !nom ? Promise.resolve(null) : tmdb('search/person', { query: nom, language: 'fr-FR' }).then(function (r) {
            var l = (r && r.results) || [];
            var exact = l.filter(function (x) { return norm(x.name) === norm(nom); });
            var p = exact.sort(function (x, y) { return (y.popularity || 0) - (x.popularity || 0); })[0];
            return p ? String(p.id) : null;
        }).catch(function () { return null; });
        idP.then(function (id) {
            if (!id) return [null, null];
            // Fiche préparée à l'avance par l'extension (tâche « Préparer les fiches ») : pa1
            return Promise.all([
                tmdb('person/' + id, { language: 'fr-FR', append_to_response: 'combined_credits,external_ids,images' }).catch(function () { return null; }),
                depot('pa1:' + id)
            ]);
        }).then(function (paire) {
            var pers = paire[0], pa = pers ? paire[1] : null;
            if (!el.isConnected) return;
            var nomP = pers ? pers.name : nom;
            if (!nomP) throw new Error('rien');
            // Article Wikipédia (français) : par Wikidata si TMDB le donne, sinon par le nom
            var qid = pers && pers.external_ids && pers.external_ids.wikidata_id;
            var titreP = pa ? Promise.resolve(null) : qid ? wikidata([qid], 'sitelinks').then(function (r) {
                var e = r.entities && r.entities[qid];
                return e && e.sitelinks && e.sitelinks.frwiki && e.sitelinks.frwiki.title;
            }).catch(function () { return null; }) : Promise.resolve(null);
            var resumeP = pa ? Promise.resolve(pa.resume || null) : titreP.then(function (t) {
                return web('https://fr.wikipedia.org/api/rest_v1/page/summary/' + encodeURIComponent((t || nomP).replace(/ /g, '_'))).then(function (x) {
                    if (!x || x.type === 'disambiguation' || !x.extract) return null;
                    if (!t && !METIER.fr.test(norm(x.description || '') + ' ' + norm(x.extract.slice(0, 300)))) return null;   // homonyme
                    return x;
                }).catch(function () { return null; });
            });
            var wikiP = resumeP.then(function (x) { return x ? lirePersonneWiki(x.title) : null; });
            // Jellyfin : la personne et SES titres sur le serveur (la source sûre pour « dans WolfFlix »)
            // (par identifiant TMDB d'abord : Jellyfin peut l'appeler autrement, « Ma Dong-seok » / « Don Lee »)
            var pidP = jf ? Promise.resolve(jf[1]) : json('WolfFlix/Personne', { tmdb: pers ? String(pers.id) : undefined, nom: nomP })
                .then(function (r) { return r && r.id; }, function () { return personneJellyfin(nomP); });
            var jfP = pidP.then(function (pid) {
                if (!pid) return { id: null, items: [] };
                return json('Users/' + uid() + '/Items', { PersonIds: pid, Recursive: true, IncludeItemTypes: 'Movie,Series', Fields: 'ProviderIds,ProductionYear,OriginalTitle', EnableImageTypes: 'Primary', ImageTypeLimit: 1 })
                    .then(function (r) { return { id: pid, items: r.Items || [] }; });
            }).catch(function () { return { id: null, items: [] }; });
            var bioP = pers && pers.biography && pers.biography.length > 250 ? Promise.resolve({ texte: pers.biography, source: 'TMDB' })
                : pa ? Promise.resolve(pa.bio || (pers.biography ? { texte: pers.biography, source: 'TMDB' } : null))
                : resumeP.then(function (x) {
                    if (x) return { texte: x.extract, source: 'Wikipédia', lien: 'https://fr.wikipedia.org/wiki/' + encodeURIComponent(x.title.replace(/ /g, '_')) };
                    return pers ? bioAilleurs(pers).then(function (b) { return b || (pers.biography ? { texte: pers.biography, source: 'TMDB' } : null); }) : null;
                });
            var lieuP = pers && pers.place_of_birth ? (pa ? Promise.resolve([pa.lieu || null]) : traduire([pers.place_of_birth])) : Promise.resolve([null]);
            return Promise.all([bioP, lieuP, resumeP, jfP]).then(function (x) {
                if (!el.isConnected) return;
                if (pers && x[1][0]) pers.place_of_birth = x[1][0];
                if (!pers && !x[2]) throw new Error('rien');
                var base = pers || { name: x[2].title.replace(/\s*\([^)]*\)$/, ''), description: x[2].description, photo: x[2].thumbnail && x[2].thumbnail.source, combined_credits: {} };
                var vue = afficherActeur(el, base, x[0], x[3]);
                vue.rapprocher();
                partenaires(el, x[3].id);
                wikiP.then(function (w) { if (w && el.isConnected) vue.wiki(w); });
                var exP = extrasActeur(el, { wikiFr: x[2] && x[2].title, wikidata: (pers && pers.external_ids && pers.external_ids.wikidata_id) || (x[2] && x[2].wikibase_item) }, pa ? { faits: pa.faits, w: pa.w } : null);
                // Tout trouvé : gardé pour la prochaine fois (tous appareils, tous comptes)
                if (pers && !pa) {
                    exP.then(function (ex) {
                        garder('pa1:' + pers.id, { resume: x[2] || null, bio: pers.biography && pers.biography.length > 250 ? null : x[0], lieu: x[1][0] || null, faits: ex && ex.faits, w: ex && ex.w });
                    });
                }
            });
        }).catch(function () {
            if (!el.isConnected) return;
            el.querySelector('.wf-ac').innerHTML = '<p class="wf-vide padded-left">Aucune fiche trouvée' + (nom ? ' pour « ' + esc(nom) + ' »' : '') + ' (ni TMDB, ni Wikipédia). L’extension WolfFlix 0.13 (ou plus récente) et une clé TMDB sont nécessaires (Tableau de bord → WolfFlix).</p>';
        });
    }

    /* Partenaires fréquents : les acteurs avec qui cette personne joue le plus souvent dans TES films et séries */
    function partenaires(el, pid) {
        if (!pid) return;
        json('Users/' + uid() + '/Items', { PersonIds: pid, Recursive: true, IncludeItemTypes: 'Movie,Series', Fields: 'People', EnableImages: false, EnableUserData: false }).then(function (r) {
            var compte = {};
            (r.Items || []).forEach(function (i) {
                var vus = {};
                (i.People || []).forEach(function (g) {
                    if (g.Id === pid || g.Type !== 'Actor' || vus[g.Id]) return;
                    vus[g.Id] = 1;
                    var c = compte[g.Id] = compte[g.Id] || { g: g, n: 0, titres: [] };
                    c.n++;
                    if (c.titres.length < 3) c.titres.push(i.Name);
                });
            });
            var top = Object.keys(compte).map(function (k) { return compte[k]; }).filter(function (c) { return c.n >= 4; })   // au moins 4 titres ensemble
                .sort(function (x, y) { return y.n - x.n; }).slice(0, 12);
            var filmo = el.querySelector('.wf-ac-filmo');
            if (!top.length || !filmo || !el.isConnected) return;
            var a = api();
            var sec = document.createElement('section');
            sec.className = 'wf-ac-partenaires padded-left padded-right';
            sec.innerHTML = '<header class="wf-fi-tete"><span class="wf-fi-num">✦</span><h2>Partenaires fréquents</h2>' + GRIFFE + '</header>' +
                '<p class="wf-fi-credit">Les acteurs avec qui il ou elle a joué au moins 4 fois dans ton WolfFlix.</p><div class="wf-fi-grille">' +
                top.map(function (c) {
                    var g = c.g;
                    var photo = g.PrimaryImageTag ? a.getUrl('Items/' + g.Id + '/Images/Primary', { maxWidth: 220, tag: g.PrimaryImageTag, quality: 85 }) : null;
                    return '<div class="wf-fi-acteur"><a class="wf-fi-lien" href="' + lienItem(g.Id) + '" title="' + esc(c.titres.join(', ')) + '">' +
                        '<span class="wf-fi-anneau"><span class="wf-fi-portrait">' + (photo ? '<img src="' + esc(photo) + '" alt="" loading="lazy" decoding="async">' : '<b>' + esc(initiales(g.Name)) + '</b>') +
                        '</span><i class="wf-fi-clou" aria-hidden="true"></i></span><b class="wf-fi-nom">' + esc(g.Name) + '</b>' +
                        '<span class="wf-fi-role">' + c.n + ' titres ensemble</span></a></div>';
                }).join('') + '</div>';
            filmo.parentNode.insertBefore(sec, filmo);
        }).catch(function () { /* rien */ });
    }

    /* Une personne dans Jellyfin (son identifiant), par son nom */
    function personneJellyfin(nom) {
        return json('Persons', { searchTerm: nom, limit: 10, userId: uid() }).then(function (r) {
            var x = (r.Items || []).filter(function (p) { return norm(p.Name) === norm(nom); })[0];
            return x ? x.Id : null;
        }).catch(function () { return null; });
    }

    /* Article Wikipédia d'une personne : filmographie et rôles de doublage (titres en italique), voix françaises */
    function categorie(chaine) {
        if (/jeux? video|jeu video/.test(chaine)) return 'Jeux vidéo';
        if (/animation|anime|dessins? animes?|manga/.test(chaine)) return 'Animation';
        if (/serie|television|telefilm|feuilleton|emission/.test(chaine)) return 'Séries et télé';
        if (/film|cinema|long|court/.test(chaine)) return 'Films';
        if (/livre|audio|radio|podcast/.test(chaine)) return 'Livres audio et radio';
        return 'Autres';
    }
    function lirePersonneWiki(titre) {
        titre = String(titre).replace(/_/g, ' ').trim();
        var cle = 'wp3:' + titre;
        return depot(cle).then(function (deja) { return deja || lirePersonneWikiFrais(titre, cle); });
    }
    function lirePersonneWikiFrais(titre, cle) {
        return wikiApi('fr', { action: 'parse', page: titre, prop: 'text', redirects: 1, disableeditsection: 1, disabletoc: 1 }).then(function (x) {
            var h = x && x.parse && x.parse.text && x.parse.text['*'];
            var res = { titre: titre, filmo: [], voix: [] };
            if (!h) return res;
            var doc = new DOMParser().parseFromString(h, 'text/html');
            var racine = doc.querySelector('.mw-parser-output') || doc.body;
            racine.querySelectorAll('style, figure, .thumb, .infobox, .navbox, .bandeau, .mw-editsection, .noprint, .hatnote').forEach(function (z) { z.remove(); });
            var titres = [], chaine = '';
            function entree(li, ctx) {
                var c = li.cloneNode(true);
                c.querySelectorAll('ul, ol, sup, .reference').forEach(function (z) { z.remove(); });
                var t = c.textContent.replace(/\[[^\]]*\]/g, '').replace(/\s+/g, ' ').trim();
                var an = /^(\d{4})/.exec(t) || /\((\d{4})\)/.exec(t);
                var i = c.querySelector('i');
                var e = { titre: i ? i.textContent.trim() : '', an: an ? +an[1] : ctx.an, texte: t };
                var dans = /^(?:\d{4}\s*[:–-]\s*)?(.+?)\s+dans\s/.exec(t);
                e.acteur = dans ? dans[1].trim() : ctx.acteur;
                var role = /\s:\s([^:]+)$/.exec(t);
                e.role = role && role[1].length < 90 ? role[1].replace(/\s*\(.*\)$/, '').trim() : '';
                return e;
            }
            function parcourir(liste, ctx, sortie) {
                Array.prototype.forEach.call(liste.children, function (li) {
                    if (li.tagName !== 'LI') return;
                    var e = entree(li, ctx);
                    var sous = li.querySelector(':scope > ul, :scope > ol');
                    if (e.titre) sortie.push(e);
                    if (sous) parcourir(sous, { an: e.an || ctx.an, acteur: e.titre ? ctx.acteur : (/(.+?)\s+dans\s*:?$/.exec(e.texte) || [])[1] || ctx.acteur }, sortie);
                });
            }
            Array.prototype.forEach.call(racine.children, function (n) {
                var tete = n.matches('h2,h3,h4,h5') ? n : n.matches('.mw-heading') ? n.querySelector('h2,h3,h4,h5') : null;
                if (tete) {
                    var niv = +tete.tagName.charAt(1);
                    titres[niv] = tete.textContent.trim(); titres.length = niv + 1;
                    chaine = titres.filter(Boolean).map(norm).join(' / ');
                    return;
                }
                if (!n.matches('ul, ol')) return;
                var doublage = /doublage|voix/.test(chaine) && !/voix francophones|voix francaises|voix quebecoises/.test(chaine);
                var filmo = /filmographie|cinema|television|courts? metrages?|longs? metrages?|series/.test(chaine);
                if (!doublage && !filmo) return;
                var l = [];
                parcourir(n, { an: null, acteur: '' }, l);
                l.forEach(function (e) {
                    e.cat = categorie(chaine);
                    (doublage ? res.voix : res.filmo).push(e);
                });
            });
            res.filmo = res.filmo.slice(0, 400);
            res.voix = res.voix.slice(0, 600);
            ecrireDepot(cle, res);
            return res;
        }).catch(function () { return { titre: titre, filmo: [], voix: [] }; });
    }

    /* Plus d'infos sur une personne : Wikidata (nationalité, taille, récompenses) et Wikipédia
       (anecdotes sourcées de sa biographie, voix françaises habituelles) */
    var SECTIONS_PERSONNE = { ok: /biographie|jeunesse|enfance|debuts|carriere|vie privee|vie personnelle|engagement|famille|formation|anecdote|autour|parcours|reconnaissance/, non: /filmographie|theatre|distinctions|notes|references|liens|voir aussi|bibliographie|discographie|television|clips|jeux video|doublage/ };
    function extrasActeur(el, pers, deja) {
        var sec = el.querySelector('.wf-ac-plus');
        if (!sec) return Promise.resolve(null);
        var donneesP = deja ? Promise.resolve(deja) : extrasFrais(pers);
        return donneesP.then(function (x) {
            if (x && el.isConnected) rendreExtras(sec, x.faits, x.w || { anec: [], voix: [] });
            return x;
        });
    }
    function extrasFrais(pers) {
        var qid = pers.wikidata || (pers.external_ids && pers.external_ids.wikidata_id);
        var titreP = pers.wikiFr ? Promise.resolve({ fr: pers.wikiFr }) : qid ? wikidata([qid], 'sitelinks').then(function (r) {
            var e = r.entities && r.entities[qid];
            return { fr: e && e.sitelinks && e.sitelinks.frwiki && e.sitelinks.frwiki.title };
        }).catch(function () { return {}; }) : Promise.resolve({});
        var faitsP = qid ? wikidata([qid], 'claims').then(function (r) {
            var e = r.entities && r.entities[qid];
            if (!e) return null;
            function vals(p) { return ((e.claims || {})[p] || []).map(function (c) { return c.mainsnak && c.mainsnak.datavalue && c.mainsnak.datavalue.value; }).filter(Boolean); }
            var pays = vals('P27').map(function (v) { return v.id; }).slice(0, 3);
            var prix = vals('P166').map(function (v) { return v.id; });
            var taille = vals('P2048')[0];
            var t = taille && taille.amount ? parseFloat(taille.amount) * (/Q11573$/.test(taille.unit) ? 100 : 1) : null;   // mètres → cm
            return wikidata(unique(pays.concat(prix.slice(0, 4))), 'labels').then(function (l) {
                function nomL(id) { var x = l.entities && l.entities[id]; return x && x.labels && x.labels.fr ? x.labels.fr.value : null; }
                return { pays: pays.map(nomL).filter(Boolean), prix: prix.length, prixNoms: unique(prix.slice(0, 4).map(nomL).filter(Boolean)), nominations: vals('P1411').length, taille: t && t > 100 && t < 250 ? Math.round(t) : null };
            });
        }).catch(function () { return null; }) : Promise.resolve(null);
        return Promise.all([titreP, faitsP]).then(function (r) {
            var titre = r[0].fr, faits = r[1];
            var wikiP = titre ? wikiApi('fr', { action: 'parse', page: titre, prop: 'text', redirects: 1, disableeditsection: 1, disabletoc: 1 }).then(function (x) {
                var h = x && x.parse && x.parse.text && x.parse.text['*'];
                if (!h) return { anec: [], voix: [] };
                var doc = new DOMParser().parseFromString(h, 'text/html');
                var racine = doc.querySelector('.mw-parser-output') || doc.body;
                racine.querySelectorAll('style, table, figure, .thumb, .infobox, .navbox, .bandeau, .mw-editsection, .noprint, .hatnote').forEach(function (z) { z.remove(); });
                var titres = [], section = '', garde = false, voixSec = false, anec = [], voix = [];
                Array.prototype.forEach.call(racine.children, function (n) {
                    var tete = n.matches('h2,h3,h4') ? n : n.matches('.mw-heading') ? n.querySelector('h2,h3,h4') : null;
                    if (tete) {
                        var niv = +tete.tagName.charAt(1);
                        titres[niv] = tete.textContent.trim(); titres.length = niv + 1; section = titres[niv];
                        var ch = titres.filter(Boolean).map(norm).join(' / ');
                        voixSec = /voix francophones|voix francaises|doublage/.test(ch);
                        garde = !voixSec && SECTIONS_PERSONNE.ok.test(ch) && !SECTIONS_PERSONNE.non.test(ch);
                        return;
                    }
                    var morceaux = n.matches('p') ? [n] : n.matches('ul') ? Array.prototype.slice.call(n.querySelectorAll(':scope > li')) : [];
                    morceaux.forEach(function (m) {
                        var a = !!m.querySelector('sup.reference, .reference');
                        var c = m.cloneNode(true);
                        c.querySelectorAll('sup, .reference').forEach(function (z) { z.remove(); });
                        var t = c.textContent.replace(/\[[^\]]*\]/g, '').replace(/\s+/g, ' ').trim();
                        if (voixSec && n.matches('p') && t.length > 30) voix.push(t);
                        else if (garde && a && t.length > 80) anec.push({ texte: t, section: section, spoil: false, source: 'Wikipédia', verifie: true });
                    });
                });
                return { anec: anec.slice(0, 14), voix: voix.slice(0, 3), titre: titre };
            }).catch(function () { return { anec: [], voix: [] }; }) : Promise.resolve({ anec: [], voix: [] });
            // Peu d'anecdotes en français : celles de Wikipédia en anglais (sourcées), traduites
            var enP = wikiP.then(function (w) {
                if (w.anec.length >= 4 || !qid) return w;
                return wikidata([qid], 'sitelinks').then(function (r) {
                    var e = r.entities && r.entities[qid];
                    var t = e && e.sitelinks && e.sitelinks.enwiki && e.sitelinks.enwiki.title;
                    if (!t) return w;
                    return wikiApi('en', { action: 'parse', page: t, prop: 'text', redirects: 1, disableeditsection: 1, disabletoc: 1 }).then(function (x) {
                        var h = x && x.parse && x.parse.text && x.parse.text['*'];
                        if (!h) return w;
                        var doc = new DOMParser().parseFromString(h, 'text/html');
                        var racine = doc.querySelector('.mw-parser-output') || doc.body;
                        var section = '', garde = false, l = [];
                        Array.prototype.forEach.call(racine.children, function (n) {
                            var tete = n.matches('h2,h3') ? n : n.matches('.mw-heading') ? n.querySelector('h2,h3') : null;
                            if (tete) { section = tete.textContent.trim(); garde = /early life|career|personal life|background|education|other work|activism|philanthropy/.test(norm(section)); return; }
                            if (!garde || !n.matches('p') || !n.querySelector('sup.reference')) return;
                            var c = n.cloneNode(true);
                            c.querySelectorAll('sup, .reference').forEach(function (z) { z.remove(); });
                            var tx = c.textContent.replace(/\[[^\]]*\]/g, '').replace(/\s+/g, ' ').trim();
                            if (tx.length > 80) l.push({ texte: tx, section: section });
                        });
                        l = l.slice(0, 10 - w.anec.length);
                        return traduire(l.map(function (a) { return a.texte; }).concat(l.map(function (a) { return a.section; }))).then(function (tr) {
                            l.forEach(function (a, i) { if (tr[i]) w.anec.push({ texte: tr[i], section: tr[l.length + i] || 'Carrière', source: 'Wikipédia (anglais), traduit', verifie: true }); });
                            return w;
                        });
                    });
                }).catch(function () { return w; });
            });
            return enP.then(function (w) { return { faits: faits, w: w }; });
        }).catch(function () { return null; });
    }
    function rendreExtras(sec, faits, w) {
        var lignes = [];
        if (faits) {
            if (faits.pays.length) lignes.push(['Nationalité', faits.pays.join(', ')]);
            if (faits.taille) lignes.push(['Taille', (faits.taille / 100).toFixed(2).replace('.', ',') + ' m']);
            if (faits.prix || faits.nominations) lignes.push(['Récompenses', (faits.prix ? faits.prix + ' prix' : '') + (faits.nominations ? (faits.prix ? ' · ' : '') + faits.nominations + ' nomination' + (faits.nominations > 1 ? 's' : '') : '') + (faits.prixNoms.length ? ' — dont ' + faits.prixNoms.slice(0, 3).join(', ') : '')]);
        }
        if (!lignes.length && !w.anec.length && !w.voix.length) return;
        sec.hidden = false;
        sec.innerHTML = (lignes.length ? '<div class="wf-fi-cadre wf-ac-faits"><span class="wf-fi-lab">En bref</span><dl>' + lignes.map(function (x) { return '<div><dt>' + esc(x[0]) + '</dt><dd>' + esc(x[1]) + '</dd></div>'; }).join('') + '</dl><small>Source : Wikidata</small></div>' : '') +
            (w.voix.length ? '<div class="wf-fi-cadre wf-ac-voix"><span class="wf-fi-lab">Voix françaises</span>' + w.voix.map(function (t) { return '<p>' + esc(t) + '</p>'; }).join('') + '<small>Source : Wikipédia</small></div>' : '') +
            (w.anec.length ? '<header class="wf-fi-tete"><span class="wf-fi-num">✦</span><h2>Le saviez-vous ?</h2>' + GRIFFE + '</header><div class="wf-fi-anec">' + w.anec.map(function (a) {
                return '<article class="wf-fi-carte"><span class="wf-fi-lab">' + esc(a.section) + '</span><p>' + esc(a.texte) + '</p>' +
                    '<button type="button" class="wf-fi-suite" hidden>Lire la suite</button>' +
                    '<small><span class="wf-fi-ok" title="Information sourcée">✓</span> ' + esc(a.source || 'Wikipédia') + '</small></article>';
            }).join('') + '</div>' : '');
        suites(sec);
        sec.addEventListener('click', function (e) {
            var s2 = e.target.closest('.wf-fi-suite');
            if (s2) { s2.closest('.wf-fi-carte').classList.add('wf-fi-ouverte'); s2.remove(); }
        });
    }

    /* Biographie absente en français sur TMDB : Wikipédia (français), sinon TMDB en anglais */
    function bioAilleurs(pers) {
        var q = pers.external_ids && pers.external_ids.wikidata_id;
        var wp = q ? wikidata([q], 'sitelinks').then(function (r) {
            var e = r.entities && r.entities[q];
            var t = e && e.sitelinks && e.sitelinks.frwiki && e.sitelinks.frwiki.title;
            if (!t) return null;
            return web('https://fr.wikipedia.org/api/rest_v1/page/summary/' + encodeURIComponent(t.replace(/ /g, '_'))).then(function (s) {
                return s && s.extract ? { texte: s.extract, source: 'Wikipédia', lien: 'https://fr.wikipedia.org/wiki/' + encodeURIComponent(t.replace(/ /g, '_')) } : null;
            });
        }).catch(function () { return null; }) : Promise.resolve(null);
        return wp.then(function (b) {
            if (b) return b;
            return tmdb('person/' + pers.id, { language: 'en-US' }).then(function (en) {
                if (!en || !en.biography) return null;
                // Biographie seulement en anglais : traduite, sinon pas affichée
                return traduire([en.biography]).then(function (tr) { return tr[0] ? { texte: tr[0], source: 'TMDB (anglais), traduit' } : null; });
            }).catch(function () { return null; });
        });
    }
    function age(naissance, fin) {
        if (!naissance) return '';
        var a = new Date(naissance), b = fin ? new Date(fin) : new Date();
        var n = b.getFullYear() - a.getFullYear() - ((b.getMonth() < a.getMonth() || (b.getMonth() === a.getMonth() && b.getDate() < a.getDate())) ? 1 : 0);
        return n + ' ans';
    }
    function afficherActeur(el, pers, bio, jfr) {
        var a = api();
        var photo = pers.profile_path ? IMG + 'h632' + pers.profile_path : pers.photo || (jfr.id ? a.getUrl('Items/' + jfr.id + '/Images/Primary', { maxWidth: 500 }) : null);
        var femme = pers.gender === 1;
        var metier = { Acting: femme ? 'Actrice' : 'Acteur', Directing: femme ? 'Réalisatrice' : 'Réalisateur', Writing: 'Scénariste', Production: femme ? 'Productrice' : 'Producteur', Sound: 'Musique', Camera: 'Image' }[pers.known_for_department] || pers.description || pers.known_for_department || '';
        var cc = pers.combined_credits || {};
        // Une ligne par œuvre (rôles regroupés), films et séries ; talk-shows et apparitions « Self » écartés
        var parOeuvre = {};
        function ajouter(c, metierC) {
            if (c.media_type !== 'movie' && c.media_type !== 'tv') return;
            if (c.media_type === 'tv' && (c.genre_ids || []).some(function (g) { return g === 10767 || g === 10763; })) return;
            if (/^(self|himself|herself|lui-même|elle-même)\b/i.test(c.character || '')) return;
            var k = c.media_type + c.id;
            var o = parOeuvre[k] || (parOeuvre[k] = {
                type: c.media_type, id: String(c.id), titre: c.title || c.name, original: c.original_title || c.original_name, date: c.release_date || c.first_air_date || '',
                affiche: c.poster_path ? IMG + 'w185' + c.poster_path : null, fond: c.backdrop_path, votes: c.vote_count || 0, roles: [], ep: 0
            });
            var r = metierC || c.character;
            if (r && o.roles.indexOf(r) < 0) o.roles.push(r);
            if (!metierC && (c.genre_ids || []).indexOf(16) >= 0) o.anim = true;   // film d'animation : un rôle de voix
            if (c.episode_count) o.ep = Math.max(o.ep, c.episode_count);
        }
        (cc.cast || []).forEach(function (c) { ajouter(c); });
        var jobsFr = { Director: 'Réalisation', Screenplay: 'Scénario', Writer: 'Scénario', Producer: 'Production', 'Executive Producer': 'Production', Novel: 'Roman', 'Original Music Composer': 'Musique', Creator: 'Création' };
        (cc.crew || []).forEach(function (c) { if (jobsFr[c.job]) ajouter(c, jobsFr[c.job]); });
        var oeuvres = Object.keys(parOeuvre).map(function (k) { return parOeuvre[k]; });
        var voix = [];   // rôles de doublage (Wikipédia)

        // Titres du serveur où Jellyfin connaît cette personne : toujours « dans WolfFlix »
        function poserJf(o, i) {
            o.jf = i.Id; o.vu = !!(i.UserData && i.UserData.Played); o.pc = (i.UserData && i.UserData.PlayedPercentage) || 0; o.img = i.ImageTags && i.ImageTags.Primary;
        }
        jfr.items.forEach(function (i) {
            var type = i.Type === 'Series' ? 'tv' : 'movie';
            var t = i.ProviderIds && (i.ProviderIds.Tmdb || i.ProviderIds.tmdb);
            var o = (t && parOeuvre[type + t]) || oeuvres.filter(function (x) {
                return x.type === type && !x.jf && Math.abs(parseInt(x.date, 10) - (i.ProductionYear || 0)) <= 1 && [x.titre, x.original].map(norm).indexOf(norm(i.Name)) >= 0;
            })[0];
            if (!o) {
                o = { type: type, id: t || ('jf' + i.Id), titre: i.Name, date: i.ProductionYear ? String(i.ProductionYear) : '', roles: [], ep: 0, votes: 0 };
                oeuvres.push(o);
            }
            poserJf(o, i);
        });
        /* Ce qui est sur le serveur : l'extension compare identifiants TMDB et titres + années (rapide) ;
           sans elle (version ancienne), la liste complète de la bibliothèque est lue dans le navigateur */
        function rapprocher() {
            var o1 = oeuvres.filter(function (o) { return !o.jf && !o.cherche; });
            var v1 = voix.filter(function (v) { return v.jf === undefined; });
            if (!o1.length && !v1.length) return Promise.resolve();
            o1.forEach(function (o) { o.cherche = true; });
            var demande = o1.map(function (o) {
                return { type: o.type, tmdb: /^\d+$/.test(o.id) ? o.id : null, titre: o.titre, original: o.original, annee: parseInt(o.date, 10) || null };
            }).concat(v1.map(function (v) {
                return { type: v.cat === 'Séries et télé' ? 'tv' : 'movie', titre: v.titre, annee: v.an || null };
            }));
            function poser(res) {
                o1.forEach(function (o, i) { var x = res[i]; if (x) { o.jf = x.id; o.vu = !!x.vu; o.pc = x.pc || 0; o.img = x.img ? '1' : ''; } });
                v1.forEach(function (v, i) { var x = res[o1.length + i]; v.jf = x ? x.id : null; v.vu = x ? !!x.vu : false; });
                if (el.isConnected) dessiner();
            }
            return poster('WolfFlix/Possede', { titres: demande }, 20000).then(function (r) {
                poser((r && r.titres) || []);
            }, function () {
                return bibliotheque().then(function (bib) {
                    poser(demande.map(function (d) {
                        var x = trouver(bib, { type: d.type, id: d.tmdb || '-', titre: d.titre, original: d.original, date: d.annee ? String(d.annee) : '' });
                        return x ? { id: x[0], vu: x[1], pc: x[2], img: x[3] } : null;
                    }));
                });
            });
        }
        function trier() { oeuvres.sort(function (x, y) { return (y.date || '9999').localeCompare(x.date || '9999'); }); }
        trier();
        var celebre = oeuvres.filter(function (o) { return o.fond; }).sort(function (x, y) { return y.votes - x.votes; })[0];

        var infos = [];
        if (pers.birthday) infos.push('Né' + (femme ? 'e' : '') + ' le ' + dateFr(pers.birthday) + (pers.place_of_birth ? ' à ' + pers.place_of_birth : '') + (pers.deathday ? '' : ' · ' + age(pers.birthday)));
        if (pers.deathday) infos.push('Mort' + (femme ? 'e' : '') + ' le ' + dateFr(pers.deathday) + ' · ' + age(pers.birthday, pers.deathday));
        var etat = { onglet: jfr.items.length ? 'biblio' : 'tout', cat: null };

        el.querySelector('.wf-ac').innerHTML =
            (celebre ? '<div class="wf-ac-fond" style="background-image:url(&quot;' + IMG + 'w1280' + celebre.fond + '&quot;)" aria-hidden="true"></div>' : '') +
            '<header class="wf-ac-tete padded-left padded-right">' +
            '<span class="wf-fi-anneau wf-ac-anneau"><span class="wf-fi-portrait">' + (photo ? '<img src="' + esc(photo) + '" alt="">' : '<b>' + esc(initiales(pers.name)) + '</b>') + '</span><i class="wf-fi-clou" aria-hidden="true"></i></span>' +
            '<div class="wf-ac-id"><p class="wf-page-surtitre">' + esc(metier) + '</p><h1 class="wf-page-titre">' + esc(pers.name) + '</h1>' + GRIFFE +
            infos.map(function (i) { return '<p class="wf-ac-info">' + esc(i) + '</p>'; }).join('') +
            '<div class="wf-ac-chiffres"></div>' +
            (jfr.id ? '<a class="wf-btn wf-btn-sec wf-ac-jf" href="' + lienItem(jfr.id) + '&wfnative=1">Fiche Jellyfin</a>' : '') +
            '</div></header>' +
            (bio ? '<section class="wf-ac-bio padded-left padded-right"><div class="wf-fi-cadre"><span class="wf-fi-lab">Biographie</span><p>' + esc(bio.texte).replace(/\n+/g, '</p><p>') + '</p>' +
                '<button type="button" class="wf-fi-suite">Lire la suite</button><small>Source : ' + (bio.lien ? '<a href="' + esc(bio.lien) + '" target="_blank" rel="noopener">' + esc(bio.source) + '</a>' : esc(bio.source)) + '</small></div></section>' : '') +
            '<section class="wf-ac-plus padded-left padded-right" hidden></section>' +
            '<section class="wf-ac-filmo padded-left padded-right"><header class="wf-fi-tete"><span class="wf-fi-num">✦</span><h2>Filmographie</h2>' + GRIFFE + '</header>' +
            '<div class="wf-ac-outils"><div class="wf-ac-onglets wf-ac-o-filmo"></div></div>' +
            '<h3 class="wf-ac-partie">Rôles à l’écran <small class="wf-ac-n-ecran"></small></h3><div class="wf-ac-liste wf-ac-l-ecran"></div>' +
            '<h3 class="wf-ac-partie">Rôles de voix <small class="wf-ac-n-voix"></small></h3><p class="wf-fi-credit">Animation, voix off et doublage.</p><div class="wf-ac-liste wf-ac-l-voix"></div>' +
            '<div class="wf-ac-voix" hidden><span class="wf-fi-lab">Doublages <span class="wf-fi-compte"></span></span>' +
            '<div class="wf-ac-onglets wf-ac-o-voix"></div><div class="wf-ac-liste-voix"></div><p class="wf-fi-credit">Rôles de doublage tirés de son article Wikipédia.</p></div></section>';

        function carte(o) {
            var img = o.jf && o.img ? a.getUrl('Items/' + o.jf + '/Images/Primary', o.img.length > 1 ? { maxWidth: 240, tag: o.img } : { maxWidth: 240 }) : o.affiche || null;
            var href = o.jf ? lienItem(o.jf) : /^\d+$/.test(o.id) ? 'https://www.themoviedb.org/' + o.type + '/' + o.id : null;
            var badge = o.vu ? '<span class="wf-ac-badge wf-vu">Vu</span>' : o.jf ? (o.pc ? '<span class="wf-ac-badge">Commencé</span>' : '<span class="wf-ac-badge wf-dispo">Dans WolfFlix</span>') : '<span class="wf-ac-badge wf-manque">Manquant</span>';
            var balise = href ? 'a' : 'div';
            return '<' + balise + ' class="wf-ac-oeuvre' + (o.jf ? '' : ' wf-absent') + '"' + (href ? ' href="' + href + '"' + (o.jf ? '' : ' target="_blank" rel="noopener"') : '') + '>' +
                '<span class="wf-ac-affiche">' + (img ? '<img src="' + esc(img) + '" alt="" loading="lazy" decoding="async">' : '<b>' + esc(o.titre) + '</b>') + badge + '</span>' +
                '<b class="wf-ac-titre">' + esc(o.titre) + '</b>' +
                '<span class="wf-ac-role">' + (o.date ? o.date.slice(0, 4) + ' · ' : '') + (o.type === 'tv' ? 'Série' : 'Film') + '</span>' +
                (o.roles && o.roles.length ? '<span class="wf-ac-role">' + esc(o.roles.slice(0, 2).map(roleFr).join(' / ')) + (o.ep ? ' · ' + o.ep + ' ép.' : '') + '</span>' : '') + '</' + balise + '>';
        }
        function estVoix(o) {
            if (o.anim && !(o.roles || []).some(function (r) { return /\b(live|archive|images d)/i.test(r || ''); })) return true;
            return !!(o.roles && o.roles.length) && o.roles.every(function (r) { return /\b(voice|voix|narrator|narrateur|narration)\b/i.test(r || ''); });
        }
        function ligneVoix(v) {
            var balise = v.jf ? 'a' : 'div';
            return '<' + balise + ' class="wf-ac-voix-l' + (v.jf ? ' wf-dispo' : '') + '"' + (v.jf ? ' href="' + lienItem(v.jf) + '"' : '') + '>' +
                '<span class="wf-ac-voix-an">' + (v.an || '') + '</span>' +
                '<span class="wf-ac-voix-t"><b>' + esc(v.titre) + '</b>' + (v.role || v.acteur ? '<small>' + esc([v.role, v.acteur ? 'voix de ' + v.acteur : ''].filter(Boolean).join(' · ')) + '</small>' : '') + '</span>' +
                (v.jf ? '<span class="wf-ac-badge ' + (v.vu ? 'wf-vu' : 'wf-dispo') + '">' + (v.vu ? 'Vu' : 'Dans WolfFlix') + '</span>' : '') + '</' + balise + '>';
        }
        function dessiner() {
            var dansBib = oeuvres.filter(function (o) { return o.jf; });
            var vus = dansBib.filter(function (o) { return o.vu; }).length;
            el.querySelector('.wf-ac-chiffres').innerHTML = '<span><b>' + oeuvres.length + '</b> films et séries</span><span><b>' + dansBib.length + '</b> dans WolfFlix</span><span><b>' + vus + '</b> vus</span>' +
                (voix.length ? '<span><b>' + voix.length + '</b> rôles de doublage</span>' : '');
            el.querySelector('.wf-ac-o-filmo').innerHTML =
                '<button type="button" class="wf-fi-onglet" data-onglet="biblio">Dans WolfFlix (' + dansBib.length + ')</button>' +
                '<button type="button" class="wf-fi-onglet" data-onglet="tout">Toute la filmographie (' + oeuvres.length + ')</button>' +
                '<button type="button" class="wf-fi-onglet" data-onglet="manque">Pas dans WolfFlix (' + (oeuvres.length - dansBib.length) + ')</button>';
            el.querySelector('.wf-ac-filmo').hidden = !oeuvres.length;
            var l = etat.onglet === 'biblio' ? dansBib : etat.onglet === 'manque' ? oeuvres.filter(function (o) { return !o.jf; }) : oeuvres;
            el.querySelectorAll('.wf-ac-o-filmo [data-onglet]').forEach(function (b) { b.classList.toggle('wf-actif', b.getAttribute('data-onglet') === etat.onglet); });
            // Deux parties : à l'écran / voix (tous ses rôles dans l'œuvre sont des voix)
            var ecran = l.filter(function (o) { return !estVoix(o); }), vx = l.filter(estVoix);
            el.querySelector('.wf-ac-n-ecran').textContent = '(' + ecran.length + ')';
            el.querySelector('.wf-ac-n-voix').textContent = '(' + (vx.length + voix.length) + ')';
            el.querySelector('.wf-ac-l-ecran').innerHTML = ecran.length ? ecran.map(carte).join('') : '<p class="wf-vide">Aucun rôle à l’écran ici.</p>';
            el.querySelector('.wf-ac-l-voix').innerHTML = vx.length ? vx.map(carte).join('') : '<p class="wf-vide">' + (voix.length ? 'Pas d’autre rôle de voix ici : ses doublages sont juste dessous.' : 'Aucun rôle de voix connu ici.') + '</p>';
            var sv = el.querySelector('.wf-ac-voix');
            if (voix.length) {
                sv.hidden = false;
                var cats = unique(voix.map(function (v) { return v.cat; }));
                if (!etat.cat || cats.indexOf(etat.cat) < 0) etat.cat = cats.indexOf('Jeux vidéo') >= 0 && cats.length === 1 ? 'Jeux vidéo' : cats[0];
                sv.querySelector('.wf-fi-compte').textContent = voix.length + ' rôles';
                sv.querySelector('.wf-ac-o-voix').innerHTML = cats.map(function (c) {
                    return '<button type="button" class="wf-fi-onglet' + (c === etat.cat ? ' wf-actif' : '') + '" data-cat="' + esc(c) + '">' + esc(c) + ' (' + voix.filter(function (v) { return v.cat === c; }).length + ')</button>';
                }).join('');
                var lv = voix.filter(function (v) { return v.cat === etat.cat; }).sort(function (x, y) { return (y.an || 0) - (x.an || 0); });
                sv.querySelector('.wf-ac-liste-voix').innerHTML = lv.map(ligneVoix).join('');
            }
        }
        dessiner();
        el.addEventListener('click', function (e) {
            var o = e.target.closest('[data-onglet]');
            if (o) { etat.onglet = o.getAttribute('data-onglet'); dessiner(); return; }
            var c = e.target.closest('[data-cat]');
            if (c) { etat.cat = c.getAttribute('data-cat'); dessiner(); return; }
            var s = e.target.closest('.wf-fi-suite');
            if (s) { s.closest('.wf-fi-cadre, .wf-fi-carte').classList.add('wf-fi-ouverte'); s.remove(); }
            var v = e.target.closest('.wf-fi-voile');
            if (v) { v.closest('.wf-fi-carte').classList.remove('wf-fi-spoil'); v.remove(); }
        });
        // Biographie courte : pas de bouton « Lire la suite »
        var b = el.querySelector('.wf-ac-bio .wf-fi-cadre');
        if (b && bio.texte.length < 700) { b.classList.add('wf-fi-ouverte'); var s2 = b.querySelector('.wf-fi-suite'); if (s2) s2.remove(); }

        return {
            rapprocher: rapprocher,
            /* Wikipédia : rôles absents de TMDB ajoutés à la filmographie, rôles de doublage dans « Ses voix » */
            wiki: function (w) {
                w.filmo.forEach(function (f) {
                    var type = f.cat === 'Séries et télé' ? 'tv' : 'movie';
                    var deja = oeuvres.some(function (o) {
                        return [o.titre, o.original].map(norm).indexOf(norm(f.titre)) >= 0 && (!f.an || !o.date || Math.abs(parseInt(o.date, 10) - f.an) <= 1);
                    });
                    if (!deja && (f.cat === 'Films' || f.cat === 'Séries et télé')) oeuvres.push({ type: type, id: 'wp', titre: f.titre, date: f.an ? String(f.an) : '', roles: f.role ? [f.role] : [], ep: 0, votes: 0 });
                });
                voix = w.voix.slice();
                trier();
                dessiner();
                rapprocher();
            }
        };
    }

    /* Un lien « Fiche Jellyfin » demande la page d'origine : on ne redirige pas */
    function passer() {
        if (/[?&]wfnative=1/.test(location.hash || '')) return;
        fiche();
    }
    window.addEventListener('hashchange', function () { pageActeur(); passer(); });
    window.addEventListener('wf-route', pageActeur);
    if (window.WolfFlix && window.WolfFlix.abonner) window.WolfFlix.abonner(passer);
    pageActeur();
    passer();

    window.WolfFlixFiche = { bibliotheque: bibliotheque };
})();
