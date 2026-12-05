/* WolfFlix — Conteur : le livre lu à voix haute, avec une voix par personnage, ambiances, bruitages et musique.
   Tout tourne dans le navigateur (voix Piper, gratuites) : rien à installer, pas de limite.
   Les choix de l'auditeur (qui parle, quelle voix) sont retenus pour toute la saga. */
(function () {
    'use strict';
    if (window.WolfFlixConteur) return;

    var BASE = (window.WolfFlix && window.WolfFlix.BASE) || 'https://cdn.jsdelivr.net/gh/FenrirRavenswood/wolfflix-theme@main/';
    var ORT = 'https://cdn.jsdelivr.net/npm/onnxruntime-web@1.31.1/dist/';
    var PIPER = 'https://cdn.jsdelivr.net/npm/@diffusionstudio/piper-wasm@1.0.0/build/';
    var HF = 'https://huggingface.co/rhasspy/piper-voices/resolve/main/';
    var CLIENT = 'wolfflix-lecture';
    var VERSION_ANALYSE = 3;

    var MODELES = {
        mls: { chemin: 'fr/fr_FR/mls/medium/fr_FR-mls-medium', mo: 77 },
        tom: { chemin: 'fr/fr_FR/tom/medium/fr_FR-tom-medium', mo: 64 },
        siwis: { chemin: 'fr/fr_FR/siwis/medium/fr_FR-siwis-medium', mo: 63 },
        upmc: { chemin: 'fr/fr_FR/upmc/medium/fr_FR-upmc-medium', mo: 77 }
    };
    var NARRATEURS = {
        tom: { modele: 'tom', sid: null, nom: 'Tom (voix d\'homme posée)', genre: 'h' },
        siwis: { modele: 'siwis', sid: null, nom: 'Siwis (voix de femme claire)', genre: 'f' },
        pierre: { modele: 'upmc', sid: 1, nom: 'Pierre (voix d\'homme)', genre: 'h' },
        jessica: { modele: 'upmc', sid: 0, nom: 'Jessica (voix de femme)', genre: 'f' },
        conteur: { modele: 'mls', sid: 6, nom: 'Le conteur (léger : un seul téléchargement)', genre: 'h' }
    };
    /* Les 125 voix du modèle MLS, mesurées une à une (hauteur moyenne en Hz, expressivité, débit) :
       [numéro, genre, hauteur, expressivité, lenteur]. Les voix douteuses (genre ambigu, débit extrême, monotones) sont écartées. */
    var CATALOGUE = [[0,"h",109,1.67,1.15],[1,"f",176,1.3,0.9],[2,"f",172,1.37,0.79],[3,"f",208,1.1,1.19],[4,"f",199,1.61,1.0],[5,"h",97,1.65,1.06],[6,"h",91,2.4,0.92],[8,"f",168,1.96,1.07],[9,"f",181,1.33,0.99],[10,"h",118,2.15,1.13],[11,"f",204,1.64,0.94],[13,"h",109,1.65,1.0],[14,"f",223,1.18,0.78],[15,"f",176,1.41,0.86],[16,"h",106,2.05,1.03],[17,"f",181,2.67,1.07],[18,"f",206,1.14,0.95],[19,"f",190,1.06,1.04],[20,"h",139,1.42,0.87],[21,"h",132,1.85,0.84],[22,"f",225,1.11,1.12],[23,"f",202,2.12,0.88],[25,"f",225,1.12,1.16],[27,"h",92,1.9,1.08],[28,"h",127,1.77,0.83],[29,"f",208,1.07,0.97],[31,"f",199,1.42,0.96],[32,"h",128,2.15,1.11],[35,"h",112,1.56,0.89],[36,"h",112,2.49,0.91],[37,"f",195,2.25,0.96],[38,"h",116,1.63,0.9],[40,"h",117,1.79,1.04],[41,"f",193,1.13,0.95],[42,"h",128,2.66,0.8],[43,"f",220,1.24,1.17],[44,"f",212,1.31,1.0],[45,"h",100,1.73,0.85],[47,"f",214,1.07,1.08],[48,"f",216,1.58,1.13],[50,"f",178,1.83,0.86],[51,"f",188,1.19,1.1],[52,"h",102,1.52,0.9],[53,"f",259,1.25,0.88],[55,"f",212,1.24,1.15],[56,"f",168,1.17,0.94],[57,"f",206,1.17,0.98],[59,"f",200,1.21,1.01],[60,"f",187,1.36,0.97],[62,"f",223,1.21,1.06],[63,"h",104,1.88,0.9],[67,"h",122,1.61,0.88],[69,"f",204,1.18,0.97],[72,"f",199,1.46,0.93],[73,"f",203,1.08,1.06],[74,"h",111,1.65,1.15],[75,"f",212,1.22,0.87],[78,"h",120,1.5,0.91],[79,"h",137,1.52,1.02],[80,"h",106,1.48,1.1],[81,"h",120,1.57,0.99],[82,"h",123,2.36,0.95],[83,"f",214,1.61,1.12],[84,"h",96,1.95,1.1],[85,"f",208,1.48,0.97],[86,"f",199,1.5,1.0],[87,"h",111,1.65,1.11],[88,"f",216,1.31,1.03],[91,"h",109,1.83,0.81],[92,"f",195,1.31,1.01],[93,"h",118,1.47,1.17],[94,"f",200,1.31,1.15],[95,"f",206,1.77,1.05],[96,"f",202,1.34,1.04],[98,"h",104,2.19,1.2],[102,"f",178,1.53,1.21],[103,"h",112,1.79,1.1],[105,"h",109,2.13,1.07],[107,"f",197,1.34,1.19],[108,"h",111,1.74,1.19],[109,"f",185,1.57,1.16],[110,"f",168,1.95,1.25],[111,"f",190,1.21,1.13],[112,"f",178,1.61,1.12],[113,"f",192,3.13,1.03],[114,"f",178,1.36,0.97],[115,"f",190,1.53,1.0],[116,"h",111,1.77,0.98],[119,"f",197,1.58,1.04],[120,"f",178,1.66,1.09],[121,"f",188,1.54,1.0],[122,"f",176,2.15,0.99],[123,"h",115,1.99,0.92],[124,"f",185,1.36,0.96]];
    var VOIX_NEUTRES = { '?h': [123, 'h', 1.0], '?f': [56, 'f', 1.0] };
    var TONS = {
        cri: { ls: 0.93, ns: 1.25, nw: 1.2, hauteur: 1.04, gainDb: 2 },
        murmure: { ls: 1.08, ns: 0.8, nw: 0.9, hauteur: 0.99, gainDb: -7, filtre: 'murmure' },
        colere: { ls: 0.95, ns: 1.2, nw: 1.1, hauteur: 0.98, gainDb: 1.5 },
        triste: { ls: 1.13, ns: 0.9, nw: 1.1, hauteur: 0.97, gainDb: -3 },
        joie: { ls: 0.96, ns: 1.15, nw: 1.1, hauteur: 1.03, gainDb: 0.5 },
        peur: { ls: 0.92, ns: 1.3, nw: 1.4, hauteur: 1.03, gainDb: -1 },
        ironie: { ls: 1.03, ns: 1.1, nw: 1, hauteur: 1, gainDb: 0 },
        ordre: { ls: 0.97, ns: 1, nw: 1, hauteur: 0.99, gainDb: 1.5 }
    };
    var MODES = {
        prudent: { nom: 'Prudent', aide: 'Une voix de personnage seulement quand c\'est sûr. Sinon une voix d\'homme ou de femme neutre.', seuil: 0.82, seuilGenre: 0.5 },
        equilibre: { nom: 'Équilibré', aide: 'Le meilleur compromis : vivant, avec très peu d\'erreurs.', seuil: 0.68, seuilGenre: 0.45 },
        vivant: { nom: 'Vivant', aide: 'Une voix pour chaque réplique dès qu\'un indice existe. Plus d\'erreurs possibles.', seuil: 0.58, seuilGenre: 0.3 }
    };

    /* ================= Outils ================= */
    var O = null; // outils du lecteur (api, toast…)
    function esc(t) { return String(t == null ? '' : t).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
    function toast(t, e) { if (O && O.toast) O.toast(t, e); }
    function sansAccents(s) { return String(s).normalize('NFD').replace(/[̀-ͯ]/g, ''); }
    function cleNom(s) {
        return sansAccents(String(s).toLowerCase()).replace(/[’`]/g, "'").replace(/^(m[.․]|monsieur|messire|ser|sir|lord|maitre)\s+/, '').replace(/^(madame|mme[.․]?)\s+/, 'mme ').replace(/^(mademoiselle|mlle[.․]?)\s+/, 'mlle ').replace(/[^a-z' -]/g, '').replace(/\s+/g, ' ').trim();
    }
    function hacher(s) { var h = 5381; s = String(s); for (var i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0; return (h >>> 0).toString(36); }
    function lireLocal(cle, d) { try { var v = JSON.parse(localStorage.getItem(cle)); return v == null ? d : v; } catch (e) { return d; } }
    function ecrireLocal(cle, v) { try { localStorage.setItem(cle, JSON.stringify(v)); } catch (e) { /* plein */ } }
    function attendre(ms) { return new Promise(function (ok) { setTimeout(ok, ms); }); }

    /* Préférences synchronisées entre appareils (DisplayPreferences de Jellyfin) */
    var Prefs = {
        minuteries: {},
        lire: function (id) {
            var api = O.api(), uid = api.getCurrentUserId();
            var local = lireLocal('wf-conteur-' + uid + '-' + id, null);
            return api.ajax({ type: 'GET', dataType: 'json', url: api.getUrl('DisplayPreferences/' + id, { userId: uid, client: CLIENT }) })
                .then(function (d) {
                    var s = null;
                    try { s = d && d.CustomPrefs && d.CustomPrefs.donnees ? JSON.parse(d.CustomPrefs.donnees) : null; } catch (e) { s = null; }
                    return s && (!local || (s.d || 0) >= (local.d || 0)) ? s : local;
                }).catch(function () { return local; }).then(function (v) { return v || {}; });
        },
        ecrire: function (id, v) {
            var api = O.api(), uid = api.getCurrentUserId();
            v.d = Date.now();
            ecrireLocal('wf-conteur-' + uid + '-' + id, v);
            clearTimeout(Prefs.minuteries[id]);
            Prefs.minuteries[id] = setTimeout(function () {
                api.ajax({
                    type: 'POST', contentType: 'application/json',
                    url: api.getUrl('DisplayPreferences/' + id, { userId: uid, client: CLIENT }),
                    data: JSON.stringify({
                        Id: id, Client: CLIENT, SortBy: 'SortName', SortOrder: 'Ascending', RememberIndexing: false, RememberSorting: false,
                        ScrollDirection: 'Horizontal', ShowBackdrop: false, ShowSidebar: false, PrimaryImageHeight: 250, PrimaryImageWidth: 250,
                        CustomPrefs: { donnees: JSON.stringify(v) }
                    })
                }).catch(function () { /* gardé sur l'appareil */ });
            }, 1500);
        }
    };

    /* Petite base locale (voix téléchargées, analyses) */
    var Base = {
        ouvrir: function () {
            if (Base._p) return Base._p;
            Base._p = new Promise(function (ok, ko) {
                var r = indexedDB.open('wolfflix-conteur', 1);
                r.onupgradeneeded = function () { var db = r.result; if (!db.objectStoreNames.contains('analyses')) db.createObjectStore('analyses'); if (!db.objectStoreNames.contains('voix')) db.createObjectStore('voix'); };
                r.onsuccess = function () { ok(r.result); };
                r.onerror = function () { ko(r.error); };
            });
            return Base._p;
        },
        lire: function (magasin, cle) {
            return Base.ouvrir().then(function (db) {
                return new Promise(function (ok) { var t = db.transaction(magasin).objectStore(magasin).get(cle); t.onsuccess = function () { ok(t.result); }; t.onerror = function () { ok(null); }; });
            }).catch(function () { return null; });
        },
        ecrire: function (magasin, cle, v) {
            return Base.ouvrir().then(function (db) {
                return new Promise(function (ok) { var t = db.transaction(magasin, 'readwrite'); t.objectStore(magasin).put(v, cle); t.oncomplete = function () { ok(true); }; t.onerror = function () { ok(false); }; });
            }).catch(function () { return false; });
        }
    };

    /* ================= Moteur de voix (Piper dans un Worker) ================= */
    var CODE_VOIX = function () {
        /* global ort, createPiperPhonemize */
        var ORT_URL = '__ORT__', PIPER_URL = '__PIPER__';
        importScripts(ORT_URL + 'ort.min.js', PIPER_URL + 'piper_phonemize.js');
        ort.env.wasm.wasmPaths = ORT_URL;
        ort.env.wasm.numThreads = 1;
        var phon = null, sortie = null, sessions = {}, configs = {};
        function phonemiseur() {
            if (!phon) phon = createPiperPhonemize({ print: function (t) { sortie = t; }, printErr: function () { }, locateFile: function (f) { return PIPER_URL + f; } });
            return phon;
        }
        function base() {
            return new Promise(function (ok, ko) {
                var r = indexedDB.open('wolfflix-conteur', 1);
                r.onupgradeneeded = function () { var db = r.result; if (!db.objectStoreNames.contains('analyses')) db.createObjectStore('analyses'); if (!db.objectStoreNames.contains('voix')) db.createObjectStore('voix'); };
                r.onsuccess = function () { ok(r.result); }; r.onerror = function () { ko(r.error); };
            });
        }
        function idb(mode, cle, v) {
            return base().then(function (db) {
                return new Promise(function (ok) {
                    var tx = db.transaction('voix', mode), st = tx.objectStore('voix');
                    var q = mode === 'readonly' ? st.get(cle) : st.put(v, cle);
                    q.onsuccess = function () { ok(mode === 'readonly' ? q.result : true); }; q.onerror = function () { ok(null); };
                });
            }).catch(function () { return null; });
        }
        function telecharger(url, nom) {
            return fetch(url).then(function (r) {
                if (!r.ok) throw new Error('HTTP ' + r.status);
                var total = +r.headers.get('Content-Length') || 0;
                if (!r.body) return r.arrayBuffer();
                var lecteur = r.body.getReader(), morceaux = [], recu = 0;
                function lire() {
                    return lecteur.read().then(function (x) {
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
        function charger(nom, url) {
            if (sessions[nom]) return sessions[nom];
            sessions[nom] = Promise.all([
                fetch(url + '.onnx.json').then(function (r) { return r.json(); }),
                idb('readonly', nom).then(function (b) { return b || telecharger(url + '.onnx', nom).then(function (buf) { return idb('readwrite', nom, buf).then(function () { return buf; }); }); })
            ]).then(function (x) {
                configs[nom] = x[0];
                return ort.InferenceSession.create(new Uint8Array(x[1]), { executionProviders: ['wasm'], graphOptimizationLevel: 'all' });
            });
            sessions[nom].catch(function () { delete sessions[nom]; });
            return sessions[nom];
        }
        var file = Promise.resolve();
        onmessage = function (e) {
            var m = e.data;
            if (m.type === 'charger') {
                Promise.all([charger(m.nom, m.url), phonemiseur()]).then(function () { postMessage({ type: 'pret', nom: m.nom }); }, function (err) { postMessage({ type: 'erreur', nom: m.nom, message: String(err && err.message || err) }); });
                return;
            }
            if (m.type === 'dire') {
                file = file.then(function () {
                    return Promise.all([charger(m.nom, m.url), phonemiseur()]).then(function (x) {
                        var session = x[0], mod = x[1], cfg = configs[m.nom];
                        sortie = null;
                        mod.callMain(['-l', (cfg.espeak && cfg.espeak.voice) || 'fr', '--input', JSON.stringify([{ text: m.texte }]), '--espeak_data', '/espeak-ng-data']);
                        var ids = sortie ? JSON.parse(sortie).phoneme_ids : [];
                        if (!ids.length) { postMessage({ type: 'audio', id: m.id, pcm: new Float32Array(0), sr: cfg.audio.sample_rate }); return; }
                        var inf = cfg.inference || {};
                        var feeds = {
                            input: new ort.Tensor('int64', BigInt64Array.from(ids.map(BigInt)), [1, ids.length]),
                            input_lengths: new ort.Tensor('int64', BigInt64Array.from([BigInt(ids.length)]), [1]),
                            scales: new ort.Tensor('float32', Float32Array.from([(inf.noise_scale || 0.667) * (m.ns || 1), (inf.length_scale || 1) * (m.ls || 1), (inf.noise_w || 0.8) * (m.nw || 1)]), [3])
                        };
                        if (cfg.num_speakers > 1) feeds.sid = new ort.Tensor('int64', BigInt64Array.from([BigInt(m.sid || 0)]), [1]);
                        return session.run(feeds).then(function (r) {
                            var pcm = r.output.data;
                            // Silence coupé au début et à la fin (les pauses sont gérées par le lecteur)
                            var seuil = 0.012, a = 0, b = pcm.length - 1;
                            while (a < b && Math.abs(pcm[a]) < seuil) a++;
                            while (b > a && Math.abs(pcm[b]) < seuil) b--;
                            var morceau = pcm.slice(Math.max(0, a - 220), Math.min(pcm.length, b + 1200));
                            postMessage({ type: 'audio', id: m.id, pcm: morceau, sr: cfg.audio.sample_rate }, [morceau.buffer]);
                        });
                    }).catch(function (err) { postMessage({ type: 'audio', id: m.id, erreur: String(err && err.message || err) }); });
                });
            }
        };
    };
    function Moteur() {
        var code = '(' + CODE_VOIX.toString().replace('__ORT__', ORT).replace('__PIPER__', PIPER) + ')();';
        this.w = new Worker(URL.createObjectURL(new Blob([code], { type: 'text/javascript' })));
        this.attente = {}; this.n = 0; this.prets = {}; this.surProgres = null;
        var self = this;
        this.w.onmessage = function (e) {
            var m = e.data;
            if (m.type === 'progres') { if (self.surProgres) self.surProgres(m.nom, m.recu, m.total); return; }
            if (m.type === 'pret' || m.type === 'erreur') { var p = self.prets[m.nom]; if (p) { if (m.type === 'pret') p.ok(); else p.ko(new Error(m.message)); } return; }
            if (m.type === 'audio') { var a = self.attente[m.id]; delete self.attente[m.id]; if (a) { if (m.erreur) a.ko(new Error(m.erreur)); else a.ok(m); } }
        };
    }
    Moteur.prototype.charger = function (nom) {
        var self = this;
        if (this.prets[nom]) return this.prets[nom].p;
        var x = {};
        x.p = new Promise(function (ok, ko) { x.ok = ok; x.ko = ko; });
        this.prets[nom] = x;
        x.p.catch(function () { delete self.prets[nom]; });
        this.w.postMessage({ type: 'charger', nom: nom, url: HF + MODELES[nom].chemin });
        return x.p;
    };
    Moteur.prototype.dire = function (texte, v) {
        var id = ++this.n, self = this;
        return new Promise(function (ok, ko) {
            self.attente[id] = { ok: ok, ko: ko };
            self.w.postMessage({ type: 'dire', id: id, texte: texte, nom: v.modele, url: HF + MODELES[v.modele].chemin, sid: v.sid, ls: v.ls, ns: v.ns, nw: v.nw });
        });
    };
    Moteur.prototype.fermer = function () { try { this.w.terminate(); } catch (e) { /* rien */ } };

    /* ================= Texte du livre ================= */
    var BLOCS = 'p,h1,h2,h3,h4,h5,h6,li,blockquote,pre,dd,dt,figcaption,td,th,div';
    function blocs(doc) {
        var tous = Array.prototype.slice.call((doc.body || doc).querySelectorAll(BLOCS));
        return tous.filter(function (el) {
            if (!el.textContent.trim()) return false;
            if (/^(aside)$/i.test(el.parentNode && el.parentNode.nodeName)) return false;
            // Feuilles seulement : un bloc qui contient d'autres blocs est ignoré (on lit ses enfants)
            return !el.querySelector(BLOCS);
        });
    }
    function texteBloc(el) { return el.textContent.replace(/\s+/g, ' ').trim(); }
    /* Position (nœud, décalage) de chaque caractère du texte « nettoyé » d'un bloc */
    function carteBloc(el) {
        var w = el.ownerDocument.createTreeWalker(el, 4), n, pos = [], texte = '', espace = true;
        while ((n = w.nextNode())) {
            var t = n.nodeValue;
            for (var i = 0; i < t.length; i++) {
                var c = t[i];
                if (/\s/.test(c)) { if (espace) continue; espace = true; texte += ' '; pos.push([n, i]); }
                else { espace = false; texte += c; pos.push([n, i]); }
            }
        }
        if (texte.endsWith(' ')) { texte = texte.slice(0, -1); pos.pop(); }
        return { texte: texte, pos: pos };
    }
    function extraire(livre, surProgres) {
        var sections = livre.sections || [];
        var toc = [];
        (function aplatir(l) { (l || []).forEach(function (x) { toc.push(x); aplatir(x.subitems); }); })(livre.toc);
        var chapitres = [];
        var i = 0;
        function suivante() {
            if (i >= sections.length) return Promise.resolve(chapitres);
            var k = i++, sec = sections[k];
            if (!sec || sec.linear === 'no' || typeof sec.createDocument !== 'function') return suivante();
            return Promise.resolve(sec.createDocument()).then(function (doc) {
                var bs = blocs(doc);
                var paras = bs.map(texteBloc);
                if (paras.join('').length < 40) return;
                var titre = '', titreP = -1;
                var h = doc.querySelector('h1,h2,h3');
                if (h) { titre = texteBloc(h); titreP = bs.indexOf(h); }
                if (!titre) {
                    var t = toc.filter(function (x) { return x.href && sec.id && x.href.split('#')[0].split('/').pop() === String(sec.id).split('/').pop(); })[0];
                    if (t) titre = t.label;
                }
                chapitres.push({ titre: titre || '', titreP: titreP, paras: paras, section: k });
            }).catch(function () { /* section illisible */ }).then(function () {
                if (surProgres) surProgres(i / sections.length);
                return suivante();
            });
        }
        return suivante();
    }

    /* Texte prêt à être dit : abréviations, chiffres romains, coupures de mots */
    var ROMAINS = { I: 1, V: 5, X: 10, L: 50, C: 100, D: 500, M: 1000 };
    function romain(s) { var t = 0; for (var i = 0; i < s.length; i++) { var v = ROMAINS[s[i]], w = ROMAINS[s[i + 1]] || 0; t += v < w ? -v : v; } return t; }
    function normaliser(t, prononce) {
        t = t.replace(/․/g, '.')
            .replace(/\bMM\.\s/g, 'Messieurs ').replace(/\bM\.\s/g, 'Monsieur ').replace(/\bMme\b\.?/g, 'Madame').replace(/\bMlle\b\.?/g, 'Mademoiselle')
            .replace(/\bMgr\b\.?/g, 'Monseigneur').replace(/\bDr\b\.?(?=\s)/g, 'Docteur').replace(/\bSt\b\.?(?=\s[A-Z])/g, 'Saint').replace(/\bSte\b\.?(?=\s[A-Z])/g, 'Sainte')
            .replace(/\bn°\s*/g, 'numéro ').replace(/\b(\d+)(er|ère|e|ème)\b/g, '$1$2')
            .replace(/\b([A-ZÀ-Þ][a-zà-ÿ]+)\s+(I{1,3}|IV|VI{0,3}|IX|XI{0,3}|XIV|XV|XVI{0,3}|XIX|XX)\b/g, function (m, nom, r) { return nom + ' ' + romain(r); })
            .replace(/\b(Chapitre|Livre|Tome|Partie|Acte|Scène)\s+([IVXLC]+)\b/gi, function (m, mot, r) { return mot + ' ' + romain(r.toUpperCase()); })
            .replace(/\b([A-ZÀ-Þ][a-zà-ÿ]+)\s+(Ier|Ire|1er)\b/g, '$1 premier')
            .replace(/(\w)- (\w)/g, '$1-$2')
            .replace(/[«»“”"]/g, ' ').replace(/[—–―]/g, ', ').replace(/\s*,\s*,/g, ',').replace(/^\s*[,.;:]\s*/, '')
            .replace(/\*+/g, ' ')
            // MOTS EN CAPITALES : lus comme des mots, pas épelés
            .replace(/\b([A-ZÀ-ÖØ-Þ'’]{2,}(?:-[A-ZÀ-ÖØ-Þ]+)*)\b/g, function (m) { return /^[IVXLC]+$/.test(m) && m.length < 5 ? m : m.charAt(0) + m.slice(1).toLowerCase(); })
            .replace(/\s+/g, ' ').trim();
        if (prononce) Object.keys(prononce).forEach(function (mot) {
            if (!mot || !prononce[mot]) return;
            t = t.replace(new RegExp('\\b' + mot.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\b', 'g'), prononce[mot]);
        });
        return t;
    }
    /* Découpe un segment en phrases (avec leur position dans le paragraphe) */
    function phrases(seg) {
        var t = seg.t, res = [], re = /[^.!?…]+(?:[.!?…]+[»”)\]]*|$)/g, m;
        while ((m = re.exec(t))) {
            if (!m[0].trim()) { if (re.lastIndex === m.index) re.lastIndex++; continue; }
            var d = seg.d + m.index, f = d + m[0].length;
            var precedent = res[res.length - 1];
            if (precedent && (m[0].trim().split(/\s+/).length < 3 || precedent.t.trim().split(/\s+/).length < 2) && precedent.t.length + m[0].length < 220) { precedent.t += m[0]; precedent.f = f; }
            else res.push({ t: m[0], d: d, f: f });
            if (re.lastIndex === m.index) re.lastIndex++;
        }
        // Phrases trop longues : coupées aux virgules / points-virgules
        var final = [];
        res.forEach(function (p) {
            if (p.t.length <= 240) { final.push(p); return; }
            var morceaux = p.t.split(/(?<=[;:,])\s+/), pos = p.d, cur = null;
            morceaux.forEach(function (x) {
                if (cur && cur.t.length + x.length < 200) { cur.t += ' ' + x; cur.f = pos + x.length; }
                else { if (cur) final.push(cur); cur = { t: x, d: pos, f: pos + x.length }; }
                pos += x.length + 1;
            });
            if (cur) final.push(cur);
        });
        return final;
    }

    /* ================= Connaissances (Wikidata, gratuit) ================= */
    function connaissances(titres) {
        var cle = 'wf-conteur-wd-' + hacher(titres.join('|'));
        var cache = lireLocal(cle, null);
        if (cache && Date.now() - cache.d < 30 * 86400000) return Promise.resolve(cache.r);
        function chercher(q) {
            return fetch('https://www.wikidata.org/w/api.php?action=wbsearchentities&format=json&origin=*&language=fr&uselang=fr&type=item&limit=8&search=' + encodeURIComponent(q))
                .then(function (r) { return r.json(); }).then(function (d) { return (d.search || []); });
        }
        function sparql(q) {
            return fetch('https://query.wikidata.org/sparql?format=json&query=' + encodeURIComponent(q), { headers: { Accept: 'application/sparql-results+json' } }).then(function (r) { return r.json(); });
        }
        var oeuvres = [];
        return Promise.all(titres.filter(Boolean).map(function (t) { return chercher(t).catch(function () { return []; }); })).then(function (listes) {
            listes.forEach(function (l) {
                l.filter(function (x) { return /roman|livre|s[ée]rie|saga|cycle|novel|book|œuvre|oeuvre|trilogie|bande dessin|manga|fiction|franchise|univers/i.test(x.description || ''); }).slice(0, 2).forEach(function (x) { if (oeuvres.indexOf(x.id) < 0) oeuvres.push(x.id); });
            });
            if (!oeuvres.length) return { personnages: [], genres: [] };
            var vals = oeuvres.map(function (q) { return 'wd:' + q; }).join(' ');
            var q = 'SELECT ?c ?cLabel ?sexe (GROUP_CONCAT(DISTINCT ?al;separator="|") AS ?alias) WHERE { VALUES ?w { ' + vals + ' } ' +
                '{ ?w wdt:P674 ?c } UNION { ?c wdt:P1441 ?w } UNION { ?c wdt:P1441 ?x . ?x wdt:P179 ?w } UNION { ?w wdt:P179 ?s . ?c wdt:P1441 ?s } UNION { ?w wdt:P1434 ?u . ?c wdt:P1080 ?u } ' +
                'OPTIONAL { ?c wdt:P21 ?sexe } OPTIONAL { ?c skos:altLabel ?al FILTER(LANG(?al) IN ("fr","en")) } ' +
                'SERVICE wikibase:label { bd:serviceParam wikibase:language "fr,en". } } GROUP BY ?c ?cLabel ?sexe LIMIT 1500';
            var qg = 'SELECT DISTINCT ?gLabel WHERE { VALUES ?w { ' + vals + ' } ?w wdt:P136 ?g . SERVICE wikibase:label { bd:serviceParam wikibase:language "fr,en". } } LIMIT 30';
            return Promise.all([sparql(q).catch(function () { return null; }), sparql(qg).catch(function () { return null; })]).then(function (x) {
                var perso = [], vus = {};
                ((x[0] && x[0].results && x[0].results.bindings) || []).forEach(function (b) {
                    var nom = b.cLabel && b.cLabel.value;
                    if (!nom || /^Q\d+$/.test(nom) || vus[nom]) return;
                    vus[nom] = 1;
                    var s = b.sexe && b.sexe.value.split('/').pop();
                    var genre = s === 'Q6581097' || s === 'Q2449503' ? 'h' : s === 'Q6581072' || s === 'Q1052281' ? 'f' : null;
                    var alias = b.alias && b.alias.value ? b.alias.value.split('|').filter(function (a) { return a && a.length > 2 && a.length < 40; }) : [];
                    perso.push({ nom: nom, genre: genre, alias: alias, source: 'wikidata' });
                });
                // Prénom seul / nom seul quand il n'est partagé par personne d'autre
                var compte = {};
                perso.forEach(function (p) { var m = p.nom.split(/\s+/); if (m.length > 1) { compte[m[0]] = (compte[m[0]] || 0) + 1; compte[m[m.length - 1]] = (compte[m[m.length - 1]] || 0) + 1; } });
                perso.forEach(function (p) { var m = p.nom.split(/\s+/); if (m.length > 1) { if (compte[m[0]] === 1 && m[0].length > 2) p.alias.push(m[0]); if (compte[m[m.length - 1]] === 1 && m[m.length - 1].length > 3) p.alias.push(m[m.length - 1]); } });
                var genres = ((x[1] && x[1].results && x[1].results.bindings) || []).map(function (b) { return b.gLabel.value; });
                var r = { personnages: perso, genres: genres };
                ecrireLocal(cle, { d: Date.now(), r: r });
                return r;
            });
        }).catch(function () { return { personnages: [], genres: [] }; });
    }
    function paletteDe(genres, item) {
        var t = sansAccents(((genres || []).join(' ') + ' ' + ((item.Genres || []).join(' ')) + ' ' + (item.Tags || []).join(' ')).toLowerCase());
        if (/horreur|horror|epouvante|gothique/.test(t)) return 'horreur';
        if (/science-fiction|science fiction|space|cyberpunk|dystop|sf\b/.test(t)) return 'sf';
        if (/fantasy|fantastique|merveilleux|epique|heroic|mythologi/.test(t)) return 'fantasy';
        if (/historique|historical|cape et epee|swashbuckler|aventure/.test(t)) return 'historique';
        if (/policier|thriller|polar|crime|contemporain|romance|literary|realis/.test(t)) return 'contemporain';
        return 'fantasy';
    }

    /* ================= Analyse (Worker) ================= */
    function analyser(entree, surProgres) {
        return new Promise(function (ok, ko) {
            var code = 'self.WF_PAS_DE_MESSAGES = false; importScripts(' + JSON.stringify(BASE + 'js/wolfflix-conteur-analyse.js') + ');';
            var w = new Worker(URL.createObjectURL(new Blob([code], { type: 'text/javascript' })));
            w.onmessage = function (e) {
                if (e.data.type === 'progres') { if (surProgres) surProgres(e.data.f); return; }
                w.terminate();
                if (e.data.type === 'resultat') ok(e.data.r); else ko(new Error(e.data.message));
            };
            w.onerror = function (e) { w.terminate(); ko(new Error(e.message || 'analyse')); };
            w.postMessage({ type: 'analyser', entree: entree });
        });
    }

    /* ================= Distribution des voix ================= */
    function distribuer(analyse, saga, narrateur) {
        var pers = analyse.personnages;
        var memo = saga.personnages || {};
        var pris = {};
        var narr = NARRATEURS[narrateur] || NARRATEURS.tom;
        if (narr.modele === 'mls') pris[narr.sid] = 'narrateur';
        pris[VOIX_NEUTRES['?h'][0]] = '?h'; pris[VOIX_NEUTRES['?f'][0]] = '?f';
        var voix = {};
        // 1. Voix déjà choisies dans la saga (cohérence d'un livre à l'autre)
        Object.keys(pers).forEach(function (id) {
            var p = pers[id], m = memo[cleNom(p.nom)];
            if (m && m.voix) { voix[id] = m.voix; pris[m.voix.s] = id; }
            if (m && m.genre) p.genre = m.genre;
            if (m && m.age) p.age = m.age;
        });
        // 2. Les autres, du plus bavard au moins bavard : voix uniques tant qu'il en reste
        var ordre = Object.keys(pers).filter(function (id) { return !voix[id] && pers[id].lignes > 0; }).sort(function (a, b) { return pers[b].lignes - pers[a].lignes; });
        ordre.forEach(function (id, rang) {
            var p = pers[id], g = p.genre || (p.age === 'enfant' ? 'f' : 'h');
            var pool = CATALOGUE.filter(function (v) { return v[1] === (p.age === 'enfant' ? 'f' : g); });
            var libres = pool.filter(function (v) { return pris[v[0]] == null; });
            var cand = libres.length ? libres : pool;
            // Âge et carrure : grave pour les anciens et les colosses, aigu pour les jeunes
            var cible = { vieux: g === 'h' ? 95 : 168, grand: 92, jeune: g === 'h' ? 125 : 205, enfant: 220 }[p.age];
            cand = cand.slice().sort(function (a, b) {
                var sa = (cible ? -Math.abs(a[2] - cible) / 20 : 0) + a[3] * (rang < 8 ? 1.2 : 0.4) + ((hacher(p.nom + a[0]).charCodeAt(0) % 7) / 20);
                var sb = (cible ? -Math.abs(b[2] - cible) / 20 : 0) + b[3] * (rang < 8 ? 1.2 : 0.4) + ((hacher(p.nom + b[0]).charCodeAt(0) % 7) / 20);
                return sb - sa;
            });
            var v = cand[0];
            var hauteur = p.age === 'enfant' ? (g === 'h' ? 1.08 : 1.12) : p.age === 'vieux' ? 0.96 : p.age === 'grand' ? 0.9 : 1;
            if (!libres.length) hauteur *= [0.95, 1.05, 0.92, 1.08][rang % 4]; // voix réutilisée : on la rend différente
            voix[id] = { m: 'mls', s: v[0], h: hauteur, l: p.age === 'vieux' ? 1.06 : p.age === 'enfant' ? 0.96 : 1 };
            pris[v[0]] = id;
            // Les personnages importants sont retenus pour toute la saga
            if (p.lignes >= 8 && !p.groupe) {
                var k = cleNom(p.nom);
                memo[k] = Object.assign({}, memo[k] || {}, { nom: p.nom, genre: p.genre, age: p.age, voix: voix[id] });
                saga._change = true;
            }
        });
        saga.personnages = memo;
        return voix;
    }

    /* ================= Le Conteur ================= */
    function Conteur(ctx) {
        this.c = ctx; // { etat, vue, livre, item, r (réglages texte) }
        this.etat = 'repos';
        this.mesures = {};
        this.reglages = Object.assign({ narrateur: 'tom', mode: 'equilibre', vitesse: 1, volumes: { voix: 1, ambiance: 0.55, musique: 0.4, bruitages: 0.7 }, ambiances: true, musique: true, bruitages: true }, lireLocal('wf-conteur-reglages', {}));
    }
    Conteur.prototype.prefsSaga = function () {
        return 'wolfflix-conteur-saga-' + hacher(this.sagaCle);
    };
    Conteur.prototype.preparer = function () {
        var self = this, c = this.c;
        if (this._prepa) return this._prepa;
        this.afficherEtat('Préparation du conteur…', 0);
        this._prepa = this.trouverSaga().then(function () {
            return Promise.all([Prefs.lire(self.prefsSaga()), Prefs.lire('wolfflix-conteur-livre-' + c.item.Id), Prefs.lire('wolfflix-conteur-reglages')]);
        }).then(function (x) {
            self.saga = x[0] || {}; self.livrePrefs = x[1] || {};
            if (x[2] && x[2].d) { Object.assign(self.reglages, x[2]); }
            self.saga.personnages = self.saga.personnages || {};
            self.livrePrefs.forces = self.livrePrefs.forces || {};
            self.afficherEtat('Lecture du livre…', 0.05);
            return extraire(c.livre, function (f) { self.afficherEtat('Lecture du livre…', 0.05 + f * 0.25); });
        }).then(function (chapitres) {
            self.chapitres = chapitres;
            if (!chapitres.length) throw new Error('Ce livre ne contient pas de texte à lire.');
            self.afficherEtat('Recherche des personnages sur Wikidata…', 0.32);
            var titres = [self.sagaNom, c.item.Name, c.item.SeriesName].filter(function (t, i, l) { return t && l.indexOf(t) === i; });
            return connaissances(titres);
        }).then(function (savoir) {
            self.savoir = savoir;
            self.palette = paletteDe(savoir.genres, c.item);
            return self.lancerAnalyse();
        });
        this._prepa.catch(function () { self._prepa = null; });
        return this._prepa;
    };
    Conteur.prototype.trouverSaga = function () {
        var self = this, item = this.c.item, api = O.api();
        // La saga = le plus haut dossier au-dessus du livre (sous la bibliothèque), ou la série du livre
        return api.getJSON(api.getUrl('Items/' + item.Id + '/Ancestors', { userId: api.getCurrentUserId() })).catch(function () { return []; }).then(function (anc) {
            var dossiers = (anc || []).filter(function (a) { return a.Type === 'Folder' || a.Type === 'BoxSet' || a.Type === 'Series'; });
            var haut = dossiers.length ? dossiers[dossiers.length - 1] : null;
            self.sagaNom = item.SeriesName || (haut && haut.Name) || item.Name;
            self.sagaCle = item.SeriesName ? 'serie:' + cleNom(item.SeriesName) : haut ? 'dossier:' + haut.Id : 'livre:' + item.Id;
        });
    };
    Conteur.prototype.lancerAnalyse = function () {
        var self = this;
        var connus = [];
        // 1. Ce que l'auditeur a déjà choisi dans la saga (le plus sûr), 2. Wikidata
        Object.keys(this.saga.personnages).forEach(function (k) { var p = self.saga.personnages[k]; connus.push({ nom: p.nom, genre: p.genre, age: p.age, alias: p.alias || [], source: 'saga' }); });
        (this.savoir.personnages || []).forEach(function (p) { connus.push(p); });
        var forces = this.livrePrefs.forces || {};
        var signature = hacher(JSON.stringify([VERSION_ANALYSE, forces, this.saga.alias || {}, connus.length, this.chapitres.length]));
        var cle = this.c.item.Id;
        return Base.lire('analyses', cle).then(function (cache) {
            if (cache && cache.signature === signature) return cache.r;
            self.afficherEtat('Analyse des personnages et des scènes…', 0.4);
            return analyser({ chapitres: self.chapitres.map(function (c) { return { titre: c.titre, paras: c.paras }; }), connus: connus, forces: forces, alias: self.saga.alias || {} },
                function (f) { self.afficherEtat('Analyse des personnages et des scènes…', 0.4 + f * 0.5); })
                .then(function (r) { Base.ecrire('analyses', cle, { signature: signature, r: r }); return r; });
        }).then(function (r) {
            self.analyse = r;
            self.voix = distribuer(r, self.saga, self.reglages.narrateur);
            if (self.saga._change) { delete self.saga._change; Prefs.ecrire(self.prefsSaga(), self.saga); }
            self.afficherEtat(null);
            return r;
        });
    };

    /* Paramètres de voix d'une phrase */
    Conteur.prototype.voixDe = function (seg) {
        var narr = NARRATEURS[this.reglages.narrateur] || NARRATEURS.tom;
        var base = { modele: narr.modele, sid: narr.sid, ls: 1, ns: 1, nw: 1, hauteur: 1, gainDb: 0 };
        if (seg.type !== 'd') return base;
        var mode = MODES[this.reglages.mode] || MODES.equilibre;
        var qui = seg.qui, conf = seg.conf || 0, v;
        if (qui === 'narrateur-je') v = Object.assign({}, base, { hauteur: 1.02 });
        else if (this.voix[qui] && conf >= mode.seuil) {
            var x = this.voix[qui];
            v = { modele: x.m, sid: x.s, ls: x.l || 1, ns: 1, nw: 1, hauteur: x.h || 1, gainDb: 0 };
        } else {
            var g = qui && qui[0] === '?' ? qui.slice(1) : (this.analyse.personnages[qui] || {}).genre;
            if (g && conf >= mode.seuilGenre && VOIX_NEUTRES['?' + g]) v = { modele: 'mls', sid: VOIX_NEUTRES['?' + g][0], ls: 1, ns: 1, nw: 1, hauteur: 1, gainDb: 0 };
            else v = Object.assign({}, base, { hauteur: 1.035, ls: 0.98 }); // réplique sans indice : le narrateur, un ton au-dessus
        }
        var ton = TONS[seg.ton];
        if (ton) v = Object.assign({}, v, { ls: v.ls * ton.ls, ns: ton.ns, nw: ton.nw, hauteur: v.hauteur * ton.hauteur, gainDb: ton.gainDb, filtre: ton.filtre });
        return v;
    };
    Conteur.prototype.nomDe = function (qui) {
        if (!qui) return 'Narrateur';
        if (qui === 'narrateur-je') return 'Le narrateur';
        if (qui === '?h') return 'Un homme';
        if (qui === '?f') return 'Une femme';
        if (qui === '?') return 'Quelqu\'un';
        var p = this.analyse.personnages[qui];
        return p ? p.nom : 'Quelqu\'un';
    };

    /* File de lecture d'un chapitre */
    Conteur.prototype.fileChapitre = function (ci) {
        var ch = this.analyse.chapitres[ci], self = this, file = [];
        if (!ch) return file;
        var prononce = this.saga.prononce || {};
        if (ch.titre) file.push({ ci: ci, p: Math.max(0, (this.chapitres[ci] || {}).titreP),  d: 0, f: 0, titre: true, texte: normaliser(ch.titre, prononce), seg: { type: 'n' }, pause: 900 });
        var pPrec = -1, quiPrec = null;
        ch.segments.forEach(function (seg, si) {
            if (seg.type === 'pause') { file.push({ ci: ci, p: seg.p, scene: true, pause: 1800, seg: seg }); return; }
            // Le titre du chapitre est déjà dit
            if (ch.titre && seg.p === (self.chapitres[ci] || {}).titreP) return;
            phrases(seg).forEach(function (ph, k) {
                var texte = normaliser(ph.t, prononce);
                if (!texte || !/[\wà-ÿ]/.test(texte)) return;
                var pause = 160;
                if (seg.p !== pPrec) pause = seg.type === 'd' ? 380 : 480;
                else if (k === 0 && seg.type !== (file.length && file[file.length - 1].seg.type)) pause = 220;
                if (seg.type === 'd' && quiPrec && seg.qui !== quiPrec && seg.p !== pPrec) pause = 420;
                file.push({ ci: ci, si: si, p: seg.p, d: ph.d, f: ph.f, texte: texte, seg: seg, pause: pause });
                pPrec = seg.p; if (seg.type === 'd') quiPrec = seg.qui;
            });
        });
        file.forEach(function (u, i) { u.i = i; });
        return file;
    };

    /* Où commencer : la page affichée */
    Conteur.prototype.positionDepart = function () {
        var vue = this.c.vue, loc = vue.lastLocation, self = this;
        if (!loc || !loc.range) return { ci: 0, i: 0 };
        var idx = vue.renderer && vue.renderer.getContents ? (vue.renderer.getContents()[0] || {}).index : null;
        var ci = this.chapitres.findIndex(function (c) { return c.section === idx; });
        if (ci < 0) ci = 0;
        try {
            var doc = loc.range.startContainer.ownerDocument;
            var bs = blocs(doc);
            var el = loc.range.startContainer.nodeType === 1 ? loc.range.startContainer : loc.range.startContainer.parentNode;
            var p = bs.findIndex(function (b) { return b === el || b.contains(el) || el.contains(b) && !b.previousElementSibling; });
            if (p < 0) p = 0;
            var file = this.fileChapitre(ci);
            var i = file.findIndex(function (u) { return !u.titre && u.p >= p; });
            return { ci: ci, i: Math.max(0, i) };
        } catch (e) { return { ci: ci, i: 0 }; }
    };

    /* ================= Lecture ================= */
    Conteur.prototype.jouer = function () {
        var self = this;
        if (this.etat === 'lecture') return;
        if (!this.son) {
            this.son = new window.WolfFlixConteurSon.Son();
            this.son.palette = this.palette;
            this.son.volumes = Object.assign({}, this.reglages.volumes);
            this.son.appliquerVolumes();
            this.moteur = new Moteur();
            this.moteur.surProgres = function (nom, recu, total) {
                self.afficherEtat('Téléchargement de la voix (une seule fois) : ' + Math.round(recu / 1048576) + ' / ' + (total ? Math.round(total / 1048576) : MODELES[nom].mo) + ' Mo', total ? recu / total : 0);
            };
            this.mediaSession();
        }
        this.son.demarrer();
        this.etat = 'lecture';
        this.majBarre();
        if (!this.file) {
            var dep = this.depart || this.positionDepart();
            this.ci = dep.ci; this.file = this.fileChapitre(this.ci); this.i = dep.i;
        }
        this.tampon = this.tampon || {};
        var narr = NARRATEURS[this.reglages.narrateur] || NARRATEURS.tom;
        var modeles = [narr.modele, 'mls'].filter(function (m, i, l) { return l.indexOf(m) === i; });
        this.afficherEtat('Chargement des voix…', 0);
        Promise.all(modeles.map(function (m) { return self.moteur.charger(m); })).then(function () {
            self.afficherEtat(null);
            self.boucle();
        }, function (e) {
            self.etat = 'repos'; self.majBarre();
            self.afficherEtat(null);
            toast('Impossible de charger la voix (' + e.message + '). Vérifie la connexion.', true);
        });
    };
    Conteur.prototype.pause = function () {
        this.etat = 'pause';
        this.jeton = (this.jeton || 0) + 1;
        if (this.jeu) { try { this.jeu.source.stop(); } catch (e) { /* rien */ } }
        if (this.son) { this.son.voixActive(false); this.son.pause(); }
        this.majBarre();
    };
    Conteur.prototype.basculer = function () { if (this.etat === 'lecture') this.pause(); else this.jouer(); };
    Conteur.prototype.synth = function (k) {
        var u = this.file[k];
        if (!u || u.scene || !u.texte) return null;
        if (this.tampon[k]) return this.tampon[k];
        var v = this.voixDe(u.seg), vit = this.reglages.vitesse || 1;
        u.voix = v;
        var self = this, t0 = performance.now(), modele = v.modele;
        this.tampon[k] = this.moteur.dire(u.texte, { modele: v.modele, sid: v.sid, ls: v.ls * (v.hauteur || 1) / vit, ns: v.ns, nw: v.nw });
        this.tampon[k].then(function (a) {
            // Appareil trop lent pour cette voix ? On passe à la voix légère, sans couper l'écoute
            var duree = a && a.pcm ? a.pcm.length / a.sr : 0;
            if (duree < 1.5) return;
            var m = self.mesures[modele] = self.mesures[modele] || [];
            m.push((performance.now() - t0) / 1000 / duree);
            if (m.length > 6) m.shift();
            var moy = m.reduce(function (x, y) { return x + y; }, 0) / m.length;
            var narr = NARRATEURS[self.reglages.narrateur] || NARRATEURS.tom;
            if (m.length >= 3 && moy > 0.8 && modele === narr.modele && narr.modele !== 'mls' && !self._allege) {
                self._allege = true;
                self.reglages.narrateur = 'conteur';
                toast('Cet appareil est un peu lent : je prends une voix plus légère pour que l\'écoute ne coupe pas.');
                self.redemarrer();
            }
        }, function () { /* traité à la lecture */ });
        return this.tampon[k];
    };
    Conteur.prototype.boucle = function () {
        var self = this, jeton = this.jeton = (this.jeton || 0) + 1;
        var ambPrec = null;
        function suivante() {
            if (jeton !== self.jeton || self.etat !== 'lecture') return;
            if (self.i >= self.file.length) {
                // Chapitre suivant
                if (self.ci + 1 >= self.analyse.chapitres.length) { self.pause(); toast('Fin du livre'); return; }
                if (self.minuterieFin === 'chapitre') { self.minuterieFin = null; self.pause(); toast('Bonne nuit'); return; }
                self.ci++; self.file = self.fileChapitre(self.ci); self.i = 0; self.tampon = {};
                if (self.son) self.son.ponctuation();
                return attendre(1500).then(suivante);
            }
            var u = self.file[self.i];
            for (var k = self.i; k < Math.min(self.file.length, self.i + 5); k++) self.synth(k);
            self.ambiance(u);
            self.surligner(u);
            self.majPuce(u);
            if (u.scene) { if (self.son) self.son.ponctuation(); self.i++; return attendre(u.pause).then(suivante); }
            var p = self.tampon[self.i] || self.synth(self.i);
            var debutAttente = Date.now();
            return p.then(function (a) {
                if (jeton !== self.jeton || self.etat !== 'lecture') return;
                if (!a || !a.pcm || !a.pcm.length) { self.i++; return suivante(); }
                var dejaAttendu = Date.now() - debutAttente;
                return attendre(Math.max(0, (u.pause || 0) / (self.reglages.vitesse || 1) - dejaAttendu)).then(function () {
                    if (jeton !== self.jeton || self.etat !== 'lecture') return;
                    var v = u.voix || {};
                    self.jeu = self.son.jouerVoix(a.pcm, a.sr, { hauteur: v.hauteur, gainDb: v.gainDb, filtre: v.filtre, pan: u.seg.type === 'd' && self.reglages.spatial !== false ? self.panDe(u.seg.qui) : 0 });
                    // Bruitages calés sur le mot qui les déclenche
                    if (self.reglages.bruitages !== false && u.seg.sfx) u.seg.sfx.forEach(function (x) {
                        var pos = (x.pos * (u.seg.f - u.seg.d) + u.seg.d - u.d) / Math.max(1, u.f - u.d);
                        if (pos < -0.05 || pos > 1.05) return;
                        setTimeout(function () { if (self.etat === 'lecture') self.son.bruitage(x.son, {}); }, Math.max(0, pos * self.jeu.duree * 1000));
                    });
                    delete self.tampon[self.i - 3];
                    return self.jeu.fin.then(function () {
                        if (jeton !== self.jeton) return;
                        self.son.voixActive(false);
                        self.i++;
                        self.sauverPosition();
                        if (self.minuterieFin && typeof self.minuterieFin === 'number' && Date.now() >= self.minuterieFin) { self.minuterieFin = null; self.pause(); toast('Bonne nuit'); return; }
                        return suivante();
                    });
                });
            }, function (e) {
                // Phrase impossible à dire : on passe (et on prévient une fois)
                if (!self._avertiErreur) { self._avertiErreur = true; toast('Une phrase n\'a pas pu être lue (' + e.message + ')', true); }
                self.i++;
                return suivante();
            });
        }
        suivante();
    };
    Conteur.prototype.panDe = function (qui) {
        // Chaque personnage un peu à gauche ou à droite : les dialogues se suivent mieux au casque
        if (!qui || qui[0] === '?') return 0;
        return ((parseInt(hacher(qui), 36) % 5) - 2) * 0.09;
    };
    Conteur.prototype.ambiance = function (u) {
        if (!this.son) return;
        var s = u.seg || {};
        if (this.reglages.ambiances !== false) this.son.poserAmbiance(s.amb || null); else this.son.poserAmbiance(null);
        if (this.reglages.musique !== false) this.son.poserHumeur(s.hum || 'calme'); else this.son.arreterMusique(2);
        this.son.poserLieu(s.amb === 'taverne' ? 'interieur' : s.amb === 'chateau' ? 'chateau' : s.amb === 'cave' ? 'cave' : s.amb === 'eglise' ? 'eglise' : s.lieu === 'interieur' ? 'interieur' : 'exterieur');
    };
    Conteur.prototype.aller = function (delta) {
        if (!this.file) return;
        var etait = this.etat === 'lecture';
        this.pause();
        this.i = Math.max(0, Math.min(this.file.length - 1, this.i + delta));
        // Revenir au début de la réplique ou du paragraphe
        if (delta < 0) while (this.i > 0 && this.file[this.i - 1].p === this.file[this.i].p && this.file[this.i - 1].si === this.file[this.i].si) this.i--;
        this.tampon = {};
        if (etait) this.jouer(); else { this.surligner(this.file[this.i]); this.majPuce(this.file[this.i]); }
    };
    Conteur.prototype.sauverPosition = function () {
        var u = this.file && this.file[this.i];
        if (!u) return;
        ecrireLocal('wf-conteur-pos-' + this.c.item.Id, { ci: this.ci, i: this.i, p: u.p });
    };

    /* Surligne la phrase lue et tourne la page si besoin */
    Conteur.prototype.surligner = function (u) {
        if (!u) return;
        var vue = this.c.vue, ch = this.chapitres[u.ci];
        if (!ch) return;
        var contenus = vue.renderer.getContents ? vue.renderer.getContents() : [];
        var cont = contenus.filter(function (x) { return x.index === ch.section; })[0];
        if (!cont) {
            // Autre chapitre affiché : on y va
            if (!this._allerSection || this._allerSection !== ch.section) { this._allerSection = ch.section; vue.goTo(ch.section); }
            return;
        }
        this._allerSection = null;
        var doc = cont.doc;
        try {
            var b = blocs(doc)[u.p];
            if (!b) return;
            var carte = carteBloc(b);
            var debut = Math.min(u.d || 0, carte.pos.length - 1), fin = Math.min(Math.max(debut + 1, u.f || carte.pos.length), carte.pos.length);
            var r = doc.createRange();
            if (u.titre) r.selectNodeContents(b);
            else { r.setStart(carte.pos[debut][0], carte.pos[debut][1]); var pf = carte.pos[fin - 1]; r.setEnd(pf[0], pf[1] + 1); }
            var win = doc.defaultView;
            if (win.CSS && win.CSS.highlights && win.Highlight) {
                if (!doc.getElementById('wf-conteur-style')) {
                    var st = doc.createElement('style'); st.id = 'wf-conteur-style';
                    st.textContent = '::highlight(wf-conteur){background-color:rgba(199,52,65,.22);color:inherit}';
                    (doc.head || doc.documentElement).appendChild(st);
                }
                win.CSS.highlights.set('wf-conteur', new win.Highlight(r));
            }
            // Pas visible ? on tourne la page
            var rc = r.getBoundingClientRect(), cadre = win.frameElement;
            if (cadre && rc.width + rc.height > 0) {
                var rf = cadre.getBoundingClientRect(), hote = vue.getBoundingClientRect();
                var x = rf.left + rc.left + 2, y = rf.top + rc.top + 2;
                if (x < hote.left || x > hote.right || y < hote.top || y > hote.bottom - 10) {
                    var cfi = vue.getCFI(cont.index, r);
                    vue.goTo(cfi);
                }
            }
        } catch (e) { /* pas grave */ }
    };
    Conteur.prototype.effacerSurlignage = function () {
        try { (this.c.vue.renderer.getContents() || []).forEach(function (x) { var w = x.doc.defaultView; if (w.CSS && w.CSS.highlights) w.CSS.highlights.delete('wf-conteur'); }); } catch (e) { /* rien */ }
    };

    /* ================= Interface ================= */
    Conteur.prototype.monter = function () {
        var self = this, coque = this.c.etat.coque;
        var barre = this.barre = document.createElement('div');
        barre.className = 'wf-conteur-barre';
        barre.innerHTML =
            '<button type="button" class="wf-conteur-puce" title="Qui parle ? Touche pour corriger"><span class="wf-conteur-pastille"></span><span class="wf-conteur-nom">Narrateur</span><span class="material-icons expand_more" aria-hidden="true"></span></button>' +
            '<div class="wf-conteur-commandes">' +
            '<button type="button" data-c="prec" title="Phrase précédente"><span class="material-icons skip_previous"></span></button>' +
            '<button type="button" data-c="jouer" class="wf-conteur-jouer" title="Lecture / pause"><span class="material-icons play_arrow"></span></button>' +
            '<button type="button" data-c="suiv" title="Phrase suivante"><span class="material-icons skip_next"></span></button>' +
            '</div>' +
            '<button type="button" data-c="reglages" class="wf-conteur-btn" title="Réglages du conteur"><span class="material-icons tune"></span></button>' +
            '<button type="button" data-c="fermer" class="wf-conteur-btn" title="Arrêter le conteur"><span class="material-icons close"></span></button>' +
            '<div class="wf-conteur-etat" hidden><span class="wf-conteur-etat-texte"></span><span class="wf-conteur-etat-barre"><span></span></span></div>';
        coque.appendChild(barre);
        coque.classList.add('wf-conteur-actif');
        barre.addEventListener('click', function (e) {
            var b = e.target.closest('[data-c]');
            if (e.target.closest('.wf-conteur-puce')) { self.ouvrirCorrection(); return; }
            if (!b) return;
            var c = b.getAttribute('data-c');
            if (c === 'jouer') self.basculer();
            else if (c === 'prec') self.aller(-1);
            else if (c === 'suiv') self.aller(1);
            else if (c === 'reglages') self.c.etat.ouvrirPanneau('conteur');
            else if (c === 'fermer') self.fermer();
        });
        // Panneau de réglages
        var pan = document.createElement('aside');
        pan.className = 'wf-lect-panneau'; pan.setAttribute('data-panneau', 'conteur');
        pan.innerHTML = '<header><h2>Conteur</h2><button type="button" class="wf-lect-bouton" data-act="panneau-fermer"><span class="material-icons close"></span></button></header><div class="wf-lect-panneau-corps"></div>';
        coque.appendChild(pan);
        this.c.etat.panneaux.conteur = function (corps) { self.remplirReglages(corps); };
    };
    Conteur.prototype.afficherEtat = function (texte, f) {
        if (!this.barre) return;
        var e = this.barre.querySelector('.wf-conteur-etat');
        if (texte == null) { e.hidden = true; return; }
        e.hidden = false;
        e.querySelector('.wf-conteur-etat-texte').textContent = texte;
        e.querySelector('.wf-conteur-etat-barre span').style.width = Math.round((f || 0) * 100) + '%';
    };
    Conteur.prototype.majBarre = function () {
        if (!this.barre) return;
        var i = this.barre.querySelector('[data-c="jouer"] .material-icons');
        i.className = 'material-icons ' + (this.etat === 'lecture' ? 'pause' : 'play_arrow');
        this.barre.classList.toggle('wf-en-lecture', this.etat === 'lecture');
        if ('mediaSession' in navigator) navigator.mediaSession.playbackState = this.etat === 'lecture' ? 'playing' : 'paused';
    };
    var COULEURS_PUCE = ['#C73441', '#E0A040', '#4FA3D9', '#7BC47F', '#B07CD8', '#E07AB0', '#5CC8C0', '#D9C24F'];
    Conteur.prototype.majPuce = function (u) {
        if (!this.barre || !u) return;
        this.uCourante = u;
        var s = u.seg || {}, nom, couleur = 'transparent', doute = false;
        if (s.type === 'd') {
            nom = this.nomDe(s.qui);
            var mode = MODES[this.reglages.mode] || MODES.equilibre;
            doute = (s.conf || 0) < mode.seuil;
            couleur = s.qui && s.qui[0] !== '?' ? COULEURS_PUCE[parseInt(hacher(s.qui), 36) % COULEURS_PUCE.length] : '#888';
        } else nom = u.titre ? 'Titre' : 'Narrateur';
        this.barre.querySelector('.wf-conteur-nom').textContent = nom + (doute && s.type === 'd' ? ' ?' : '');
        this.barre.querySelector('.wf-conteur-pastille').style.background = couleur;
        this.barre.querySelector('.wf-conteur-puce').classList.toggle('wf-conteur-dialogue', s.type === 'd');
    };

    /* Corriger « qui parle » en un toucher : la correction se propage toute seule aux répliques voisines */
    Conteur.prototype.ouvrirCorrection = function () {
        var self = this, u = this.uCourante;
        if (!u || !this.analyse) return;
        // La dernière réplique entendue (si on est sur de la narration, on remonte)
        var k = this.i;
        while (k >= 0 && this.file[k] && this.file[k].seg.type !== 'd') k--;
        var cible = this.file[k] && this.file[k].seg.type === 'd' ? this.file[k] : null;
        if (!cible) { toast('Aucune réplique à corriger ici'); return; }
        var seg = cible.seg, ch = this.analyse.chapitres[cible.ci];
        var compte = {};
        ch.segments.forEach(function (s) { if (s.type === 'd' && s.qui && s.qui[0] !== '?' && self.analyse.personnages[s.qui]) compte[s.qui] = (compte[s.qui] || 0) + 1; });
        var proches = Object.keys(compte).sort(function (a, b) { return compte[b] - compte[a]; }).slice(0, 10);
        var tous = Object.keys(this.analyse.personnages).filter(function (id) { var p = self.analyse.personnages[id]; return !p.discret && proches.indexOf(id) < 0 && !p.groupe; })
            .sort(function (a, b) { return self.analyse.personnages[b].lignes - self.analyse.personnages[a].lignes; });
        var fond = document.createElement('div');
        fond.className = 'wf-conteur-feuille';
        var bouton = function (id, nom, actif) { return '<button type="button" data-qui="' + esc(id) + '"' + (actif ? ' class="wf-actif"' : '') + '>' + esc(nom) + '</button>'; };
        fond.innerHTML = '<div class="wf-conteur-feuille-corps"><header><h3>Qui dit cette réplique ?</h3><button type="button" data-f="fermer" class="wf-lect-bouton"><span class="material-icons close"></span></button></header>' +
            '<blockquote>' + esc(seg.t.slice(0, 220)) + '</blockquote>' +
            '<div class="wf-conteur-choix">' + proches.map(function (id) { return bouton(id, self.nomDe(id), id === seg.qui); }).join('') +
            bouton('?h', 'Un autre homme') + bouton('?f', 'Une autre femme') + bouton('narrateur', 'Ce n\'est pas une réplique') + '</div>' +
            (tous.length ? '<details><summary>Tous les personnages</summary><div class="wf-conteur-choix">' + tous.slice(0, 80).map(function (id) { return bouton(id, self.nomDe(id)); }).join('') + '</div></details>' : '') +
            '<p class="wf-lect-aide">Ton choix est retenu, et les répliques autour sont recalculées toutes seules.</p></div>';
        this.c.etat.coque.appendChild(fond);
        requestAnimationFrame(function () { fond.classList.add('wf-ouvert'); });
        function fermer() { fond.classList.remove('wf-ouvert'); setTimeout(function () { fond.remove(); }, 250); }
        fond.addEventListener('click', function (e) {
            if (e.target === fond || e.target.closest('[data-f="fermer"]')) { fermer(); return; }
            var b = e.target.closest('[data-qui]');
            if (!b) return;
            var id = b.getAttribute('data-qui');
            var valeur = id[0] === '?' || id === 'narrateur' ? id : self.analyse.personnages[id].nom;
            self.corriger(seg, valeur);
            fermer();
        });
    };
    Conteur.prototype.corriger = function (seg, valeur) {
        var self = this;
        this.livrePrefs.forces = this.livrePrefs.forces || {};
        this.livrePrefs.forces[seg.cle] = valeur;
        Prefs.ecrire('wolfflix-conteur-livre-' + this.c.item.Id, this.livrePrefs);
        // Un personnage désigné par une fonction (« le jeune homme ») : on retient aussi l'alias pour ce chapitre
        var p = this.analyse.personnages[seg.qui];
        if (p && p.groupe && valeur[0] !== '?' && valeur !== 'narrateur') {
            this.saga.alias = this.saga.alias || {};
            if (p.chapitre == null) { this.saga.alias[cleNom(p.nom)] = valeur; Prefs.ecrire(this.prefsSaga(), this.saga); }
        }
        var etait = this.etat === 'lecture', ci = this.ci, i = this.i;
        if (etait) this.pause();
        toast('Corrigé, je recalcule les voix…');
        this.lancerAnalyse().then(function () {
            self.file = self.fileChapitre(ci); self.i = Math.min(i, self.file.length - 1); self.tampon = {};
            self.majPuce(self.file[self.i]);
            if (etait) self.jouer();
        });
    };

    Conteur.prototype.remplirReglages = function (corps) {
        var self = this, r = this.reglages;
        var narr = Object.keys(NARRATEURS).map(function (k) { return '<option value="' + k + '"' + (k === r.narrateur ? ' selected' : '') + '>' + esc(NARRATEURS[k].nom) + '</option>'; }).join('');
        var pers = this.analyse ? Object.keys(this.analyse.personnages).filter(function (id) { var p = self.analyse.personnages[id]; return p.lignes >= 3 && !p.groupe; })
            .sort(function (a, b) { return self.analyse.personnages[b].lignes - self.analyse.personnages[a].lignes; }).slice(0, 40) : [];
        function glis(nom, v, min, max, pas, etiquette) { return '<label class="wf-conteur-glis"><span>' + etiquette + '</span><input type="range" data-v="' + nom + '" min="' + min + '" max="' + max + '" step="' + pas + '" value="' + v + '"></label>'; }
        corps.innerHTML =
            '<h3>Narrateur</h3><select class="wf-conteur-select" data-r="narrateur">' + narr + '</select>' +
            '<h3>Voix des personnages</h3><div class="wf-lect-choix" data-r="mode">' + Object.keys(MODES).map(function (k) { return '<button type="button" role="radio" aria-checked="' + (k === r.mode) + '" data-valeur="' + k + '">' + MODES[k].nom + '</button>'; }).join('') + '</div>' +
            '<p class="wf-lect-aide">' + esc(MODES[r.mode].aide) + '</p>' +
            '<h3>Vitesse</h3>' + glis('vitesse', r.vitesse, 0.75, 1.6, 0.05, '× ' + (+r.vitesse).toFixed(2)) +
            '<h3>Volumes</h3>' + glis('voix', r.volumes.voix, 0, 1.5, 0.05, 'Voix') + glis('ambiance', r.volumes.ambiance, 0, 1, 0.05, 'Ambiances') + glis('musique', r.volumes.musique, 0, 1, 0.05, 'Musique') + glis('bruitages', r.volumes.bruitages, 0, 1, 0.05, 'Bruitages') +
            '<h3>Arrêt automatique</h3><div class="wf-lect-choix" data-r="minuterie">' + [['0', 'Non'], ['15', '15 min'], ['30', '30 min'], ['60', '1 h'], ['chapitre', 'Fin du chapitre']].map(function (x) { return '<button type="button" role="radio" aria-checked="' + (String(self.minuterieChoix || '0') === x[0]) + '" data-valeur="' + x[0] + '">' + x[1] + '</button>'; }).join('') + '</div>' +
            (pers.length ? '<h3>Personnages et voix</h3><p class="wf-lect-aide">Retenu pour toute la saga. Touche ▶ pour écouter, ⟳ pour changer de voix.</p><ul class="wf-conteur-perso">' + pers.map(function (id) {
                var p = self.analyse.personnages[id];
                return '<li data-id="' + id + '"><span class="wf-conteur-pastille" style="background:' + COULEURS_PUCE[parseInt(hacher(id), 36) % COULEURS_PUCE.length] + '"></span><span class="wf-conteur-perso-nom">' + esc(p.nom) + '<small>' + p.lignes + ' répliques' + (p.source === 'wikidata' ? ' · Wikidata' : '') + '</small></span>' +
                    '<button type="button" data-p="genre" title="Homme / femme">' + (p.genre === 'f' ? '♀' : p.genre === 'h' ? '♂' : '?') + '</button>' +
                    '<button type="button" data-p="ecouter" title="Écouter"><span class="material-icons play_arrow"></span></button>' +
                    '<button type="button" data-p="changer" title="Autre voix"><span class="material-icons autorenew"></span></button></li>';
            }).join('') + '</ul>' : '') +
            '<h3>Prononciation</h3><p class="wf-lect-aide">Un nom mal prononcé ? Écris-le comme il se dit (ex. « Daenerys » → « Dénérisse »).</p>' +
            '<div class="wf-conteur-pron"><input type="text" placeholder="Mot du livre" data-pr="mot"><input type="text" placeholder="Se dit" data-pr="dit"><button type="button" class="wf-btn wf-btn-sec" data-pr="ok">Ajouter</button></div>' +
            '<ul class="wf-conteur-pron-liste">' + Object.keys(this.saga && this.saga.prononce || {}).map(function (m) { return '<li>' + esc(m) + ' → ' + esc(self.saga.prononce[m]) + ' <button type="button" data-pr-suppr="' + esc(m) + '">✕</button></li>'; }).join('') + '</ul>' +
            '<h3>Sons</h3><label class="wf-conteur-case"><input type="checkbox" data-b="ambiances"' + (r.ambiances !== false ? ' checked' : '') + '> Ambiances (pluie, taverne, forêt…)</label>' +
            '<label class="wf-conteur-case"><input type="checkbox" data-b="musique"' + (r.musique !== false ? ' checked' : '') + '> Musique d\'ambiance</label>' +
            '<label class="wf-conteur-case"><input type="checkbox" data-b="bruitages"' + (r.bruitages !== false ? ' checked' : '') + '> Bruitages (porte, épée, tonnerre…)</label>' +
            '<label class="wf-conteur-case"><input type="checkbox" data-b="spatial"' + (r.spatial !== false ? ' checked' : '') + '> Personnages placés à gauche / à droite (casque)</label>';
        function sauver() { ecrireLocal('wf-conteur-reglages', r); Prefs.ecrire('wolfflix-conteur-reglages', r); }
        corps.querySelector('[data-r="narrateur"]').addEventListener('change', function (e) {
            r.narrateur = e.target.value; sauver();
            if (self.analyse) { self.voix = distribuer(self.analyse, self.saga, r.narrateur); }
            self.redemarrer();
        });
        corps.querySelectorAll('.wf-lect-choix[data-r]').forEach(function (g) {
            g.addEventListener('click', function (e) {
                var b = e.target.closest('[data-valeur]'); if (!b) return;
                g.querySelectorAll('button').forEach(function (x) { x.setAttribute('aria-checked', String(x === b)); });
                var v = b.getAttribute('data-valeur');
                if (g.getAttribute('data-r') === 'mode') { r.mode = v; sauver(); corps.querySelector('.wf-lect-aide').textContent = MODES[v].aide; self.redemarrer(); }
                else {
                    self.minuterieChoix = v;
                    self.minuterieFin = v === '0' ? null : v === 'chapitre' ? 'chapitre' : Date.now() + (+v) * 60000;
                    toast(v === '0' ? 'Arrêt automatique désactivé' : 'Arrêt automatique réglé');
                }
            });
        });
        corps.querySelectorAll('input[type="range"][data-v]').forEach(function (inp) {
            inp.addEventListener('input', function () {
                var n = inp.getAttribute('data-v'), v = +inp.value;
                if (n === 'vitesse') { r.vitesse = v; inp.previousElementSibling.textContent = '× ' + v.toFixed(2); }
                else { r.volumes[n] = v; if (self.son) { self.son.volumes[n] = v; self.son.appliquerVolumes(); } }
            });
            inp.addEventListener('change', function () { sauver(); if (inp.getAttribute('data-v') === 'vitesse') self.redemarrer(); });
        });
        corps.querySelectorAll('input[type="checkbox"][data-b]').forEach(function (c) {
            c.addEventListener('change', function () {
                r[c.getAttribute('data-b')] = c.checked; sauver();
                if (self.son && self.uCourante) self.ambiance(self.uCourante);
            });
        });
        corps.querySelectorAll('.wf-conteur-perso li').forEach(function (li) {
            var id = li.getAttribute('data-id');
            li.addEventListener('click', function (e) {
                var b = e.target.closest('[data-p]'); if (!b) return;
                var a = b.getAttribute('data-p'), p = self.analyse.personnages[id], k = cleNom(p.nom);
                self.saga.personnages[k] = self.saga.personnages[k] || { nom: p.nom, genre: p.genre, age: p.age, voix: self.voix[id] };
                var m = self.saga.personnages[k];
                if (a === 'genre') { p.genre = m.genre = p.genre === 'h' ? 'f' : 'h'; m.voix = null; self.voix = distribuer(self.analyse, self.saga, r.narrateur); m.voix = self.voix[id]; b.textContent = p.genre === 'f' ? '♀' : '♂'; }
                if (a === 'changer') {
                    var pool = CATALOGUE.filter(function (v) { return v[1] === (p.genre || 'h'); });
                    var cur = (self.voix[id] || {}).s, idx = pool.findIndex(function (v) { return v[0] === cur; });
                    var nv = pool[(idx + 1) % pool.length];
                    self.voix[id] = m.voix = { m: 'mls', s: nv[0], h: (self.voix[id] || {}).h || 1, l: (self.voix[id] || {}).l || 1 };
                }
                if (a === 'genre' || a === 'changer') { m.fixe = true; Prefs.ecrire(self.prefsSaga(), self.saga); self.tampon = {}; }
                if (a === 'genre' || a === 'changer' || a === 'ecouter') self.ecouterVoix(id);
            });
        });
        var pr = corps.querySelector('[data-pr="ok"]');
        pr.addEventListener('click', function () {
            var mot = corps.querySelector('[data-pr="mot"]').value.trim(), dit = corps.querySelector('[data-pr="dit"]').value.trim();
            if (!mot || !dit) return;
            self.saga.prononce = self.saga.prononce || {}; self.saga.prononce[mot] = dit;
            Prefs.ecrire(self.prefsSaga(), self.saga);
            self.remplirReglages(corps); self.redemarrer();
        });
        corps.querySelectorAll('[data-pr-suppr]').forEach(function (b) {
            b.addEventListener('click', function () { delete self.saga.prononce[b.getAttribute('data-pr-suppr')]; Prefs.ecrire(self.prefsSaga(), self.saga); self.remplirReglages(corps); self.redemarrer(); });
        });
    };
    Conteur.prototype.ecouterVoix = function (id) {
        var self = this, p = this.analyse.personnages[id], v = this.voix[id];
        if (!v) return;
        if (!this.son) { this.son = new window.WolfFlixConteurSon.Son(); this.moteur = new Moteur(); }
        this.son.demarrer();
        this.moteur.dire('Bonjour, je suis ' + normaliser(p.nom, this.saga.prononce) + '.', { modele: 'mls', sid: v.s, ls: (v.l || 1) * (v.h || 1), ns: 1, nw: 1 })
            .then(function (a) { self.son.jouerVoix(a.pcm, a.sr, { hauteur: v.h }); });
    };
    Conteur.prototype.redemarrer = function () {
        if (!this.file) return;
        var etait = this.etat === 'lecture';
        if (etait) this.pause();
        this.file = this.fileChapitre(this.ci); this.tampon = {};
        if (etait) this.jouer();
    };
    Conteur.prototype.mediaSession = function () {
        if (!('mediaSession' in navigator)) return;
        var self = this, item = this.c.item, api = O.api();
        try {
            navigator.mediaSession.metadata = new MediaMetadata({
                title: item.Name, artist: 'Conteur WolfFlix', album: this.sagaNom || '',
                artwork: [{ src: api.getUrl('Items/' + item.Id + '/Images/Primary', { maxHeight: 512 }), sizes: '512x512', type: 'image/jpeg' }]
            });
            navigator.mediaSession.setActionHandler('play', function () { self.jouer(); });
            navigator.mediaSession.setActionHandler('pause', function () { self.pause(); });
            navigator.mediaSession.setActionHandler('previoustrack', function () { self.aller(-1); });
            navigator.mediaSession.setActionHandler('nexttrack', function () { self.aller(1); });
        } catch (e) { /* rien */ }
    };
    Conteur.prototype.fermer = function () {
        this.pause();
        this.effacerSurlignage();
        if (this.son) this.son.fermer();
        if (this.moteur) this.moteur.fermer();
        this.son = null; this.moteur = null;
        if (this.barre) this.barre.remove();
        var pan = this.c.etat.coque.querySelector('[data-panneau="conteur"]');
        if (pan) pan.remove();
        this.c.etat.coque.classList.remove('wf-conteur-actif');
        if (this.surFermer) this.surFermer();
    };

    /* Point d'entrée appelé par la liseuse */
    var courant = null;
    window.WolfFlixConteur = {
        ouvrir: function (contexte, outils) {
            O = outils;
            if (courant && courant.c.item.Id === contexte.item.Id && courant.barre && courant.barre.isConnected) { courant.basculer(); return courant; }
            if (courant) courant.fermer();
            var c = courant = new Conteur(contexte);
            c.surFermer = function () { if (courant === c) courant = null; };
            c.monter();
            c.preparer().then(function () {
                if (courant !== c) return;
                var pos = lireLocal('wf-conteur-pos-' + contexte.item.Id, null);
                c.jouer();
            }, function (e) {
                c.afficherEtat(null);
                toast('Le conteur ne peut pas lire ce livre : ' + e.message, true);
                c.fermer();
            });
            return c;
        },
        fermer: function () { if (courant) courant.fermer(); },
        // Pour les tests
        _interne: { normaliser: normaliser, phrases: phrases, distribuer: distribuer, blocs: blocs, CATALOGUE: CATALOGUE, courant: function () { return courant; } }
    };
})();
