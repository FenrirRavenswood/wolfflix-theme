/* WolfFlix — « Reprendre la lecture » (livres et webtoons) sur l'accueil
   Remplace « Continuer la lecture » de Jellyfin :
     · un livre / chapitre commencé apparaît avec sa progression à jour ;
     · un livre / chapitre TERMINÉ fait apparaître le suivant du même dossier
       (chapitre suivant d'un webtoon, tome suivant d'une saga) ;
     · un clic ouvre directement le lecteur WolfFlix. */
(function () {
    'use strict';
    if (window.__wfReprise) return;
    window.__wfReprise = true;

    var html = document.documentElement;
    var comparateur = new Intl.Collator('fr', { numeric: true, sensitivity: 'base' });
    var RE_CONTINUER = /continuer la lecture|continue reading|reprendre la lecture/i;

    function api() {
        var a = window.ApiClient;
        return a && a.getCurrentUserId && a.getCurrentUserId() ? a : null;
    }
    function uid() { return api().getCurrentUserId(); }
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
    function visible(el) { return !!(el && el.offsetParent !== null); }
    function image(id, tag) {
        return tag ? api().getUrl('Items/' + id + '/Images/Primary', { tag: tag, maxHeight: 400, quality: 90 }) : '';
    }

    /* ---------- Ce qu'il faut proposer ---------- */
    // Chapitres d'un dossier, gardés 10 minutes (un webtoon peut en avoir des centaines : on ne les redemande pas
    // à chaque passage sur l'accueil). Oubliés dès qu'une progression change.
    var cacheFreres = {};
    function freres(parentId) {
        var c = cacheFreres[parentId];
        if (c && Date.now() - c.t < 600000) return c.p;
        var p = json('Users/' + uid() + '/Items', {
            ParentId: parentId, IncludeItemTypes: 'Book', Fields: 'Path', EnableImageTypes: 'Primary', ImageTypeLimit: 1, EnableUserData: true, Limit: 3000
        }).then(function (r) {
            var l = (r.Items || []).slice();
            l.sort(function (a, b) {
                return comparateur.compare(a.SortName || a.Name || '', b.SortName || b.Name || '') || comparateur.compare(a.Path || '', b.Path || '');
            });
            return l;
        }).catch(function () { delete cacheFreres[parentId]; return []; });
        cacheFreres[parentId] = { t: Date.now(), p: p };
        return p;
    }

    function propositions() {
        return json('Users/' + uid() + '/Items', {
            IncludeItemTypes: 'Book', Recursive: true, SortBy: 'DatePlayed', SortOrder: 'Descending', Limit: 120,
            Fields: 'ParentId,Path', EnableUserData: true, EnableImageTypes: 'Primary', ImageTypeLimit: 1
        }).then(function (r) {
            var lus = (r.Items || []).filter(function (i) { return i.UserData && i.UserData.LastPlayedDate; });
            // Le plus récent de chaque dossier (webtoon, saga de livres…)
            var vus = {}, derniers = [];
            lus.forEach(function (i) {
                var cle = i.ParentId || i.Id;
                if (vus[cle]) return;
                vus[cle] = true;
                derniers.push(i);
            });
            derniers = derniers.slice(0, 24);
            var parents = derniers.map(function (i) { return i.ParentId; }).filter(Boolean);
            var infosParents = parents.length ? json('Users/' + uid() + '/Items', {
                Ids: parents.join(','), EnableImageTypes: 'Primary', ImageTypeLimit: 1, EnableUserData: false
            }).then(function (d) {
                var m = {};
                (d.Items || []).forEach(function (p) { m[p.Id] = p; });
                return m;
            }).catch(function () { return {}; }) : Promise.resolve({});
            return infosParents.then(function (parentsParId) {
                return Promise.all(derniers.map(function (i) {
                    var ud = i.UserData || {};
                    var parent = parentsParId[i.ParentId];
                    var dossier = parent && parent.Type !== 'CollectionFolder' && parent.Type !== 'UserView' ? parent : null;
                    var enCours = !ud.Played && (ud.PlaybackPositionTicks > 0 || ud.PlayedPercentage > 0);
                    if (enCours) return { item: i, parent: dossier, pc: ud.PlayedPercentage || 0, suite: false };
                    if (!ud.Played || !dossier) return null;          // livre seul terminé : rien à proposer
                    return freres(i.ParentId).then(function (l) {
                        var k = -1;
                        for (var n = 0; n < l.length; n++) if (l[n].Id === i.Id) k = n;
                        for (var x = k + 1; x < l.length; x++) {
                            var u = l[x].UserData || {};
                            if (!u.Played) return { item: l[x], parent: dossier, pc: u.PlayedPercentage || 0, suite: !(u.PlaybackPositionTicks > 0) };
                        }
                        return null;
                    });
                }));
            });
        }).then(function (l) { return l.filter(Boolean); });
    }

    /* ---------- Rangée ---------- */
    function carte(p) {
        var i = p.item;
        // Chapitre de webtoon / manga (CBZ…) : la couverture du webtoon (son dossier), pas la première page du chapitre.
        // Livre : sa propre couverture. Dans les deux cas, l'autre image sert de secours.
        var imgLivre = image(i.Id, i.ImageTags && i.ImageTags.Primary);
        var imgDossier = p.parent && p.parent.Type !== 'CollectionFolder' ? image(p.parent.Id, p.parent.ImageTags && p.parent.ImageTags.Primary) : '';
        var chapitre = /\.(cbz|cbr|cb7|cbt)$/i.test(i.Path || '');
        var sources = (chapitre ? [imgDossier, imgLivre] : [imgLivre, imgDossier]).filter(Boolean);
        var img = sources.join('|');
        var pc = Math.round(p.pc || 0);
        var etiquette = p.suite ? 'À lire ensuite' : pc + ' %';
        return '<div class="card overflowPortraitCard portraitCard wf-carte wf-carte-reprise" data-id="' + esc(i.Id) + '">' +
            '<div class="cardBox cardBox-bottompadded">' +
            '<a class="cardScalable" href="#/details?id=' + esc(i.Id) + '" data-wf-lire="' + esc(i.Id) + '">' +
            '<div class="cardPadder cardPadder-portrait"></div>' +
            '<div class="cardImageContainer coveredImage cardContent' + (img ? '' : ' wf-sans-image') + '"' + (img ? ' data-wf-images="' + esc(img) + '"' : '') + '>' +
            (img ? '' : '<span class="wf-sans-image-nom">' + esc(i.Name) + '</span>') +
            '<span class="wf-reprise-etiquette' + (p.suite ? ' wf-suite' : '') + '">' + esc(etiquette) + '</span>' +
            (!p.suite && pc > 0 ? '<div class="itemProgressBar"><div class="itemProgressBarForeground" style="width:' + pc + '%"></div></div>' : '') +
            '</div></a>' +
            '<div class="cardText cardTextCentered cardText-first"><bdi>' + esc(i.Name) + '</bdi></div>' +
            (p.parent ? '<div class="cardText cardTextCentered cardText-secondary"><bdi>' + esc(p.parent.Name) + '</bdi></div>' : '') +
            '</div></div>';
    }
    function rangee(cartes) {
        return '<div class="verticalSection wf-section wf-section-reprise">' +
            '<div class="wf-section-entete padded-left padded-right"><h2 class="sectionTitle sectionTitle-cards">Reprendre la lecture</h2>' +
            '<div class="wf-fleches"><button type="button" class="wf-fleche" data-wf-fleche="-1" aria-label="Précédent"><span class="material-icons chevron_left"></span></button>' +
            '<button type="button" class="wf-fleche" data-wf-fleche="1" aria-label="Suivant"><span class="material-icons chevron_right"></span></button></div></div>' +
            '<div class="wf-rangee padded-left padded-right">' + cartes.join('') + '</div></div>';
    }

    // Essaie chaque image ; si aucune ne vient, le nom du livre s'affiche à la place
    function poserImages(racine) {
        racine.querySelectorAll('[data-wf-images]').forEach(function (el) {
            var l = el.getAttribute('data-wf-images').split('|');
            el.removeAttribute('data-wf-images');
            (function essayer(k, tour) {
                if (k >= l.length) {
                    if (tour < 1) { setTimeout(function () { essayer(0, tour + 1); }, 5000); return; }
                    el.classList.add('wf-sans-image');
                    var nom = el.closest('.card') && el.closest('.card').querySelector('.cardText-first');
                    if (nom) el.insertAdjacentHTML('afterbegin', '<span class="wf-sans-image-nom">' + esc(nom.textContent) + '</span>');
                    return;
                }
                if (!el.isConnected) return;
                var im = new Image(), fini = false;
                var src = l[k] + (tour ? (l[k].indexOf('?') === -1 ? '?' : '&') + 'wfr=' + tour : '');
                // Une image qui ne vient pas en 15 s (serveur occupé, connexion perdue) : on passe à la suivante
                var minuterie = setTimeout(function () { if (fini) return; fini = true; im.src = ''; essayer(k + 1, tour); }, 15000);
                im.onload = function () { if (fini) return; fini = true; clearTimeout(minuterie); el.style.backgroundImage = 'url("' + src + '")'; };
                im.onerror = function () { if (fini) return; fini = true; clearTimeout(minuterie); essayer(k + 1, tour); };
                im.src = src;
            })(0, 0);
        });
    }

    var dernierCalcul = 0, derniereListe = null;
    var enCours = false;
    var DELAI = 120000;   // recalcul au plus toutes les 2 minutes (aussitôt après une lecture)
    function accueil(force) {
        if (!api() || !html.classList.contains('wf-accueil') || enCours) return;
        var frais = !force && Date.now() - dernierCalcul < DELAI;
        // Rien à faire : la rangée est là et récente (aucune mesure de la page)
        if (frais && document.querySelector('.homeSectionsContainer[data-wf-reprise]')) return;
        var conteneur = Array.prototype.filter.call(document.querySelectorAll('.homeSectionsContainer'), visible)[0];
        if (!conteneur || !conteneur.querySelector('.card')) return;
        enCours = true;
        // Accueil redessiné par Jellyfin : la rangée récente est remise tout de suite, sans rien redemander
        var calcul = frais && derniereListe ? Promise.resolve(derniereListe) : propositions();
        if (!(frais && derniereListe)) dernierCalcul = Date.now();
        calcul.then(function (l) {
            derniereListe = l;
            conteneur.setAttribute('data-wf-reprise', '1');
            // La rangée de Jellyfin est remplacée par la nôtre
            var native = null;
            conteneur.querySelectorAll('.verticalSection:not(.wf-section) .sectionTitle').forEach(function (t) {
                if (!native && RE_CONTINUER.test(t.textContent || '')) native = t.closest('.verticalSection');
            });
            if (native) native.classList.add('wf-remplacee', 'wf-reprise-native');
            var ancienne = conteneur.querySelector('.wf-section-reprise');
            if (!l.length) { if (ancienne) ancienne.remove(); return; }
            var morceau = rangee(l.map(carte));
            if (ancienne) { ancienne.outerHTML = morceau; poserImages(conteneur); return; }
            var lienSuivre = conteneur.querySelector('a[href*="nextup"]');
            var repere = native || conteneur.querySelector('.wf-section-suivre-c') || (lienSuivre && lienSuivre.closest('.verticalSection'));
            if (repere) repere.insertAdjacentHTML('afterend', morceau);
            else conteneur.insertAdjacentHTML('afterbegin', morceau);
            poserImages(conteneur);
        }).catch(function () {
            // Serveur injoignable : nouvel essai au prochain délai (pas à chaque passage)
            conteneur.setAttribute('data-wf-reprise', '0');
        }).then(function () { enCours = false; });
    }

    // Un clic sur une carte ouvre directement le lecteur
    document.addEventListener('click', function (e) {
        var a = e.target.closest && e.target.closest('[data-wf-lire]');
        if (!a || !window.WolfFlix || !window.WolfFlix.lire) return;
        e.preventDefault();
        e.stopPropagation();
        var id = a.getAttribute('data-wf-lire');
        window.WolfFlix.lire(id).then(function (ok) { if (!ok) location.hash = '#/details?id=' + id; });
    }, true);

    // Progression changée dans le lecteur : la rangée sera recalculée au retour sur l'accueil
    var minuterieMaj = null;
    window.addEventListener('wf-lecture-maj', function () {
        dernierCalcul = 0;
        cacheFreres = {};
        clearTimeout(minuterieMaj);
        minuterieMaj = setTimeout(function () { accueil(true); }, 4000);
    });
    window.addEventListener('wf-route', function () { setTimeout(function () { accueil(false); }, 600); });
    if (window.WolfFlix && window.WolfFlix.abonner) window.WolfFlix.abonner(function () { accueil(false); });
    setTimeout(function () { accueil(false); }, 1500);
})();
