/* WolfFlix — Bouton « Passer l'intro / le générique » du lecteur Jellyfin, en plus beau, avec un compte à
   rebours : sans geste de ta part, l'intro (ou le générique) est passée au bout de 8 secondes.
   « Regarder » annule pour cette fois. Les intros et génériques viennent de l'extension WolfFlix 0.12
   (tâche « Intros et génériques des séries ») ou de toute autre source de segments de Jellyfin. */
(function () {
    'use strict';
    if (window.WolfFlixPasser) return;
    var DELAI = 8000;
    var suivi = null;   // { bouton, minuterie, texte }

    function visible(b) { return b && b.isConnected && !b.classList.contains('hide') && !b.classList.contains('skip-button-hidden'); }
    function arreter() {
        if (!suivi) return;
        clearTimeout(suivi.minuterie);
        var c = suivi.bouton.parentNode;
        if (c) c.classList.remove('wf-passer-compte');
        var a = c && c.querySelector('.wf-passer-annuler');
        if (a) a.remove();
        suivi = null;
    }
    function verifier() {
        var b = document.querySelector('.skip-button');
        if (!visible(b)) { if (suivi) arreter(); return; }
        var texte = b.textContent;
        if (suivi && suivi.bouton === b && suivi.texte === texte) return;
        arreter();
        var c = b.parentNode;
        suivi = { bouton: b, texte: texte };
        if (!b.querySelector('.wf-passer-jauge')) b.insertAdjacentHTML('beforeend', '<i class="wf-passer-jauge" aria-hidden="true"></i>');
        c.classList.remove('wf-passer-compte');
        void c.offsetWidth;   // relance l'animation de la jauge
        c.classList.add('wf-passer-compte');
        if (!c.querySelector('.wf-passer-annuler')) {
            var a = document.createElement('button');
            a.type = 'button';
            a.className = 'wf-passer-annuler';
            a.textContent = 'Regarder';
            a.addEventListener('click', function (e) {
                e.stopPropagation();
                var s = suivi;
                arreter();
                if (s) s.bouton.classList.add('wf-passer-garde');
            });
            c.appendChild(a);
        }
        b.classList.remove('wf-passer-garde');
        suivi.minuterie = setTimeout(function () {
            if (suivi && suivi.bouton === b && visible(b) && !b.classList.contains('wf-passer-garde')) b.click();
            arreter();
        }, DELAI);
    }
    // Léger (une seule recherche d'élément) ; en pause quand l'onglet est caché
    setInterval(function () { if (!document.hidden) verifier(); }, 400);
    window.WolfFlixPasser = { verifier: verifier };
})();
