# WolfFlix — thème « Sang et acier » pour Jellyfin

Thème personnel pour l'interface web de Jellyfin 12.4 : dark fantasy, palette sang et acier, blason au loup.

## Modules

| Fichier | Contenu | Type |
|---|---|---|
| `css/00-fondations.css` | Palette, polices, curseurs, barre de défilement, sélection | CSS seul |
| `css/10-identite.css` | Blason dans l'en-tête et sur la connexion, loup de chargement, fond | CSS seul |
| `css/20-navigation.css` | Barre du haut, menus en éventail, notifications, Playlists masqué | CSS seul |
| `css/30-accueil.css` | Titres, tuiles, cartes (survol, reflet), progression au loup, cascade | CSS (+ JS) |
| `css/40-fiches.css` | Fiches : bandeau, boutons animés, menus, lettrine, médaillons | CSS (+ JS) |
| `css/50-lecteur.css` | Rail gothique, loup sur progression et volume, pattes et braises | CSS seul |
| `css/60-tableau-de-bord.css` | Tableau de bord (chargé par le module JS) | CSS via JS |
| `css/70-sagas.css` | Rangées Sagas / Cycles, pages, ordre de visionnage, éditeur | CSS (+ JS) |
| `js/wolfflix-core.js` | Icônes, tableau de bord, tuiles et liens Sagas / Cycles / Favoris, signet des favoris, « Vu » qui retire de « Continuer », traînée d'empreintes, inclinaison | JavaScript |
| `css/80-bandes-annonces.css` | Bouton et lecteur de bande-annonce | CSS (+ JS) |
| `css/90-series.css` | Statut, prochain épisode, grille des notes des épisodes | CSS (+ JS) |
| `css/95-finitions.css` | Transitions de page, onglets, abécédaire, compteurs, cases à cocher, dialogues | CSS seul |
| `js/wolfflix-sagas.js` | Sagas (collections de films) et Cycles (collections avec séries) : pages, rangées « à suivre » et « ajoutées récemment », ordre perso enregistré dans les métadonnées (identifiant `WolfFlix`, repli sur une étiquette `wfordre:`) | JavaScript |
| `js/wolfflix-series.js` | Fiche série : statut, « Prochain épisode / Reprendre / Film lié », grille des notes + classement parmi tes séries ; saisons : films liés ; listes : séries sans fichier masquées | JavaScript |
| `css/97-lecteur.css` | Lecteur de livres / webtoons, bouton « Infos en ligne » | CSS (+ JS) |
| `js/wolfflix-lecteur.js` | Lecteur WolfFlix : livres (EPUB, MOBI, AZW3, FB2, PDF), webtoons (défilement continu, chapitres enchaînés), manga/BD (pages, double page, droite → gauche) ; position sauvegardée au mot / au pixel près et synchronisée par le serveur | JavaScript |
| `js/wolfflix-avenir.js` | Page « À venir » / « Ce qui manque » (données de l'extension WolfFlix) | JavaScript |
| `js/wolfflix-pistes.js` | Pistes automatiques : audio VFF > VFQ > VO, sous-titres forcés français ou aucun (reconnus aussi par leur nom) | JavaScript |
| `js/wolfflix-livres-infos.js` | Bouton « Infos en ligne » (admin) : Google Books, OpenLibrary, AniList, MangaDex → résumé, genres, auteurs, couverture | JavaScript |
| `js/wolfflix-fiche.js` | Fiches immersives : teinte de l'œuvre, logo, sections à déplier (fermées au départ, contenu chargé à l'ouverture) : distribution complète (TMDB + Jellyfin, photos manquantes via Wikidata), les acteurs dans le film, équipe, anecdotes sourcées (AlloCiné, Wikipédia avec références, Cinecdote, IMDb, articles filtrés, anglais traduit ; spoilers floutés ; chaque information une seule fois), voix françaises, fiche technique vérifiée (TMDB + Wikidata), autres titres du serveur avec les mêmes acteurs ; fiche acteur (biographie, filmographie : dans WolfFlix / vu / manquant). Demande l'extension 0.23 et une clé TMDB (clé OMDb facultative). Pour la couper : `fiches: false` | JavaScript |
| `js/wolfflix-listes.js` | Mes listes (`#/home?wf=listes`) : Favoris + listes nommées synchronisées ; glisser pour déplacer (Ctrl = copier), appui long sur téléphone ; bouton « Ranger dans une liste » sur les fiches. Pour la couper : `listes: false` | JavaScript |
| `js/wolfflix-passer.js` | Bouton « Passer l'intro / le générique » redessiné, compte à rebours de 8 s, « Regarder » pour annuler (intros trouvées par l'extension 0.12). Pour le couper : `passer: false` | JavaScript |
| `js/wolfflix-dock.js` | Barre de raccourcis WolfFlix (blason au centre ; en haut sur ordinateur avec toutes les pages, en bas sur téléphone avec « Plus »), « Mes médias » masqué, voile de transition entre les pages. Pour la couper : `dock: false` dans le bloc JS | JavaScript |
| `js/wolfflix-bandes-annonces.js` | Bouton « Bande-annonce » : VF via TMDB, sinon VO, lue dans un lecteur WolfFlix | JavaScript |

## Installation

### 1. CSS — Tableau de bord → Général → Code CSS personnalisé

Copier tout ce bloc, coller, **Enregistrer** :

```css
/* WolfFlix — thème Sang et acier — v2.41.1
   À coller dans : Tableau de bord → Général → Code CSS personnalisé
   Tous les styles arrivent en UN fichier (plus rapide). Pour désactiver une partie du thème, remplace la ligne
   ci-dessous par les lignes « une par partie » plus bas, et mets en commentaire celle que tu ne veux pas. */
@import url("https://cdn.jsdelivr.net/gh/FenrirRavenswood/wolfflix-theme@v2.41.1/css/wolfflix.min.css");

/* Une ligne par partie (à utiliser à la place de la ligne du dessus) :
@import url("https://cdn.jsdelivr.net/gh/FenrirRavenswood/wolfflix-theme@v2.41.1/css/00-fondations.css");
@import url("https://cdn.jsdelivr.net/gh/FenrirRavenswood/wolfflix-theme@v2.41.1/css/10-identite.css");
@import url("https://cdn.jsdelivr.net/gh/FenrirRavenswood/wolfflix-theme@v2.41.1/css/20-navigation.css");
@import url("https://cdn.jsdelivr.net/gh/FenrirRavenswood/wolfflix-theme@v2.41.1/css/30-accueil.css");
@import url("https://cdn.jsdelivr.net/gh/FenrirRavenswood/wolfflix-theme@v2.41.1/css/40-fiches.css");
@import url("https://cdn.jsdelivr.net/gh/FenrirRavenswood/wolfflix-theme@v2.41.1/css/50-lecteur.css");
@import url("https://cdn.jsdelivr.net/gh/FenrirRavenswood/wolfflix-theme@v2.41.1/css/70-sagas.css");
@import url("https://cdn.jsdelivr.net/gh/FenrirRavenswood/wolfflix-theme@v2.41.1/css/80-bandes-annonces.css");
@import url("https://cdn.jsdelivr.net/gh/FenrirRavenswood/wolfflix-theme@v2.41.1/css/90-series.css");
@import url("https://cdn.jsdelivr.net/gh/FenrirRavenswood/wolfflix-theme@v2.41.1/css/95-finitions.css");
@import url("https://cdn.jsdelivr.net/gh/FenrirRavenswood/wolfflix-theme@v2.41.1/css/97-lecteur.css");
*/
```

### 2. JavaScript — Tableau de bord → JS Injector

Première fois seulement : Tableau de bord → Extensions → Gérer les dépôts → ajouter
`https://raw.githubusercontent.com/n00bcodr/jellyfin-plugins/main/manifest.json`,
puis installer **JavaScript Injector** depuis le catalogue et redémarrer Jellyfin.

Ensuite : JS Injector → **Add Script** (nom « WolfFlix »), coller ce bloc, cocher **Enabled**, enregistrer.
Les clés TMDB et YouTube ne se mettent **pas** ici (tout le monde pourrait les lire dans la page) : elles vont dans **Tableau de bord → WolfFlix** (extension WolfFlix 0.9+), qui sert de relais.
Chaque module JavaScript peut être coupé en passant sa ligne à `false`.

```js
/* WolfFlix — à coller dans : Tableau de bord → JS Injector → Add Script
   Nom conseillé : WolfFlix. Cocher « Enabled ».
   Pour changer de version : ne modifier que le numéro de version (@v…). */
window.WolfFlixConfig = {
    tmdb: '',                                // laisser vide : la clé TMDB se met dans Tableau de bord → WolfFlix (elle reste sur le serveur)
    youtube: '',                             // laisser vide : clé YouTube facultative dans Tableau de bord → WolfFlix
    sagas: true,                       // false = désactive Sagas & Cycles
    bandesAnnonces: true,              // false = désactive le bouton bande-annonce
    series: true,                      // false = désactive prochain épisode + grille des notes
    lecteur: true,                     // false = garde le lecteur de livres de Jellyfin
    livresInfos: true,                 // false = retire le bouton « Infos en ligne » des livres
    ordreLecture: true,                // false = garde le tri par titre de Jellyfin dans les dossiers de livres
    regrouperChapitres: true,          // false = « Ajouts récents » montre chaque chapitre au lieu du webtoon
    compterWebtoons: true,             // false = garde le nombre de livres de Jellyfin (1 chapitre = 1 livre)
    pistes: true,                      // false = laisse Jellyfin choisir l'audio et les sous-titres (sinon VFF > VFQ > VO, forcés FR ou rien)
    aVenir: true,                      // false = retire la page « À venir » (extension WolfFlix nécessaire)
    suivi: true,                       // false = retire la page « Mon suivi » (extension WolfFlix 0.5+ nécessaire)
    livresAudio: true,                 // false = garde le lecteur audio de Jellyfin (sinon : « Écouter » sur les livres, lecteur en arrière-plan)
    repriseLecture: true,              // false = garde « Continuer la lecture » de Jellyfin (sinon : chapitre / tome suivant proposé)
    sante: true                        // false = retire la page « Santé du serveur » (administrateurs, extension WolfFlix 0.7+)
};
(function () {
    var s = document.createElement('script');
    s.src = 'https://cdn.jsdelivr.net/gh/FenrirRavenswood/wolfflix-theme@v2.41.1/js/wolfflix-core.js';
    s.defer = true;
    document.head.appendChild(s);
})();
```

### Clé YouTube (facultative)

Sans rien configurer, WolfFlix cherche les bandes-annonces **VF** et **saison par saison** sur YouTube via **Invidious** (miroirs publics de YouTube, sans clé). Ces miroirs sont gérés par des bénévoles et tombent parfois en panne ; le script passe alors au suivant. Ta recherche (titre + « bande annonce VF ») est envoyée à ce miroir. Pour couper cette recherche : `rechercheYoutube: false` dans le bloc JS.

Pour une recherche plus fiable, tu peux ajouter une clé API YouTube Data v3 gratuite, à coller dans **Tableau de bord → WolfFlix** :
console.cloud.google.com → nouveau projet → « API et services » → activer **YouTube Data API v3** → « Identifiants » → **Créer une clé API**.
Dans les restrictions de la clé : *Restrictions d'API* = YouTube Data API v3 (la recherche passe par le serveur : pas de restriction *Sites Web*).
Le quota gratuit permet environ 100 recherches par jour ; chaque résultat est gardé 30 jours dans le navigateur.

### 3. Réglage

Aucun réglage Jellyfin n'est nécessaire : les **Cycles** s'affichent en tête de la bibliothèque **Séries**
(les séries restent aussi dans la liste), et « Grouper les films dans des collections » peut rester actif pour voir les **Sagas** dans Films.

### 4. Recharger

Ctrl + F5 sur ordinateur ; sur téléphone, fermer et rouvrir l'onglet.

## Livres et webtoons

- Le bouton **Lire** (fiche, cartes, « Continuer la lecture ») ouvre le lecteur WolfFlix par-dessus Jellyfin. Le bouton « retour » du navigateur ou Échap le ferme.
- Le compte doit avoir le droit **« Autoriser le téléchargement des médias »** (Tableau de bord → Utilisateurs) — c'est aussi le cas pour le lecteur de Jellyfin.
- Formats : EPUB, KEPUB, MOBI, AZW, AZW3, FB2, PDF (livres) ; CBZ, ZIP, CBR, RAR, CB7, 7Z, CBT (images). Les CBZ sont lus **par morceaux** : un gros fichier s'ouvre sans être téléchargé en entier.
- **Ajouts récents** : les chapitres d'un webtoon ou d'un manga (CBZ, CBR… rangés dans un dossier) sont remplacés par une seule carte, celle du webtoon, placée à la date du dernier chapitre ajouté.
- **Ordre de lecture** : dans un dossier de livres, les cartes suivent l'ordre des fichiers (« 01 - … », « 02 - … », dossiers de cycles d'abord) au lieu de l'ordre alphabétique des titres. Idéal avec le rangement Saga / Cycle / Hors-séries du Bibliothécaire.
- Webtoon ou manga : **détecté tout seul** à la première ouverture, en analysant le CBZ — `ComicInfo.xml`, mots « webtoon / manhwa / manhua » dans le chemin, les genres ou les étiquettes, images très hautes, et surtout **continuité** : si le bas d'une image se raccorde au haut de la suivante, c'est une bande verticale découpée, donc un webtoon (même quand les morceaux ont la taille d'une page de manga). Le résultat est retenu pour toute la série (le dossier) ; on peut toujours le changer dans les réglages du lecteur, et ce choix manuel l'emporte.
- Rangement conseillé : `Livres/Nom du webtoon/Chapitre 001.cbz`, un dossier par série. Un CBZ peut contenir plusieurs chapitres (un sous-dossier par chapitre), le lecteur les repère.
- **Meilleures infos** : installer depuis le catalogue d'extensions **OpenLibrary**, **GoogleBooks** et **ComicVine** (clé gratuite sur comicvine.gamespot.com/api), les cocher dans la bibliothèque Livres (téléchargeurs de métadonnées et d'images, langue : français), puis « Actualiser les métadonnées ». Pour les webtoons/mangas, le bouton **Infos en ligne** de WolfFlix complète avec AniList et MangaDex.
- **Musique d'ambiance** (bouton note de musique en haut de la liseuse, ou Réglages → Musique d'ambiance) : de vraies musiques libres (bande originale de Battle for Wesnoth, Scott Buckley) choisies selon la scène de la page — calme, tension, combat, mystère, tristesse, tendresse, joie, épique, angoisse — avec fondu enchaîné. Bouton « Autre morceau » et réglage du volume. Les morceaux (44, MP3) sont sur la branche `musique` du dépôt, crédits dans son `LICENCES.md`.
- Bibliothèques tierces incluses dans `lib/` : foliate-js (MIT), zip.js (BSD-3-Clause), libarchive.js (MIT). Polices Literata, Atkinson Hyperlegible, OpenDyslexic (OFL).

## Désactiver ou revenir en arrière

- **Un module** : mettre sa ligne en commentaire, par exemple
  `/* @import url(".../10-identite.css"); */`
- **Revenir à une version précédente** : remplacer le numéro (`@v2.41.1`) par l'ancien, dans le CSS et dans le script JS Injector.
- **Tout le thème** : vider le champ Code CSS personnalisé, ou y recoller l'ancienne sauvegarde.
- **Le module JavaScript** : décocher « Enabled » sur le script dans JS Injector.
- **Pour un seul utilisateur** : Paramètres → Affichage → « Désactiver le code CSS personnalisé fourni par le serveur ».

## Publier une nouvelle version

1. Changer le numéro dans `js/wolfflix-core.js` (`var VERSION = 'v…'`) et envoyer les fichiers modifiés sur GitHub.
2. La *release* est créée toute seule par `.github/workflows/release.yml` (onglet **Actions**) dès que ce numéro change.
3. Remplacer le numéro dans le CSS de Jellyfin **et** dans le script JS Injector (les deux blocs ci-dessus).

Le numéro de version garantit que tous les appareils chargent exactement les mêmes fichiers, et qu'on peut revenir en arrière en une seconde.

## Licences

- Polices IM Fell English SC et Spectral : SIL Open Font License 1.1 (voir `fonts/`).
- Blason, curseurs et images : créations personnelles pour WolfFlix.
- Couleurs de la grille des notes : reprises de [Jellyfin Episodes Ratings Grid](https://github.com/Damocles-fr/jellyfin-imdb-episodes-heatmap-ratings-grid) de Damocles-fr (licence MIT).
- Bandes-annonces : vidéos trouvées via l'API TMDB. Ce produit utilise l'API TMDB mais n'est ni approuvé ni certifié par TMDB.
