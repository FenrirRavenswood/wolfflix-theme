/* WolfFlix — Écoute des pistes audio : reconnaît la langue parlée sur un extrait.
   Modèle : Whisper tiny (OpenAI, licence MIT, export ONNX de k2-fsa/sherpa-onnx), allégé pour ne garder
   que la détection de la langue (23 Mo en tout, gardés dans le navigateur après le premier chargement).
   Tout se passe dans un Worker : la page reste fluide. */
(function () {
    'use strict';
    if (window.WolfFlixEcoute) return;

    var ORT = 'https://cdn.jsdelivr.net/npm/onnxruntime-web@1.31.1/dist/';
    var MODELES = 'https://raw.githubusercontent.com/FenrirRavenswood/wolfflix-theme/modeles/';

    var CODE = function () {
        /* global ort */
        var ORT_URL = '__ORT__', MOD_URL = '__MOD__';
        importScripts(ORT_URL + 'ort.min.js');
        ort.env.wasm.wasmPaths = ORT_URL;
        ort.env.wasm.numThreads = 1;
        var FICHIERS = ['whisper-tiny-encodeur.int8.onnx', 'whisper-tiny-langue.int8.onnx', 'mel80.bin', 'langues.txt'];
        var pret = null, enc = null, dec = null, filtres = null, codes = null, cosT = null, sinT = null, fenetre = null;

        function base() {
            return new Promise(function (ok, ko) {
                var r = indexedDB.open('wolfflix-ecoute', 1);
                r.onupgradeneeded = function () { r.result.createObjectStore('modeles'); };
                r.onsuccess = function () { ok(r.result); };
                r.onerror = function () { ko(r.error); };
            });
        }
        function idb(mode, cle, v) {
            return base().then(function (db) {
                return new Promise(function (ok) {
                    var st = db.transaction('modeles', mode).objectStore('modeles');
                    var q = mode === 'readonly' ? st.get(cle) : st.put(v, cle);
                    q.onsuccess = function () { ok(mode === 'readonly' ? q.result : true); };
                    q.onerror = function () { ok(null); };
                });
            }).catch(function () { return null; });
        }
        function telecharger(nom) {
            return fetch(MOD_URL + nom).then(function (r) {
                if (!r.ok) throw new Error('Modèle ' + nom + ' : erreur ' + r.status);
                var total = +r.headers.get('Content-Length') || 0;
                if (!r.body) return r.arrayBuffer();
                var lect = r.body.getReader(), morceaux = [], recu = 0;
                function lire() {
                    return lect.read().then(function (x) {
                        if (x.done) {
                            var tout = new Uint8Array(recu), p = 0;
                            morceaux.forEach(function (m) { tout.set(m, p); p += m.length; });
                            return tout.buffer;
                        }
                        morceaux.push(x.value); recu += x.value.length;
                        postMessage({ type: 'progres', nom: nom, recu: recu, total: total });
                        return lire();
                    });
                }
                return lire();
            });
        }
        function fichier(nom) {
            return idb('readonly', 'v1/' + nom).then(function (b) {
                return b || telecharger(nom).then(function (buf) { return idb('readwrite', 'v1/' + nom, buf).then(function () { return buf; }); });
            });
        }
        function charger() {
            if (pret) return pret;
            pret = Promise.all(FICHIERS.map(fichier)).then(function (f) {
                filtres = new Float32Array(f[2]);
                codes = new TextDecoder().decode(f[3]).trim().split(',');
                // Tables de la transformée de Fourier (fenêtres de 400 échantillons, 201 fréquences)
                cosT = new Float32Array(201 * 400); sinT = new Float32Array(201 * 400); fenetre = new Float32Array(400);
                for (var n = 0; n < 400; n++) fenetre[n] = 0.5 - 0.5 * Math.cos(2 * Math.PI * n / 400);
                for (var k = 0; k < 201; k++) {
                    for (n = 0; n < 400; n++) { var a = 2 * Math.PI * k * n / 400; cosT[k * 400 + n] = Math.cos(a); sinT[k * 400 + n] = Math.sin(a); }
                }
                var o = { executionProviders: ['wasm'], graphOptimizationLevel: 'all' };
                return Promise.all([ort.InferenceSession.create(new Uint8Array(f[0]), o), ort.InferenceSession.create(new Uint8Array(f[1]), o)]);
            }).then(function (s) { enc = s[0]; dec = s[1]; });
            pret.catch(function () { pret = null; });
            return pret;
        }
        /* Spectrogramme « log-mel » de Whisper : 30 s, 80 bandes, 3000 trames */
        function mel(pcm) {
            var N = 480000, x = new Float32Array(N + 400);
            // Bords « en miroir » (comme Whisper), extrait complété par du silence jusqu'à 30 s
            var a = new Float32Array(N);
            a.set(pcm.subarray(0, Math.min(pcm.length, N)));
            for (var i = 0; i < N; i++) x[i + 200] = a[i];
            for (i = 1; i <= 200; i++) { x[200 - i] = a[i]; x[N + 199 + i] = a[N - 1 - i]; }
            var sortie = new Float32Array(80 * 3000), trame = new Float32Array(400), puissance = new Float32Array(201);
            var maxi = -Infinity;
            for (var t = 0; t < 3000; t++) {
                var debut = t * 160, vide = true;
                for (i = 0; i < 400; i++) { trame[i] = x[debut + i] * fenetre[i]; if (trame[i] !== 0) vide = false; }
                if (vide) puissance.fill(0);
                else {
                    for (var k = 0; k < 201; k++) {
                        var re = 0, im = 0, off = k * 400;
                        for (i = 0; i < 400; i++) { re += trame[i] * cosT[off + i]; im += trame[i] * sinT[off + i]; }
                        puissance[k] = re * re + im * im;
                    }
                }
                for (var m = 0; m < 80; m++) {
                    var s = 0, fo = m * 201;
                    for (k = 0; k < 201; k++) s += filtres[fo + k] * puissance[k];
                    var l = Math.log10(Math.max(s, 1e-10));
                    sortie[m * 3000 + t] = l;
                    if (l > maxi) maxi = l;
                }
            }
            for (i = 0; i < sortie.length; i++) sortie[i] = (Math.max(sortie[i], maxi - 8) + 4) / 4;
            return sortie;
        }
        function langue(pcm) {
            return charger().then(function () {
                var m = mel(pcm);
                return enc.run({ mel: new ort.Tensor('float32', m, [1, 80, 3000]) });
            }).then(function (r) {
                var z = new Float32Array(4 * 448 * 384);
                return dec.run({
                    tokens: new ort.Tensor('int64', BigInt64Array.from([0n]), [1, 1]),
                    in_n_layer_self_k_cache: new ort.Tensor('float32', z, [4, 1, 448, 384]),
                    in_n_layer_self_v_cache: new ort.Tensor('float32', z, [4, 1, 448, 384]),
                    n_layer_cross_k: r.n_layer_cross_k,
                    n_layer_cross_v: r.n_layer_cross_v,
                    offset: new ort.Tensor('int64', BigInt64Array.from([0n]), [1])
                }, ['logits']);
            }).then(function (r) {
                var lg = r.logits.data, maxi = -Infinity, i, somme = 0, p = [];
                for (i = 0; i < lg.length; i++) if (lg[i] > maxi) maxi = lg[i];
                for (i = 0; i < lg.length; i++) { p[i] = Math.exp(lg[i] - maxi); somme += p[i]; }
                return codes.map(function (c, j) { return [c, p[j] / somme]; }).sort(function (x, y) { return y[1] - x[1]; }).slice(0, 5);
            });
        }
        var file = Promise.resolve();
        onmessage = function (e) {
            var m = e.data;
            if (m.type === 'charger') {
                charger().then(function () { postMessage({ type: 'pret' }); }, function (err) { postMessage({ type: 'erreur', message: String(err && err.message || err) }); });
                return;
            }
            if (m.type === 'langue') {
                file = file.then(function () {
                    return langue(m.pcm).then(function (l) { postMessage({ type: 'langue', id: m.id, langues: l }); },
                        function (err) { postMessage({ type: 'langue', id: m.id, erreur: String(err && err.message || err) }); });
                });
            }
        };
    };

    function Ecoute() {
        var code = '(' + CODE.toString().replace('__ORT__', ORT).replace('__MOD__', MODELES) + ')();';
        this.w = new Worker(URL.createObjectURL(new Blob([code], { type: 'text/javascript' })));
        this.attente = {}; this.n = 0; this.surProgres = null; this.pret = null;
        var self = this;
        this.w.onmessage = function (e) {
            var m = e.data;
            if (m.type === 'progres') { if (self.surProgres) self.surProgres(m.nom, m.recu, m.total); return; }
            if (m.type === 'pret' || m.type === 'erreur') { if (self.pret) { if (m.type === 'pret') self.pret.ok(); else self.pret.ko(new Error(m.message)); } return; }
            if (m.type === 'langue') { var a = self.attente[m.id]; delete self.attente[m.id]; if (a) { if (m.erreur) a.ko(new Error(m.erreur)); else a.ok(m.langues); } }
        };
    }
    Ecoute.prototype.charger = function () {
        if (this.pret) return this.pret.p;
        var x = this.pret = {}, self = this;
        x.p = new Promise(function (ok, ko) { x.ok = ok; x.ko = ko; });
        x.p.catch(function () { self.pret = null; });
        this.w.postMessage({ type: 'charger' });
        return x.p;
    };
    /* pcm : Float32Array en 16 kHz mono. Rend les 5 langues les plus probables : [['fr', 0.93], ['en', 0.04], …] */
    Ecoute.prototype.langue = function (pcm) {
        var id = ++this.n, self = this;
        return new Promise(function (ok, ko) {
            self.attente[id] = { ok: ok, ko: ko };
            self.w.postMessage({ type: 'langue', id: id, pcm: pcm }, [pcm.buffer]);
        });
    };
    Ecoute.prototype.fermer = function () { try { this.w.terminate(); } catch (e) { /* rien */ } };

    /* Lit un fichier WAV 16 bits (mono) et le rend en nombres entre -1 et 1 */
    function lireWav(buf) {
        var v = new DataView(buf), p = 12, canaux = 1, bits = 16;
        while (p + 8 <= v.byteLength) {
            var id = String.fromCharCode(v.getUint8(p), v.getUint8(p + 1), v.getUint8(p + 2), v.getUint8(p + 3));
            var taille = v.getUint32(p + 4, true);
            if (id === 'fmt ') { canaux = v.getUint16(p + 10, true); bits = v.getUint16(p + 22, true); }
            if (id === 'data') {
                var fin = Math.min(v.byteLength, p + 8 + (taille || v.byteLength)), n = Math.floor((fin - p - 8) / (2 * canaux));
                var out = new Float32Array(n);
                if (bits !== 16) return out;
                for (var i = 0; i < n; i++) out[i] = v.getInt16(p + 8 + i * 2 * canaux, true) / 32768;
                return out;
            }
            p += 8 + taille + (taille % 2);
        }
        return new Float32Array(0);
    }

    window.WolfFlixEcoute = { creer: function () { return new Ecoute(); }, lireWav: lireWav };
})();
