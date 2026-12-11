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
    function json(chemin, params) { var a = api(); return a.getJSON(a.getUrl(chemin, params || {})); }
    function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
    function lienItem(id) { var a = api(); return '#/details?id=' + id + (a && a.serverId ? '&serverId=' + a.serverId() : ''); }
    function norm(s) { return String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim(); }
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
            return fetch(url, { credentials: 'omit' }).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); });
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

    /* Résultats déjà préparés (anecdotes, infos) : gardés 7 jours dans le navigateur */
    var DUREE = 7 * 864e5;
    function lireDepot(cle) {
        try {
            var v = JSON.parse(localStorage.getItem('wf-fiche:' + cle) || 'null');
            return v && Date.now() - v.t < DUREE ? v.d : null;
        } catch (e) { return null; }
    }
    function ecrireDepot(cle, d) {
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
            var titres = [], section = '', garde = false, distrib = false, sortie = [], voix = {}, ordre = [];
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
                    return;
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
            return { anecdotes: sortie.slice(0, 30), voix: voix };
        }).catch(function () { return { anecdotes: [], voix: {} }; });
    }

    /* Traduction en français (extension WolfFlix) ; null si impossible : on ne montre alors pas l'anglais */
    function traduire(textes) {
        if (!textes.length) return Promise.resolve([]);
        var a = api();
        return a.ajax({ type: 'POST', url: a.getUrl('WolfFlix/Traduire'), data: JSON.stringify({ textes: textes }), contentType: 'application/json', dataType: 'json' })
            .then(function (r) {
                var t = r && r.textes;
                return t && t.length === textes.length ? t.map(function (x, i) { return x && x !== textes[i] ? x : null; }) : textes.map(function () { return null; });
            }, function () { return textes.map(function () { return null; }); });
    }
    function anecdotesAllocine(id, serie) {
        if (!id) return Promise.resolve([]);
        return json('WolfFlix/Allocine', { id: id, serie: !!serie }).then(function (r) {
            var bruit = /synopsis|regarder|news|acteurs et actrices|infos? techniques?|si vous aimez|casting complet|vod|dvd|blu.?ray|bande.?annonce|critique|spectateurs|presse|seances/;
            return ((r && r.anecdotes) || []).filter(function (a) { return !bruit.test(norm(a.titre)); }).map(function (a) {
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
            var liens = e.sitelinks || {};
            var date = valeurs('P577').map(function (v) { return v.time; }).filter(Boolean).sort()[0];
            var res = {
                fr: liens.frwiki && liens.frwiki.title, en: liens.enwiki && liens.enwiki.title,
                allocine: valeurs('P1265')[0] || valeurs('P1267')[0] || null,
                budget: nombre('P2130'), recettes: nombre('P2142'), duree: nombre('P2047'),
                annee: date ? parseInt(date.replace(/^\+/, '').slice(0, 4), 10) : null,
                lieux: [], apres: [], prix: prix.length, nominations: noms.length, prixNoms: []
            };
            var tous = unique(lieux.concat(apres, prix.slice(0, 4)));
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
                // Noms seulement en anglais : traduits, sinon laissés de côté
                return traduire(anglais).then(function (tr) {
                    function fr(x) { if (typeof x === 'string') return x; var i = anglais.indexOf(x.en); return i >= 0 ? tr[i] : null; }
                    res.lieux = res.lieux.map(fr).filter(Boolean);
                    res.apres = res.apres.map(fr).filter(Boolean);
                    res.prixNoms = res.prixNoms.map(fr).filter(Boolean);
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

    /* ---------- Formats ---------- */
    var noms = {};
    function nomPays(c) { try { noms.p = noms.p || new Intl.DisplayNames(['fr'], { type: 'region' }); return noms.p.of(c); } catch (e) { return c; } }
    function nomLangue(c) { try { noms.l = noms.l || new Intl.DisplayNames(['fr'], { type: 'language' }); var n = noms.l.of(c); return n.charAt(0).toUpperCase() + n.slice(1); } catch (e) { return c; } }
    function argent(n) { return n ? new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'USD', maximumFractionDigits: 0, notation: n >= 1e6 ? 'compact' : 'standard' }).format(n) : ''; }
    function dateFr(d) { if (!d) return ''; var x = new Date(d); return isNaN(x) ? '' : x.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }); }
    function roman(n) { return ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII'][n] || String(n); }
    function initiales(n) { return String(n || '?').split(/\s+/).map(function (m) { return m.charAt(0); }).slice(0, 2).join('').toUpperCase(); }

    var GRIFFE = '<svg class="wf-fi-griffe" viewBox="0 0 160 12" aria-hidden="true"><path d="M2 6C50 1 110 1 158 4" stroke="currentColor" stroke-width="1.8" fill="none" stroke-linecap="round"/><path d="M26 10C70 7 115 7 146 8" stroke="currentColor" stroke-width="1.1" fill="none" stroke-linecap="round" opacity=".55"/></svg>';
    function titreSection(n, titre, extra) {
        return '<header class="wf-fi-tete"><span class="wf-fi-num">' + roman(n) + '</span><h2>' + esc(titre) + '</h2>' + GRIFFE + (extra || '') + '</header>';
    }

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

    function construire(p, item) {
        var type = item.Type === 'Series' ? 'tv' : 'movie';
        var bloc = document.createElement('div');
        bloc.id = 'wf-fiche';
        bloc.setAttribute('data-id', item.Id);
        bloc.innerHTML = '<nav class="wf-fi-onglets" aria-label="Sections de la fiche"></nav>' +
            '<div class="wf-fi-corps"><p class="wf-fi-attente">Recherche de toutes les infos…</p></div>';
        var hote = p.querySelector('.detailPageSecondaryContainer');
        if (!hote) return;
        var saisons = hote.querySelector('#childrenCollapsible');
        if (item.Type === 'Series' && saisons && saisons.nextSibling) hote.insertBefore(bloc, saisons.nextSibling);
        else hote.insertBefore(bloc, hote.firstChild);

        idTmdb(item).then(function (t) {
            if (!t) return [null, null];
            return Promise.all([donneesTmdb(type, t).catch(function () { return null; }), Promise.resolve(t)]);
        }).then(function (r) {
            var d = r[0];
            if (!bloc.isConnected) return;
            if (d) logo(p, item, d);
            var cast = distribution(item, d, type);
            var wiki = d && d.external_ids && d.external_ids.wikidata_id;
            var cle = type + ':' + (r[1] || item.Id);
            remplir(p, bloc, item, d, type, cast);
            // Photos manquantes : Wikidata
            var sansPhoto = cast.acteurs.filter(function (c) { return !c.photo && c.tmdb; }).slice(0, 60).map(function (c) { return c.tmdb; });
            photosWikidata(sansPhoto).then(function (ph) {
                cast.acteurs.forEach(function (c) { if (!c.photo && ph[c.tmdb]) c.photo = ph[c.tmdb]; });
                bloc.querySelectorAll('.wf-fi-portrait[data-tmdb]').forEach(function (el) {
                    var u = ph[el.getAttribute('data-tmdb')];
                    if (u && !el.querySelector('img')) el.innerHTML = '<img src="' + esc(u) + '" alt="" loading="lazy" decoding="async">';
                });
            });
            // Anecdotes (AlloCiné, Wikipédia sourcé, anglais traduit), voix françaises, infos Wikidata (gardées 7 jours)
            var depot = lireDepot('v3:' + cle);
            var castingWd = [];
            (depot ? Promise.resolve(depot) : infosWikidata(wiki).then(function (wd) {
                var titreFr = wd && wd.fr, titreEn = wd && wd.en;
                return Promise.all([
                    anecdotesAllocine(wd && wd.allocine, type === 'tv'),
                    titreFr ? lireWiki('fr', titreFr) : Promise.resolve({ anecdotes: [], voix: {} }),
                    castWikidata(wiki)
                ]).then(function (r2) {
                    castingWd = r2[2];
                    var liste = r2[0].concat(r2[1].anecdotes);
                    if (liste.length >= 6 || !titreEn) return [liste, r2[1].voix];
                    // Peu d'anecdotes en français : celles de Wikipédia en anglais, traduites
                    return lireWiki('en', titreEn).then(function (en) {
                        var choix = en.anecdotes.slice(0, Math.max(0, 16 - liste.length));
                        return traduire(choix.map(function (x) { return x.texte; }).concat(choix.map(function (x) { return x.section; }))).then(function (tr) {
                            choix.forEach(function (x, i) {
                                if (!tr[i]) return;   // pas de traduction : on ne montre pas l'anglais
                                liste.push({ texte: tr[i], section: tr[choix.length + i] || 'Production', spoil: x.spoil || estSpoil(tr[i], ''), source: x.source, verifie: true });
                            });
                            return [liste, r2[1].voix];
                        });
                    });
                }).then(function (r3) {
                    // Sans doublons (même début de texte)
                    var vus = {};
                    var anec = r3[0].filter(function (x) { var k = cleTexte(x.texte); if (vus[k]) return false; vus[k] = 1; return true; }).slice(0, 36);
                    var res = { wd: wd, anecdotes: anec, voix: r3[1], casting: castingWd, wikiFr: titreFr, wikiEn: titreEn };
                    ecrireDepot('v3:' + cle, res);
                    return res;
                });
            })).then(function (res) {
                if (!bloc.isConnected) return;
                completerDistribution(bloc, cast, res.casting || [], res.voix || {});
                voixFrancaises(bloc, cast, res.voix || {});
                anecdotes(bloc, res);
                return technique(bloc, item, d, type, res.wd);
            }).then(function () { if (bloc.isConnected) onglets(p, bloc); });
        });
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

    /* Acteurs absents de TMDB : ajoutés depuis Wikidata et la distribution de Wikipédia */
    function completerDistribution(bloc, cast, casting, voix) {
        var sec = bloc.querySelector('#wf-fi-distribution');
        if (!sec) return;
        var nouveaux = [];
        casting.forEach(function (c) {
            var k = norm(c.nom);
            var deja = cast.parNom[k];
            if (deja) { if (!deja.photo && c.photo) deja.photo = c.photo; if (!deja.tmdb && c.tmdb) deja.tmdb = c.tmdb; return; }
            var x = { nom: c.nom, tmdb: c.tmdb, photo: c.photo, role: '' };
            cast.parNom[k] = x; cast.acteurs.push(x); nouveaux.push(x);
        });
        (voix._ordre || []).forEach(function (k) {
            if (cast.parNom[k]) return;
            var v = voix[k];
            var x = { nom: v.nom, role: '', roleFr: v.role };
            cast.parNom[k] = x; cast.acteurs.push(x); nouveaux.push(x);
        });
        if (!nouveaux.length) return;
        var compte = sec.querySelector('.wf-fi-compte');
        if (compte) compte.textContent = cast.acteurs.length + ' acteurs';
        var tout = sec.querySelector('.wf-fi-tout');
        if (tout) tout.textContent = 'Toute la distribution (' + cast.acteurs.length + ')';
        else sec.querySelector('.wf-fi-grille').insertAdjacentHTML('beforeend', nouveaux.map(function (x) { return portrait(x); }).join(''));
    }

    /* Voix françaises (section « Distribution » de Wikipédia) : rôle en français et bouton « Voix françaises » */
    function voixFrancaises(bloc, cast, voix) {
        var sec = bloc.querySelector('#wf-fi-distribution');
        if (!sec) return;
        var n = 0;
        cast.acteurs.forEach(function (c) {
            var v = voix[norm(c.nom)];
            if (!v) return;
            if (v.role && v.role.length < 80) c.roleFr = v.role;
            if (v.vf) { c.vf = v.vf; n++; }
        });
        sec.querySelectorAll('.wf-fi-acteur[data-nom]').forEach(function (el) {
            var c = cast.parNom[el.getAttribute('data-nom')];
            if (!c) return;
            var r = el.querySelector('.wf-fi-role');
            if (c.roleFr && r) r.textContent = c.roleFr;
            if (c.vf && !el.querySelector('.wf-fi-vf')) el.insertAdjacentHTML('beforeend', blocVoix(c.vf));
        });
        if (!n) return;
        var tete = sec.querySelector('.wf-fi-tete');
        if (tete && !tete.querySelector('.wf-fi-btn-vf')) {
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
        ((credits && credits.cast) || []).forEach(function (c) {
            var g = parNom[norm(c.name)];
            var role = type === 'tv' ? (c.roles || []).map(function (r) { return r.character; }).filter(Boolean).slice(0, 2).join(' / ') : c.character;
            var ep = type === 'tv' ? c.total_episode_count : 0;
            acteurs.push({
                nom: c.name, role: role || (g && g.Role) || '', tmdb: String(c.id), jf: g && g.Id, ep: ep,
                photo: photoJf(g) || (c.profile_path ? IMG + 'w185' + c.profile_path : null)
            });
            vus[norm(c.name)] = 1;
        });
        // Les acteurs connus de Jellyfin mais pas de TMDB sont gardés
        gens.forEach(function (g) {
            if ((g.Type === 'Actor' || g.Type === 'GuestStar') && !vus[norm(g.Name)]) {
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

    var MONTRES = 18;
    function remplir(p, bloc, item, d, type, cast) {
        var corps = bloc.querySelector('.wf-fi-corps');
        var html2 = '';
        var n = 1;
        if (cast.acteurs.length) {
            p.classList.add('wf-fi-distrib');
            html2 += '<section class="wf-fi-section wf-fi-s-distrib" id="wf-fi-distribution" data-onglet="Distribution">' + scene(0) +
                titreSection(n++, 'Distribution', '<span class="wf-fi-compte">' + cast.acteurs.length + ' acteur' + (cast.acteurs.length > 1 ? 's' : '') + '</span>') +
                '<div class="wf-fi-grille">' + cast.acteurs.map(function (x, i) { return i < MONTRES ? portrait(x) : ''; }).join('') + '</div>' +
                (cast.acteurs.length > MONTRES ? '<button type="button" class="wf-btn wf-btn-sec wf-fi-tout">Toute la distribution (' + cast.acteurs.length + ')</button>' : '') +
                '</section>';
        }
        if (cast.equipe.length) {
            html2 += '<section class="wf-fi-section wf-fi-s-equipe" id="wf-fi-equipe" data-onglet="Équipe">' +
                titreSection(n++, item.Type === 'Series' ? 'Création et équipe' : 'Équipe du film') +
                '<div class="wf-fi-equipe">' + cast.equipe.map(function (e) {
                    return '<div class="wf-fi-metier"><span class="wf-fi-lab">' + esc(e.titre) + '</span>' + e.gens.map(function (g) {
                        return '<a class="wf-fi-membre" href="' + lienPersonne(g) + '"><span class="wf-fi-mini">' + (g.photo ? '<img src="' + esc(g.photo) + '" alt="" loading="lazy" decoding="async">' : '<b>' + esc(initiales(g.nom)) + '</b>') + '</span>' + esc(g.nom) + '</a>';
                    }).join('') + '</div>';
                }).join('') + '</div></section>';
        }
        html2 += '<section class="wf-fi-section wf-fi-s-anecdotes" id="wf-fi-anecdotes" data-onglet="Le saviez-vous ?" hidden>' + scene(1) + titreSection(n++, 'Le saviez-vous ?') + '<div class="wf-fi-anec"></div></section>';
        html2 += '<section class="wf-fi-section wf-fi-s-technique" id="wf-fi-technique" data-onglet="Production" hidden>' + scene(2) + titreSection(n++, item.Type === 'Series' ? 'Production et diffusion' : 'Fiche technique') + '<div class="wf-fi-infos"></div></section>';
        corps.innerHTML = html2;

        // Images du film fondues dans le décor des sections (pas de galerie)
        var fonds = d && d.images && d.images.backdrops ? d.images.backdrops.filter(function (b) { return !b.iso_639_1; }) : [];
        if (fonds.length < 4 && d && d.images && d.images.backdrops) fonds = d.images.backdrops;
        fonds = fonds.slice(1, 4);
        var petit = window.matchMedia('(max-width: 800px)').matches;
        var scenes = corps.querySelectorAll('.wf-fi-scene');
        var io = 'IntersectionObserver' in window ? new IntersectionObserver(function (es) {
            es.forEach(function (e) {
                if (!e.isIntersecting) return;
                var s = e.target;
                io.unobserve(s);
                var u = s.getAttribute('data-src');
                if (!u) return;
                var img = new Image();
                img.onload = function () { s.style.backgroundImage = 'url("' + u + '")'; s.classList.add('wf-vu'); };
                img.src = u;
            });
        }, { rootMargin: '400px 0px' }) : null;
        scenes.forEach(function (s, i) {
            var f = fonds[i % Math.max(1, fonds.length)];
            if (!f || (petit && i > 0)) { s.remove(); return; }
            s.setAttribute('data-src', IMG + (petit ? 'w780' : 'w1280') + f.file_path);
            if (io) io.observe(s); else s.style.backgroundImage = 'url("' + s.getAttribute('data-src') + '")';
        });

        var btn = corps.querySelector('.wf-fi-tout');
        if (btn) btn.addEventListener('click', function () {
            corps.querySelector('.wf-fi-grille').insertAdjacentHTML('beforeend', cast.acteurs.slice(MONTRES).map(function (x) { return portrait(x); }).join(''));
            btn.remove();
        });
        onglets(p, bloc);
    }
    function scene(i) { return '<div class="wf-fi-scene wf-fi-scene-' + i + '" aria-hidden="true"></div>'; }

    function anecdotes(bloc, res) {
        var sec = bloc.querySelector('#wf-fi-anecdotes');
        if (!sec) return;
        var liste = (res && res.anecdotes) || [];
        if (!liste.length) { sec.remove(); return; }
        sec.hidden = false;
        var source = res.wikiFr ? 'https://fr.wikipedia.org/wiki/' + encodeURIComponent(res.wikiFr.replace(/ /g, '_')) : res.wikiEn ? 'https://en.wikipedia.org/wiki/' + encodeURIComponent(res.wikiEn.replace(/ /g, '_')) : null;
        sec.querySelector('.wf-fi-anec').innerHTML = liste.map(function (a) {
            return '<article class="wf-fi-carte' + (a.spoil ? ' wf-fi-spoil' : '') + '">' +
                '<span class="wf-fi-lab">' + esc(a.section) + '</span>' +
                '<p>' + esc(a.texte) + '</p>' +
                (a.texte.length > 420 ? '<button type="button" class="wf-fi-suite">Lire la suite</button>' : '') +
                '<small>' + (a.verifie ? '<span class="wf-fi-ok" title="Information sourcée">✓</span> ' : '') + esc(a.source) + '</small>' +
                (a.spoil ? '<button type="button" class="wf-fi-voile"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 12s3.6-6.5 10-6.5S22 12 22 12s-3.6 6.5-10 6.5S2 12 2 12zM12 9a3 3 0 1 0 0 6a3 3 0 1 0 0-6M4 4l16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg><b>Attention, risque de spoil</b><span>Clique pour lire l’anecdote</span></button>' : '') +
                '</article>';
        }).join('') + '<p class="wf-fi-credit">Seules les informations sourcées sont gardées : secrets de tournage d’AlloCiné, paragraphes de Wikipédia appuyés par une référence' +
            (source ? ' (<a href="' + esc(source) + '" target="_blank" rel="noopener">article Wikipédia</a>, licence CC BY-SA)' : '') + '. Les textes anglais sont traduits.</p>';
        sec.addEventListener('click', function (e) {
            var v = e.target.closest('.wf-fi-voile');
            if (v) { v.closest('.wf-fi-carte').classList.remove('wf-fi-spoil'); v.remove(); return; }
            var s = e.target.closest('.wf-fi-suite');
            if (s) { s.closest('.wf-fi-carte').classList.add('wf-fi-ouverte'); s.remove(); }
        });
    }

    /* Fiche technique : TMDB et Wikidata comparés ; ✓ quand les deux sources sont d'accord */
    function technique(bloc, item, d, type, wd) {
        var sec = bloc.querySelector('#wf-fi-technique');
        if (!sec) return Promise.resolve();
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
            }
            l('Pays', (d.production_countries || []).map(function (c) { return nomPays(c.iso_3166_1); }).join(', '));
            l('Langue originale', d.original_language ? nomLangue(d.original_language) : '');
            l('Sociétés', (d.production_companies || []).map(function (c) { return c.name; }).slice(0, 4).join(', '));
            if (d.belongs_to_collection) l('Saga', d.belongs_to_collection.name);
            var bw = usd && usd(wd.budget), rw = usd && usd(wd.recettes);
            l('Budget', argent(d.budget || bw), d.budget && bw ? proche(d.budget, bw, 0.12) : undefined, d.budget && bw && !proche(d.budget, bw, 0.12) ? 'Wikidata : ' + argent(bw) : '');
            l('Recettes mondiales', argent(d.revenue || rw), d.revenue && rw ? proche(d.revenue, rw, 0.15) : undefined, d.revenue && rw && !proche(d.revenue, rw, 0.15) ? 'Wikidata : ' + argent(rw) : '');
        } else {
            l('Studios', (item.Studios || []).map(function (x) { return x.Name; }).join(', '));
        }
        if (wd) {
            l('D’après', wd.apres.join(', '));
            l('Lieux de tournage', wd.lieux.join(', '));
            if (wd.prix) l('Récompenses', wd.prix + ' prix' + (wd.nominations ? ' · ' + wd.nominations + ' nomination' + (wd.nominations > 1 ? 's' : '') : '') + (wd.prixNoms.length ? ' — dont ' + unique(wd.prixNoms).slice(0, 3).join(', ') : ''));
            else if (wd.nominations) l('Récompenses', wd.nominations + ' nomination' + (wd.nominations > 1 ? 's' : ''));
        }
        if (!lignes.length) { sec.remove(); return Promise.resolve(); }
        // Mots-clés TMDB (en anglais) : traduits, sinon pas affichés
        var mots = d && d.keywords ? (d.keywords.keywords || d.keywords.results || []).slice(0, 14).map(function (k) { return k.name; }) : [];
        return traduire(mots).then(function (tr) {
            var motsFr = unique(tr.filter(Boolean).map(function (m) { return m.charAt(0).toUpperCase() + m.slice(1); }));
            sec.hidden = false;
            var confirme = lignes.some(function (x) { return x.ok === true; });
            sec.querySelector('.wf-fi-infos').innerHTML = '<div class="wf-fi-cadre"><dl>' + lignes.map(function (x) {
                return '<div><dt>' + esc(x.k) + '</dt><dd>' + esc(x.v) +
                    (x.ok === true ? ' <span class="wf-fi-ok" title="Confirmé par deux sources (TMDB et Wikidata)">✓</span>' : '') +
                    (x.ok === false ? ' <span class="wf-fi-doute" title="Les sources ne sont pas d’accord">⚠</span><small class="wf-fi-autre">' + esc(x.autre) + '</small>' : '') +
                    '</dd></div>';
            }).join('') + '</dl>' +
                '<small>Sources : TMDB, Wikidata' + (confirme ? ' · <span class="wf-fi-ok">✓</span> confirmé par les deux' : '') + '</small></div>' +
                (motsFr.length ? '<div class="wf-fi-mots">' + motsFr.map(function (m) { return '<span>' + esc(m) + '</span>'; }).join('') + '</div>' : '');
        });
    }

    /* Onglets en lame : chaque section, plus la saga si la fiche en a une */
    function onglets(p, bloc) {
        var nav = bloc.querySelector('.wf-fi-onglets');
        if (!nav) return;
        var cibles = Array.prototype.filter.call(bloc.querySelectorAll('.wf-fi-section'), function (s) { return !s.hidden; })
            .map(function (s) { return [s.id, s.getAttribute('data-onglet')]; });
        var saga = p.querySelector('#collectionsCollapsible:not(.hide)');
        if (saga) { saga.id = saga.id || 'collectionsCollapsible'; cibles.push([saga.id, (saga.querySelector('.sectionTitle') || {}).textContent || 'Saga']); }
        nav.innerHTML = cibles.map(function (c) { return '<button type="button" class="wf-fi-onglet" data-cible="' + esc(c[0]) + '">' + esc(c[1]) + '</button>'; }).join('');
        if (!nav.getAttribute('data-ok')) {
            nav.setAttribute('data-ok', '1');
            nav.addEventListener('click', function (e) {
                var b = e.target.closest('[data-cible]');
                var c = b && document.getElementById(b.getAttribute('data-cible'));
                if (c) c.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
            });
        }
    }

    /* ---------- Fiche acteur ---------- */
    function versActeur(item) {
        var t = item.ProviderIds && (item.ProviderIds.Tmdb || item.ProviderIds.tmdb);
        if (t) location.replace('#/home?wf=acteur&tmdb=' + t + '&jf=' + item.Id);
    }
    function hautEntete() {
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
        bibliotheque();   // prépare la liste du serveur pendant ce temps
        // Personne connue seulement par son nom (comédien de doublage…) : recherche sur TMDB
        var idP = tm ? Promise.resolve(tm[1]) : !nom ? Promise.resolve(null) : tmdb('search/person', { query: nom, language: 'fr-FR' }).then(function (r) {
            var l = (r && r.results) || [];
            var exact = l.filter(function (x) { return norm(x.name) === norm(nom); });
            var p = exact.sort(function (x, y) { return (y.popularity || 0) - (x.popularity || 0); })[0];
            return p ? String(p.id) : null;
        }).catch(function () { return null; });
        idP.then(function (id) {
            if (!el.isConnected) return;
            if (!id) return acteurSansTmdb(el, nom);
            return Promise.all([
                tmdb('person/' + id, { language: 'fr-FR', append_to_response: 'combined_credits,external_ids,images' }),
                bibliotheque()
            ]).then(function (r) {
                if (!el.isConnected) return;
                var pers = r[0], bib = r[1];
                var bioP = pers.biography && pers.biography.length > 250 ? Promise.resolve({ texte: pers.biography, source: 'TMDB' }) : bioAilleurs(pers).then(function (b) {
                    return b || (pers.biography ? { texte: pers.biography, source: 'TMDB' } : null);
                });
                var lieu = pers.place_of_birth ? traduire([pers.place_of_birth]) : Promise.resolve([null]);
                return Promise.all([bioP, lieu]).then(function (x) {
                    if (x[1][0]) pers.place_of_birth = x[1][0];
                    if (el.isConnected) afficherActeur(el, pers, bib, x[0], jf && jf[1]);
                });
            });
        }).catch(function () {
            if (!el.isConnected) return;
            if (nom) return acteurSansTmdb(el, nom);
            el.querySelector('.wf-ac').innerHTML = '<p class="wf-vide padded-left">Impossible de charger la fiche : l’extension WolfFlix 0.13 (ou plus récente) et une clé TMDB sont nécessaires (Tableau de bord → WolfFlix).</p>';
        });
    }

    /* Personne absente de TMDB : fiche faite avec Wikipédia (français) */
    function acteurSansTmdb(el, nom) {
        return web('https://fr.wikipedia.org/api/rest_v1/page/summary/' + encodeURIComponent(nom.replace(/ /g, '_'))).then(function (s) {
            if (!s || !s.extract || s.type === 'disambiguation') throw new Error('rien');
            return s;
        }).then(function (s) {
            if (!el.isConnected) return;
            var lien = 'https://fr.wikipedia.org/wiki/' + encodeURIComponent(s.title.replace(/ /g, '_'));
            el.querySelector('.wf-ac').innerHTML = '<header class="wf-ac-tete padded-left padded-right">' +
                '<span class="wf-fi-anneau wf-ac-anneau"><span class="wf-fi-portrait">' + (s.thumbnail ? '<img src="' + esc(s.thumbnail.source) + '" alt="">' : '<b>' + esc(initiales(nom)) + '</b>') + '</span><i class="wf-fi-clou" aria-hidden="true"></i></span>' +
                '<div class="wf-ac-id"><p class="wf-page-surtitre">' + esc(s.description || 'Personne') + '</p><h1 class="wf-page-titre">' + esc(s.title) + '</h1>' + GRIFFE + '</div></header>' +
                '<section class="wf-ac-bio padded-left padded-right"><div class="wf-fi-cadre wf-fi-ouverte"><span class="wf-fi-lab">Biographie</span><p>' + esc(s.extract) + '</p><small>Source : <a href="' + esc(lien) + '" target="_blank" rel="noopener">Wikipédia</a></small></div></section>' +
                '<section class="wf-ac-plus padded-left padded-right" hidden></section>';
            extrasActeur(el, { wikiFr: s.title, wikidata: s.wikibase_item });
        }).catch(function () {
            if (el.isConnected) el.querySelector('.wf-ac').innerHTML = '<p class="wf-vide padded-left">Aucune fiche trouvée pour « ' + esc(nom) + ' » (ni TMDB, ni Wikipédia).</p>';
        });
    }

    /* Plus d'infos sur une personne : Wikidata (nationalité, taille, récompenses) et Wikipédia
       (anecdotes sourcées de sa biographie, voix françaises habituelles) */
    var SECTIONS_PERSONNE = { ok: /biographie|jeunesse|enfance|debuts|carriere|vie privee|vie personnelle|engagement|famille|formation|anecdote|autour|parcours|reconnaissance/, non: /filmographie|theatre|distinctions|notes|references|liens|voir aussi|bibliographie|discographie|television|clips|jeux video/ };
    function extrasActeur(el, pers) {
        var sec = el.querySelector('.wf-ac-plus');
        if (!sec) return;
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
        Promise.all([titreP, faitsP]).then(function (r) {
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
            return wikiP.then(function (w) {
                if (!el.isConnected) return;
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
                            (a.texte.length > 420 ? '<button type="button" class="wf-fi-suite">Lire la suite</button>' : '') +
                            '<small><span class="wf-fi-ok" title="Information sourcée">✓</span> Wikipédia</small></article>';
                    }).join('') + '</div>' : '');
                sec.addEventListener('click', function (e) {
                    var s2 = e.target.closest('.wf-fi-suite');
                    if (s2) { s2.closest('.wf-fi-carte').classList.add('wf-fi-ouverte'); s2.remove(); }
                });
            });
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
    function afficherActeur(el, pers, bib, bio, jf) {
        var a = api();
        var photo = pers.profile_path ? IMG + 'h632' + pers.profile_path : (jf ? a.getUrl('Items/' + jf + '/Images/Primary', { maxWidth: 500 }) : null);
        var femme = pers.gender === 1;
        var metier = { Acting: femme ? 'Actrice' : 'Acteur', Directing: femme ? 'Réalisatrice' : 'Réalisateur', Writing: femme ? 'Scénariste' : 'Scénariste', Production: femme ? 'Productrice' : 'Producteur', Sound: 'Musique', Camera: 'Image' }[pers.known_for_department] || pers.known_for_department || '';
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
                affiche: c.poster_path, fond: c.backdrop_path, pop: c.popularity || 0, votes: c.vote_count || 0, roles: [], ep: 0
            });
            var r = metierC || c.character;
            if (r && o.roles.indexOf(r) < 0) o.roles.push(r);
            if (c.episode_count) o.ep = Math.max(o.ep, c.episode_count);
        }
        (cc.cast || []).forEach(function (c) { ajouter(c); });
        var jobsFr = { Director: 'Réalisation', Screenplay: 'Scénario', Writer: 'Scénario', Producer: 'Production', 'Executive Producer': 'Production', Novel: 'Roman', 'Original Music Composer': 'Musique', Creator: 'Création' };
        (cc.crew || []).forEach(function (c) { if (jobsFr[c.job]) ajouter(c, jobsFr[c.job]); });
        var oeuvres = Object.keys(parOeuvre).map(function (k) { return parOeuvre[k]; });
        oeuvres.forEach(function (o) {
            var x = trouver(bib, o);
            o.jf = x ? x[0] : null; o.vu = x ? !!x[1] : false; o.pc = x ? x[2] : 0; o.img = x ? x[3] : '';
        });
        oeuvres.sort(function (x, y) { return (y.date || '9999').localeCompare(x.date || '9999'); });
        var dansBib = oeuvres.filter(function (o) { return o.jf; });
        var vus = dansBib.filter(function (o) { return o.vu; }).length;
        var celebre = oeuvres.filter(function (o) { return o.fond; }).sort(function (x, y) { return y.votes - x.votes; })[0];

        var infos = [];
        if (pers.birthday) infos.push('Né' + (femme ? 'e' : '') + ' le ' + dateFr(pers.birthday) + (pers.place_of_birth ? ' à ' + pers.place_of_birth : '') + (pers.deathday ? '' : ' · ' + age(pers.birthday)));
        if (pers.deathday) infos.push('Mort' + (femme ? 'e' : '') + ' le ' + dateFr(pers.deathday) + ' · ' + age(pers.birthday, pers.deathday));
        var etat = { onglet: dansBib.length ? 'biblio' : 'tout', role: 'tous' };

        el.querySelector('.wf-ac').innerHTML =
            (celebre ? '<div class="wf-ac-fond" style="background-image:url(&quot;' + IMG + 'w1280' + celebre.fond + '&quot;)" aria-hidden="true"></div>' : '') +
            '<header class="wf-ac-tete padded-left padded-right">' +
            '<span class="wf-fi-anneau wf-ac-anneau"><span class="wf-fi-portrait">' + (photo ? '<img src="' + esc(photo) + '" alt="">' : '<b>' + esc(initiales(pers.name)) + '</b>') + '</span><i class="wf-fi-clou" aria-hidden="true"></i></span>' +
            '<div class="wf-ac-id"><p class="wf-page-surtitre">' + esc(metier) + '</p><h1 class="wf-page-titre">' + esc(pers.name) + '</h1>' + GRIFFE +
            infos.map(function (i) { return '<p class="wf-ac-info">' + esc(i) + '</p>'; }).join('') +
            '<div class="wf-ac-chiffres"><span><b>' + oeuvres.length + '</b> films et séries</span><span><b>' + dansBib.length + '</b> dans WolfFlix</span><span><b>' + vus + '</b> vus</span></div>' +
            (jf ? '<a class="wf-btn wf-btn-sec wf-ac-jf" href="' + lienItem(jf) + '&wfnative=1">Fiche Jellyfin</a>' : '') +
            '</div></header>' +
            (bio ? '<section class="wf-ac-bio padded-left padded-right"><div class="wf-fi-cadre"><span class="wf-fi-lab">Biographie</span><p>' + esc(bio.texte).replace(/\n+/g, '</p><p>') + '</p>' +
                '<button type="button" class="wf-fi-suite">Lire la suite</button><small>Source : ' + (bio.lien ? '<a href="' + esc(bio.lien) + '" target="_blank" rel="noopener">' + esc(bio.source) + '</a>' : esc(bio.source)) + '</small></div></section>' : '') +
            '<section class="wf-ac-plus padded-left padded-right" hidden></section>' +
            '<section class="wf-ac-filmo padded-left padded-right">' +
            '<div class="wf-ac-outils"><div class="wf-ac-onglets">' +
            '<button type="button" class="wf-fi-onglet" data-onglet="biblio">Dans WolfFlix (' + dansBib.length + ')</button>' +
            '<button type="button" class="wf-fi-onglet" data-onglet="tout">Toute la filmographie (' + oeuvres.length + ')</button>' +
            '<button type="button" class="wf-fi-onglet" data-onglet="manque">Pas dans WolfFlix (' + (oeuvres.length - dansBib.length) + ')</button></div></div>' +
            '<div class="wf-ac-liste"></div></section>';

        function carte(o) {
            var img = o.jf && o.img ? a.getUrl('Items/' + o.jf + '/Images/Primary', { maxWidth: 240, tag: o.img }) : o.affiche ? IMG + 'w185' + o.affiche : null;
            var href = o.jf ? lienItem(o.jf) : 'https://www.themoviedb.org/' + o.type + '/' + o.id;
            var badge = o.vu ? '<span class="wf-ac-badge wf-vu">Vu</span>' : o.jf ? (o.pc ? '<span class="wf-ac-badge">Commencé</span>' : '<span class="wf-ac-badge wf-dispo">Dans WolfFlix</span>') : '<span class="wf-ac-badge wf-manque">Manquant</span>';
            return '<a class="wf-ac-oeuvre' + (o.jf ? '' : ' wf-absent') + '" href="' + href + '"' + (o.jf ? '' : ' target="_blank" rel="noopener"') + '>' +
                '<span class="wf-ac-affiche">' + (img ? '<img src="' + esc(img) + '" alt="" loading="lazy" decoding="async">' : '<b>' + esc(o.titre) + '</b>') + badge + '</span>' +
                '<b class="wf-ac-titre">' + esc(o.titre) + '</b>' +
                '<span class="wf-ac-role">' + (o.date ? o.date.slice(0, 4) + ' · ' : '') + (o.type === 'tv' ? 'Série' : 'Film') + '</span>' +
                (o.roles.length ? '<span class="wf-ac-role">' + esc(o.roles.slice(0, 2).map(roleFr).join(' / ')) + (o.ep ? ' · ' + o.ep + ' ép.' : '') + '</span>' : '') + '</a>';
        }
        function dessiner() {
            var l = etat.onglet === 'biblio' ? dansBib : etat.onglet === 'manque' ? oeuvres.filter(function (o) { return !o.jf; }) : oeuvres;
            el.querySelectorAll('.wf-ac-onglets [data-onglet]').forEach(function (b) { b.classList.toggle('wf-actif', b.getAttribute('data-onglet') === etat.onglet); });
            el.querySelector('.wf-ac-liste').innerHTML = l.length ? l.map(carte).join('') : '<p class="wf-vide">Rien ici.</p>';
        }
        dessiner();
        el.addEventListener('click', function (e) {
            var o = e.target.closest('[data-onglet]');
            if (o) { etat.onglet = o.getAttribute('data-onglet'); dessiner(); return; }
            var s = e.target.closest('.wf-fi-suite');
            if (s) { s.closest('.wf-fi-cadre').classList.add('wf-fi-ouverte'); s.remove(); }
        });
        extrasActeur(el, pers);
        el.addEventListener('click', function (e) {
            var v = e.target.closest('.wf-fi-voile');
            if (v) { v.closest('.wf-fi-carte').classList.remove('wf-fi-spoil'); v.remove(); }
        });
        // Biographie courte : pas de bouton « Lire la suite »
        var b = el.querySelector('.wf-ac-bio .wf-fi-cadre');
        if (b && bio.texte.length < 700) { b.classList.add('wf-fi-ouverte'); var s = b.querySelector('.wf-fi-suite'); if (s) s.remove(); }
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
