/* WolfFlix — Musique de lecture : de vraies musiques libres (orchestre, piano…) choisies selon la scène.
   Les morceaux viennent de la bande originale de Battle for Wesnoth (GPL v2+ / CC BY-SA 4.0) et de Scott Buckley (CC BY-SA 4.0).
   Ils sont rangés sur la branche « musique » du dépôt du thème (voir LICENCES.md sur cette branche). */
(function () {
    'use strict';
    if (window.WolfFlixMusique) return;

    var DOSSIER = 'https://raw.githubusercontent.com/FenrirRavenswood/wolfflix-theme/musique/';
    /* f : fichier · t : titre · a : auteur · h : humeurs où le morceau va bien · med : sonne médiéval / fantasy
       (évité pour un livre contemporain ou de science-fiction quand il y a mieux) */
    var PISTES = [
        { f: 'knolls', t: 'Knolls', a: 'Timothy Pinkham', h: ['calme', 'tendresse'] },
        { f: 'wanderer', t: 'Wanderer', a: 'Timothy Pinkham', h: ['calme'], med: true },
        { f: 'silvan_sanctuary', t: 'Silvan Sanctuary', a: 'Mattias Westlund', h: ['calme', 'tendresse'], med: true },
        { f: 'northern_mountains', t: 'Northern Mountains', a: 'Mattias Westlund', h: ['calme', 'epique', 'joie'], med: true },
        { f: 'journeys_end', t: "Journey's End", a: 'Mattias Westlund', h: ['calme', 'tristesse'] },
        { f: 'kvothe', t: 'Kvothe', a: 'Scott Buckley', h: ['calme', 'tendresse'] },
        { f: 'decoherence', t: 'Decoherence', a: 'Scott Buckley', h: ['calme', 'mystere'] },
        { f: 'traveling_minstrels', t: 'Traveling Minstrels', a: 'Mattias Westlund', h: ['joie', 'calme'], med: true },
        { f: 'three-sheets', t: 'Three Sheets', a: 'Scott Buckley', h: ['joie'], med: true },
        { f: 'knalgan_theme', t: 'Knalgan Theme', a: 'Ryan Reilly', h: ['joie'], med: true },
        { f: 'loyalists', t: 'Loyalists', a: 'Joseph G. Toscano', h: ['epique', 'joie'], med: true },
        { f: 'love_theme', t: 'Love Theme', a: 'Ryan Reilly', h: ['tendresse'] },
        { f: 'elvish-theme', t: 'Elvish Theme', a: 'Doug Kaufman', h: ['tendresse', 'calme'], med: true },
        { f: 'sad', t: 'Sad', a: 'Tyler Johnson', h: ['tristesse'] },
        { f: 'transience', t: 'Transience', a: 'Aleksi Aubry-Carlson', h: ['tristesse'] },
        { f: 'the_king_is_dead', t: 'The King is Dead', a: 'Mattias Westlund', h: ['tristesse'], med: true },
        { f: 'casualties_of_war', t: 'Casualties of War', a: 'Tyler Johnson', h: ['tristesse', 'tension'] },
        { f: 'nunc_dimittis', t: 'Nunc Dimittis', a: 'Jeremy Nicoll', h: ['tristesse', 'calme'], med: true },
        { f: 'underground', t: 'Underground', a: 'Aleksi Aubry-Carlson', h: ['mystere', 'horreur'] },
        { f: 'the_deep_path', t: 'The Deep Path', a: 'Gianmarco Leone', h: ['mystere'] },
        { f: 'into_the_shadows', t: 'Into the Shadows', a: 'Tyler Johnson', h: ['mystere', 'tension'] },
        { f: 'revelation', t: 'Revelation', a: 'Joseph G. Toscano', h: ['mystere', 'tension'] },
        { f: 'phase_shift', t: 'Phase Shift', a: 'Scott Buckley', h: ['mystere', 'tension'] },
        { f: 'helios', t: 'Helios', a: 'Scott Buckley', h: ['tension', 'epique'] },
        { f: 'suspense', t: 'Suspense', a: 'Ryan Reilly', h: ['tension'] },
        { f: 'the_dangerous_symphony', t: 'The Dangerous Symphony', a: 'Gianmarco Leone', h: ['tension', 'horreur'] },
        { f: 'cry_from_elensefar', t: 'Cry from Elensefar', a: 'pluft', h: ['tension', 'epique'], med: true },
        { f: 'battle', t: 'Battle', a: 'Aleksi Aubry-Carlson', h: ['combat'], med: true },
        { f: 'battle-epic', t: 'Battle (Epic)', a: 'Doug Kaufman', h: ['combat'] },
        { f: 'frantic', t: 'Frantic', a: 'Stephen Rozanc', h: ['combat'] },
        { f: 'siege_of_laurelmor', t: 'Siege of Laurelmor', a: 'Doug Kaufman', h: ['combat', 'epique'], med: true },
        { f: 'the_city_falls', t: 'The City Falls', a: 'Doug Kaufman', h: ['combat', 'tristesse'] },
        { f: 'northerners', t: 'Northerners', a: 'Stephen Rozanc', h: ['combat'], med: true },
        { f: 'weight_of_revenge', t: 'Weight of Revenge', a: 'Doug Kaufman', h: ['combat', 'tension'] },
        { f: 'primal-carnage', t: 'Primal Carnage', a: 'Scott Buckley', h: ['combat'] },
        { f: 'juggernaut-louder', t: 'Juggernaut', a: 'Scott Buckley', h: ['combat', 'epique'] },
        { f: 'heroes_rite', t: "Heroes' Rite", a: 'Doug Kaufman', h: ['epique'], med: true },
        { f: 'legends_of_the_north', t: 'Legends of the North', a: 'Mattias Westlund', h: ['epique'], med: true },
        { f: 'breaking_the_chains', t: 'Breaking the Chains', a: 'Mattias Westlund', h: ['epique', 'combat'] },
        { f: 'return_to_wesnoth', t: 'Return to Wesnoth', a: 'Mattias Westlund', h: ['epique', 'calme'], med: true },
        { f: 'heavens-remix', t: 'Heavens (remix)', a: 'gabriel silver, dalas', h: ['epique', 'mystere'] },
        { f: 'undead_siege', t: 'Undead Siege', a: 'Tomek Szczęsny', h: ['horreur', 'combat'], med: true },
        { f: 'scary_ambient_wind', t: 'Scary Ambient Wind', a: 'Alexandr Zhelanov', h: ['horreur', 'mystere'] },
        { f: 'vengeful', t: 'Vengeful', a: 'Jeremy Nicoll', h: ['horreur', 'tension'] }
    ];
    var FONDU = 5; // secondes de fondu enchaîné entre deux morceaux

    function Lecteur() {
        var AC = window.AudioContext || window.webkitAudioContext;
        var ctx = this.ctx = new AC({ latencyHint: 'playback' });
        this.sortie = ctx.createGain();
        this.sortie.connect(ctx.destination);
        this.volume = 0.4;
        this.sortie.gain.value = this.volume * this.volume; // courbe plus naturelle pour l'oreille
        this.palette = 'fantasy';
        this.humeur = null;
        this.courant = null;   // { piste, el, gain, debut }
        this.recents = [];     // derniers morceaux joués (pour ne pas réentendre toujours les mêmes)
        this.surMorceau = null;
        var self = this;
        this.minuterie = setInterval(function () { self.surveiller(); }, 1000);
    }
    Lecteur.prototype.choisir = function (humeur, sauf) {
        var self = this, moderne = this.palette === 'contemporain' || this.palette === 'sf';
        var l = PISTES.filter(function (p) { return p.h.indexOf(humeur) >= 0 && p !== sauf; });
        if (moderne) { var m = l.filter(function (p) { return !p.med; }); if (m.length) l = m; }
        // Priorité aux morceaux où cette humeur est la principale, et à ceux pas entendus récemment
        var frais = l.filter(function (p) { return self.recents.indexOf(p.f) < 0; });
        if (frais.length) l = frais;
        var principaux = l.filter(function (p) { return p.h[0] === humeur; });
        if (principaux.length && Math.random() < 0.75) l = principaux;
        return l[Math.floor(Math.random() * l.length)] || null;
    };
    Lecteur.prototype.lancer = function (piste, fondu) {
        if (!piste) return;
        var ctx = this.ctx, el = new Audio();
        el.crossOrigin = 'anonymous';
        el.preload = 'auto';
        el.src = DOSSIER + piste.f + '.mp3';
        var g = ctx.createGain();
        g.gain.value = 0;
        try { ctx.createMediaElementSource(el).connect(g); } catch (e) { /* lecture directe */ }
        g.connect(this.sortie);
        var nouveau = { piste: piste, el: el, gain: g, debut: Date.now() };
        var self = this;
        el.addEventListener('ended', function () { if (self.courant === nouveau) self.suivant(); });
        el.addEventListener('error', function () {
            // Morceau indisponible : on passe à un autre (au plus une fois toutes les 10 s)
            if (self.courant === nouveau && Date.now() - (self.derniereErreur || 0) > 10000) { self.derniereErreur = Date.now(); self.suivant(); }
        });
        var t = ctx.currentTime;
        g.gain.setValueAtTime(0, t);
        g.gain.linearRampToValueAtTime(1, t + (fondu || FONDU));
        el.play().catch(function () { /* il faudra un geste : reprendre() s'en charge */ });
        this.eteindre(this.courant, fondu);
        this.courant = nouveau;
        this.recents.push(piste.f);
        if (this.recents.length > 8) this.recents.shift();
        if (this.surMorceau) this.surMorceau(piste, this.humeur);
    };
    Lecteur.prototype.eteindre = function (c, fondu) {
        if (!c) return;
        var t = this.ctx.currentTime, d = fondu || FONDU;
        c.gain.gain.cancelScheduledValues(t);
        c.gain.gain.setValueAtTime(c.gain.gain.value, t);
        c.gain.gain.linearRampToValueAtTime(0, t + d);
        setTimeout(function () { try { c.el.pause(); c.el.removeAttribute('src'); c.el.load(); c.gain.disconnect(); } catch (e) { /* rien */ } }, d * 1000 + 300);
    };
    /* Humeur de la scène : change de morceau seulement si le morceau actuel ne lui va pas */
    Lecteur.prototype.poserHumeur = function (humeur) {
        humeur = humeur || 'calme';
        if (humeur === this.humeur && this.courant) return;
        var ancienne = this.humeur;
        this.humeur = humeur;
        if (this.courant && this.courant.piste.h.indexOf(humeur) >= 0) { if (this.surMorceau) this.surMorceau(this.courant.piste, humeur); return; }
        // Pas de changement trop rapide (sauf pour un combat ou une scène d'angoisse qui commence)
        var age = this.courant ? (Date.now() - this.courant.debut) / 1000 : 999;
        if (age < 25 && humeur !== 'combat' && humeur !== 'horreur' && ancienne) { this.enAttente = true; return; }
        this.enAttente = false;
        this.lancer(this.choisir(humeur), humeur === 'combat' ? 2.5 : FONDU);
    };
    Lecteur.prototype.suivant = function () {
        this.lancer(this.choisir(this.humeur || 'calme', this.courant && this.courant.piste), FONDU);
    };
    Lecteur.prototype.surveiller = function () {
        var c = this.courant;
        if (!c || this.ctx.state !== 'running') return;
        if (this.enAttente && (Date.now() - c.debut) / 1000 >= 25) { this.enAttente = false; var h = this.humeur; this.humeur = null; this.poserHumeur(h); return; }
        // Fondu enchaîné vers le morceau suivant un peu avant la fin
        var el = c.el;
        if (el.duration && isFinite(el.duration) && el.duration - el.currentTime < FONDU && !c.fin) { c.fin = true; this.suivant(); }
    };
    Lecteur.prototype.reglerVolume = function (v) {
        this.volume = v;
        this.sortie.gain.setTargetAtTime(v * v, this.ctx.currentTime, 0.2);
    };
    Lecteur.prototype.reprendre = function () {
        if (this.ctx.state !== 'running') this.ctx.resume();
        if (this.courant && this.courant.el.paused) this.courant.el.play().catch(function () { /* geste requis */ });
    };
    Lecteur.prototype.pause = function () {
        this.ctx.suspend();
        if (this.courant) this.courant.el.pause();
    };
    Lecteur.prototype.fermer = function () {
        clearInterval(this.minuterie);
        this.eteindre(this.courant, 0.8);
        this.courant = null;
        var ctx = this.ctx;
        setTimeout(function () { try { ctx.close(); } catch (e) { /* rien */ } }, 1500);
    };

    window.WolfFlixMusique = { Lecteur: Lecteur, PISTES: PISTES };
})();
