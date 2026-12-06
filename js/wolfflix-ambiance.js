/* WolfFlix — Ambiance de lecture : un fond sonore et une musique douce qui suivent ce qui se passe sur la page.
   Pas de voix, pas de bruitages : seulement l'ambiance du lieu (pluie, taverne, forêt, mer…) et l'humeur de la scène. */
(function () {
    'use strict';
    if (window.WolfFlixAmbiance) return;

    function sansAccents(s) { return String(s).normalize('NFD').replace(/[̀-ͯ]/g, ''); }
    // « rapide comme l'éclair » ne déclenche pas d'orage
    function sansComparaisons(s) { return s.replace(/\b(comme|tel|telle|pareil a|pareille a|semblable a|on eut dit)\s+(un|une|des|le|la|les|l')?\s*[a-z'-]+/g, ' '); }

    var AMBIANCES = [
        ['orage', /\b(orage|tonnerre|eclairs?|foudre|tempete)\b/g, 3],
        ['pluie', /\b(pluie|pleuvait|pleut|averse|bruine|ruisselait|trempe|goutt(es|ait) de pluie)\b/g, 2],
        ['neige', /\b(neige|neigeait|blizzard|flocons?|givre|gel|glace|glaciale?|congere)\b/g, 2],
        ['vent', /\b(vent|bourrasques?|rafales?|soufflait|venteu)\b/g, 1.5],
        ['mer', /\b(mer|vagues?|ocean|flots?|houle|ressac|navire|bateau|pont du|voiles?|marins?|port|rivage|plage|greve|ecume|maree)\b/g, 1.5],
        ['riviere', /\b(riviere|ruisseau|fleuve|torrent|cascade|source|rive|gue)\b/g, 1.5],
        ['foret', /\b(foret|bois|arbres?|feuillage|sous-bois|clairiere|branches?|chenes?|pins?|sapins?|fougeres?)\b/g, 1],
        ['nuit', /\b(nuit|nocturne|etoiles?|lune|minuit|obscurite|tenebres|crepuscule)\b/g, 1],
        ['feu', /\b(feu de camp|cheminee|atre|flammes?|braises?|brasero|foyer|buche|crepitai)\b/g, 1.5],
        ['taverne', /\b(taverne|auberge|cabaret|hotellerie|hotel|cabaretier|aubergiste|hote|hotesse|pinte|chope|biere|vin|buveurs|tablee|salle commune|comptoir)\b/g, 2],
        ['foule', /\b(foule|marche|place|rue|rues|ruelle|badauds|passants|peuple|cohue|carrefour|marchands?|cris de la foule)\b/g, 1],
        ['bataille', /\b(bataille|combat|melee|charge|assaut|armee|soldats|troupes|lances?|boucliers?|guerre|siege|remparts|carnage|fracas des armes|cavalerie)\b/g, 2],
        ['chateau', /\b(chateau|palais|grande salle|salle du trone|donjon|tour|couloirs?|galerie|corridor|antichambre|hotel de|cour du|appartements?)\b/g, 1],
        ['cave', /\b(cave|grotte|caverne|souterrains?|crypte|cachot|oubliettes?|tunnel|egouts?|mine|catacombes)\b/g, 2],
        ['eglise', /\b(eglise|cathedrale|chapelle|septuaire|temple|messe|autel|priere|couvent|abbaye|monastere)\b/g, 2],
        ['chevauchee', /\b(galop|galopait|chevauchait|chevauchee|cheval|chevaux|monture|selle|etriers?|cavaliers?|au trot)\b/g, 1],
        ['campagne', /\b(champs?|prairie|colline|campagne|chemin|route|sentier|vallee|plaine|lande|village|ferme)\b/g, 0.7],
        ['desert', /\b(desert|dunes?|sable brulant|aride|canicule)\b/g, 2]
    ];
    var INTERIEUR = { taverne: 1, chateau: 1, cave: 1, eglise: 1 };
    var HUMEURS = [
        ['combat', /\b(frapp|para |parerent|riposta|fendit|fendirent|degain|croiserent le fer|attaqu|charg(ea|erent)|transperc|esquiv|bondit|s'elanc|abatt|egorg|pourfend|embroch|ferraill|se ruerent|se jeta sur|corps a corps|melee|assaut|blesse a mort|coup d'epee|coups d'epee|lame (siffla|s'abattit))\w*/g],
        ['tension', /\b(danger|menace|peur|crainte|inquiet|angoiss|soudain|brusquement|silence|guett|piege|trahi|complot|ombre|furti|suspect|mefian|tremb|epi(a|e)|traque)\w*/g],
        ['mystere', /\b(myster|secret|etrange|enigm|magie|sortilege|ancien|legende|prophet|reve|songe|brume|brouillard|murmure|ombre|spectre|fantome|cache|inconnu)\w*/g],
        ['tristesse', /\b(larmes?|pleur|chagrin|deuil|triste|sanglot|perte|regret|douleur|funera|tombe|adieu|solitude|desespoir|melancol)\w*/g],
        ['tendresse', /\b(amour|aim|baiser|embrass|tendre|doux|douce|caress|sourire|coeur|bien-aime|cherie?|etreinte|enlac)\w*/g],
        ['joie', /\b(rire|rit|riait|joie|fete|festin|chant|danse|gai|heureu|rejoui|banquet|musique|trinqu|sant(e|é) !)\w*/g],
        ['epique', /\b(gloire|victoire|triomph|honneur|heros|serment|banniere|etendard|couronne|roi|royaume|conquete|legion|armee|fier)\w*/g],
        ['horreur', /\b(cadavre|horreur|horrible|monstre|hurl|epouvant|demon|morts-vivants|putrefi|charogne|terreur|cauchemar|sinistre|macabre)\w*/g]
    ];

    function scores(liste, t) {
        var s = sansComparaisons(sansAccents(t.toLowerCase())), r = {};
        liste.forEach(function (a) { var n = (s.match(a[1]) || []).length; if (n) r[a[0]] = n * (a[2] || 1); });
        return r;
    }
    function meilleur(r) { return Object.keys(r).sort(function (a, b) { return r[b] - r[a]; })[0] || null; }

    function Ambiance(c) {
        this.c = c; // { vue, item, r (réglages), coque }
        this.pages = [];       // texte des dernières pages lues
        this.section = null;
        this.amb = null; this.hum = null;
        this.candidatAmb = null; this.votesAmb = 0;
        this.candidatHum = null; this.votesHum = 0;
        this.sansAmb = 0;
        var self = this;
        this.surRelocate = function () { self.page(); };
        this.surVisibilite = function () { if (!self.son) return; if (document.hidden) self.son.pause(); else self.son.demarrer(); };
    }
    Ambiance.prototype.palette = function () {
        var it = this.c.item || {};
        var t = sansAccents(((it.Genres || []).join(' ') + ' ' + (it.Tags || []).join(' ')).toLowerCase());
        if (/horreur|horror|epouvante|gothique/.test(t)) return 'horreur';
        if (/science-fiction|science fiction|space|cyberpunk|dystop/.test(t)) return 'sf';
        if (/historique|historical|cape et epee|aventure/.test(t)) return 'historique';
        if (/policier|thriller|polar|crime|contemporain|romance/.test(t)) return 'contemporain';
        return 'fantasy';
    };
    Ambiance.prototype.demarrer = function () {
        if (!this.son) {
            this.son = new window.WolfFlixAmbianceSon.Son();
            this.son.palette = this.palette();
            this.volumes();
            this.c.vue.addEventListener('relocate', this.surRelocate);
            document.addEventListener('visibilitychange', this.surVisibilite);
        }
        this.son.demarrer();
        this.page(true);
    };
    Ambiance.prototype.volumes = function () {
        if (!this.son) return;
        var r = this.c.r, mode = r.ambianceSonore || 'tout';
        this.son.volumes.ambiance = mode === 'musique' ? 0 : (r.volAmbiance != null ? r.volAmbiance : 0.5);
        this.son.volumes.musique = mode === 'sons' ? 0 : (r.volMusique != null ? r.volMusique : 0.35);
        this.son.volumes.bruitages = this.son.volumes.ambiance;
        this.son.appliquerVolumes();
    };
    Ambiance.prototype.arreter = function () {
        if (!this.son) return;
        this.c.vue.removeEventListener('relocate', this.surRelocate);
        document.removeEventListener('visibilitychange', this.surVisibilite);
        this.son.fermer();
        this.son = null;
        this.amb = this.hum = null;
    };
    /* À chaque page : on regarde le texte affiché (et la page d'avant) pour deviner le lieu et l'humeur */
    Ambiance.prototype.page = function (aussitot) {
        if (!this.son) return;
        var vue = this.c.vue, loc = vue.lastLocation;
        var texte = '';
        try { texte = loc && loc.range ? loc.range.toString() : ''; } catch (e) { texte = ''; }
        var idx = vue.renderer && vue.renderer.getContents ? ((vue.renderer.getContents()[0] || {}).index) : null;
        if (idx !== this.section) {
            // Nouveau chapitre : on repart de zéro (le lieu change souvent)
            this.section = idx; this.pages = []; this.candidatAmb = null; this.votesAmb = 0; aussitot = true;
            if (!texte) { try { var d = (vue.renderer.getContents()[0] || {}).doc; texte = d ? d.body.textContent.slice(0, 2500) : ''; } catch (e) { /* rien */ } }
        }
        if (!texte) return;
        this.pages.push(texte);
        if (this.pages.length > 3) this.pages.shift();
        var fenetre = this.pages.slice(-2).join(' ');
        var longueur = Math.max(0.6, fenetre.length / 1000);

        /* Lieu : il faut que le nouveau lieu revienne sur 2 pages (ou soit très net) pour changer */
        var sa = scores(AMBIANCES, fenetre), a = meilleur(sa);
        if (a && sa[a] >= 2.5) {
            this.sansAmb = 0;
            if (a === this.amb) { this.candidatAmb = null; this.votesAmb = 0; }
            else {
                if (a === this.candidatAmb) this.votesAmb++; else { this.candidatAmb = a; this.votesAmb = 1; }
                if (aussitot || this.votesAmb >= 2 || sa[a] >= 6 || !this.amb) { this.amb = a; this.candidatAmb = null; this.votesAmb = 0; }
            }
        } else if (++this.sansAmb >= 3) this.amb = null; // plus rien qui évoque le lieu : on laisse le silence

        /* Humeur de la scène -> musique */
        var sh = scores(HUMEURS, fenetre), h = meilleur(sh);
        var seuil = { combat: 4, tension: 3, horreur: 3 }[h] || 3;
        var cible = h && sh[h] >= seuil && sh[h] / longueur >= 2 ? h : null;
        if (cible && cible !== this.hum) {
            if (cible === this.candidatHum) this.votesHum++; else { this.candidatHum = cible; this.votesHum = 1; }
            if (aussitot || this.votesHum >= 2 || sh[cible] >= seuil * 2) { this.hum = cible; this.candidatHum = null; this.votesHum = 0; }
        } else if (!cible && this.hum && (sh[this.hum] || 0) < 2) { this.hum = null; }

        var lieu = { taverne: 'interieur', chateau: 'chateau', cave: 'cave', eglise: 'eglise' }[this.amb] || 'exterieur';
        this.son.poserLieu(lieu);
        this.son.poserAmbiance(this.amb);
        this.son.poserHumeur(this.hum || 'calme');
        if (this.surChangement) this.surChangement(this.amb, this.hum);
    };

    window.WolfFlixAmbiance = {
        creer: function (c) { return (this._courant = new Ambiance(c)); },
        NOMS: { orage: 'Orage', pluie: 'Pluie', neige: 'Neige', vent: 'Vent', mer: 'Mer', riviere: 'Rivière', foret: 'Forêt', nuit: 'Nuit', feu: 'Feu de bois', taverne: 'Taverne', foule: 'Foule', bataille: 'Bataille', chateau: 'Château', cave: 'Souterrain', eglise: 'Église', chevauchee: 'Chevauchée', campagne: 'Campagne', desert: 'Désert' },
        HUMEURS: { calme: 'Calme', combat: 'Combat', tension: 'Tension', mystere: 'Mystère', tristesse: 'Tristesse', tendresse: 'Tendresse', joie: 'Joie', epique: 'Épique', horreur: 'Angoisse' }
    };
})();
