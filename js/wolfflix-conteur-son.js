/* WolfFlix — Conteur : le son (ambiances, bruitages, musique, réverbération), tout est fabriqué en direct
   par le navigateur (Web Audio) : gratuit, sans fichier à télécharger, sans limite. */
(function () {
    'use strict';
    if (window.WolfFlixConteurSon) return;

    function alea(a, b) { return a + Math.random() * (b - a); }
    /* Vrais enregistrements (Oculus Audio Pack, 0 A.D., Simone Piervergili, OpenGameArt, USFWS : voir sons/LICENCES.md).
       Nombre de variantes de chaque son ; chargés seulement quand ils servent. */
    var REELS = { amb_campagne: 1, amb_chateau: 1, amb_ferme: 1, amb_feu: 1, amb_foret: 1, amb_foret_vent: 1, amb_marche: 1, amb_mer: 1, amb_neige: 1, amb_nuit: 1, amb_orage: 1, amb_plage: 1, amb_pluie: 1, amb_pluie_int: 1, amb_port: 1, amb_riviere: 1, amb_ruisseau: 1, amb_taverne: 1, amb_tempete: 1, amb_vent: 1,
        chaines: 1, chien: 2, coup: 2, coup_epee: 3, craquement: 1, cri_f: 1, cri_h: 1, degainer: 3, douleur_f: 1, douleur_h: 1, effort_f: 1, effort_h: 1, enclume: 1, epees: 5, feu: 2, fleche: 3, fracas: 1, frapper: 1, hache: 1, halete_f: 1, halete_h: 1,
        hennissement: 3, horloge: 1, loup: 1, magie: 1, monstre: 1, murmures: 1, pas: 1, porte: 3, porte_claque: 2, ricanement: 1, rire_f: 3, rire_h: 3, soupir: 1, tir: 2, tonnerre: 4, verre: 2 };
    /* Couches d'une ambiance : [son, volume] ; « synth » ajoute la partie fabriquée */
    var COUCHES = {
        pluie: [['amb_pluie', 1]], orage: [['amb_orage', 1]], vent: [['amb_vent', 0.9]], neige: [['amb_neige', 0.8]], mer: [['amb_mer', 1]], riviere: [['amb_riviere', 0.9]],
        foret: [['amb_foret', 1]], nuit: [['amb_nuit', 1]], feu: [['amb_feu', 1]], taverne: [['amb_taverne', 0.9], ['amb_feu', 0.3]], foule: [['amb_marche', 1]],
        bataille: [['amb_vent', 0.5], ['synth', 1]], chateau: [['amb_chateau', 0.8], ['amb_feu', 0.22]], cave: [['synth', 1]], eglise: [['synth', 1]],
        chevauchee: [['amb_foret_vent', 0.7], ['synth', 1]], campagne: [['amb_campagne', 0.9]], desert: [['amb_vent', 0.8]]
    };
    function choisir(l) { return l[Math.floor(Math.random() * l.length)]; }

    function Son() {
        var AC = window.AudioContext || window.webkitAudioContext;
        var ctx = this.ctx = new AC({ latencyHint: 'playback' });
        this.sortie = ctx.createGain();
        // Compresseur doux : le niveau reste égal, rien ne sature
        this.comp = ctx.createDynamicsCompressor();
        this.comp.threshold.value = -14; this.comp.knee.value = 12; this.comp.ratio.value = 3; this.comp.attack.value = 0.01; this.comp.release.value = 0.25;
        this.sortie.connect(this.comp);
        // Sur téléphone : passer par un élément <audio> pour que la lecture continue écran éteint.
        // Sur ordinateur : sortie directe (le chemin le plus propre, sans risque de grésillement)
        var mobile = window.matchMedia && matchMedia('(pointer: coarse)').matches;
        if (!mobile) this.comp.connect(ctx.destination);
        else try {
            this.flux = ctx.createMediaStreamDestination();
            this.comp.connect(this.flux);
            this.audioEl = document.createElement('audio');
            this.audioEl.setAttribute('playsinline', '');
            this.audioEl.srcObject = this.flux.stream;
        } catch (e) { this.comp.connect(ctx.destination); }

        this.bus = {};
        var self = this;
        ['voix', 'ambiance', 'musique', 'bruitages'].forEach(function (n) {
            var g = ctx.createGain(); g.connect(self.sortie); self.bus[n] = g;
        });
        this.volumes = { voix: 1, ambiance: 0.55, musique: 0.4, bruitages: 0.7 };
        // Réverbération (salle, cave, cathédrale…) partagée
        this.reverb = ctx.createConvolver();
        this.reverbGain = ctx.createGain(); this.reverbGain.gain.value = 0.9;
        this.reverb.connect(this.reverbGain); this.reverbGain.connect(this.sortie);
        this.envoiVoix = ctx.createGain(); this.envoiVoix.gain.value = 0.05; this.envoiVoix.connect(this.reverb);
        this.envoiSons = ctx.createGain(); this.envoiSons.gain.value = 0.25; this.envoiSons.connect(this.reverb);
        this.lieu = null; this.poserLieu('exterieur');
        // Bruits de base (boucles de 4 s)
        this.bruits = { blanc: this.bruit('blanc'), rose: this.bruit('rose'), brun: this.bruit('brun') };
        this.ambiance = null; this.ambianceNom = null;
        this.musique = null; this.humeur = null; this.palette = 'fantasy';
        this.parle = false;
        this.dossier = ((window.WolfFlix && window.WolfFlix.BASE) || 'https://cdn.jsdelivr.net/gh/FenrirRavenswood/wolfflix-theme@main/') + 'sons/';
        this.cache = {};
        this.appliquerVolumes();
    }
    /* Chargement d'un enregistrement (une seule fois) */
    Son.prototype.tampon = function (nom) {
        var self = this;
        if (!this.cache[nom]) {
            this.cache[nom] = fetch(this.dossier + nom + '.mp3').then(function (r) { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); })
                .then(function (b) { return new Promise(function (ok, ko) { self.ctx.decodeAudioData(b, ok, ko); }); });
            this.cache[nom].catch(function () { delete self.cache[nom]; });
        }
        return this.cache[nom];
    };
    Son.prototype.variante = function (base) {
        var n = REELS[base];
        return n ? base + '_' + (1 + Math.floor(Math.random() * n)) : null;
    };
    /* Joue un vrai son ponctuel ; renvoie false s'il n'existe pas (le son fabriqué prend le relais) */
    Son.prototype.jouerReel = function (base, o) {
        var nom = this.variante(base), self = this;
        if (!nom) return Promise.resolve(false);
        o = o || {};
        return this.tampon(nom).then(function (buf) {
            var ctx = self.ctx, src = ctx.createBufferSource(), g = ctx.createGain();
            src.buffer = buf;
            src.playbackRate.value = o.hauteur || alea(0.96, 1.04);
            g.gain.value = (o.gain != null ? o.gain : 1) * (o.loin ? 0.35 : 1);
            var dernier = src;
            if (o.loin) { var lp = filtre(ctx, 'lowpass', 1800); src.connect(lp); dernier = lp; }
            if (ctx.createStereoPanner) { var p = ctx.createStereoPanner(); p.pan.value = o.pan != null ? o.pan : alea(-0.35, 0.35); dernier.connect(p); dernier = p; }
            dernier.connect(g); g.connect(o.dest || self.bus.bruitages);
            var e = ctx.createGain(); e.gain.value = o.loin ? 0.8 : 0.35; g.connect(e); e.connect(self.envoiSons);
            src.start(ctx.currentTime + (o.retard || 0.02));
            return true;
        }, function () { return false; });
    };
    /* Une boucle d'ambiance enregistrée */
    Son.prototype.boucleReelle = function (nom, dest, volume) {
        var self = this;
        return this.tampon(nom).then(function (buf) {
            var ctx = self.ctx, src = ctx.createBufferSource(), g = ctx.createGain();
            src.buffer = buf; src.loop = true; g.gain.value = volume;
            src.connect(g); g.connect(dest);
            src.start(0, alea(0, Math.max(0, buf.duration - 1)));
            return src;
        });
    };

    Son.prototype.demarrer = function () {
        if (this.ctx.state !== 'running') this.ctx.resume();
        if (this.audioEl && this.audioEl.paused) this.audioEl.play().catch(function () { /* geste requis */ });
    };
    Son.prototype.pause = function () {
        this.ctx.suspend();
        if (this.audioEl) this.audioEl.pause();
    };
    Son.prototype.fermer = function () {
        try { this.arreterAmbiance(0.2); this.arreterMusique(0.2); } catch (e) { /* rien */ }
        var c = this.ctx, el = this.audioEl;
        setTimeout(function () { try { if (el) { el.pause(); el.srcObject = null; } c.close(); } catch (e) { /* rien */ } }, 400);
    };
    Son.prototype.appliquerVolumes = function () {
        var t = this.ctx.currentTime, self = this;
        Object.keys(this.bus).forEach(function (n) {
            var v = self.volumes[n];
            if ((n === 'musique' || n === 'ambiance') && self.parle) v *= n === 'musique' ? 0.4 : 0.6; // la voix passe devant
            self.bus[n].gain.setTargetAtTime(v * (n === 'voix' ? 1 : n === 'musique' ? 0.32 : n === 'ambiance' ? 0.42 : 0.5), t, 0.25);
        });
    };
    Son.prototype.voixActive = function (oui) { if (this.parle !== oui) { this.parle = oui; this.appliquerVolumes(); } };

    /* ---------- Matières premières ---------- */
    Son.prototype.bruit = function (type) {
        var ctx = this.ctx, n = ctx.sampleRate * 4, b = ctx.createBuffer(1, n, ctx.sampleRate), d = b.getChannelData(0);
        var b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0, dernier = 0;
        for (var i = 0; i < n; i++) {
            var w = Math.random() * 2 - 1;
            if (type === 'blanc') d[i] = w * 0.5;
            else if (type === 'rose') {
                b0 = 0.99886 * b0 + w * 0.0555179; b1 = 0.99332 * b1 + w * 0.0750759; b2 = 0.969 * b2 + w * 0.153852;
                b3 = 0.8665 * b3 + w * 0.3104856; b4 = 0.55 * b4 + w * 0.5329522; b5 = -0.7616 * b5 - w * 0.016898;
                d[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.09; b6 = w * 0.115926;
            } else { dernier = (dernier + 0.02 * w) / 1.02; d[i] = dernier * 3.2; }
        }
        // Fondu aux bords pour une boucle sans clic
        for (var k = 0; k < 2000; k++) { var f = k / 2000; d[k] *= f; d[n - 1 - k] *= f; }
        return b;
    };
    Son.prototype.source = function (type, debit) {
        var s = this.ctx.createBufferSource();
        s.buffer = this.bruits[type]; s.loop = true;
        s.loopStart = alea(0, 1); s.loopEnd = s.buffer.duration;
        if (debit) s.playbackRate.value = debit;
        s.start(0, alea(0, 3.5));
        return s;
    };
    function filtre(ctx, type, f, q) { var x = ctx.createBiquadFilter(); x.type = type; x.frequency.value = f; if (q != null) x.Q.value = q; return x; }
    function chaine(nodes) { for (var i = 0; i < nodes.length - 1; i++) nodes[i].connect(nodes[i + 1]); return nodes[nodes.length - 1]; }
    function lfo(ctx, freq, ampl, cible, decal) {
        var o = ctx.createOscillator(), g = ctx.createGain();
        o.frequency.value = freq; g.gain.value = ampl; o.connect(g); g.connect(cible);
        o.start(ctx.currentTime + (decal || 0));
        return o;
    }

    /* Réverbération selon le lieu */
    Son.prototype.poserLieu = function (lieu) {
        if (this.lieu === lieu) return;
        this.lieu = lieu;
        var duree = { exterieur: 0.7, interieur: 1.3, chateau: 2, cave: 3.2, eglise: 4.5 }[lieu] || 0.8;
        var ctx = this.ctx, n = Math.floor(ctx.sampleRate * duree), b = ctx.createBuffer(2, n, ctx.sampleRate);
        for (var c = 0; c < 2; c++) {
            var d = b.getChannelData(c);
            for (var i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, lieu === 'exterieur' ? 4 : 2.4);
        }
        this.reverb.buffer = b;
        var t = ctx.currentTime;
        // Écho très léger sur la voix (assez pour sentir le lieu, jamais au point de gêner la compréhension)
        this.envoiVoix.gain.setTargetAtTime({ exterieur: 0, interieur: 0.025, chateau: 0.04, cave: 0.06, eglise: 0.07 }[lieu] || 0, t, 0.5);
    };

    /* ---------- Ambiances ---------- */
    var AMB = {};
    AMB.vent = function (s, g, fort) {
        var ctx = s.ctx, src = s.source('brun', 1);
        var bp = filtre(ctx, 'bandpass', 500, 0.9);
        lfo(ctx, 0.07, 350, bp.frequency); lfo(ctx, 0.13, 180, bp.frequency, 2);
        var v = ctx.createGain(); v.gain.value = fort ? 0.9 : 0.5;
        lfo(ctx, 0.09, fort ? 0.4 : 0.25, v.gain);
        chaine([src, bp, v, g]);
        var siff = s.source('blanc', 1), bp2 = filtre(ctx, 'bandpass', 1600, 6), v2 = ctx.createGain(); v2.gain.value = fort ? 0.05 : 0.02;
        lfo(ctx, 0.05, 500, bp2.frequency); lfo(ctx, 0.11, fort ? 0.04 : 0.015, v2.gain);
        chaine([siff, bp2, v2, g]);
    };
    AMB.pluie = function (s, g, forte) {
        var ctx = s.ctx, src = s.source('rose', 1);
        var hp = filtre(ctx, 'highpass', 500), lp = filtre(ctx, 'lowpass', forte ? 9000 : 6500);
        var v = ctx.createGain(); v.gain.value = forte ? 0.75 : 0.45;
        chaine([src, hp, lp, v, g]);
        var grave = s.source('brun', 1), lp2 = filtre(ctx, 'lowpass', 300), v3 = ctx.createGain(); v3.gain.value = forte ? 0.35 : 0.15;
        chaine([grave, lp2, v3, g]);
        // Gouttes plus nettes
        return s.boucle(function () {
            var n = forte ? 6 : 3;
            for (var i = 0; i < n; i++) s.goutte(g, ctx.currentTime + alea(0, 0.5), forte ? 0.08 : 0.05);
        }, 500);
    };
    AMB.orage = function (s, g) {
        AMB.pluie(s, g, true); AMB.vent(s, g, false);
        return s.boucle(function () { if (Math.random() < 0.06) s.bruitage('tonnerre', { loin: Math.random() < 0.6 }); }, 1000);
    };
    AMB.neige = function (s, g) {
        var ctx = s.ctx, src = s.source('rose', 0.6), bp = filtre(ctx, 'bandpass', 1200, 0.6), v = ctx.createGain(); v.gain.value = 0.12;
        lfo(ctx, 0.06, 0.07, v.gain);
        chaine([src, bp, v, g]);
        AMB.vent(s, g, false);
    };
    AMB.mer = function (s, g) {
        var ctx = s.ctx;
        for (var k = 0; k < 2; k++) {
            var src = s.source(k ? 'rose' : 'brun', 1), lp = filtre(ctx, 'lowpass', k ? 2500 : 700), v = ctx.createGain(); v.gain.value = 0;
            chaine([src, lp, v, g]);
            (function (v, lp, k) {
                s.boucle(function () {
                    var t = ctx.currentTime, d = alea(5, 9);
                    v.gain.cancelScheduledValues(t);
                    v.gain.setTargetAtTime(k ? 0.35 : 0.7, t, d * 0.25);
                    v.gain.setTargetAtTime(0.08, t + d * 0.55, d * 0.2);
                    lp.frequency.setTargetAtTime(k ? 3500 : 900, t, d * 0.2);
                    lp.frequency.setTargetAtTime(k ? 1500 : 400, t + d * 0.5, d * 0.2);
                }, k ? 7300 : 6100, true);
            })(v, lp, k);
        }
        return s.boucle(function () { if (Math.random() < 0.15) s.mouette(g); }, 4000);
    };
    AMB.riviere = function (s, g) {
        var ctx = s.ctx;
        for (var k = 0; k < 3; k++) {
            var src = s.source('rose', 1), bp = filtre(ctx, 'bandpass', 900 + k * 700, 1.2), v = ctx.createGain(); v.gain.value = 0.25;
            lfo(ctx, 3 + k * 2.3, 0.15, v.gain); lfo(ctx, 0.3 + k * 0.2, 300, bp.frequency);
            chaine([src, bp, v, g]);
        }
        return s.boucle(function () { if (Math.random() < 0.5) s.goutte(g, ctx.currentTime + alea(0, 0.4), 0.06, 900); }, 600);
    };
    AMB.foret = function (s, g) {
        AMB.vent(s, g, false);
        var ctx = s.ctx, src = s.source('rose', 1), bp = filtre(ctx, 'highpass', 2500), v = ctx.createGain(); v.gain.value = 0.05;
        lfo(ctx, 0.2, 0.04, v.gain); chaine([src, bp, v, g]); // feuillage
        return s.boucle(function () { if (Math.random() < 0.35) s.oiseau(g); }, 2500);
    };
    AMB.campagne = function (s, g) {
        AMB.vent(s, g, false);
        return s.boucle(function () { if (Math.random() < 0.18) s.oiseau(g); }, 3500);
    };
    AMB.nuit = function (s, g) {
        var ctx = s.ctx, src = s.source('brun', 0.7), lp = filtre(ctx, 'lowpass', 400), v = ctx.createGain(); v.gain.value = 0.2;
        chaine([src, lp, v, g]);
        var grillons = s.boucle(function () { if (Math.random() < 0.7) s.grillon(g); }, 900);
        s.boucle(function () { if (Math.random() < 0.06) s.chouette(g); }, 5000);
        return grillons;
    };
    AMB.feu = function (s, g) {
        var ctx = s.ctx, src = s.source('brun', 1), lp = filtre(ctx, 'lowpass', 500), v = ctx.createGain(); v.gain.value = 0.55;
        lfo(ctx, 0.4, 0.15, v.gain); chaine([src, lp, v, g]);
        return s.boucle(function () {
            var n = Math.floor(alea(1, 7));
            for (var i = 0; i < n; i++) s.craquement(g, ctx.currentTime + alea(0, 0.35));
        }, 400);
    };
    AMB.taverne = function (s, g) {
        AMB.feu(s, g);
        s.brouhaha(g, 0.4, 6);
        return s.boucle(function () { if (Math.random() < 0.25) s.tinter(g); if (Math.random() < 0.05) s.bruitage('rire', { gain: 0.3 }); }, 2000);
    };
    AMB.foule = function (s, g) { s.brouhaha(g, 0.6, 9); AMB.vent(s, g, false); };
    AMB.bataille = function (s, g) {
        var ctx = s.ctx, src = s.source('brun', 1), lp = filtre(ctx, 'lowpass', 350), v = ctx.createGain(); v.gain.value = 0.6;
        lfo(ctx, 0.15, 0.25, v.gain); chaine([src, lp, v, g]);
        s.brouhaha(g, 0.35, 8, true);
        return s.boucle(function () {
            if (Math.random() < 0.45) s.bruitage('epees', { gain: alea(0.15, 0.4), loin: true });
            if (Math.random() < 0.08) s.bruitage('cor', { gain: 0.25, loin: true });
        }, 1200);
    };
    AMB.chateau = function (s, g) {
        var ctx = s.ctx, src = s.source('brun', 0.5), lp = filtre(ctx, 'lowpass', 180), v = ctx.createGain(); v.gain.value = 0.22;
        chaine([src, lp, v, g]);
        return s.boucle(function () { if (Math.random() < 0.05) s.craquement(g, ctx.currentTime, 0.4); if (Math.random() < 0.03) s.bruitage('pas', { gain: 0.12, loin: true }); }, 2500);
    };
    AMB.cave = function (s, g) {
        var ctx = s.ctx, o = ctx.createOscillator(), v = ctx.createGain();
        o.frequency.value = 55; o.type = 'sine'; v.gain.value = 0.05; o.connect(v); v.connect(g); o.start();
        var src = s.source('brun', 0.4), lp = filtre(ctx, 'lowpass', 150), v2 = ctx.createGain(); v2.gain.value = 0.25; chaine([src, lp, v2, g]);
        return s.boucle(function () { if (Math.random() < 0.55) s.goutte(g, ctx.currentTime + alea(0, 0.8), 0.18, alea(700, 1600), true); }, 1300);
    };
    AMB.eglise = function (s, g) {
        var ctx = s.ctx;
        [110, 164.8, 220, 277.2].forEach(function (f, i) {
            var o = ctx.createOscillator(), bp = filtre(ctx, 'bandpass', 600 + i * 300, 3), v = ctx.createGain();
            o.type = 'sawtooth'; o.frequency.value = f; o.detune.value = alea(-8, 8); v.gain.value = 0.025;
            lfo(ctx, 0.05 + i * 0.02, 0.02, v.gain); chaine([o, bp, v, g]); o.start();
        });
        var src = s.source('brun', 0.4), lp = filtre(ctx, 'lowpass', 160), v2 = ctx.createGain(); v2.gain.value = 0.15; chaine([src, lp, v2, g]);
    };
    AMB.chevauchee = function (s, g) {
        AMB.vent(s, g, false);
        var ctx = s.ctx, t0 = ctx.currentTime + 0.1;
        return s.boucle(function () {
            var t = ctx.currentTime + 0.05;
            [0, 0.12, 0.24].forEach(function (d) { s.sabot(g, t + d, 0.35); });
        }, 460);
    };
    AMB.desert = function (s, g) {
        var ctx = s.ctx, src = s.source('blanc', 1), bp = filtre(ctx, 'bandpass', 3000, 0.7), v = ctx.createGain(); v.gain.value = 0.06;
        lfo(ctx, 0.08, 0.05, v.gain); chaine([src, bp, v, g]);
        AMB.vent(s, g, false);
    };

    /* Ce qui reste fabriqué par-dessus les enregistrements */
    var EXTRAS = {
        bataille: function (s, g) {
            var ctx = s.ctx, src = s.source('brun', 1), lp = filtre(ctx, 'lowpass', 350), v = ctx.createGain(); v.gain.value = 0.5;
            lfo(ctx, 0.15, 0.2, v.gain); chaine([src, lp, v, g]);
            s.brouhaha(g, 0.3, 8, true);
            return s.boucle(function () {
                if (Math.random() < 0.5) s.bruitage('epees', { loin: true, gain: alea(0.4, 0.8) });
                if (Math.random() < 0.12) s.bruitage('fleche', { loin: true });
                if (Math.random() < 0.06) s.bruitage('cor', { gain: 0.25, loin: true });
            }, 1100);
        },
        chevauchee: function (s, g) {
            var ctx = s.ctx;
            return s.boucle(function () { var t = ctx.currentTime + 0.05; [0, 0.12, 0.24].forEach(function (d) { s.sabot(g, t + d, 0.35); }); }, 460);
        }
    };
    /* Petits sons qui composent les ambiances */
    Son.prototype.boucle = function (fn, ms, aussitot) {
        var self = this, amb = this._construction;
        if (aussitot) fn();
        var id = setInterval(function () { if (self.ctx.state === 'running') fn(); }, ms);
        if (amb) amb.minuteries.push(id);
        return id;
    };
    Son.prototype.goutte = function (dest, t, gain, freq, echo) {
        var ctx = this.ctx, o = ctx.createOscillator(), v = ctx.createGain();
        var f = freq || alea(2000, 5000);
        o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f * 0.5, t + 0.04);
        v.gain.setValueAtTime(0, t); v.gain.linearRampToValueAtTime(gain * alea(0.3, 1), t + 0.002); v.gain.exponentialRampToValueAtTime(0.0001, t + 0.06);
        o.connect(v); v.connect(dest); if (echo) v.connect(this.envoiSons);
        o.start(t); o.stop(t + 0.08);
    };
    Son.prototype.oiseau = function (dest) {
        var ctx = this.ctx, t = ctx.currentTime + alea(0, 1), base = alea(2500, 4500), n = Math.floor(alea(2, 6)), motif = Math.random();
        var pan = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
        if (pan) { pan.pan.value = alea(-0.8, 0.8); pan.connect(dest); }
        for (var i = 0; i < n; i++) {
            var o = ctx.createOscillator(), v = ctx.createGain(), d = alea(0.06, 0.14), ti = t + i * alea(0.1, 0.18);
            o.frequency.setValueAtTime(base * (motif > 0.5 ? 1 : 1.3), ti);
            o.frequency.exponentialRampToValueAtTime(base * (motif > 0.5 ? 1.4 : 0.8), ti + d);
            v.gain.setValueAtTime(0, ti); v.gain.linearRampToValueAtTime(0.06, ti + 0.01); v.gain.exponentialRampToValueAtTime(0.0001, ti + d);
            o.connect(v); v.connect(pan || dest); o.start(ti); o.stop(ti + d + 0.02);
        }
    };
    Son.prototype.grillon = function (dest) {
        var ctx = this.ctx, t = ctx.currentTime + alea(0, 0.5), f = alea(4000, 4800);
        var o = ctx.createOscillator(), v = ctx.createGain();
        o.frequency.value = f; v.gain.value = 0;
        for (var i = 0; i < 3; i++) { var ti = t + i * 0.05; v.gain.setValueAtTime(0, ti); v.gain.linearRampToValueAtTime(0.012, ti + 0.01); v.gain.linearRampToValueAtTime(0, ti + 0.035); }
        o.connect(v); v.connect(dest); o.start(t); o.stop(t + 0.2);
    };
    Son.prototype.chouette = function (dest) {
        var ctx = this.ctx, t = ctx.currentTime + 0.2;
        [[0, 0.35], [0.55, 0.9]].forEach(function (x, i) {
            var o = ctx.createOscillator(), v = ctx.createGain(), bp = filtre(ctx, 'bandpass', 400, 4);
            o.type = 'triangle'; o.frequency.setValueAtTime(i ? 360 : 400, t + x[0]); o.frequency.linearRampToValueAtTime(i ? 330 : 380, t + x[1]);
            v.gain.setValueAtTime(0, t + x[0]); v.gain.linearRampToValueAtTime(0.06, t + x[0] + 0.06); v.gain.linearRampToValueAtTime(0, t + x[1]);
            chaine([o, bp, v, dest]); v.connect(this.envoiSons); o.start(t + x[0]); o.stop(t + x[1] + 0.05);
        }, this);
    };
    Son.prototype.mouette = function (dest) {
        var ctx = this.ctx, t = ctx.currentTime + 0.1;
        for (var i = 0; i < 3; i++) {
            var o = ctx.createOscillator(), v = ctx.createGain(), bp = filtre(ctx, 'bandpass', 1600, 2), ti = t + i * 0.28;
            o.type = 'sawtooth'; o.frequency.setValueAtTime(1100, ti); o.frequency.linearRampToValueAtTime(1500, ti + 0.08); o.frequency.linearRampToValueAtTime(900, ti + 0.22);
            v.gain.setValueAtTime(0, ti); v.gain.linearRampToValueAtTime(0.02, ti + 0.03); v.gain.linearRampToValueAtTime(0, ti + 0.24);
            chaine([o, bp, v, dest]); o.start(ti); o.stop(ti + 0.3);
        }
    };
    Son.prototype.craquement = function (dest, t, gain) {
        var ctx = this.ctx, s = ctx.createBufferSource(), hp = filtre(ctx, 'highpass', alea(1500, 4000)), v = ctx.createGain(), d = alea(0.005, 0.03);
        s.buffer = this.bruits.blanc;
        v.gain.setValueAtTime(gain || alea(0.1, 0.35), t); v.gain.exponentialRampToValueAtTime(0.0001, t + d);
        chaine([s, hp, v, dest]); s.start(t, alea(0, 3)); s.stop(t + d + 0.01);
    };
    Son.prototype.sabot = function (dest, t, gain) {
        var ctx = this.ctx, o = ctx.createOscillator(), v = ctx.createGain();
        o.frequency.setValueAtTime(140, t); o.frequency.exponentialRampToValueAtTime(60, t + 0.06);
        v.gain.setValueAtTime(gain, t); v.gain.exponentialRampToValueAtTime(0.0001, t + 0.09);
        o.connect(v); v.connect(dest); o.start(t); o.stop(t + 0.1);
        this.craquement(dest, t, gain * 0.4);
    };
    Son.prototype.tinter = function (dest) {
        var ctx = this.ctx, t = ctx.currentTime + alea(0, 1), base = alea(2500, 3500);
        [1, 2.76, 5.4].forEach(function (k, i) {
            var o = ctx.createOscillator(), v = ctx.createGain();
            o.frequency.value = base * k; v.gain.setValueAtTime(0.02 / (i + 1), t); v.gain.exponentialRampToValueAtTime(0.0001, t + 0.4);
            o.connect(v); v.connect(dest); o.start(t); o.stop(t + 0.45);
        });
    };
    /* Brouhaha : des « voix » faites de bruit filtré dont les formants bougent comme une conversation */
    Son.prototype.brouhaha = function (dest, gain, n, cris) {
        var ctx = this.ctx;
        for (var i = 0; i < n; i++) {
            var src = this.source('rose', 1), bp = filtre(ctx, 'bandpass', alea(400, 1100), 4), bp2 = filtre(ctx, 'bandpass', alea(1200, 2600), 5), v = ctx.createGain();
            v.gain.value = gain / n * 2.2;
            lfo(ctx, alea(2, 5), alea(150, 300), bp.frequency); lfo(ctx, alea(3, 6), alea(200, 500), bp2.frequency);
            lfo(ctx, alea(0.2, 0.6), gain / n * 1.8, v.gain);
            var m = ctx.createGain(); m.gain.value = 1;
            src.connect(bp); src.connect(bp2); bp.connect(v); bp2.connect(v); v.connect(dest);
        }
    };

    Son.prototype.poserAmbiance = function (nom) {
        if (nom === this.ambianceNom) return;
        this.ambianceNom = nom;
        this.arreterAmbiance(3);
        if (!nom || !AMB[nom]) return;
        var ctx = this.ctx, g = ctx.createGain();
        g.gain.value = 0; g.connect(this.bus.ambiance);
        var amb = { gain: g, minuteries: [], sources: [] };
        var self = this, couches = COUCHES[nom] || [['synth', 1]];
        if (nom === 'pluie' && (this.lieu === 'interieur' || this.lieu === 'chateau')) couches = [['amb_pluie_int', 1]];
        var synth = function () {
            self._construction = amb;
            try { AMB[nom](self, g); } catch (e) { /* ambiance indisponible */ }
            self._construction = null;
        };
        var reelles = couches.filter(function (c) { return c[0] !== 'synth'; });
        if (couches.some(function (c) { return c[0] === 'synth'; })) {
            // Parties fabriquées gardées : sabots de la chevauchée, rumeur de bataille, cave, église
            self._construction = amb;
            try { (EXTRAS[nom] || AMB[nom])(self, g); } catch (e) { /* rien */ }
            self._construction = null;
        }
        if (reelles.length) {
            Promise.all(reelles.map(function (c) { return self.boucleReelle(c[0], g, c[1]); })).then(function (srcs) {
                if (self.ambiance !== amb) { srcs.forEach(function (x) { try { x.stop(); } catch (e) { /* rien */ } }); return; }
                amb.sources = amb.sources.concat(srcs);
            }, function () { if (self.ambiance === amb) synth(); }); // pas de réseau : ambiance fabriquée
        }
        // Événements ponctuels réels pendant l'ambiance
        if (nom === 'orage') amb.minuteries.push(setInterval(function () { if (self.ctx.state === 'running' && Math.random() < 0.08) self.bruitage('tonnerre', { loin: Math.random() < 0.5 }); }, 1000));
        if (nom === 'nuit') amb.minuteries.push(setInterval(function () { if (self.ctx.state === 'running' && Math.random() < 0.012) self.bruitage('loup', { loin: true }); }, 1000));
        if (nom === 'taverne') amb.minuteries.push(setInterval(function () { if (self.ctx.state === 'running' && Math.random() < 0.04) self.jouerReel(Math.random() < 0.5 ? 'rire_h' : 'rire_f', { loin: true, gain: 0.5, dest: g }); }, 1000));
        g.gain.setTargetAtTime(1, ctx.currentTime, 1.2);
        this.ambiance = amb;
        this.poserLieu({ taverne: 'interieur', chateau: 'chateau', cave: 'cave', eglise: 'eglise' }[nom] || 'exterieur');
    };
    Son.prototype.arreterAmbiance = function (fondu) {
        var a = this.ambiance;
        if (!a) return;
        this.ambiance = null;
        a.minuteries.forEach(clearInterval);
        a.gain.gain.setTargetAtTime(0, this.ctx.currentTime, (fondu || 2) / 3);
        setTimeout(function () { (a.sources || []).forEach(function (x) { try { x.stop(); } catch (e) { /* rien */ } }); try { a.gain.disconnect(); } catch (e) { /* rien */ } }, (fondu || 2) * 1000 + 500);
    };

    /* ---------- Bruitages ponctuels ---------- */
    var SFX = {};
    SFX.tonnerre = function (s, g, o) {
        var ctx = s.ctx, t = ctx.currentTime + (o.loin ? alea(0.3, 1.2) : 0.05), d = alea(3, 6);
        var src = ctx.createBufferSource(); src.buffer = s.bruits.brun;
        var lp = filtre(ctx, 'lowpass', o.loin ? 300 : 900), v = ctx.createGain();
        v.gain.setValueAtTime(0, t); v.gain.linearRampToValueAtTime(o.loin ? 0.6 : 1.2, t + (o.loin ? 0.4 : 0.05));
        for (var i = 1; i < 5; i++) v.gain.setTargetAtTime(alea(0.3, 0.9) * (o.loin ? 0.6 : 1), t + i * d / 6, 0.15);
        v.gain.setTargetAtTime(0, t + d * 0.6, d * 0.2);
        lp.frequency.setTargetAtTime(120, t + 0.3, d * 0.3);
        chaine([src, lp, v, g]); v.connect(s.envoiSons); src.start(t, alea(0, 2)); src.stop(t + d + 1);
        if (!o.loin) s.craquement(g, t, 0.6);
    };
    SFX.porte = function (s, g) {
        var ctx = s.ctx, t = ctx.currentTime + 0.05;
        var o = ctx.createOscillator(), bp = filtre(ctx, 'bandpass', 900, 8), v = ctx.createGain();
        o.type = 'sawtooth'; o.frequency.setValueAtTime(70, t);
        for (var i = 0; i < 10; i++) o.frequency.linearRampToValueAtTime(alea(60, 140), t + i * 0.07);
        v.gain.setValueAtTime(0, t); v.gain.linearRampToValueAtTime(0.25, t + 0.1); v.gain.linearRampToValueAtTime(0, t + 0.75);
        chaine([o, bp, v, g]); v.connect(s.envoiSons); o.start(t); o.stop(t + 0.8);
        SFX.coup(s, g, { t: t + 0.85, gain: 0.5 });
    };
    SFX.coup = function (s, g, o) {
        var ctx = s.ctx, t = (o && o.t) || ctx.currentTime + 0.05, x = ctx.createOscillator(), v = ctx.createGain();
        x.frequency.setValueAtTime(110, t); x.frequency.exponentialRampToValueAtTime(45, t + 0.15);
        v.gain.setValueAtTime((o && o.gain) || 0.8, t); v.gain.exponentialRampToValueAtTime(0.0001, t + 0.25);
        x.connect(v); v.connect(g); v.connect(s.envoiSons); x.start(t); x.stop(t + 0.3);
        s.craquement(g, t, 0.25);
    };
    SFX.frapper = function (s, g) {
        var t = s.ctx.currentTime + 0.05;
        [0, 0.28, 0.56].forEach(function (d) { SFX.coup(s, g, { t: t + d, gain: 0.45 }); });
    };
    SFX.degainer = function (s, g) {
        var ctx = s.ctx, t = ctx.currentTime + 0.05, src = ctx.createBufferSource(), bp = filtre(ctx, 'bandpass', 3000, 3), v = ctx.createGain();
        src.buffer = s.bruits.blanc;
        bp.frequency.setValueAtTime(2500, t); bp.frequency.exponentialRampToValueAtTime(7000, t + 0.5);
        v.gain.setValueAtTime(0, t); v.gain.linearRampToValueAtTime(0.25, t + 0.1); v.gain.linearRampToValueAtTime(0, t + 0.55);
        chaine([src, bp, v, g]); src.start(t); src.stop(t + 0.6);
        s.metal(g, t + 0.52, 0.18, 2200);
    };
    Son.prototype.metal = function (dest, t, gain, base) {
        var ctx = this.ctx, self = this;
        [1, 1.47, 2.09, 2.56, 3.9, 5.1].forEach(function (k, i) {
            var o = ctx.createOscillator(), v = ctx.createGain(), d = alea(0.4, 1.2) / (1 + i * 0.3);
            o.frequency.value = base * k * alea(0.98, 1.02); v.gain.setValueAtTime(gain / (1 + i * 0.6), t); v.gain.exponentialRampToValueAtTime(0.0001, t + d);
            o.connect(v); v.connect(dest); v.connect(self.envoiSons); o.start(t); o.stop(t + d + 0.05);
        });
        this.craquement(dest, t, gain);
    };
    SFX.epees = function (s, g, o) {
        var t = s.ctx.currentTime + 0.05, n = o.loin ? 1 : Math.floor(alea(2, 4)), gain = (o.gain || 0.5);
        for (var i = 0; i < n; i++) s.metal(g, t + i * alea(0.18, 0.4), gain * alea(0.6, 1), alea(900, 1600));
    };
    SFX.tir = function (s, g) {
        var ctx = s.ctx, t = ctx.currentTime + 0.05, src = ctx.createBufferSource(), lp = filtre(ctx, 'lowpass', 2500), v = ctx.createGain();
        src.buffer = s.bruits.blanc; lp.frequency.setValueAtTime(4000, t); lp.frequency.exponentialRampToValueAtTime(200, t + 0.4);
        v.gain.setValueAtTime(1, t); v.gain.exponentialRampToValueAtTime(0.0001, t + 0.6);
        chaine([src, lp, v, g]); v.connect(s.envoiSons); src.start(t); src.stop(t + 0.7);
        SFX.coup(s, g, { t: t, gain: 0.7 });
    };
    SFX.fleche = function (s, g) {
        var ctx = s.ctx, t = ctx.currentTime + 0.05, src = ctx.createBufferSource(), bp = filtre(ctx, 'bandpass', 1500, 4), v = ctx.createGain();
        src.buffer = s.bruits.blanc; bp.frequency.setValueAtTime(3500, t); bp.frequency.exponentialRampToValueAtTime(900, t + 0.45);
        v.gain.setValueAtTime(0, t); v.gain.linearRampToValueAtTime(0.35, t + 0.2); v.gain.linearRampToValueAtTime(0, t + 0.45);
        chaine([src, bp, v, g]); src.start(t); src.stop(t + 0.5);
        SFX.coup(s, g, { t: t + 0.47, gain: 0.25 });
    };
    SFX.galop = function (s, g) {
        var t = s.ctx.currentTime + 0.05;
        for (var i = 0; i < 9; i++) [0, 0.11, 0.22].forEach(function (d) { s.sabot(g, t + i * 0.45 + d, 0.4 * (1 - i / 12)); });
    };
    SFX.hennissement = function (s, g) {
        var ctx = s.ctx, t = ctx.currentTime + 0.05, o = ctx.createOscillator(), bp = filtre(ctx, 'bandpass', 1400, 2), v = ctx.createGain();
        o.type = 'sawtooth'; o.frequency.setValueAtTime(520, t); o.frequency.linearRampToValueAtTime(820, t + 0.3); o.frequency.linearRampToValueAtTime(450, t + 1.3);
        lfo(ctx, 22, 60, o.frequency);
        v.gain.setValueAtTime(0, t); v.gain.linearRampToValueAtTime(0.12, t + 0.1); v.gain.linearRampToValueAtTime(0, t + 1.3);
        chaine([o, bp, v, g]); v.connect(s.envoiSons); o.start(t); o.stop(t + 1.4);
    };
    SFX.loup = function (s, g, o) {
        var ctx = s.ctx, t = ctx.currentTime + 0.1, d = alea(2.6, 3.6);
        var x = ctx.createOscillator(), f1 = filtre(ctx, 'bandpass', 800, 3), f2 = filtre(ctx, 'lowpass', 1800), v = ctx.createGain();
        x.type = 'triangle';
        x.frequency.setValueAtTime(330, t); x.frequency.linearRampToValueAtTime(520, t + d * 0.25); x.frequency.setValueAtTime(520, t + d * 0.6); x.frequency.linearRampToValueAtTime(400, t + d);
        lfo(ctx, 5.5, 7, x.frequency, 0.4);
        v.gain.setValueAtTime(0, t); v.gain.linearRampToValueAtTime(0.22 * (o.loin ? 0.5 : 1), t + 0.5); v.gain.setValueAtTime(0.22 * (o.loin ? 0.5 : 1), t + d * 0.7); v.gain.linearRampToValueAtTime(0, t + d);
        x.connect(f1); x.connect(f2); f1.connect(v); f2.connect(v); v.connect(g);
        var e = ctx.createGain(); e.gain.value = 3; v.connect(e); e.connect(s.envoiSons);
        x.start(t); x.stop(t + d + 0.1);
    };
    SFX.corbeau = function (s, g) {
        var ctx = s.ctx, t = ctx.currentTime + 0.05;
        for (var i = 0; i < 3; i++) {
            var o = ctx.createOscillator(), bp = filtre(ctx, 'bandpass', 1100, 3), v = ctx.createGain(), ti = t + i * 0.42;
            o.type = 'sawtooth'; o.frequency.setValueAtTime(420, ti); o.frequency.linearRampToValueAtTime(330, ti + 0.25);
            lfo(ctx, 40, 50, o.frequency);
            v.gain.setValueAtTime(0, ti); v.gain.linearRampToValueAtTime(0.12, ti + 0.03); v.gain.linearRampToValueAtTime(0, ti + 0.28);
            chaine([o, bp, v, g]); v.connect(s.envoiSons); o.start(ti); o.stop(ti + 0.3);
        }
    };
    SFX.chien = function (s, g) {
        var ctx = s.ctx, t = ctx.currentTime + 0.05;
        for (var i = 0; i < 2; i++) {
            var ti = t + i * 0.35, o = ctx.createOscillator(), bp = filtre(ctx, 'bandpass', 700, 2), v = ctx.createGain();
            o.type = 'sawtooth'; o.frequency.setValueAtTime(280, ti); o.frequency.exponentialRampToValueAtTime(180, ti + 0.15);
            v.gain.setValueAtTime(0, ti); v.gain.linearRampToValueAtTime(0.2, ti + 0.01); v.gain.exponentialRampToValueAtTime(0.0001, ti + 0.18);
            chaine([o, bp, v, g]); o.start(ti); o.stop(ti + 0.2);
            s.craquement(g, ti, 0.15);
        }
    };
    SFX.cloche = function (s, g, o) {
        var ctx = s.ctx, t = ctx.currentTime + 0.05, base = alea(180, 260), n = (o && o.coups) || 3;
        for (var c = 0; c < n; c++) {
            [0.56, 0.92, 1.19, 1.71, 2, 2.74, 3, 3.76, 4.07].forEach(function (k, i) {
                var x = ctx.createOscillator(), v = ctx.createGain(), d = 4 / (1 + i * 0.35), tc = t + c * 1.6;
                x.frequency.value = base * k; v.gain.setValueAtTime(0.12 / (1 + i * 0.4), tc); v.gain.exponentialRampToValueAtTime(0.0001, tc + d);
                x.connect(v); v.connect(g); v.connect(s.envoiSons); x.start(tc); x.stop(tc + d + 0.1);
            });
        }
    };
    SFX.cor = function (s, g, o) {
        var ctx = s.ctx, t = ctx.currentTime + 0.05, d = 2.4, x = ctx.createOscillator(), lp = filtre(ctx, 'lowpass', 700, 2), v = ctx.createGain();
        x.type = 'sawtooth'; x.frequency.setValueAtTime(98, t); x.frequency.linearRampToValueAtTime(110, t + 0.3);
        lfo(ctx, 5, 1.5, x.frequency, 0.5);
        lp.frequency.setValueAtTime(300, t); lp.frequency.linearRampToValueAtTime(1200, t + 0.5); lp.frequency.linearRampToValueAtTime(500, t + d);
        var gain = (o && o.gain) || 0.3;
        v.gain.setValueAtTime(0, t); v.gain.linearRampToValueAtTime(gain, t + 0.3); v.gain.setValueAtTime(gain, t + d - 0.6); v.gain.linearRampToValueAtTime(0, t + d);
        chaine([x, lp, v, g]); var e = ctx.createGain(); e.gain.value = 2; v.connect(e); e.connect(s.envoiSons);
        x.start(t); x.stop(t + d + 0.1);
    };
    SFX.verre = function (s, g) {
        var ctx = s.ctx, t = ctx.currentTime + 0.05;
        for (var i = 0; i < 14; i++) {
            var ti = t + alea(0, 0.35), o = ctx.createOscillator(), v = ctx.createGain();
            o.frequency.value = alea(3000, 9000); v.gain.setValueAtTime(0.05, ti); v.gain.exponentialRampToValueAtTime(0.0001, ti + alea(0.05, 0.3));
            o.connect(v); v.connect(g); o.start(ti); o.stop(ti + 0.35);
        }
        s.craquement(g, t, 0.5);
    };
    SFX.fracas = function (s, g) {
        SFX.tonnerre(s, g, { loin: false });
        for (var i = 0; i < 8; i++) s.craquement(g, s.ctx.currentTime + alea(0.05, 0.8), 0.4);
    };
    SFX.pas = function (s, g, o) {
        var t = s.ctx.currentTime + 0.05;
        for (var i = 0; i < 6; i++) { SFX.coup(s, g, { t: t + i * 0.5, gain: ((o && o.gain) || 0.3) * 0.6 }); }
    };
    SFX.coeur = function (s, g) {
        var t = s.ctx.currentTime + 0.05;
        for (var i = 0; i < 5; i++) { SFX.coup(s, g, { t: t + i * 0.8, gain: 0.5 }); SFX.coup(s, g, { t: t + i * 0.8 + 0.22, gain: 0.35 }); }
    };
    SFX.vague = function (s, g) {
        var ctx = s.ctx, t = ctx.currentTime + 0.05, src = ctx.createBufferSource(), lp = filtre(ctx, 'lowpass', 600), v = ctx.createGain();
        src.buffer = s.bruits.rose; lp.frequency.setValueAtTime(400, t); lp.frequency.linearRampToValueAtTime(4000, t + 1); lp.frequency.linearRampToValueAtTime(500, t + 3);
        v.gain.setValueAtTime(0, t); v.gain.linearRampToValueAtTime(0.7, t + 1); v.gain.linearRampToValueAtTime(0, t + 3.2);
        chaine([src, lp, v, g]); src.start(t); src.stop(t + 3.4);
    };
    SFX.feu = function (s, g) {
        var ctx = s.ctx, t = ctx.currentTime + 0.05, src = ctx.createBufferSource(), lp = filtre(ctx, 'lowpass', 300), v = ctx.createGain();
        src.buffer = s.bruits.brun; lp.frequency.linearRampToValueAtTime(1500, t + 0.8);
        v.gain.setValueAtTime(0, t); v.gain.linearRampToValueAtTime(0.9, t + 0.6); v.gain.linearRampToValueAtTime(0, t + 2.5);
        chaine([src, lp, v, g]); src.start(t); src.stop(t + 2.6);
        for (var i = 0; i < 10; i++) s.craquement(g, t + alea(0.2, 2), 0.25);
    };
    SFX.eau = function (s, g) {
        var ctx = s.ctx, t = ctx.currentTime + 0.05, src = ctx.createBufferSource(), bp = filtre(ctx, 'bandpass', 1200, 0.8), v = ctx.createGain();
        src.buffer = s.bruits.blanc; v.gain.setValueAtTime(0.6, t); v.gain.exponentialRampToValueAtTime(0.0001, t + 0.8);
        chaine([src, bp, v, g]); src.start(t); src.stop(t + 0.9);
        for (var i = 0; i < 8; i++) s.goutte(g, t + alea(0.1, 0.9), 0.1, alea(600, 2000));
    };
    SFX.rire = function (s, g, o) {
        // Rire de foule lointain : brouhaha qui monte et retombe
        var ctx = s.ctx, t = ctx.currentTime, v = ctx.createGain();
        v.gain.setValueAtTime(0, t); v.gain.linearRampToValueAtTime((o && o.gain) || 0.6, t + 0.4); v.gain.linearRampToValueAtTime(0, t + 2.2);
        v.connect(g);
        var tmp = { minuteries: [] }; s.brouhaha(v, 0.9, 6);
        setTimeout(function () { try { v.disconnect(); } catch (e) { /* rien */ } }, 2600);
    };
    SFX.foule = SFX.rire;

    var VERS_REEL = { tonnerre: 'tonnerre', porte: 'porte', porte_claque: 'porte_claque', frapper: 'frapper', degainer: 'degainer', epees: 'epees', coup_epee: 'coup_epee', tir: 'tir', fleche: 'fleche',
        hennissement: 'hennissement', loup: 'loup', chien: 'chien', verre: 'verre', fracas: 'fracas', pas: 'pas', coup: 'coup', chaines: 'chaines', craquement: 'craquement', enclume: 'enclume',
        murmures: 'murmures', horloge: 'horloge', magie: 'magie', monstre: 'monstre', feu: 'feu', hache: 'hache' };
    Son.prototype.bruitage = function (nom, o) {
        if (this.ctx.state !== 'running') return;
        var self = this;
        o = o || {};
        if (VERS_REEL[nom]) {
            this.jouerReel(VERS_REEL[nom], { loin: o.loin, gain: o.gain }).then(function (ok) { if (!ok && SFX[nom]) self.bruitageSynth(nom, o); });
            return;
        }
        this.bruitageSynth(nom, o);
    };
    /* Petits sons de jeu avant une réplique (rire, soupir, souffle court…) */
    Son.prototype.geste = function (type, genre) {
        if (this.ctx.state !== 'running') return;
        var g = genre === 'f' ? 'f' : 'h';
        var base = { rire: 'rire_' + g, ricane: 'ricanement', soupir: 'soupir', halete: 'halete_' + g, douleur: 'douleur_' + g, cri: 'cri_' + g, effort: 'effort_' + g }[type];
        if (base) this.jouerReel(base, { gain: type === 'cri' ? 0.5 : 0.6, pan: 0, hauteur: alea(0.98, 1.02) });
    };
    Son.prototype.bruitageSynth = function (nom, o) {
        if (!SFX[nom] || this.ctx.state !== 'running') return;
        var g = this.ctx.createGain(); g.gain.value = (o && o.gain != null && nom !== 'cor' && nom !== 'rire') ? Math.min(1, o.gain * 2) : 1;
        g.connect(this.bus.bruitages);
        try { SFX[nom](this, g, o || {}); } catch (e) { /* rien */ }
        setTimeout(function () { try { g.disconnect(); } catch (e) { /* rien */ } }, 12000);
    };

    /* ---------- Musique d'ambiance générative ---------- */
    var NOTES = { do: 0, re: 2, mi: 4, fa: 5, sol: 7, la: 9, si: 11 };
    function freq(midi) { return 440 * Math.pow(2, (midi - 69) / 12); }
    var MODES = {
        aeolien: [0, 2, 3, 5, 7, 8, 10], dorien: [0, 2, 3, 5, 7, 9, 10], phrygien: [0, 1, 3, 5, 7, 8, 10],
        ionien: [0, 2, 4, 5, 7, 9, 11], lydien: [0, 2, 4, 6, 7, 9, 11], mixolydien: [0, 2, 4, 5, 7, 9, 10], harmonique: [0, 2, 3, 5, 7, 8, 11]
    };
    // Humeur -> réglages musicaux
    var HUM = {
        calme: { mode: 'dorien', tonique: 50, tempo: 58, accords: [[0, 2, 4], [5, 0, 2], [3, 5, 0], [4, 6, 1]], melodie: 0.25, arpege: 0.5, tambours: 0, nappe: 0.8, cloches: 0.1 },
        mystere: { mode: 'phrygien', tonique: 49, tempo: 52, accords: [[0, 2, 4], [1, 3, 5], [0, 2, 4], [6, 1, 3]], melodie: 0.12, arpege: 0.2, tambours: 0, nappe: 0.9, cloches: 0.35, bourdon: 1 },
        tension: { mode: 'harmonique', tonique: 45, tempo: 84, accords: [[0, 2, 4], [0, 2, 4], [5, 0, 2], [4, 6, 1]], melodie: 0.05, arpege: 0, ostinato: 1, tambours: 0.3, nappe: 0.6, bourdon: 1 },
        combat: { mode: 'aeolien', tonique: 45, tempo: 112, accords: [[0, 2, 4], [5, 0, 2], [6, 1, 3], [4, 6, 1]], melodie: 0.15, arpege: 0, ostinato: 1, tambours: 1, nappe: 0.7, cuivres: 0.6 },
        tristesse: { mode: 'aeolien', tonique: 50, tempo: 50, accords: [[0, 2, 4], [5, 0, 2], [3, 5, 0], [4, 6, 1]], melodie: 0.45, arpege: 0.25, tambours: 0, nappe: 0.9 },
        tendresse: { mode: 'lydien', tonique: 53, tempo: 60, accords: [[0, 2, 4], [1, 3, 5], [5, 0, 2], [4, 6, 1]], melodie: 0.35, arpege: 0.8, tambours: 0, nappe: 0.7 },
        joie: { mode: 'ionien', tonique: 55, tempo: 96, accords: [[0, 2, 4], [3, 5, 0], [4, 6, 1], [0, 2, 4]], melodie: 0.4, arpege: 1, tambours: 0.35, nappe: 0.5 },
        epique: { mode: 'aeolien', tonique: 47, tempo: 72, accords: [[0, 2, 4], [5, 0, 2], [2, 4, 6], [6, 1, 3]], melodie: 0.3, arpege: 0.3, tambours: 0.7, nappe: 1, cuivres: 1 },
        horreur: { mode: 'phrygien', tonique: 44, tempo: 46, accords: [[0, 1, 4], [0, 1, 4], [6, 0, 3], [1, 2, 5]], melodie: 0, arpege: 0, tambours: 0.15, nappe: 0.7, bourdon: 1, cloches: 0.2, grincements: 1 }
    };
    // Palettes de timbres selon le genre du livre
    var PALETTES = {
        fantasy: { nappe: 'sawtooth', pince: 'triangle', melodie: 'sine', souffle: true },
        historique: { nappe: 'sawtooth', pince: 'triangle', melodie: 'sine', souffle: true },
        contemporain: { nappe: 'sawtooth', pince: 'fm', melodie: 'fm' },
        sf: { nappe: 'square', pince: 'square', melodie: 'triangle' },
        horreur: { nappe: 'sawtooth', pince: 'triangle', melodie: 'sine' }
    };

    function Musique(son, humeur, palette) {
        this.s = son; this.ctx = son.ctx;
        this.h = HUM[humeur] || HUM.calme; this.p = PALETTES[palette] || PALETTES.fantasy;
        this.gain = this.ctx.createGain(); this.gain.gain.value = 0;
        this.gain.connect(son.bus.musique);
        this.envoi = this.ctx.createGain(); this.envoi.gain.value = 0.6; this.gain.connect(this.envoi); this.envoi.connect(son.envoiSons);
        this.mesure = 0; this.tempsSuivant = this.ctx.currentTime + 0.2; this.actif = true; this.noeuds = [];
        this.tonique = this.h.tonique + Math.floor(alea(-2, 3));
        var self = this;
        this.minuterie = setInterval(function () { self.planifier(); }, 250);
        this.gain.gain.setTargetAtTime(1, this.ctx.currentTime, 2);
        if (this.h.bourdon) this.bourdon();
    }
    Musique.prototype.note = function (degre, octave) {
        var m = MODES[this.h.mode], n = m.length;
        var o = Math.floor(degre / n), d = ((degre % n) + n) % n;
        return this.tonique + m[d] + 12 * (o + (octave || 0));
    };
    Musique.prototype.bourdon = function () {
        var ctx = this.ctx, self = this;
        [0, 7].forEach(function (iv, i) {
            var o = ctx.createOscillator(), lp = filtre(ctx, 'lowpass', 300), v = ctx.createGain();
            o.type = 'sawtooth'; o.frequency.value = freq(self.tonique - 12 + iv); o.detune.value = alea(-6, 6);
            v.gain.value = 0.035; lfo(ctx, 0.07 + i * 0.03, 0.02, v.gain); lfo(ctx, 0.05, 120, lp.frequency);
            chaine([o, lp, v, self.gain]); o.start(); self.noeuds.push(o);
        });
    };
    Musique.prototype.planifier = function () {
        if (!this.actif || this.s.ctx.state !== 'running') { if (this.s.ctx.state !== 'running') this.tempsSuivant = this.ctx.currentTime + 0.2; return; }
        var ctx = this.ctx;
        while (this.tempsSuivant < ctx.currentTime + 1.2) {
            this.jouerMesure(this.tempsSuivant);
            this.tempsSuivant += 4 * 60 / this.h.tempo;
            this.mesure++;
        }
    };
    Musique.prototype.jouerMesure = function (t) {
        var h = this.h, temps = 60 / h.tempo, accord = h.accords[this.mesure % h.accords.length], self = this;
        var duree = 4 * temps;
        // Nappe : l'accord tenu, très doux
        if (h.nappe) accord.forEach(function (d, i) { self.nappe(self.note(d, i === 0 ? -1 : 0), t, duree * 1.05, 0.03 * h.nappe); });
        // Arpège pincé (harpe / luth)
        if (h.arpege && Math.random() < h.arpege) {
            var motif = [0, 1, 2, 1, 0, 2, 1, 2];
            for (var i = 0; i < 8; i++) if (Math.random() < 0.85) self.pince(self.note(accord[motif[i] % 3], 1), t + i * temps / 2, temps * 1.5, 0.05);
        }
        // Ostinato grave (tension, combat)
        if (h.ostinato) for (var k = 0; k < 8; k++) self.pince(self.note(accord[0], -1) + (k % 4 === 3 ? 12 : 0), t + k * temps / 2, temps * 0.45, 0.06, 'sawtooth', 900);
        // Mélodie : quelques notes qui respirent
        if (h.melodie && Math.random() < h.melodie + 0.2) {
            var deg = accord[Math.floor(Math.random() * 3)] + 7, nb = Math.floor(alea(2, 5));
            for (var j = 0; j < nb; j++) {
                deg += choisir([-2, -1, -1, 1, 1, 2, 0]);
                if (Math.random() < h.melodie * 1.5) self.melodie(self.note(deg, 1), t + j * temps * choisir([1, 1, 2]), temps * alea(1, 2), 0.04);
            }
        }
        if (h.cloches && Math.random() < h.cloches) self.clochette(self.note(accord[Math.floor(Math.random() * 3)], 2), t + temps * Math.floor(alea(0, 4)), 0.03);
        if (h.cuivres && Math.random() < h.cuivres * 0.5) self.cuivre(self.note(accord[0], 0), t, duree, 0.04 * h.cuivres);
        if (h.tambours) for (var b = 0; b < 4; b++) {
            if (b % 2 === 0 || Math.random() < h.tambours * 0.6) self.tambour(t + b * temps, (b === 0 ? 0.35 : 0.2) * h.tambours);
            if (h.tambours > 0.6 && Math.random() < 0.4) self.tambour(t + b * temps + temps / 2, 0.12 * h.tambours);
        }
        if (h.grincements && Math.random() < 0.3) self.grincement(t + alea(0, duree));
    };
    Musique.prototype.nappe = function (midi, t, d, gain) {
        var ctx = this.ctx, lp = filtre(ctx, 'lowpass', 800), v = ctx.createGain();
        v.gain.setValueAtTime(0, t); v.gain.linearRampToValueAtTime(gain, t + d * 0.35); v.gain.setValueAtTime(gain, t + d * 0.7); v.gain.linearRampToValueAtTime(0, t + d);
        lp.connect(v); v.connect(this.gain);
        for (var i = 0; i < 2; i++) {
            var o = ctx.createOscillator(); o.type = this.p.nappe; o.frequency.value = freq(midi); o.detune.value = i ? 7 : -7;
            o.connect(lp); o.start(t); o.stop(t + d + 0.05);
        }
    };
    Musique.prototype.pince = function (midi, t, d, gain, type, coupure) {
        var ctx = this.ctx, o = ctx.createOscillator(), lp = filtre(ctx, 'lowpass', coupure || 2500), v = ctx.createGain();
        if ((type || this.p.pince) === 'fm') {
            var mod = ctx.createOscillator(), mg = ctx.createGain(); mod.frequency.value = freq(midi) * 2; mg.gain.setValueAtTime(freq(midi) * 1.5, t); mg.gain.exponentialRampToValueAtTime(1, t + d);
            mod.connect(mg); mg.connect(o.frequency); mod.start(t); mod.stop(t + d + 0.05); o.type = 'sine';
        } else o.type = type || this.p.pince;
        o.frequency.value = freq(midi);
        lp.frequency.setValueAtTime(coupure || 3000, t); lp.frequency.exponentialRampToValueAtTime(400, t + d);
        v.gain.setValueAtTime(0, t); v.gain.linearRampToValueAtTime(gain, t + 0.005); v.gain.exponentialRampToValueAtTime(0.0001, t + d);
        chaine([o, lp, v, this.gain]); o.start(t); o.stop(t + d + 0.05);
    };
    Musique.prototype.melodie = function (midi, t, d, gain) {
        var ctx = this.ctx, o = ctx.createOscillator(), v = ctx.createGain();
        o.type = this.p.melodie === 'fm' ? 'sine' : this.p.melodie; o.frequency.value = freq(midi);
        var vib = lfo(ctx, 5, freq(midi) * 0.006, o.frequency, 0); vib.stop(t + d + 0.1);
        v.gain.setValueAtTime(0, t); v.gain.linearRampToValueAtTime(gain, t + 0.08); v.gain.setValueAtTime(gain * 0.8, t + d * 0.7); v.gain.linearRampToValueAtTime(0, t + d);
        o.connect(v); v.connect(this.gain); o.start(t); o.stop(t + d + 0.05);
        if (this.p.souffle) {
            var s = ctx.createBufferSource(), bp = filtre(ctx, 'bandpass', freq(midi) * 2, 2), vs = ctx.createGain();
            s.buffer = this.s.bruits.blanc; vs.gain.setValueAtTime(0, t); vs.gain.linearRampToValueAtTime(gain * 0.25, t + 0.06); vs.gain.linearRampToValueAtTime(0, t + d);
            chaine([s, bp, vs, this.gain]); s.start(t, alea(0, 3)); s.stop(t + d + 0.05);
        }
    };
    Musique.prototype.clochette = function (midi, t, gain) {
        var ctx = this.ctx, self = this;
        [1, 2.76, 5.4].forEach(function (k, i) {
            var o = ctx.createOscillator(), v = ctx.createGain(); o.frequency.value = freq(midi) * k;
            v.gain.setValueAtTime(gain / (i + 1), t); v.gain.exponentialRampToValueAtTime(0.0001, t + 3 / (i + 1));
            o.connect(v); v.connect(self.gain); o.start(t); o.stop(t + 3.1);
        });
    };
    Musique.prototype.cuivre = function (midi, t, d, gain) {
        var ctx = this.ctx, lp = filtre(ctx, 'lowpass', 400, 1.5), v = ctx.createGain(), self = this;
        lp.frequency.setValueAtTime(300, t); lp.frequency.linearRampToValueAtTime(1100, t + d * 0.4); lp.frequency.linearRampToValueAtTime(400, t + d);
        v.gain.setValueAtTime(0, t); v.gain.linearRampToValueAtTime(gain, t + d * 0.3); v.gain.linearRampToValueAtTime(0, t + d);
        lp.connect(v); v.connect(this.gain);
        [0, 7].forEach(function (iv) { var o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = freq(midi + iv); o.connect(lp); o.start(t); o.stop(t + d + 0.05); });
    };
    Musique.prototype.tambour = function (t, gain) {
        var ctx = this.ctx, o = ctx.createOscillator(), v = ctx.createGain();
        o.frequency.setValueAtTime(90, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.25);
        v.gain.setValueAtTime(gain, t); v.gain.exponentialRampToValueAtTime(0.0001, t + 0.5);
        o.connect(v); v.connect(this.gain); o.start(t); o.stop(t + 0.55);
    };
    Musique.prototype.grincement = function (t) {
        var ctx = this.ctx, o = ctx.createOscillator(), bp = filtre(ctx, 'bandpass', 2000, 10), v = ctx.createGain();
        o.type = 'sawtooth'; o.frequency.setValueAtTime(alea(200, 400), t); o.frequency.linearRampToValueAtTime(alea(150, 600), t + 2);
        v.gain.setValueAtTime(0, t); v.gain.linearRampToValueAtTime(0.012, t + 1); v.gain.linearRampToValueAtTime(0, t + 2);
        chaine([o, bp, v, this.gain]); o.start(t); o.stop(t + 2.1);
    };
    Musique.prototype.arreter = function (fondu) {
        this.actif = false; clearInterval(this.minuterie);
        var g = this.gain, n = this.noeuds;
        g.gain.setTargetAtTime(0, this.ctx.currentTime, (fondu || 3) / 3);
        setTimeout(function () { n.forEach(function (o) { try { o.stop(); } catch (e) { /* rien */ } }); try { g.disconnect(); } catch (e) { /* rien */ } }, (fondu || 3) * 1000 + 1500);
    };

    Son.prototype.poserHumeur = function (humeur) {
        humeur = humeur || 'calme';
        if (humeur === this.humeur && this.musique) return;
        this.humeur = humeur;
        this.arreterMusique(4);
        this.musique = new Musique(this, humeur, this.palette);
    };
    Son.prototype.arreterMusique = function (fondu) { if (this.musique) { this.musique.arreter(fondu); this.musique = null; } };
    // Petite ponctuation musicale (début de chapitre, fin de scène)
    Son.prototype.ponctuation = function () {
        var m = new Musique(this, this.humeur || 'calme', this.palette);
        m.actif = false; clearInterval(m.minuterie);
        var t = this.ctx.currentTime + 0.05;
        [0, 2, 4].forEach(function (d, i) { m.pince(m.note(d, 1), t + i * 0.18, 2.2, 0.06); });
        m.nappe(m.note(0, -1), t, 3.5, 0.05);
        m.gain.gain.setValueAtTime(1, t);
        setTimeout(function () { m.arreter(1); }, 4000);
    };

    /* Joue un morceau de voix (Float32Array) ; renvoie une promesse résolue à la fin */
    Son.prototype.jouerVoix = function (pcm, sr, o) {
        var ctx = this.ctx, self = this;
        o = o || {};
        var b = ctx.createBuffer(1, pcm.length, sr); b.copyToChannel ? b.copyToChannel(pcm, 0) : b.getChannelData(0).set(pcm);
        var src = ctx.createBufferSource(); src.buffer = b;
        src.playbackRate.value = (o.hauteur || 1) * (o.vitesse || 1);
        var g = ctx.createGain(); g.gain.value = Math.pow(10, (o.gainDb || 0) / 20);
        var dernier = src;
        if (o.filtre === 'murmure') { var hp = filtre(ctx, 'highpass', 250), lp = filtre(ctx, 'lowpass', 3800); src.connect(hp); hp.connect(lp); dernier = lp; }
        if (o.pan && ctx.createStereoPanner) { var p = ctx.createStereoPanner(); p.pan.value = o.pan; dernier.connect(p); dernier = p; }
        dernier.connect(g); g.connect(this.bus.voix); g.connect(this.envoiVoix);
        var t = Math.max(ctx.currentTime + 0.02, o.quand || 0);
        src.start(t);
        this.voixActive(true);
        var duree = b.duration / src.playbackRate.value;
        return {
            debut: t, duree: duree, source: src,
            fin: new Promise(function (ok) { src.onended = function () { ok(); }; })
        };
    };

    window.WolfFlixConteurSon = { Son: Son, AMBIANCES: Object.keys(AMB), BRUITAGES: Object.keys(SFX) };
})();
