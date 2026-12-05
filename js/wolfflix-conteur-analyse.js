/* WolfFlix — Conteur : analyse d'un livre (qui parle, sur quel ton, où, quelle ambiance).
   Fonctionne dans un Worker (pas de DOM) et sous Node pour les tests.
   Entrée : { chapitres: [{ titre, paras: [texte…] }], connus: [{ nom, alias, genre, age }], forces: { cle: qui } }
   Sortie : { personnages, chapitres: [{ titre, pov, segments: [...] }] } */
(function (racine) {
    'use strict';

    /* ---------- Outils ---------- */
    function sansAccents(s) { return s.normalize('NFD').replace(/[̀-ͯ]/g, ''); }
    function cleNom(s) {
        return sansAccents(String(s).toLowerCase()).replace(/[’`]/g, "'").replace(/^(m[.\u2024]|monsieur|messire|ser|sir|lord|maitre|maître)\s+/, '').replace(/^(madame|mme[.\u2024]?)\s+/, 'mme ').replace(/^(mademoiselle|mlle[.\u2024]?)\s+/, 'mlle ')
            .replace(/[^a-z' -]/g, '').replace(/\s+/g, ' ').trim();
    }
    function compter(obj, cle, n) { obj[cle] = (obj[cle] || 0) + (n || 1); }

    /* ---------- Verbes de parole (incises) ---------- */
    var V1 = ('demand repliqu repliqu ajout lanc grogn gronde ricann retorqu protest siffl observ insist object coup expliqu avou declar continu interroge ironis plaisant raill gemi sanglot balbuti begay marmonn marmott bredouill soupir commente annonc ordonn suppli implor song pens remarqu not confirm corrig precis rappel sugger propos affirm assur jur grommel maugre ral pest aboy halet articul recit lach jet tranch acquiesc approuv accord conced excus indign emport impatient inquiet lament moqu persifl minaud susurr psalmodi chantonn fredonn pouff esclaff eclat hurl cri murmur chuchot souffl ecri exclam etonn interpell appel tonn brai beugl vocifer glouss sermonn conseill avert bougonn rumin rouspet hasard risqu enchain embray renchér renchér gueul jappe piaill soupes').split(' ');
    var IRREG = ['dit', 'dis', 'disait', 'dirent', 'disent', 'dira', 'fit', 'fait', 'faisait', 'firent', 'reprit', 'reprend', 'reprenait', 'reprirent',
        'répondit', 'répond', 'répondait', 'répondirent', 'poursuivit', 'poursuit', 'poursuivait', 'conclut', 'rugit', 'gémit', 'glapit', 'admit', 'admet',
        'reconnut', 'reconnaît', 'sourit', 'souriait', 'rit', 'riait', "s'enquit", "s'enquiert", 'interrompit', 'interrompt', 'mentit', 'promit', 'promet',
        'avertit', 'consentit', 'consent', 'émit', 'lut', 'gémissait', 'grinça', 'grinçait', 'grince', 'mugit', 'vagit', 'rétorqua', "s'écria", "s'écrie",
        "s'exclama", "s'exclame", "s'étonna", "s'étonne", "s'excusa", "s'indigna", "s'emporta", "s'impatienta", "s'inquiéta", "s'esclaffa", 'se lamenta', 'se moqua',
        'se récria', "s'insurgea", "s'enquérait", 'commença', 'commence', 'finit', 'acheva', 'conclut', 'résuma', 'traduisit', 'expliqua', 'lança', 'lance', 'lançait'];
    function formesV1(r) { return [r + 'a', r + 'e', r + 'ait', r + 'èrent', r + 'ent', r + 'aient']; }
    var FORMES = {};
    V1.forEach(function (r) { if (r) formesV1(r).forEach(function (f) { FORMES[sansAccents(f)] = 1; }); });
    IRREG.forEach(function (f) { FORMES[sansAccents(f)] = 1; });
    // Liste explicite des formes avec accents fréquentes (les clés sont sans accents)
    function estVerbeParole(mot) {
        var m = sansAccents(mot.toLowerCase()).replace(/[’]/g, "'");
        if (FORMES[m]) return true;
        var s = m.replace(/^s'|^se /, '');
        return !!FORMES[s] || !!FORMES["s'" + s];
    }

    /* Ton suggéré par le verbe ou l'adverbe de l'incise */
    var TONS = [
        ['cri', /\b(cri|hurl|s'?ecri|s'?exclam|tonn|rugi|aboy|vocif|beugl|gueul|brai)/],
        ['murmure', /\b(murmur|chuchot|souffl|susurr|a voix basse|tout bas|a mi-voix|dans un souffle|a l'oreille)/],
        ['colere', /\b(grogn|grond|siffl|retorqu|s'?emport|s'?indign|furieu|rageu|seche|sechement|froidement|avec colere|gronde)/],
        ['triste', /\b(sanglot|gemi|soupir|lament|tristement|d'une voix brisee|la gorge serree|en pleurant|larmes)/],
        ['joie', /\b(ri\b|riait|en riant|ricann|esclaff|pouff|plaisant|souri|gaiement|joyeusement|en souriant|gloussa)/],
        ['peur', /\b(balbuti|begay|bredouill|halet|trembl|d'une voix blanche|effray|terrifi|en tremblant)/],
        ['ironie', /\b(ironis|raill|persifl|moqu|narquois)/],
        ['ordre', /\b(ordonn|commanda|imperieu|sans replique)/]
    ];
    var GESTES = [
        ['ricane', /\b(ricana|ricanement|rire (mauvais|sinistre|cruel|grincant))/],
        ['rire', /\b(en riant|rit\b|riait|eclata de rire|s'esclaffa|pouffa|dans un rire|gloussa)/],
        ['soupir', /\b(soupira|dans un soupir|en soupirant|avec un soupir|poussa un soupir)/],
        ['halete', /\b(haleta|haletant|essouffle|a bout de souffle|hors d'haleine|reprenant son souffle)/],
        ['douleur', /\b(de douleur|en grimacant|gemit|grimaca|blesse,)/],
        ['cri', /\b(hurla de (terreur|douleur|rage)|poussa un cri|cri de terreur)/]
    ];
    function gesteDe(texte) {
        var t = sansAccents(String(texte || '').toLowerCase());
        for (var i = 0; i < GESTES.length; i++) if (GESTES[i][1].test(t)) return GESTES[i][0];
        return '';
    }
    function tonDe(texte) {
        var t = sansAccents(texte.toLowerCase());
        for (var i = 0; i < TONS.length; i++) if (TONS[i][1].test(t)) return TONS[i][0];
        return '';
    }

    /* ---------- Titres et genre ---------- */
    var TITRES_H = /^(m\.|mm\.|monsieur|messire|messieurs|sire|ser|sir|lord|seigneur|roi|prince|comte|duc|baron|marquis|vicomte|chevalier|capitaine|colonel|general|lieutenant|sergent|caporal|pere|frere|oncle|maitre|mestre|monseigneur|cardinal|abbe|eveque|cure|docteur|dr|mr|mister|grand-pere|papa|fils|garcon|vieillard|homme|jeune homme|monsieur le)$/;
    var TITRES_F = /^(mme|mlle|madame|mademoiselle|dame|lady|reine|princesse|comtesse|duchesse|baronne|marquise|vicomtesse|mere|soeur|tante|maitresse|septa|grand-mere|maman|fille|fillette|femme|jeune femme|jeune fille|vieille|demoiselle|nourrice|servante|mrs|miss|ms)$/;
    var PRENOMS_F = ' anne marie jeanne catherine marguerite louise francoise isabelle helene claire sophie julie camille lea emma chloe alice sarah laura manon lucie elise elisa eleonore constance milady ketty arya sansa catelyn cersei daenerys brienne margaery ygritte gilly lysa olenna melisandre shae osha meera myrcella ellaria arianne asha yara missandei sophia hermione ginny luna molly minerva bellatrix nymphadora petunia lily rose violette diane emilie valerie nathalie sylvie celine agathe agnes adele amelie aurore beatrice berenice capucine cecile charlotte clemence colette delphine eugenie eva fanny gabrielle genevieve hortense ines irene jacqueline josephine judith juliette justine lise lou louisa madeleine margot marion mathilde melanie mireille monique nadia nina noemie oceane odile pauline penelope rachel rebecca regine rosalie sabine salome simone solene suzanne therese victoire virginie yvonne zoe eowyn arwen galadriel rosie lobelia elizabeth jane mary emily anna maria elena lyra nora ';
    var PRENOMS_H = ' jean pierre paul jacques louis henri charles francois michel andre philippe nicolas antoine bernard alain claude julien thomas guillaume olivier etienne laurent vincent hugo lucas leo gabriel arthur jules adam raphael noah louis-philippe athos porthos aramis planchet grimaud bazin mousqueton rochefort treville buckingham richelieu bonacieux jussac felton tyrion jon eddard ned robb bran rickon jaime tywin joffrey robert stannis renly theon davos sandor gregor petyr varys samwell sam jorah viserys drogo khal oberyn jojen hodor bronn podrick loras tommen walder roose ramsay jeor aemon beric thoros harry ron albus severus rubeus draco neville sirius remus voldemort frodo sam samsagace gandalf aragorn legolas gimli boromir faramir bilbo pippin merry sauron saruman denethor theoden eomer elrond edmond albert maximilien gerard valentin victor marius javert valjean thenardier gavroche enjolras martin simon robert richard marc mathieu luc yves rene roger marcel georges gaston emile edouard felix fernand gilbert gustave hector jerome joseph leon lucien maurice octave oscar raymond roland sebastien serge tristan xavier yann aldric ';
    function genrePrenom(nom) {
        var p = ' ' + sansAccents(nom.toLowerCase()).split(/[\s']/).filter(Boolean)[0] + ' ';
        if (PRENOMS_F.indexOf(p) >= 0) return 'f';
        if (PRENOMS_H.indexOf(p) >= 0) return 'h';
        return null;
    }

    /* ---------- Découpe en dialogues et narration ---------- */
    var TIRETS = /^\s*[—–―-]\s*/;
    var GUILL_O = /[«“]/, GUILL_F = /[»”]/;
    var MOTS_VIDES = /^(le|la|les|l'|un|une|des|du|de|d'|ce|cet|cette|son|sa|ses|leur|mon|ma|notre|votre)$/i;

    /* Cherche une incise dans un morceau de réplique : ", dit-il," / "? demanda Athos en riant." */
    var RE_INCISE = /([,!?…;:.]|^)\s*((?:s'|se\s+)?[a-zàâäéèêëîïôöùûüçœ']+)(?:-t)?-(il|elle|ils|elles|on|je|tu|nous|vous)\b([^,.;!?…»”—–]*)[,.;!?…]?|([,!?…]|^)\s*((?:s'|se\s+)?[a-zàâäéèêëîïôöùûüçœ']+)\s+(?:(?:[a-zà-ÿ]+ment|alors|encore|aussitôt|enfin|aussi|tout bas|à son tour|à la fois|à mi-voix|d'abord|ensuite|soudain)\s+)?((?:[A-ZÀ-ÖØ-Þ]|celui-ci|celle-ci|ce dernier|cette dernière|l'autre||d'[A-ZÀ-Þ]|l'|le\s|la\s|les\s|M[.\u2024]|Mme|Mlle|un\s|une\s|sa\s|son\s|leur\s|celui|celle|lord\s|lady\s|ser\s|sir\s|maître\s|mestre\s)[^,.;!?…»”—–]*)[,.;!?…]?/g;

    function trouverIncise(texte) {
        // Renvoie { debut, fin, verbe, pronom, sujet, reste } de la première incise valable
        RE_INCISE.lastIndex = 0;
        var m;
        while ((m = RE_INCISE.exec(texte))) {
            var verbe = m[2] || m[6];
            if (!verbe || !estVerbeParole(verbe)) { RE_INCISE.lastIndex = m.index + Math.max(1, (m[1] || m[5] || '').length + 1); continue; }
            var debutIncise = m.index + (m[1] || m[5] || '').length;
            // L'incise ne doit pas être le tout début d'une réplique (« Dit-il » en début n'est pas une incise)
            if (debutIncise < 2 && !(m[1] || m[5])) { RE_INCISE.lastIndex = m.index + 1; continue; }
            return {
                debut: debutIncise, fin: m.index + m[0].length, verbe: verbe,
                pronom: m[3] || '', sujet: (m[7] || '').trim(), complement: (m[4] || '').trim()
            };
        }
        return null;
    }

    /* Nettoie un sujet d'incise : « Athos en se levant » -> « Athos » ; « le jeune homme avec un sourire » -> « le jeune homme » */
    function nettoyerSujet(s) {
        s = s.trim();
        // Nom propre : on garde les mots en majuscule et les particules suivies d'une majuscule (« M. de Tréville », « Lord de Winter »)
        if (/^(?:M[.\u2024]|MM[.\u2024]|Mme|Mlle|Lord|Lady|Ser|Sir|Maître|Mestre|Messire|Dame|[A-ZÀ-Þ]|d'[A-ZÀ-Þ])/.test(s)) {
            var mots = s.split(/\s+/), garde = [];
            for (var i = 0; i < mots.length; i++) {
                var w = mots[i];
                if (/^(M[.\u2024]|MM[.\u2024]|Mme|Mlle|Lord|Lady|Ser|Sir|Maître|Mestre|Messire|Dame)$/.test(w) || /^[A-ZÀ-Þ]/.test(w) || /^d'[A-ZÀ-Þ]/.test(w)) { garde.push(w); continue; }
                if (/^(de|du|des|la|le|van|von|d')$/.test(w) && mots[i + 1] && /^[A-ZÀ-Þ]|^d'[A-ZÀ-Þ]/.test(mots[i + 1])) { garde.push(w); continue; }
                break;
            }
            if (garde.length) return garde.join(' ').replace(/[,;:]$/, '');
        }
        // Groupe nominal : article + (adjectif) + nom (+ « de Buckingham »)
        var gm = s.match(/^(les|le|la|un|une|l')(?:\s+|(?<=l'))((?:(?:jeune|vieux|vieil|vieille|petit|petite|gros|grosse|grand|grande|bon|bonne|brave|pauvre|beau|belle|digne|autre)\s+)?[a-zà-ÿ-]+)(\s+(?:de|du|d')\s*[A-ZÀ-Þ][\wà-ÿ'-]+(?:\s+[A-ZÀ-Þ][\wà-ÿ'-]+)?)?/i);
        if (/^(celui-ci|celle-ci|ce dernier|cette derni[eè]re|l'autre)/i.test(s)) return s.match(/^(celui-ci|celle-ci|ce dernier|cette derni[eè]re|l'autre)/i)[0].toLowerCase();
        if (gm) return (gm[1] + (gm[1] === "l'" ? '' : ' ') + gm[2] + (gm[3] || '')).replace(/\s+/g, ' ');
        s = s.replace(/\s+(en|avec|d'une?|d'un|sans|qui|que|dont|tout|toujours|enfin|alors|aussitôt|encore|à|au|aux|sur|dans|vers|pour|entre|par|comme|tandis|lorsque|quand|puis|et|mais|car|non|si|plus|très|déjà)\b[\s\S]*$/i, '');
        return s.replace(/\s+$/, '').slice(0, 60);
    }

    function decouperParagraphe(texte, etat) {
        // etat.ouvert : une réplique entre guillemets se poursuit sur plusieurs paragraphes
        var segs = [];
        var t = texte;
        if (!t.trim()) return segs;
        var estDialogue = false, corps = t, decal = 0;
        var mTiret = t.match(TIRETS);
        if (etat.ouvert) { estDialogue = true; if (mTiret) { corps = t.slice(mTiret[0].length); decal = mTiret[0].length; etat.nouvelleVoix = true; } else etat.nouvelleVoix = false; }
        else if (/^\s*[«“]/.test(t)) { estDialogue = true; var g = t.match(/^\s*[«“]\s*/)[0]; corps = t.slice(g.length); decal = g.length; etat.ouvert = true; etat.nouvelleVoix = true; }
        else if (mTiret) { estDialogue = true; corps = t.slice(mTiret[0].length); decal = mTiret[0].length; etat.nouvelleVoix = true; }

        if (!estDialogue) {
            // Narration, avec d'éventuelles citations : Il cria : « Arrête ! »
            var re = /[«“]([^»”]{2,})[»”]/g, x, dernier = 0;
            while ((x = re.exec(t))) {
                if (x.index > dernier) segs.push({ type: 'n', d: dernier, f: x.index, t: t.slice(dernier, x.index) });
                segs.push({ type: 'd', d: x.index + 1, f: x.index + 1 + x[1].length, t: x[1], citation: true, avant: t.slice(Math.max(0, x.index - 120), x.index) });
                dernier = x.index + x[0].length;
            }
            // Guillemet ouvert jamais fermé dans ce paragraphe
            var o = t.lastIndexOf('«'), f = t.lastIndexOf('»');
            if (o > f && o >= dernier) {
                if (o > dernier) segs.push({ type: 'n', d: dernier, f: o, t: t.slice(dernier, o) });
                segs.push({ type: 'd', d: o + 1, f: t.length, t: t.slice(o + 1), citation: true, avant: t.slice(Math.max(0, o - 120), o) });
                etat.ouvert = true; etat.nouvelleVoix = true;
                return segs;
            }
            if (dernier < t.length) segs.push({ type: 'n', d: dernier, f: t.length, t: t.slice(dernier) });
            return segs;
        }

        // Fermeture des guillemets dans ce paragraphe ?
        var fin = corps.length, apres = '';
        var iFerme = -1;
        if (etat.ouvert) {
            // « Le “duc Rouge” est charmant » : on suit la profondeur des guillemets
            var prof = 1;
            for (var k = 0; k < corps.length; k++) {
                var c = corps[k];
                if (c === '«' || c === '“') prof++;
                else if (c === '»' || c === '”') { prof--; if (prof === 0) { iFerme = k; break; } }
            }
        }
        if (etat.ouvert && iFerme >= 0) {
            etat.ouvert = false;
            fin = iFerme;
            apres = corps.slice(iFerme + 1);
        }
        var replique = corps.slice(0, fin);
        // Incise
        var inc = trouverIncise(replique);
        var ligne = { type: 'd', d: decal, f: decal + fin, t: replique, nouvelle: etat.nouvelleVoix };
        if (inc) {
            ligne.incise = inc;
            ligne.ton = tonDe(replique.slice(inc.debut, inc.fin) + ' ' + inc.complement);
            ligne.geste = gesteDe(replique.slice(inc.debut, inc.fin) + ' ' + inc.complement);
            var avantInc = replique.slice(0, inc.debut), apresInc = replique.slice(inc.fin);
            segs.push({ type: 'd', d: decal, f: decal + inc.debut, t: avantInc, ligne: ligne });
            segs.push({ type: 'n', d: decal + inc.debut, f: decal + inc.fin, t: replique.slice(inc.debut, inc.fin), incise: true, ligne: ligne });
            if (apresInc.trim()) {
                // Après l'incise : suite de la réplique, ou narration (style moderne sans guillemets)
                var suiteParole = etat.ouvert || iFerme >= 0 || /^\s*[,;]/.test(apresInc) || /\b(je|j'|tu|nous|vous|me|m'|te|t'|mon|ma|mes|ton|ta|tes|notre|votre|moi|toi)\b|[!?]/i.test(apresInc.split(/(?<=[.!?…])\s/)[0]);
                segs.push({ type: suiteParole ? 'd' : 'n', d: decal + inc.fin, f: decal + fin, t: apresInc, ligne: suiteParole ? ligne : null });
            }
        } else {
            segs.push({ type: 'd', d: decal, f: decal + fin, t: replique, ligne: ligne });
        }
        if (apres && apres.replace(/^[\s,.]+/, '').trim()) {
            // « Vous croyez ? » répondit d'Artagnan peu convaincu ; …
            var incApres = trouverIncise(',' + apres);
            var base = decal + fin + 1;
            if (incApres && incApres.debut <= 2 && !ligne.incise) {
                ligne.incise = { verbe: incApres.verbe, pronom: incApres.pronom, sujet: incApres.sujet, complement: incApres.complement };
                ligne.ton = ligne.ton || tonDe(apres.slice(0, 80));
                ligne.geste = ligne.geste || gesteDe(apres.slice(0, 80));
            }
            segs.push({ type: 'n', d: base, f: base + apres.length, t: apres, incise: !!incApres && incApres.debut <= 2 });
        }
        return segs;
    }

    /* ---------- Repérage des personnages ---------- */
    var RE_NOM_BRUT = /(?:\b(?:M[.\u2024]|MM[.\u2024]|Mme|Mlle|Monsieur|Madame|Mademoiselle|Messire|Ser|Sir|Lord|Lady|Dame|Maître|Mestre|le roi|la reine|le prince|la princesse|le comte|la comtesse|le duc|la duchesse|le cardinal|le capitaine|mylord|milady)\s+)?(?:(?:d'|de\s+|du\s+|de\s+la\s+|van\s+|von\s+)?[A-ZÀ-ÖØ-Þ][a-zà-öø-ÿ'’-]+(?:\s+(?:d'|de\s+|du\s+|de\s+la\s+|des\s+)?[A-ZÀ-ÖØ-Þ][a-zà-öø-ÿ'’-]+)*|[dD]['’][A-ZÀ-Þ][a-zà-öø-ÿ'’-]+)/g;
    var NON_NOMS = ' de duc des du ces mes tes vos nos quant lors sinon hormis voyons allons tenez dites ecoutez attendez regardez venez vite certainement assurement bref ailleurs ma foi parbleu morbleu sacrebleu mordieu soudain enfin alors puis ensuite pourtant cependant toutefois neanmoins certes evidemment heureusement malheureusement bientot aussitot apres avant pendant durant lorsque quand comme tandis tant meme ainsi aussi peut-etre sans voila voici quelques plusieurs certains certaines chaque tout tous toute toutes aucun aucune nul nulle personne rien quelqu quelque ou dont lequel laquelle lesquels votre notre leur leurs nos vos ses ces cette cet celle celui ceux celles ici la-bas dehors dedans dessus dessous derriere devant loin pres partout ailleurs hier demain aujourd maintenant jamais toujours souvent parfois deja encore oui non si merci bonjour adieu helas ah oh eh he ho bah bon bien mal tres trop peu assez beaucoup moins plus mieux pire seul seule seuls ensemble debout assis assise long longue grand grande petit petite vieux vieille jeune nouveau nouvelle premier premiere dernier derniere autre autres pourquoi comment combien jusqu depuis vers chez contre parmi selon sous sur entre malgre grace hors outre parce afin puisque lorsqu quoique mais or ni car donc et ou il elle ils elles on je tu nous vous me te se le la les un une des du au aux en y ne pas point guere une fois dieu en a au aux dans sur pour par avec sans sous apres avant depuis pendant cependant pourtant aussi ainsi tout toute tous toutes rien personne chacun chacune quelque quelques jamais toujours ici la ca cela ceci celui celle ceux celles voyons non plus moins tant trop peu tres deja encore meme soit lui eux leur dont parce lorsque tandis mieux pis apres-demain aujourd demain hier vraiment certes peut-etre sans-doute adieu bonjour bonsoir merci pardon excusez mordieu ventrebleu corbleu sacrebleu palsambleu tudieu jarnidieu il elle ils elles je tu nous vous on le la les un une des ce cet cette mais et ou donc or ni car si oui non ah oh eh he bah ha hein bon bien alors puis quand comme pourquoi comment ou qui que quoi dieu seigneur mon ma mes ton ta tes son sa ses notre votre leur leurs voila voici sandis morbleu parbleu diable pardieu tiens allons enfin certes helas chapitre livre tome premier deuxieme lundi mardi mercredi jeudi vendredi samedi dimanche janvier fevrier mars avril mai juin juillet aout septembre octobre novembre decembre monsieur madame mademoiselle messieurs sire majeste eminence excellence altesse ';
    // « D'Artagnan » en début de phrase = « d'Artagnan »
    var RE_NOM = { exec: function (t) { var m = RE_NOM_BRUT.exec(t); if (m) { m[0] = m[0].replace(/^D['’](?=[A-ZÀ-Þ])/, "d'"); } return m; } };
    Object.defineProperty(RE_NOM, 'lastIndex', { get: function () { return RE_NOM_BRUT.lastIndex; }, set: function (v) { RE_NOM_BRUT.lastIndex = v; } });
    function nettoyerNom(n) {
        var mots = n.split(/\s+/);
        while (mots.length > 1 && (NON_NOMS.indexOf(' ' + sansAccents(mots[0].toLowerCase()) + ' ') >= 0 || /^[A-ZÀ-Þ][a-zà-ÿ]*['’][a-zà-ÿ]/.test(mots[0]))) mots.shift();
        return mots.join(' ');
    }
    function estNonNom(n) {
        if (/['’]$/.test(n) || n.replace(/[^A-Za-zÀ-ÿ]/g, '').length < 3) return true;
        var k = ' ' + cleNom(n) + ' ';
        return NON_NOMS.indexOf(k) >= 0 || k.length < 4;
    }

    function Registre(connus) {
        this.p = {};          // id -> personnage
        this.index = {};      // clé de nom -> id
        var self = this;
        (connus || []).forEach(function (c) {
            var id = self.ajouter(c.nom, c.genre, c.source || 'connu');
            var p = self.p[id];
            if (c.age) p.age = c.age;
            if (c.voix != null) p.voix = c.voix;
            (c.alias || []).forEach(function (a) { self.alias(a, id); });
        });
    }
    Registre.prototype.trouver = function (nom) {
        var k = cleNom(nom);
        if (!k) return null;
        if (this.index[k]) return this.index[k];
        // « d'Artagnan » / « Artagnan », « Eddard Stark » / « Eddard »
        var sansPart = k.replace(/^(d'|de |du |de la |le |la |l')/, '');
        if (this.index[sansPart]) return this.index[sansPart];
        var mots = k.split(' ');
        var brut = String(nom).trim().split(/\s+/);
        if (mots.length === 2 && brut.length === 2 && /^[A-ZÀ-Þ][a-zà-ÿ]/.test(brut[0]) && /^[A-ZÀ-Þ][a-zà-ÿ]/.test(brut[1]) && !TITRES_H.test(mots[0]) && !TITRES_F.test(mots[0]) && !/^(lady|lord|ser|sir|le|la|roi|reine)$/.test(mots[0])
            && this.index[mots[0]] && this.p[this.index[mots[0]]] && this.p[this.index[mots[0]]].nom.split(/\s+/).length === 1) {
            // « Catelyn Stark » -> « Catelyn » (et le nom complet devient un alias)
            var id = this.index[mots[0]];
            this.alias(nom, id);
            return id;
        }
        return null;
    };
    Registre.prototype.ajouter = function (nom, genre, source) {
        nom = String(nom).replace(/^(de|du|des)\s+(?=[A-ZÀ-Þ]|M[.\u2024]|Mme|Mlle)/, '');
        nom = nom.replace(/^MM[.\u2024]\s+/, '');
        nom = nom.replace(/^(roi|reine|cardinal|comte|comtesse|duc|duchesse|prince|princesse|lord|lady|ser|sir|mestre|septa)\s/, function (x) { return x.charAt(0).toUpperCase() + x.slice(1); });
        if (!genre) genre = genreGroupe(nom);
        var deja = this.trouver(nom);
        if (deja) { if (genre && !this.p[deja].genreSur) { this.p[deja].genre = genre; } return deja; }
        this.n = (this.n || 0) + 1;
        var id = 'p' + this.n;
        var propre = nom.replace(/^M[.\u2024]\s+(?=d'[A-ZÀ-Þ]|[A-ZÀ-Þ])/, '').replace(/\u2024/g, '.').trim();
        this.p[id] = { id: id, nom: propre, alias: [], genre: genre || null, genreSur: !!genre, votes: { h: 0, f: 0 }, lignes: 0, mentions: 0, age: null, source: source || 'texte' };
        this.alias(nom, id);
        return id;
    };
    Registre.prototype.alias = function (nom, id) {
        var k = cleNom(nom);
        if (!k || this.index[k] && this.index[k] !== id) return;
        this.index[k] = id;
        if (this.p[id].alias.indexOf(nom) < 0 && nom !== this.p[id].nom) this.p[id].alias.push(nom);
    };

    /* Genre d'un groupe nominal : « l'hôte » -> h, « la jeune femme » -> f */
    function genreGroupe(g) {
        var t = sansAccents(g.toLowerCase()).trim();
        var mots = t.split(/\s+/);
        var premier = mots[0] || '';
        if (TITRES_H.test(premier) || TITRES_H.test(mots.slice(0, 2).join(' '))) return 'h';
        if (TITRES_F.test(premier) || TITRES_F.test(mots.slice(0, 2).join(' '))) return 'f';
        if (/^(la|une|cette|sa|ma|ta|notre|votre|leur)$/.test(premier)) return 'f';
        if (/^(le|un|ce|cet|son|mon|ton)$/.test(premier)) return 'h';
        if (/^l'/.test(premier)) {
            var nomCommun = premier.slice(2);
            if (/(esse|euse|ice|ienne|ere|onne|ette|elle|ine|ante|ente|ee)$/.test(nomCommun)) return 'f';
            return 'h';
        }
        var dernier = mots[mots.length - 1];
        if (TITRES_F.test(dernier)) return 'f';
        if (TITRES_H.test(dernier)) return 'h';
        return genrePrenom(g);
    }
    function ageGroupe(g) {
        var t = sansAccents(g.toLowerCase());
        if (/\b(enfant|garcon|garconnet|fillette|gamin|gamine|petit|petite|bambin|marmot|page)\b/.test(t)) return 'enfant';
        if (/\b(vieux|vieil|vieille|vieillard|ancien|ancienne|aieul|grand-pere|grand-mere|mestre|patriarche)\b/.test(t)) return 'vieux';
        if (/\b(jeune|adolescent|adolescente|ecuyer|novice)\b/.test(t)) return 'jeune';
        if (/\b(geant|colosse|ogre|montagne|brute|molosse)\b/.test(t)) return 'grand';
        return null;
    }

    /* Accord au féminin dans la bouche du locuteur : « je suis désolée » */
    function genreParle(t) {
        var s = sansAccents(t.toLowerCase());
        if (/\b(m'a|m'ont|m'avait|m'avaient|m'aura|me suis|m'etais|je suis|suis-je|j'etais|je serais|je serai|je fus)\s+(\w+\s+)?\w+(ee|ees)\b/.test(s)) return 'f';
        if (/\bje suis (seule|prete|contente|heureuse|fiere|sure|certaine|amoureuse|enceinte|fatiguee|desolee|ravie|navree)\b/.test(s)) return 'f';
        if (/\bje suis (seul|pret|content|heureux|fier|sur|certain|amoureux|fatigue|desole|ravi|navre)\b/.test(s)) return 'h';
        var f = (s.match(/\b(je suis|j'etais|je serais|je serai|je fus|suis-je|je me suis|je m'etais|je me sens|je reste|je deviens)\s+(\w+(ee|ie|ue|ise|ite|euse|ive|ere|ienne|ette|elle|ante|ente))\b/g) || []).length;
        var h = (s.match(/\b(je suis|j'etais|je serais|je serai|je fus|suis-je|je me suis|je m'etais|je me sens|je reste|je deviens)\s+(\w+(e|i|u|is|it|eux|if|er|ien|et|el|ant|ent))\b(?![e'])/g) || []).length;
        // « é » final masculin (désolé) vs « ée » : sansAccents transforme é->e : on compte les formes en -ee comme féminines ci-dessus
        if (f > h) return 'f';
        if (h > f && /\b(je suis|je me suis)\s+\w+(e)\b/.test(s) === false) return null;
        return null;
    }

    /* Titres d'adresse : « Sire » -> le roi, « Monseigneur » -> le cardinal… */
    var ADRESSES = [
        [/\b(sire|votre majeste|sa majeste)\b/, /\b(roi|reine|empereur|imperatrice|majeste)\b/],
        [/\b(monseigneur|votre eminence)\b/, /\b(cardinal|eveque|archeveque|eminence|duc)\b/],
        [/\b(votre altesse)\b/, /\b(prince|princesse|duc|duchesse|altesse)\b/],
        [/\b(votre grace|mylord|milord)\b/, /\b(duc|lord|buckingham|grace)\b/],
        [/\b(mon pere)\b/, /\b(pere|abbe|cure|moine|frere)\b/]
    ];
    function destinataireTitre(t, ids, reg) {
        var s = sansAccents(t.toLowerCase());
        for (var i = 0; i < ADRESSES.length; i++) {
            if (!ADRESSES[i][0].test(s)) continue;
            var c = ids.filter(function (id) { var p = reg.p[id]; return p && ADRESSES[i][1].test(sansAccents((p.nom + ' ' + p.alias.join(' ')).toLowerCase())); });
            if (c.length === 1) return c[0];
        }
        return null;
    }
    /* Vocatifs : « Athos, venez ! » -> la réplique s'adresse à Athos (donc ce n'est pas lui qui parle) */
    function vocatifs(t, reg) {
        var res = [];
        var re = /(?:^|[,!?.]\s*|\b(?:mon cher|ma chère|cher|chère|mon ami|mon bon|ma bonne)\s+)([A-ZÀ-ÖØ-Þ][\wà-ÿ'’-]+(?:\s+[A-ZÀ-ÖØ-Þ][\wà-ÿ'’-]+)?)\s*(?=[,!?.…]|$)/g, m;
        while ((m = re.exec(t))) { var id = reg.trouver(m[1]); if (id) res.push(id); }
        // « Monsieur » / « Madame » : genre de celui à qui l'on parle
        var g = /\b(monsieur|messire|sire|mon seigneur|monseigneur|mon pere|mon fils|mon frere)\b/i.test(t) ? 'h' : /\b(madame|mademoiselle|ma dame|ma mere|ma fille|ma soeur|ma sœur|ma reine|milady)\b/i.test(t) ? 'f' : null;
        return { ids: res, genre: g };
    }

    /* ---------- Ambiances, humeurs, bruitages ---------- */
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
    var BRUITAGES = [
        ['tonnerre', /\b(coup de tonnerre|tonnerre (gronda|eclata|roula|retentit|grondait)|la foudre (tomba|frappa)|(un|l') ?eclair (zebra|dechira|illumina|fendit|jaillit|eclaira))\b/],
        ['porte_claque', /\b(la porte (se referma|claqua|claque|se ferma) (violemment|avec fracas|brutalement|derriere)|claqua la porte|referma la porte (violemment|brutalement)|enfonca la porte|la porte vola en eclats)\b/],
        ['porte', /\b(la porte (s'ouvrit|se referma|claqua|grinca|s'entrouvrit|s'ouvre|claque|tourna sur ses gonds)|ouvrit la porte|referma la porte|poussa la porte|grincement de la porte|la porte grinca)\b/],
        ['frapper', /\b(frappa (a|trois coups|deux coups|doucement)|on frappa|coups? (frappes?|a la porte)|toqua)\b/],
        ['degainer', /\b(degaina|tira (son|l')epee|epee hors du fourreau|mit l'epee a la main|lame jaillit|tira sa dague|degainerent)\b/],
        ['epees', /\b(croiserent le fer|les fers se croiserent|fer contre fer|les epees (se croiserent|s'entrechoquerent)|ferraill|para le coup|l'acier (chanta|tinta|resonna))\w*/],
        ['tir', /\b(coup de (feu|pistolet|mousquet|mousqueton|fusil|arquebuse)|detonation|fit feu|tira un coup|la balle siffla)\b/],
        ['fleche', /\b(fleche (siffla|fila|vola|partit)|decocha|tira une fleche|volee de fleches|carreau d'arbalete)\b/],
        ['galop', /\b(au (grand )?galop|partit au galop|galoperent|galopait|bruit de sabots|sabots (claquaient|martelaient|resonnerent))\b/],
        ['hennissement', /\b(hennit|hennissement|hennissa)\w*/],
        ['loup', /\b(hurlement (du|d'un|des) loups?|loups? (hurla|hurlait|hurlerent|hurlaient)|hurla a la lune|loup-garou)\b/],
        ['corbeau', /\b(corbeaux? (croassa|croassait|croasserent)|croassement|un corbeau)\b/],
        ['chien', /\b(chiens? (aboya|aboyait|aboyaient|aboyerent|grogna)|aboiements?)\b/],
        ['cloche', /\b(cloches? (sonna|sonnait|sonnerent|tinta|retentit)|sonna (minuit|midi|l'heure|le tocsin)|le tocsin|carillon|l'horloge sonna|glas)\b/],
        ['cor', /\b(cor (sonna|retentit)|sonna (du|le) cor|trompes? (sonna|retentit|sonnerent)|son du cor|clairon|trompettes? (sonna|retentit))\b/],
        ['verre', /\b(verre (se brisa|vola en eclats|se fracassa)|bris de verre|vitre (se brisa|vola en eclats)|carreaux? vol(a|erent) en eclats|bouteille se brisa)\b/],
        ['fracas', /\b(explosion|explosa|fracas|s'effondra dans un|eboulement|craquement sinistre|vola en eclats)\b/],
        ['pas', /\b(bruit de pas|des pas (resonnerent|retentirent|approchaient|s'approchaient)|pas lourds|entendit marcher)\b/],
        ['coeur', /\b(son c(oe|œ)ur (battait|cognait|tambourinait|s'emballa)|battements de (son )?c(oe|œ)ur)\b/],
        ['vague', /\b(vague (se brisa|deferla|s'ecrasa)|les vagues (se brisaient|deferlaient|frappaient))\b/],
        ['feu', /\b(le feu (prit|s'embrasa|ronflait)|s'embrasa|les flammes (jaillirent|s'eleverent|devorerent)|mit le feu)\b/],
        ['eau', /\b(plongea dans|tomba (a|dans) l'eau|eclaboussa|plouf|dans un grand bruit d'eau)\b/],
        ['coup', /\b(coup de poing|le frappa|le gifla|soufflet|gifle|s'ecroula|tomba lourdement|coup sourd)\b/],
        ['rire', /\b(eclaterent de rire|la salle eclata de rire|tout le monde (rit|eclata de rire)|eclats de rire (fuserent|retentirent))\b/],
        ['foule', /\b(la foule (hurla|gronda|acclama|applaudit|se tut)|acclamations|vivats|applaudissements)\b/],
        ['coup_epee', /\b(brandit (son|sa) (epee|lame|hache)|abattit (son|sa) (epee|lame)|lame fendit l'air|fit tournoyer (son|sa) (epee|lame))\b/],
        ['chaines', /\b(cliquetis des chaines|chaines (cliqueterent|tinterent)|enchaine|fers aux pieds)\b/],
        ['craquement', /\b(le plancher (craqua|grinca)|les marches (craquerent|grincerent)|craquement du bois|le parquet craqua)\b/],
        ['enclume', /\b(marteau sur l'enclume|l'enclume|frappait le metal|forgeron (frappait|martelait))\b/],
        ['hache', /\b(coup de hache|fendait du bois|abattait des arbres|bucheron)\b/],
        ['horloge', /\b(tic-tac|l'horloge|la pendule (sonna|battait))\b/],
        ['magie', /\b(sortilege|incantation|enchantement|lanca un sort|eclair de magie|la magie (jaillit|crepita))\b/],
        ['monstre', /\b(rugissement (de la bete|du monstre|du dragon)|la bete (gronda|rugit)|le monstre (gronda|rugit|hurla))\b/],
        ['murmures', /\b(des murmures (s'eleverent|parcoururent)|chuchotements dans l'ombre|voix murmuraient)\b/]
    ];

    function sansComparaisons(s) { return s.replace(/\b(comme|tel|telle|pareil a|pareille a|semblable a|on eut dit)\s+(un|une|des|le|la|les|l')?\s*[a-z'-]+/g, ' '); }
    function scoresAmbiance(t) {
        var s = sansComparaisons(sansAccents(t.toLowerCase())), r = {};
        AMBIANCES.forEach(function (a) { var n = (s.match(a[1]) || []).length; if (n) r[a[0]] = n * a[2]; });
        return r;
    }
    function scoresHumeur(t) {
        var s = sansComparaisons(sansAccents(t.toLowerCase())), r = {};
        HUMEURS.forEach(function (h) { var n = (s.match(h[1]) || []).length; if (n) r[h[0]] = n; });
        return r;
    }
    function bruitagesDe(t) {
        var s = sansAccents(t.toLowerCase()), res = [];
        BRUITAGES.forEach(function (b) {
            var m = s.match(b[1]);
            if (m) res.push({ son: b[0], pos: Math.max(0, Math.min(1, (s.indexOf(m[0]) + m[0].length * 0.6) / Math.max(1, s.length))) });
        });
        return res;
    }

    /* ---------- Analyse complète ---------- */
    function analyser(entree, progres) {
        var reg = new Registre(entree.connus);
        var forces = entree.forces || {};
        var aliasForces = entree.alias || {}; // groupe nominal -> id (appris de l'utilisateur ou de la saga)
        Object.keys(aliasForces).forEach(function (g) { var id = reg.trouver(aliasForces[g]) || aliasForces[g]; if (reg.p[id]) reg.alias(g, id); });

        /* Passe 1 : découpe, incises, recensement des noms */
        var chapitres = entree.chapitres.map(function (ch, ci) {
            var etat = { ouvert: false };
            var paras = ch.paras.map(function (texte, pi) {
                // « M. de Tréville » : le point de l'abréviation ne coupe pas la phrase (même longueur de texte)
                texte = String(texte).replace(/\b(MM|M|Dr|Mr|Mrs|St|Ste|Mgr|Me|Pr|Cie)\.(?=\s)/g, '$1\u2024');
                if (etat.ouvert && pi > 0 && !/^\s*[—–-]|^\s*[«“]/.test(texte) && !/[»”]/.test(texte) && etat.longueur > 1200) etat.ouvert = false; // guillemet jamais fermé : sécurité
                var segs = decouperParagraphe(texte, etat);
                etat.longueur = etat.ouvert ? (etat.longueur || 0) + texte.length : 0;
                return { t: texte, segs: segs };
            });
            if (progres) progres(0.3 * (ci + 1) / entree.chapitres.length);
            return { titre: ch.titre, paras: paras };
        });

        // Recensement : noms en sujet d'incise (ce sont eux qui parlent) + appositions
        var sujetsNom = {};
        var sujetsGroupes = {};
        var agesVus = {};
        var appositions = {};
        var totalNoms = {};
        chapitres.forEach(function (ch) {
            ch.paras.forEach(function (p) {
                var t = p.t;
                // Noms propres du paragraphe (pour le contexte et les genres)
                var m; RE_NOM.lastIndex = 0;
                while ((m = RE_NOM.exec(t))) {
                    var nom = nettoyerNom(m[0].trim());
                    if (estNonNom(nom)) continue;
                    // « Catelyn Stark » compte aussi pour « Catelyn »
                    var mots = nom.split(/\s+/);
                    if (mots.length === 2 && /^[A-ZÀ-Þ]/.test(mots[0]) && /^[A-ZÀ-Þ]/.test(mots[1]) && !estNonNom(mots[0])) compter(totalNoms, mots[0]);
                    var debutPhrase = m.index === 0 || /[.!?…»—–]\s*$/.test(t.slice(Math.max(0, m.index - 3), m.index));
                    if (debutPhrase && nom.indexOf(' ') < 0 && !/^d'/.test(nom)) { compter(totalNoms, nom + '|debut'); continue; }
                    compter(totalNoms, nom);
                    var avantNom = sansAccents(t.slice(Math.max(0, m.index - 22), m.index).toLowerCase());
                    var ag = avantNom.match(/\b(vieux|vieil|vieille|vieillard|jeune|petit|petite|enfant|gamin|gamine|fillette|geant|colosse)\s+$/);
                    if (ag) compter(agesVus, nom + '|' + ({ vieux: 'vieux', vieil: 'vieux', vieille: 'vieux', vieillard: 'vieux', jeune: 'jeune', petit: 'jeune', petite: 'jeune', geant: 'grand', colosse: 'grand' }[ag[1]] || 'enfant'));
                }
                // Appositions : « d'Artagnan, le jeune Gascon, »
                var ap = /([A-ZÀ-Þ][\wà-ÿ'’-]+|d'[A-ZÀ-Þ][\wà-ÿ'’-]+),\s+((?:le|la|l')\s*(?:jeune|vieux|vieil|vieille|petit|petite|gros|grosse|grand|grande|brave|digne|bon|bonne|pauvre|beau|belle)?\s*[a-zà-ÿ-]+),/g, a;
                while ((a = ap.exec(t))) { if (!estNonNom(a[1])) compter(appositions, a[2].toLowerCase() + '|' + a[1]); }
                p.segs.forEach(function (s) {
                    var inc = s.ligne && s.ligne.incise;
                    if (inc && inc.sujet && s.incise) {
                        var suj = nettoyerSujet(inc.sujet);
                        if (/^[A-ZÀ-Þ]|^d'[A-ZÀ-Þ]|^(M[.\u2024]|Mme|Mlle|Lord|Lady|Ser|Sir|Maître|Mestre)\s/.test(suj)) compter(sujetsNom, suj);
                        else if (/^(le|la|l')/i.test(suj)) compter(sujetsGroupes, sansAccents(suj.toLowerCase()).replace(/\s+/g, ' '));
                    }
                });
            });
        });
        // Chapitres titrés par un nom (« Tyrion ») : point de vue d'un personnage
        chapitres.forEach(function (ch) {
            var t = String(ch.titre || '').replace(/^(chapitre|chap\.)\s+[\wivxlc]+\s*[:.—–-]?\s*/i, '').trim();
            if (/^[A-ZÀ-Þ][\wà-ÿ'’-]+(\s[A-ZÀ-Þ][\wà-ÿ'’-]+)?$/.test(t) && !estNonNom(t)) compter(sujetsNom, t, 0.001);
        });
        // Un nom qui parle au moins une fois, ou cité souvent, devient un personnage
        Object.keys(sujetsNom).forEach(function (n) { n = nettoyerNom(n); if (!estNonNom(n)) { var id = reg.ajouter(n, genreGroupe(n)); reg.p[id].incises = (reg.p[id].incises || 0) + sujetsNom[n]; } });
        // Mots en début de phrase jamais vus ailleurs : noms propres s'ils reviennent et ne sont pas des mots courants
        Object.keys(totalNoms).forEach(function (n) {
            if (n.indexOf('|debut') < 0) return;
            var nom = n.replace('|debut', '');
            if (!totalNoms[nom] && totalNoms[n] >= 2 && !estNonNom(nom) && /^[A-ZÀ-Þ][a-zà-ÿ]{3,}$/.test(nom) && !/(ment|tion|eux|euse|ais|ait|aient|ons|ez|ant)$/.test(nom.toLowerCase())) totalNoms[nom] = 0;
        });
        Object.keys(totalNoms).forEach(function (n) {
            if (n.indexOf('|debut') >= 0) return;
            var tot = totalNoms[n] + (totalNoms[n + '|debut'] || 0);
            var id = reg.trouver(n);
            if (id) reg.p[id].mentions += tot;
            else if (tot >= 6 && /^(M[.\u2024]|Mme|Mlle|Monsieur|Madame|Lord|Lady|Ser|Sir|Maître|Mestre|le roi|la reine)\s/.test(n)) { id = reg.ajouter(n, genreGroupe(n)); reg.p[id].mentions = tot; }
            else if (tot >= 12) { id = reg.ajouter(n, genreGroupe(n)); reg.p[id].mentions = tot; }
            else if (tot >= 2) { id = reg.ajouter(n, genreGroupe(n), 'candidat'); reg.p[id].mentions = tot; reg.p[id].candidat = true; }
        });
        // Fusion des formes courtes : « Tréville » -> « M. de Tréville », « Eddard » -> « Eddard Stark »
        Object.keys(reg.p).forEach(function (id) {
            var p = reg.p[id];
            if (!p) return;
            var mots = cleNom(p.nom).split(' ');
            if (mots.length < 2) return;
            // « Mme Bonacieux » ne doit pas avaler « Bonacieux » (son mari) : le nom de famille seul reste ambigu
            if (/^(M[.\u2024]|MM[.\u2024]|Mme|Mlle|Monsieur|Madame|Mademoiselle|Lord|Lady|Dame|Ser|Sir)\s/.test(p.nom) || /^(M[.\u2024]|Mme|Mlle|Lord|Lady)\s/.test(p.alias.join('|'))) {
                var titre = p.nom.split(/\s+/)[0];
                if (/^(Mme|Mlle|Madame|Mademoiselle|Lady|Dame)$/.test(titre)) return;
            }
            mots.forEach(function (mot) {
                mot = mot.replace(/^(d'|de |du )/, '');
                if (mot.length < 4 || /^(de|du|des|la|le)$/.test(mot)) return;
                var autre = reg.index[mot];
                if (autre && autre !== id && reg.p[autre] && reg.p[autre].source === 'texte' && cleNom(reg.p[autre].nom).split(' ').length === 1) {
                    // Fusion seulement si le nom court n'est partagé par aucun autre personnage
                    var partage = Object.keys(reg.p).filter(function (j) { return j !== id && j !== autre && cleNom(reg.p[j].nom).split(' ').indexOf(mot) >= 0; }).length;
                    if (!partage) fusionner(reg, autre, id);
                }
            });
        });
        // Appositions fiables -> alias (« le Gascon » = d'Artagnan)
        var parGroupe = {};
        Object.keys(appositions).forEach(function (k) {
            var x = k.split('|'); var id = reg.trouver(x[1]); if (!id) return;
            var g = x[0].replace(/\s+/g, ' ');
            parGroupe[g] = parGroupe[g] || {}; compter(parGroupe[g], id, appositions[k]);
        });
        Object.keys(parGroupe).forEach(function (g) {
            var ids = Object.keys(parGroupe[g]);
            if (ids.length === 1 && parGroupe[g][ids[0]] >= 2) reg.alias(g, ids[0]);
            // « le jeune Gascon » -> aussi « le Gascon »
            var court = g.replace(/^(le|la|l')\s*(jeune|vieux|vieil|vieille|petit|petite|gros|grosse|grand|grande|brave|digne|bon|bonne|pauvre|beau|belle)\s+/, '$1 ').replace("l' ", "l'");
            if (court !== g && ids.length === 1 && parGroupe[g][ids[0]] >= 2) reg.alias(court, ids[0]);
        });

        /* Genres : votes par les pronoms qui suivent le nom en début de phrase, titres, prénoms */
        chapitres.forEach(function (ch) {
            ch.paras.forEach(function (p, pi) {
                var phrases = p.t.split(/(?<=[.!?…])\s+/);
                for (var i = 0; i < phrases.length; i++) {
                    var debut = phrases[i].match(/^\s*(?:[—–-]\s*)?((?:M[.\u2024]|Mme|Mlle|Lord|Lady|Ser|Sir|Maître|Mestre)\s+)?((?:d')?[A-ZÀ-Þ][\wà-ÿ'’-]+(?:\s+(?:de\s+|d')?[A-ZÀ-Þ][\wà-ÿ'’-]+)?)/);
                    if (!debut) continue;
                    var id = reg.trouver((debut[1] || '') + debut[2]) || reg.trouver(debut[2]);
                    if (!id) continue;
                    var suite = phrases[i + 1] || (ch.paras[pi + 1] && ch.paras[pi + 1].t) || '';
                    var pr = suite.match(/^\s*(Il|Elle)\b/);
                    if (pr) reg.p[id].votes[pr[1] === 'Il' ? 'h' : 'f']++;
                    // « Athos était assis » / « Arya était assise »
                    var acc = phrases[i].match(/\b(?:était|fut|est|semblait|paraissait|restait|demeura|resta)\s+(?:tout\s+|toute\s+|très\s+|si\s+)?([a-zà-ÿ]+)\b/);
                    if (acc) {
                        var mot = sansAccents(acc[1]);
                        if (/(ee|ise|ite|euse|ive|elle|ienne)$/.test(mot)) reg.p[id].votes.f += 0.5;
                        else if (/(e|is|it|eux|if|el|ien|i|u)$/.test(mot) && !/e$/.test(mot)) reg.p[id].votes.h += 0.3;
                    }
                }
                // Incises au pronom juste après une mention unique : « Athos sourit. — Bien, dit-il. »
            });
        });
        Object.keys(reg.p).forEach(function (id) {
            var p = reg.p[id];
            if (p.genreSur) return;
            var g = genreGroupe(p.nom) || genrePrenom(p.nom);
            var v = p.votes;
            if (v.h + v.f >= 2) {
                if (v.h >= v.f * 2) g = g === 'f' && v.h < 6 ? g : 'h';
                else if (v.f >= v.h * 2) g = g === 'h' && v.f < 6 ? g : 'f';
            }
            p.genre = g || p.genre;
        });

        /* Âge : adjectifs juste devant le nom (« le vieux Grimaud », « la petite Arya ») */
        Object.keys(agesVus).forEach(function (k) {
            var x = k.split('|'); var id = reg.trouver(x[0]); if (!id || reg.p[id].age) return;
            var per = reg.p[id];
            per._ages = per._ages || {}; compter(per._ages, x[1], agesVus[k]);
        });
        Object.keys(reg.p).forEach(function (id) {
            var a = reg.p[id]._ages; delete reg.p[id]._ages;
            if (!a || reg.p[id].age) return;
            var meilleur = Object.keys(a).sort(function (x, y) { return a[y] - a[x]; })[0];
            if (a[meilleur] >= Math.max(2, (reg.p[id].mentions || 0) * 0.04)) reg.p[id].age = meilleur;
        });
        if (progres) progres(0.5);

        /* Désignations (« le Gascon », « le jeune homme », « le cardinal ») : à qui renvoient-elles dans tout le livre ? */
        var corefLivre = {};
        var votesG = {};
        Object.keys(sujetsGroupes).forEach(function (g) { if (sujetsGroupes[g] >= 2) votesG[g] = { _chap: {} }; });
        var groupesListe = Object.keys(votesG);
        if (groupesListe.length) chapitres.forEach(function (ch, ci) {
            ch.paras.forEach(function (p) {
                var narr = p.segs.filter(function (x) { return x.type === 'n' && !x.incise; }).map(function (x) { return x.t; }).join(' ');
                if (!narr) return;
                var n = sansAccents(narr.toLowerCase()), presents = null;
                groupesListe.forEach(function (g) {
                    if (n.indexOf(g) < 0) return;
                    if (!presents) {
                        presents = {}; var m; RE_NOM.lastIndex = 0;
                        while ((m = RE_NOM.exec(narr))) { var id = reg.trouver(nettoyerNom(m[0].trim())); if (id) presents[id] = 1; }
                    }
                    var gen = genreGroupe(g);
                    Object.keys(presents).forEach(function (id) { if (reg.p[id].genre && (!gen || reg.p[id].genre === gen)) { compter(votesG[g], id); votesG[g]._chap[id + '|' + ci] = 1; } });
                });
            });
        });
        Object.keys(sujetsGroupes).forEach(function (g) {
            var rang = g.match(/^(?:le|la|l')\s*(roi|reine|cardinal|pape|empereur|imperatrice|dauphin|regent|regente|prince|princesse|duc|duchesse|comte|comtesse)$/);
            if (!rang) return;
            var c = Object.keys(reg.p).filter(function (id) { var n = sansAccents(reg.p[id].nom.toLowerCase()); return n !== g && new RegExp('\\b' + rang[1] + '\\b').test(n) && !reg.p[id].groupe; });
            if (c.length === 1) corefLivre[g] = c[0];
        });
        groupesListe.forEach(function (g) {
            if (corefLivre[g]) return;
            var v = votesG[g], ids = Object.keys(v).filter(function (k) { return k !== '_chap'; }).sort(function (a, b) { return v[b] - v[a]; });
            if (!ids.length) return;
            var tot = ids.reduce(function (s, id) { return s + v[id]; }, 0);
            var chaps = Object.keys(v._chap).filter(function (k) { return k.indexOf(ids[0] + '|') === 0; }).length;
            if (v[ids[0]] >= 5 && v[ids[0]] >= 2 * (v[ids[1]] || 0) && v[ids[0]] / tot >= 0.5 && chaps >= 2) corefLivre[g] = ids[0];
        });

        /* Livre écrit à la première personne ? (« dis-je » = le narrateur) */
        var je = 0, mots = 0;
        chapitres.slice(0, 6).forEach(function (ch) { ch.paras.forEach(function (p) { p.segs.forEach(function (s) { if (s.type === 'n' && !s.incise) { var t = s.t.toLowerCase(); je += (t.match(/\b(je|j'|me|m'|mon|ma|mes|moi)\b/g) || []).length; mots += t.split(/\s+/).length; } }); }); });
        var premierePersonne = mots > 0 && je / mots > 0.012;

        // Caches (la liste des personnages grandit pendant la passe 2 : on recalcule quand elle change)
        var cacheGroupes = { n: -1, l: [] }, cacheRangs = {};
        function groupesConnus() {
            var n = Object.keys(reg.index).length;
            if (n !== cacheGroupes.n) { cacheGroupes = { n: n, l: Object.keys(reg.index).filter(function (k) { return /^(le|la|l')/.test(k); }) }; cacheRangs = {}; }
            return cacheGroupes.l;
        }
        var TITRES_RANG = [[/\b(son eminence|monseigneur)\b/, /cardinal/], [/\b(sa majeste|le roi)\b/, /\broi\b/], [/\b(la reine)\b/, /reine/]];
        function rangs(re) {
            groupesConnus();
            var k = re.source;
            if (!cacheRangs[k]) cacheRangs[k] = Object.keys(reg.p).filter(function (id) { return re.test(sansAccents(reg.p[id].nom.toLowerCase())); });
            return cacheRangs[k];
        }

        /* Passe 2 : qui parle ? */
        var sortie = { personnages: reg.p, chapitres: [] };
        chapitres.forEach(function (ch, ci) {
            var pov = reg.trouver(String(ch.titre || '').replace(/^(chapitre|chap\.)\s+[\wivxlc]+\s*[:.—–-]?\s*/i, '').trim());
            var lignes = []; // répliques dans l'ordre
            var contexte = []; // derniers personnages cités dans la narration (récents en tête)
            var bloc = 0, narrSansDialogue = 0, changementScene = false;
            var scenesBloc = {};
            var citesDepuis = [];
            ch.paras.forEach(function (p, pi) {
                var aDialogue = p.segs.some(function (s) { return s.type === 'd'; });
                var narration = p.segs.filter(function (s) { return s.type === 'n' && !s.incise; }).map(function (s) { return s.t; }).join(' ');
                if (!aDialogue) {
                    narrSansDialogue += narration.length;
                    if (/^\s*(\*\s*){1,3}$|^\s*[⁂#~]+\s*$/.test(p.t)) { bloc++; narrSansDialogue = 0; contexte = []; changementScene = true; }
                    else if (narrSansDialogue > 700) { bloc++; narrSansDialogue = 0; }
                }
                // Personnages cités dans la narration de ce paragraphe (sujet de phrase en premier)
                var cites = [];
                var m; RE_NOM.lastIndex = 0;
                while ((m = RE_NOM.exec(narration))) { var id = reg.trouver(nettoyerNom(m[0].trim())); if (id && cites.indexOf(id) < 0) cites.push(id); }
                // « lady Catelyn », « ser Jaime » (titre en minuscules)
                var tl = /\b(?:lady|lord|ser|sir|messire|dame|mestre|septa|maître|maitre|roi|reine|prince|princesse)\s+([A-ZÀ-Þ][\wà-ÿ'’-]+)/g, mt;
                while ((mt = tl.exec(narration))) { var id3 = reg.trouver(mt[1]); if (id3 && cites.indexOf(id3) < 0) cites.push(id3); }
                // Groupes nominaux connus (« l'hôte »)
                var nrm = sansAccents(narration.toLowerCase());
                var grp = groupesConnus();
                for (var gi = 0; gi < grp.length; gi++) if (nrm.indexOf(grp[gi]) >= 0) { var id2 = reg.index[grp[gi]]; if (cites.indexOf(id2) < 0) cites.push(id2); }
                TITRES_RANG.forEach(function (x) {
                    if (!x[0].test(nrm)) return;
                    rangs(x[1]).forEach(function (id) { if (cites.indexOf(id) < 0) cites.push(id); });
                });
                var sujetDebut = null;
                var deb = narration.match(/^\s*((?:M[.\u2024]|Mme|Mlle|Lord|Lady|Ser|Sir|Maître|Mestre)\s+)?((?:d')?[A-ZÀ-Þ][\wà-ÿ'’-]+(?:\s+(?:de\s+|d')?[A-ZÀ-Þ][\wà-ÿ'’-]+)?)/);
                if (deb) sujetDebut = reg.trouver((deb[1] || '') + deb[2]) || reg.trouver(deb[2]);
                var dernierPhrase = null;
                var phr = narration.split(/(?<=[.!?…])\s+/).filter(Boolean);
                if (phr.length) {
                    var d2 = phr[phr.length - 1].match(/^\s*((?:M[.\u2024]|Mme|Mlle|Lord|Lady|Ser|Sir)\s+)?((?:d')?[A-ZÀ-Þ][\wà-ÿ'’-]+)/);
                    if (d2) dernierPhrase = reg.trouver((d2[1] || '') + d2[2]) || reg.trouver(d2[2]);
                }
                p.segs.forEach(function (s, si) {
                    s.p = pi;
                    if (s.type !== 'd') return;
                    var L = s.ligne || (s.ligne = { type: 'd', t: s.t });
                    if (L._vu) { L.segs.push(s); return; }
                    L._vu = true; L.segs = [s]; L.p = pi; L.bloc = bloc; L.cle = ci + ':' + pi + ':' + si;
                    L.narrAvant = (si === 0 && pi > 0) ? ch.paras[pi - 1] : null;
                    L.sujetAvant = null;
                    // Battement d'action : « Athos se leva. » juste avant la réplique, ou dans le même paragraphe avant la citation
                    if (s.citation) {
                        var av = s.avant || '';
                        var mm = av.match(/((?:M[.\u2024]|Mme|Mlle|Lord|Lady|Ser|Sir)\s+)?((?:d')?[A-ZÀ-Þ][\wà-ÿ'’-]+(?:\s+(?:de\s+|d')?[A-ZÀ-Þ][\wà-ÿ'’-]+)?)[^.!?«»]*$/);
                        if (mm) L.sujetAvant = reg.trouver((mm[1] || '') + mm[2]) || reg.trouver(mm[2]);
                        if (/\b(il|elle)\s+[^.!?]*(:|dit|demanda|cria)\s*$/i.test(av)) L.pronomAvant = /\belle\b/i.test(av.slice(-60)) ? 'f' : 'h';
                    } else if (L.narrAvant && !L.narrAvant.segs.some(function (x) { return x.type === 'd' && !x.citation; })) {
                        L.sujetAvant = L.narrAvant._dernierSujet || null;
                    }
                    L.contexte = contexte.slice(0, 6);
                    L.citesAvant = citesDepuis.slice(); citesDepuis = [];
                    if (changementScene) { scenesBloc[bloc] = true; changementScene = false; }
                    lignes.push(L);
                });
                p._dernierSujet = dernierPhrase || sujetDebut;
                cites.forEach(function (id) { if (citesDepuis.indexOf(id) < 0) citesDepuis.push(id); });
                // Mise à jour du contexte (les plus récents en tête)
                cites.reverse().forEach(function (id) { var i = contexte.indexOf(id); if (i >= 0) contexte.splice(i, 1); contexte.unshift(id); });
                if (contexte.length > 10) contexte.length = 10;
            });

            var corefCache = {};
            function coreference(chap, ci2, groupe, genre) {
                if (corefCache[groupe] !== undefined) return corefCache[groupe];
                var votes = {};
                chap.paras.forEach(function (p) {
                    var narr = p.segs.filter(function (x) { return x.type === 'n' && !x.incise; }).map(function (x) { return x.t; }).join(' ');
                    if (sansAccents(narr.toLowerCase()).indexOf(groupe) < 0) return;
                    var vus = {}, m; RE_NOM.lastIndex = 0;
                    while ((m = RE_NOM.exec(narr))) { var id = reg.trouver(m[0].trim()); if (id && !vus[id] && (!genre || !reg.p[id].genre || reg.p[id].genre === genre)) { vus[id] = 1; compter(votes, id); } }
                });
                var ord = Object.keys(votes).sort(function (a, b) { return votes[b] - votes[a]; });
                var r = ord.length && votes[ord[0]] >= 3 && votes[ord[0]] >= 2 * (votes[ord[1]] || 0) ? ord[0] : null;
                corefCache[groupe] = r;
                return r;
            }
            /* Indices directs pour chaque réplique */
            lignes.forEach(function (L, li) {
                L.qui = null; L.conf = 0; L.genre = null; L.raison = '';
                var inc = L.incise;
                var voc = vocatifs(L.t, reg);
                L.vocatifs = voc.ids; L.genreDestinataire = voc.genre;
                L.genreParle = genreParle(L.t);
                var forcee = forces[L.cle];
                if (forcee) {
                    L.qui = /^(\?|\?h|\?f|narrateur)$/.test(forcee) ? forcee : (reg.trouver(forcee) || reg.ajouter(forcee, null, 'choix'));
                    L.conf = 1; L.raison = 'choix'; L.fixe = true; return;
                }
                if (inc) {
                    if (inc.sujet) {
                        var suj = nettoyerSujet(inc.sujet);
                        if (/^les\s/.test(suj)) { L.anonyme = true; L.raison = 'choeur'; suj = ''; }
                        if (/^(celui-ci|celle-ci|ce dernier|cette derni[eè]re|l'autre)$/.test(suj)) {
                            // « dit celui-ci » : l'autre personne de l'échange
                            L.genre = /^(celle|cette)/.test(suj) ? 'f' : /^l'autre/.test(suj) ? null : 'h'; L.raison = 'celui-ci'; L.autre = true;
                            suj = '';
                        }
                        var id = suj ? reg.trouver(suj) : null;
                        if (!id) {
                            // Groupe nominal : « l'hôte », « le jeune homme », « le Gascon »
                            var g = sansAccents(suj.toLowerCase());
                            id = reg.trouver(g);
                            if (!id && /^(le|la|l')/.test(g) && g.length < 40 && !/^(le|la|l')\s*(autre|un|une|uns|premier|second|deuxieme|dernier)\b/.test(g)) {
                                // Personnage secondaire désigné par sa fonction (« l'hôte ») : une voix à lui.
                                // Les rangs uniques (le roi, le cardinal…) valent pour tout le livre ; les autres pour le chapitre.
                                var unique = /\b(roi|reine|cardinal|pape|empereur|imperatrice|dauphin|regent|regente|sultan|pharaon|calife|tsar|tsarine)\b/.test(g);
                                var nomG = suj.replace(/\s+/g, ' ');
                                var cleG = unique ? nomG : nomG + ' chap' + String.fromCharCode(97 + ci % 26) + String.fromCharCode(97 + Math.floor(ci / 26) % 26);
                                // « le jeune homme » désigne-t-il presque toujours la même personne dans ce chapitre ?
                                var gcle = sansAccents(nomG.toLowerCase());
                                var choixChap = (entree.aliasChapitres || {})[ci + '|' + cleNom(nomG)];
                                if (choixChap) { L.qui = reg.trouver(choixChap) || reg.ajouter(choixChap, null, 'choix'); L.conf = 0.97; L.raison = 'choix-chapitre'; return; }
                                var coref = unique ? null : coreference(ch, ci, gcle, genreGroupe(suj));
                                if (coref) { L.qui = coref; L.conf = 0.8; L.raison = 'coreference'; return; }
                                if (corefLivre[gcle]) { L.qui = corefLivre[gcle]; L.conf = 0.76; L.raison = 'coreference-livre'; return; }
                                id = reg.trouver(cleG);
                                if (!id) {
                                    id = reg.ajouter(cleG, genreGroupe(suj), 'groupe');
                                    reg.p[id].nom = nomG;
                                    reg.p[id].groupe = true;
                                    reg.p[id].chapitre = unique ? null : ci;
                                    if (!reg.p[id].age) reg.p[id].age = ageGroupe(suj);
                                }
                            }
                        }
                        if (id) { L.qui = id; L.conf = reg.p[id].groupe ? 0.9 : 0.98; L.raison = 'incise'; }
                        else if (L.autre || L.anonyme) { /* rien */ }
                        else { L.genre = genreGroupe(suj); L.raison = /^(un|une|l'un|l'une|quelqu'un|on)\b/i.test(suj) ? 'anonyme' : 'incise-inconnue'; L.anonyme = L.raison === 'anonyme'; }
                    } else if (inc.pronom) {
                        var pg = /^(il|ils)$/.test(inc.pronom) ? 'h' : /^(elle|elles)$/.test(inc.pronom) ? 'f' : null;
                        var sa = L.sujetAvant && reg.p[L.sujetAvant];
                        if (sa && pg && (!sa.genre || sa.genre === pg) && L.vocatifs.indexOf(L.sujetAvant) < 0) {
                            // « Bronn s'approcha. — Ils arrivent, souffla-t-il. » : c'est Bronn
                            if (!sa.genre) { sa.genre = pg; sa.votes[pg] += 2; }
                            L.qui = L.sujetAvant; L.conf = 0.88; L.raison = 'action-pronom';
                        }
                        else if (/^(je|j')$/.test(inc.pronom) && premierePersonne) { L.qui = 'narrateur-je'; L.conf = 0.95; L.raison = 'je'; }
                        else if (inc.pronom === 'on') { L.anonyme = true; }
                        else if (/^(il|ils)$/.test(inc.pronom)) L.genre = 'h';
                        else if (/^(elle|elles)$/.test(inc.pronom)) L.genre = 'f';
                        L.raison = L.raison || 'pronom';
                    }
                }
                if (!L.qui && L.sujetAvant && !L.incise) { L.qui = L.sujetAvant; L.conf = 0.72; L.raison = 'action'; }
                if (!L.genre && L.pronomAvant) L.genre = L.pronomAvant;
                if (!L.genre && L.genreParle) L.genre = L.genreParle;
            });

            /* Participants de chaque bloc de conversation */
            var blocs = {};
            var derniersParticipants = [];
            lignes.forEach(function (L) { (blocs[L.bloc] = blocs[L.bloc] || []).push(L); });
            Object.keys(blocs).forEach(function (b) {
                var ls = blocs[b];
                var participants = [];
                ls.forEach(function (L) { if (L.qui && L.conf >= 0.7 && L.qui !== 'narrateur-je' && participants.indexOf(L.qui) < 0) participants.push(L.qui); });
                // Personnes présentes : celles citées dans la narration juste avant l'échange
                var presents = participants.slice();
                (ls[0].contexte || []).filter(function (id) { return reg.p[id] && (reg.p[id].genre || !reg.p[id].candidat); }).slice(0, 4).forEach(function (id) { if (presents.indexOf(id) < 0) presents.push(id); });
                if (scenesBloc[b]) derniersParticipants = [];
                (derniersParticipants || []).forEach(function (id) { if (presents.indexOf(id) < 0 && reg.p[id]) presents.push(id); });
                ls.forEach(function (L) { L.vocatifs.forEach(function (id) { if (presents.indexOf(id) < 0) presents.push(id); }); });
                // Destinataire nommé ou par son titre (« Sire ») : celui qui parle est l'autre
                ls.forEach(function (L) {
                    var dest = L.vocatifs.length === 1 ? L.vocatifs[0] : destinataireTitre(L.t, presents, reg);
                    if (dest) L.dest = dest;
                });
                // Nouveaux venus : une personne présentée dans la narration juste avant une réplique (« C'était Catelyn Stark. »)
                ls.forEach(function (L, i) {
                    var recents = ls.slice(Math.max(0, i - 5), i).map(function (x) { return x.qui; });
                    L.nouveaux = (L.citesAvant || []).filter(function (id) { return reg.p[id] && reg.p[id].genre && recents.indexOf(id) < 0; });
                });
                var duo = function (i) {
                    // D'abord l'échange local : les deux dernières personnes qui ont parlé autour de cette réplique
                    if (i != null) {
                        var locaux = [], depuis = Math.max(0, i - 3);
                        for (var j = i; j > i - 6 && j >= 0; j--) if (ls[j].nouveaux && ls[j].nouveaux.length) { depuis = Math.max(depuis, j); break; }
                        var nouveau = ls[depuis] && ls[depuis].nouveaux && ls[depuis].nouveaux.length === 1 ? ls[depuis].nouveaux[0] : null;
                        if (nouveau) locaux.push(nouveau);
                        for (var k = depuis; k <= Math.min(ls.length - 1, i + 3); k++) {
                            var x = ls[k];
                            if (k > i && x.nouveaux && x.nouveaux.length) break; // quelqu'un arrive : autre échange
                            if (k !== i && x.qui && x.conf >= 0.8 && x.qui !== 'narrateur-je' && reg.p[x.qui] && locaux.indexOf(x.qui) < 0) locaux.push(x.qui);
                        }
                        if (locaux.length === 2) return locaux;
                        if (locaux.length > 2) return null;
                        if (locaux.length === 1 && tour >= 1) {
                            // Une seule voix connue : son interlocuteur est la personne citée juste avant
                            var ctx = (ls[i].contexte || []).filter(function (id) { return id !== locaux[0] && reg.p[id] && reg.p[id].genre && !reg.p[id].groupe; });
                            if (ctx.length) { duoFaible = participants.indexOf(ctx[0]) < 0; return [locaux[0], ctx[0]]; }
                        }
                    }
                    if (participants.length === 2) return participants;
                    if (participants.length > 2) return null;
                    var p = presents.slice(0, 2);
                    // Un seul participant connu + une seule autre personne présente
                    if (participants.length === 1) {
                        var autres = presents.filter(function (id) { return id !== participants[0]; });
                        if (autres.length === 1) return [participants[0], autres[0]];
                        // Plusieurs personnes citées : la plus récente, si l'échange ne fait intervenir personne d'autre
                        if (autres.length > 1 && tour >= 2) { duoFaible = true; return [participants[0], autres[0]]; }
                        return null;
                    }
                    return presents.length === 2 ? p : null;
                };
                function compatible(L, id) {
                    var g = reg.p[id] && reg.p[id].genre;
                    if (L.vocatifs.indexOf(id) >= 0 || L.dest === id) return false;
                    if (L.genre && g && g !== L.genre) return false;
                    if (L.genreParle && g && g !== L.genreParle) return false;
                    if (L.genreDestinataire && L.genreDestinataire === g && participants.length === 2) {
                        // « Madame » dit à une femme : celui qui parle n'est pas elle… sauf si elles sont deux femmes
                        var autre = participants.filter(function (x) { return x !== id; })[0];
                        if (autre && reg.p[autre] && reg.p[autre].genre !== g) return false;
                    }
                    return true;
                }
                function poser(L, id, conf, raison) {
                    if (L.qui || !id || !compatible(L, id)) return false;
                    L.qui = id; L.conf = conf; L.raison = raison;
                    if (participants.indexOf(id) < 0 && conf >= 0.7) participants.push(id);
                    return true;
                }
                var duoFaible = false;
                for (var tour = 0; tour < 5; tour++) {
                    var change = false;
                    duoFaible = false;
                    ls.forEach(function (L, i) {
                        if (L.qui || L.anonyme) return;
                        var P = ls[i - 1], S = ls[i + 1];
                        var d = duo(i);
                        // Une personne vient d'arriver dans la scène et la réplique est au pronom : c'est elle
                        if (L.nouveaux && L.nouveaux.length && L.genre) {
                            var nv = L.nouveaux.filter(function (id) { return reg.p[id].genre === L.genre && compatible(L, id); });
                            if (nv.length === 1 && poser(L, nv[0], 0.85, 'arrivee')) { change = true; return; }
                        }
                        // « …, madame. » : c'est la seule femme présente qui répond
                        if (P && P.qui && P.genreDestinataire && L.nouvelle !== false) {
                            var rep2 = presents.concat(participants).filter(function (id, k, l) { return l.indexOf(id) === k && id !== P.qui && reg.p[id] && reg.p[id].genre === P.genreDestinataire; });
                            if (rep2.length === 1 && poser(L, rep2[0], 0.8, 'reponse-titre')) { change = true; return; }
                        }
                        // Suite de la même réplique (pas de nouveau tiret)
                        if (P && P.qui && L.nouvelle === false) { L.qui = P.qui; L.conf = P.conf; L.raison = 'suite'; change = true; return; }
                        // On s'adresse à quelqu'un : c'est l'autre qui parle
                        if (L.dest && d && d.indexOf(L.dest) >= 0) { if (poser(L, d[0] === L.dest ? d[1] : d[0], 0.86, 'destinataire')) { change = true; return; } }
                        if (d) {
                            // Alternance avec la réplique d'avant ou d'après
                            if (P && P.qui && d.indexOf(P.qui) >= 0) { if (poser(L, d[0] === P.qui ? d[1] : d[0], duoFaible ? 0.62 : P.conf >= 0.9 ? 0.84 : 0.74, duoFaible ? 'alternance-probable' : 'alternance')) { change = true; return; } }
                            if (S && S.qui && S.nouvelle !== false && d.indexOf(S.qui) >= 0) { if (poser(L, d[0] === S.qui ? d[1] : d[0], S.conf >= 0.9 ? 0.8 : 0.7, 'alternance-arriere')) { change = true; return; } }
                            // La réplique d'avant s'adressait à quelqu'un : c'est lui qui répond
                            if (P && P.dest && d.indexOf(P.dest) >= 0) { if (poser(L, P.dest, 0.8, 'reponse')) { change = true; return; } }
                        }
                        // « …, madame. » : c'est la seule femme présente qui répond
                        if (P && P.qui && P.genreDestinataire && L.nouvelle !== false) {
                            var rep2 = presents.concat(participants).filter(function (id, k, l) { return l.indexOf(id) === k && id !== P.qui && reg.p[id] && reg.p[id].genre === P.genreDestinataire; });
                            if (rep2.length === 1 && poser(L, rep2[0], 0.78, 'reponse-titre')) { change = true; return; }
                        }
                        if (L.autre && P && P.qui) {
                            var autres = presents.filter(function (id) { return id !== P.qui && compatible(L, id); });
                            if (autres.length === 1 && poser(L, autres[0], 0.78, 'celui-ci')) { change = true; return; }
                        }
                        if (L.genre && tour >= 1) {
                            var cand = (participants.length ? participants : presents).filter(function (id) { return compatible(L, id) && reg.p[id].genre === L.genre; });
                            if (cand.length === 1 && poser(L, cand[0], 0.8, 'pronom-seul')) { change = true; return; }
                            var recents = (L.contexte || []).filter(function (id) { return reg.p[id] && reg.p[id].genre === L.genre && compatible(L, id); });
                            if (recents.length && tour >= 2 && poser(L, recents[0], recents.length === 1 ? 0.74 : 0.64, 'pronom-contexte')) { change = true; return; }
                        }
                    });
                    if (!change && tour >= 2) break;
                }
                derniersParticipants = participants.slice(0, 3);
                /* Vérifications automatiques : corrige les attributions contradictoires */
                ls.forEach(function (L, i) {
                    if (!L.qui || L.fixe || L.qui === 'narrateur-je') return;
                    var per = reg.p[L.qui];
                    // Parle à lui-même par son nom ? -> c'est l'autre
                    if (L.vocatifs.indexOf(L.qui) >= 0 && L.conf < 0.95) {
                        var autre = participants.filter(function (id) { return id !== L.qui; });
                        if (autre.length === 1) { L.qui = autre[0]; L.conf = 0.7; L.raison += '+vocatif'; } else { L.qui = null; L.conf = 0; }
                        return;
                    }
                    // Accord au féminin contraire au genre connu
                    if (per && per.genre && L.genreParle && per.genre !== L.genreParle && L.conf < 0.95) { L.qui = null; L.genre = L.genreParle; L.conf = 0; L.raison = 'accord'; return; }
                    // Deux répliques d'affilée du même personnage alors que c'est un nouveau tiret : suspect si l'attribution est faible
                    var P = ls[i - 1];
                    if (P && P.qui === L.qui && L.nouvelle !== false && L.conf < 0.8 && P.conf < 0.95) { L.conf -= 0.15; L.raison += '+doublon'; }
                });
            });

            /* Les répliques restées sans voix gardent au moins le genre */
            lignes.forEach(function (L) {
                if (!L.qui) {
                    L.qui = L.genre ? '?' + L.genre : '?';
                    L.conf = L.genre ? 0.5 : 0;
                }
                if (reg.p[L.qui]) reg.p[L.qui].lignes++;
            });

            /* Ambiance et humeur, lissées sur plusieurs paragraphes */
            var ambCourante = null, humCourante = null, fen = [];
            var outSegs = [];
            ch.paras.forEach(function (p, pi) {
                fen.push(p.t); if (fen.length > 4) fen.shift();
                var sa = scoresAmbiance(fen.join(' ')), sh = scoresHumeur(fen.join(' '));
                var meilleureA = Object.keys(sa).sort(function (a, b) { return sa[b] - sa[a]; })[0];
                if (meilleureA && sa[meilleureA] >= 2.5 && (!ambCourante || sa[meilleureA] > (sa[ambCourante] || 0) * 1.6)) ambCourante = meilleureA;
                else if (ambCourante && !sa[ambCourante] && fen.length >= 4) ambCourante = null;
                var meilleureH = Object.keys(sh).sort(function (a, b) { return sh[b] - sh[a]; })[0];
                var longueur = fen.join(' ').length / 1000;
                var seuilH = { combat: 4, tension: 3, horreur: 3 }[meilleureH] || 3;
                if (meilleureH && sh[meilleureH] >= seuilH && sh[meilleureH] / Math.max(0.6, longueur) >= 2 && (!humCourante || sh[meilleureH] > (sh[humCourante] || 0) * 1.5)) humCourante = meilleureH;
                else if (humCourante && (sh[humCourante] || 0) < 2) humCourante = null;
                if (/^\s*(\*\s*){1,3}$|^\s*[⁂#~]+\s*$/.test(p.t)) { ambCourante = null; humCourante = null; fen = []; outSegs.push({ type: 'pause', p: pi, d: 0, f: p.t.length, t: '' }); return; }
                p.segs.forEach(function (s) {
                    if (!s.t || !s.t.replace(/[\s,.;:!?…«»“”—–-]/g, '')) return;
                    var o = { type: s.type, p: pi, d: s.d, f: s.f, t: s.t, amb: ambCourante, hum: humCourante, lieu: ambCourante && INTERIEUR[ambCourante] ? 'interieur' : ambCourante === 'cave' ? 'cave' : 'exterieur' };
                    if (s.type === 'd' && s.ligne && s.ligne.qui === 'narrateur') o.type = 'n';
                    if (o.type === 'd') {
                        var L = s.ligne;
                        o.qui = L.qui; o.conf = Math.max(0, Math.round(L.conf * 100) / 100); o.ton = L.ton || ''; o.cle = L.cle; o.raison = L.raison;
                        if (L.geste && !L._geste) { o.geste = L.geste; L._geste = true; }
                        if (!o.ton) o.ton = /!\s*$/.test(s.t) && /[A-ZÀ-Þ]{4,}|!{2,}/.test(s.t) ? 'cri' : '';
                    } else {
                        var b = bruitagesDe(s.t);
                        if (b.length) o.sfx = b;
                        if (s.incise) o.incise = true;
                    }
                    outSegs.push(o);
                });
            });
            sortie.chapitres.push({ titre: ch.titre, pov: pov, segments: outSegs });
            if (progres) progres(0.5 + 0.5 * (ci + 1) / chapitres.length);
        });

        // Nettoyage : personnages qui ne parlent jamais et peu cités -> retirés de la liste
        Object.keys(reg.p).forEach(function (id) {
            var p = reg.p[id];
            delete p.votes;
            if (!p.lignes && p.source === 'texte' && p.mentions < 20) p.discret = true;
        });
        return sortie;
    }

    function fusionner(reg, de, vers) {
        var a = reg.p[de], b = reg.p[vers];
        if (!a || !b) return;
        b.mentions += a.mentions; b.lignes += a.lignes; b.incises = (b.incises || 0) + (a.incises || 0);
        if (!b.genre) b.genre = a.genre;
        b.votes.h += a.votes.h; b.votes.f += a.votes.f;
        [a.nom].concat(a.alias).forEach(function (n) { reg.index[cleNom(n)] = vers; if (b.alias.indexOf(n) < 0) b.alias.push(n); });
        Object.keys(reg.index).forEach(function (k) { if (reg.index[k] === de) reg.index[k] = vers; });
        delete reg.p[de];
    }

    var api = { analyser: analyser, decouperParagraphe: decouperParagraphe, trouverIncise: trouverIncise, cleNom: cleNom, tonDe: tonDe, genreGroupe: genreGroupe, bruitagesDe: bruitagesDe };
    if (typeof module === 'object' && module.exports) module.exports = api;
    else racine.WolfFlixConteurAnalyse = api;

    // Dans un Worker : répondre aux demandes d'analyse
    if (typeof WorkerGlobalScope !== 'undefined' && racine instanceof WorkerGlobalScope && !racine.WF_PAS_DE_MESSAGES) {
        racine.addEventListener('message', function (e) {
            if (!e.data || e.data.type !== 'analyser') return;
            try {
                var r = analyser(e.data.entree, function (f) { racine.postMessage({ type: 'progres', f: f }); });
                racine.postMessage({ type: 'resultat', r: r });
            } catch (err) { racine.postMessage({ type: 'erreur', message: String(err && err.stack || err) }); }
        });
    }
})(typeof self !== 'undefined' ? self : this);
