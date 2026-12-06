/* WolfFlix — Musique de lecture : devine l'humeur de la scène affichée et demande à js/wolfflix-musique.js
   un morceau qui lui va (calme, tension, combat, mystère, tristesse, tendresse, joie, épique, angoisse). */
(function () {
    'use strict';
    if (window.WolfFlixAmbiance) return;

    function sansAccents(s) { return String(s).normalize('NFD').replace(/[̀-ͯ]/g, ''); }
    // « rapide comme l'éclair » ne compte pas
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
    /* Humeurs : [humeur, mots, poids]. Le texte est mis en minuscules sans accents. */
    var HUMEURS = [
        // Combat : armes en action, coups, blessures
        ['combat', /\b(degain\w*|degaina\w*|tira(nt)? (son|leur|l')\s?epee|l'epee a la main|epee(s)? (nue|tiree|haute)s?|croise(rent|r)? le fer|fer(s)? croise|en garde|se fendi\w*|fendit|para\w* (le|la|un|son)|riposte\w*|botte|estoc|pourfend\w*|embroch\w*|transperc\w*|ferraill\w*|egorge\w*|poignard\w*|coup(s)? d'epee|coup(s)? de (poing|feu|pistolet|fusil|dague|hache|sabre|couteau|poignard)|fit feu|ouvrit le feu|tir(a|erent) (sur|un coup)|balles?|mitraill\w*|corps a corps|melee|assaut|l'attaque|attaqu\w*|charg(ea|erent|eaient) (sur|l'ennemi|les)|se ru(a|erent) sur|se jet(a|erent) sur|frapp\w*|cogn\w*|abatt(it|irent|u)|desarm\w*|blesse\w*|blessure\w*|sang|ensanglant\w*|lutt(e|a|aient|erent)\w*|se batt\w*|combat\w*|bataille|ennemis?|adversaires?|tomba mort|rendit l'ame|tue(r|rent|e|s)?|massacr\w*)\b/g, 1],
        ['combat', /\b(combattants?|se precipit\w*|furie|fureur|furieu\w*|acharnement|se defend\w*|parant|parades?|para (prime|quarte|tierce|seconde)|se fendant|a fond|porta un coup|coup (terrible|mortel|fourre)|au travers (du|de la|des)|traversa\w*|traversee|rapiere\w*|fourreau|renvers\w*|demander merci|demand(a|er) quartier|champ de bataille|recul(a|ait|erent)|s'elanc\w*|bondi\w*|esquiv\w*|rompi\w*|escrim\w*|degage\w*|achev\w*|aux prises|en finir avec|hors de combat|a terre|s'effondr\w*|tomb(a|erent) (mort|comme|a terre|sur)|gorge|poitrine trouee|mortellement)\b/g, 0.8],
        ['combat', /\b(epees?|lames?|fers?|dagues?|pistolets?|fusils?|arcs?|fleches?|lances?|boucliers?)\b/g, 0.35],
        // Tension : danger, peur, poursuite, menace
        ['tension', /\b(danger\w*|menac\w*|peur|crain\w*|inquie\w*|angoiss\w*|effray\w*|soudain\w*|brusquement|tout a coup|guett\w*|epi(a|ait|aient|er|ons)|piege\w*|traqu\w*|poursuiv\w*|poursuite|fuir|fuite|s'enfui\w*|cach(e|er|erent|ait)|retenir son souffle|retint son souffle|haletant\w*|trahi\w*|complot\w*|conspir\w*|mefi\w*|suspect\w*|alerte|alarme|furtiv\w*|a pas de loup|trembl\w*|frisson\w*|palit|pali|blem\w*|nerveu\w*|urgence|vite !|depechez|pas un instant a perdre|prisonnier\w*|arret\w*|gardes?)\b/g, 1],
        // Mystère : secret, étrange, magie, rêve
        ['mystere', /\b(myster\w*|secret\w*|etrange\w*|enigm\w*|magi\w*|sortilege\w*|sorci\w*|enchant\w*|rune\w*|prophet\w*|prophe\w*|presage\w*|legende\w*|reve\w*|songe\w*|vision\w*|brume\w*|brouillard\w*|murmur\w*|chuchot\w*|spectre\w*|fantome\w*|apparition\w*|inconnu\w*|enigmatique|enigme|enquete\w*|indice\w*|enigmes?|enfoui\w*|ancestra\w*|oubli\w*|enigmatiques?|masque\w*|deguis\w*|lettre (anonyme|cachetee)|billet)\b/g, 1],
        // Tristesse : deuil, larmes, perte
        ['tristesse', /\b(larme\w*|pleur\w*|sanglot\w*|chagrin\w*|deuil|triste\w*|douleur\w*|regret\w*|desespo\w*|melancoli\w*|funebre\w*|funerailles|enterr\w*|tombe(au)?\b|cercueil|mort(e|s)? (dans|entre) ses bras|adieu\w*|solitude|seul(e)? au monde|abattu\w*|accabl\w*|brise\w*|deception|affliction|veuv\w*|orphelin\w*|perdu (pour toujours|a jamais)|ne reviendrait (plus|jamais))\b/g, 1],
        // Tendresse : amour, douceur
        ['tendresse', /\b(amour\w*|amoureu\w*|aim(e|ait|ais|er|ee|ons|ez|erai)|je t'aime|baiser\w*|embrass\w*|tendre\w*|tendresse|caress\w*|etrein\w*|enlac\w*|bien-aime\w*|cheri\w*|mon ange|ma mie|passion\w*|coeur battait|rougi\w*|doux regard|levres|seduisant\w*|charmant\w*|beaute|belle (dame|jeune femme|personne)|epous\w*|fianc\w*|mariage)\b/g, 1],
        // Joie : fête, rires, banquets, bonne humeur
        ['joie', /\b(rire\w*|rit|riait|riaient|eclat de rire|eclata de rire|hilar\w*|joie\w*|joyeu\w*|gai\w*|gaiete|fete\w*|festin\w*|banquet\w*|ripaill\w*|trinqu\w*|a votre sante|bouteilles?|vin|chant(a|aient|ait|ant|er)|chanson\w*|dans(e|er|aient|ait)|musicien\w*|heureu\w*|rejoui\w*|allegre\w*|plaisant\w*|plaisanter\w*|plaisanterie\w*|bonne humeur|s'amus\w*|farce\w*|jovial\w*|triomphal\w*)\b/g, 1],
        // Épique : armées, serments, gloire, grands moments
        ['epique', /\b(gloire\w*|glorieu\w*|victoire\w*|vainqu\w*|triomph\w*|heros|heroique\w*|heroisme|serment\w*|jur(a|erent|ons) (de|sur)|bannieres?|etendards?|armees?|legions?|bataillons?|regiments?|conquet\w*|empire\w*|destin(ee)?|couronnement|sacre|tous pour un|un pour tous|en avant|a l'assaut|cors? (sonn|retent)\w*|trompettes?|fanfare\w*|sacrifice\w*|courage\w*|bravoure|vaillan\w*)\b/g, 1],
        // Angoisse / horreur
        ['horreur', /\b(cadavre\w*|charogne\w*|horreur\w*|horribl\w*|horrifi\w*|epouvant\w*|effroi|terreur\w*|terrifi\w*|cauchemar\w*|monstr\w*|demon\w*|diabl\w*|morts-vivants|revenant\w*|goule\w*|vampire\w*|loup-garou|putrefi\w*|pourri\w*|sinistre\w*|macabre\w*|hurl(a|ement|ements|ait|erent)|cri (de terreur|d'horreur|strident)|glac(a|e) (le|son|d'effroi) sang|squelette\w*|crane\w*|ossements|tenebres)\b/g, 1]
    ];

    /* Le lieu donne un petit coup de pouce à une humeur */
    var LIEU_HUMEUR = { taverne: ['joie', 1.5], foule: ['joie', 1], bataille: ['combat', 2], cave: ['mystere', 1], nuit: ['mystere', 0.8], orage: ['tension', 1], eglise: ['tristesse', 0.5] };
    /* Fréquence habituelle de chaque humeur dans un roman (mots par 1000 signes) : point de départ, puis le lecteur
       apprend celle du livre lu. Une scène compte quand son humeur est bien plus présente que d'habitude. */
    var HABITUDE = { tension: 0.9, mystere: 0.6, combat: 0.35, joie: 0.35, tendresse: 0.45, epique: 0.2, tristesse: 0.25, horreur: 0.2 };
    /* Seuil de chaque humeur (mots par 1000 signes, moins la moitié de l'habitude du livre), réglé sur Les Trois Mousquetaires
       et Vingt ans après : une humeur ne ressort que dans environ 1 page sur 12 */
    var MINIMUM = { combat: 0.6, tension: 1.9, mystere: 1.2, tristesse: 0.7, tendresse: 1.2, joie: 0.95, epique: 0.7, horreur: 0.7 };

    function decider(sh, longueur, base) {
        var meilleure = null, note = 0;
        Object.keys(sh).forEach(function (h) {
            if (!MINIMUM[h]) return;
            var force = (sh[h] / longueur - 0.5 * (base[h] != null ? base[h] : HABITUDE[h])) / MINIMUM[h];
            if (force >= 1 && force > note) { meilleure = h; note = force; }
        });
        return { h: meilleure, force: note };
    }

    function scores(liste, t) {
        var s = sansComparaisons(sansAccents(t.toLowerCase())), r = {};
        liste.forEach(function (a) { var n = (s.match(a[1]) || []).length; if (n) r[a[0]] = n * (a[2] || 1); });
        return r;
    }
    function meilleur(r) { return Object.keys(r).sort(function (a, b) { return r[b] - r[a]; })[0] || null; }

    function Ambiance(c) {
        this.c = c; // { vue, item, r (réglages) }
        this.pages = [];
        this.section = null;
        this.hum = null;
        this.sansHumeur = 0;
        var self = this;
        this.surRelocate = function () { self.page(); };
        this.surVisibilite = function () { if (!self.lecteur) return; if (document.hidden) self.lecteur.pause(); else self.lecteur.reprendre(); };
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
        if (!this.lecteur) {
            this.lecteur = new window.WolfFlixMusique.Lecteur();
            this.lecteur.palette = this.palette();
            var self = this;
            this.lecteur.surMorceau = function (p, h) { if (self.surChangement) self.surChangement(p, h); };
            this.volumes();
            this.c.vue.addEventListener('relocate', this.surRelocate);
            document.addEventListener('visibilitychange', this.surVisibilite);
            this.page(true);
        }
        this.lecteur.reprendre();
    };
    Ambiance.prototype.volumes = function () {
        if (this.lecteur) this.lecteur.reglerVolume(this.c.r.volMusique != null ? this.c.r.volMusique : 0.4);
    };
    Ambiance.prototype.suivant = function () { if (this.lecteur) this.lecteur.suivant(); };
    Ambiance.prototype.morceau = function () { return this.lecteur && this.lecteur.courant ? this.lecteur.courant.piste : null; };
    Ambiance.prototype.arreter = function () {
        if (!this.lecteur) return;
        this.c.vue.removeEventListener('relocate', this.surRelocate);
        document.removeEventListener('visibilitychange', this.surVisibilite);
        this.lecteur.fermer();
        this.lecteur = null;
    };
    /* À chaque page : le texte affiché (et la page d'avant) donne l'humeur de la scène */
    Ambiance.prototype.page = function (aussitot) {
        if (!this.lecteur) return;
        var vue = this.c.vue, loc = vue.lastLocation, texte = '';
        try { texte = loc && loc.range ? loc.range.toString() : ''; } catch (e) { texte = ''; }
        var contenu = vue.renderer && vue.renderer.getContents ? (vue.renderer.getContents()[0] || {}) : {};
        if (contenu.index !== this.section) {
            this.section = contenu.index; this.pages = []; this.historique = [];
            if (!texte) { try { texte = contenu.doc ? contenu.doc.body.textContent.slice(0, 2500) : ''; } catch (e) { /* rien */ } }
        }
        if (!texte) { if (aussitot) this.lecteur.poserHumeur('calme'); return; }
        this.pages.push(texte);
        if (this.pages.length > 2) this.pages.shift();
        var fenetre = this.pages.join(' ');
        var longueur = Math.max(0.6, fenetre.length / 1000);

        var sh = scores(HUMEURS, fenetre);
        var sa = scores(AMBIANCES, fenetre), lieu = meilleur(sa);
        if (lieu && sa[lieu] >= 2.5 && LIEU_HUMEUR[lieu]) { var lh = LIEU_HUMEUR[lieu]; sh[lh[0]] = (sh[lh[0]] || 0) + lh[1]; }
        // Habitudes du livre, apprises au fil des pages (sur la page seule)
        var seule = scores(HUMEURS, texte), lp = Math.max(0.3, texte.length / 1000);
        this.nbPages = (this.nbPages || 0) + 1;
        var k = 1 / Math.min(this.nbPages + 5, 80), base = this.base = this.base || Object.assign({}, HABITUDE);
        Object.keys(HABITUDE).forEach(function (h) { base[h] = base[h] * (1 - k) + ((seule[h] || 0) / lp) * k; });
        var dec = decider(sh, longueur, base);
        var cible = dec.h;
        // La musique change quand la nouvelle humeur ressort sur 2 des 3 dernières pages (ou tout de suite si elle est très nette)
        var hist = this.historique = (this.historique || []).concat([cible]).slice(-3);
        if (cible) {
            this.sansHumeur = 0;
            var fois = hist.filter(function (x) { return x === cible; }).length;
            if (cible !== this.hum && (aussitot || fois >= 2 || dec.force >= 2.2)) this.hum = cible;
        } else if (this.hum && ++this.sansHumeur >= 3) { this.hum = null; this.sansHumeur = 0; } // retour au calme après 3 pages tranquilles
        this.lecteur.poserHumeur(this.hum || 'calme');
    };

    window.WolfFlixAmbiance = {
        _interne: { HUMEURS: HUMEURS, AMBIANCES: AMBIANCES, LIEU_HUMEUR: LIEU_HUMEUR, scores: scores, meilleur: meilleur, decider: decider },
        creer: function (c) { return (this._courant = new Ambiance(c)); },
        HUMEURS: { calme: 'calme', combat: 'combat', tension: 'tension', mystere: 'mystère', tristesse: 'tristesse', tendresse: 'tendresse', joie: 'joie', epique: 'épique', horreur: 'angoisse' }
    };
})();
