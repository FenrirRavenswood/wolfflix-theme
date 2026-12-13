#!/usr/bin/env python3
"""Assemble tous les fichiers CSS du thème en un seul fichier compact : css/wolfflix.min.css.
Une seule demande au réseau au lieu de onze : la page est habillée plus vite (surtout sur téléphone).
À relancer avant chaque nouvelle version : python3 outils/assembler.py"""
import os, re
ICI = os.path.dirname(os.path.abspath(__file__))
CSS = os.path.join(ICI, '..', 'css')
ORDRE = ['00-fondations', '10-identite', '20-navigation', '30-accueil', '40-fiches', '50-lecteur',
         '60-tableau-de-bord', '70-sagas', '80-bandes-annonces', '90-series', '95-finitions', '97-lecteur']
JETONS = re.compile(r'("(?:\\.|[^"\\])*"|\'(?:\\.|[^\'\\])*\')|/\*.*?\*/|(\s+)', re.S)

def compacter(texte):
    def remplacer(m):
        if m.group(1):
            return m.group(1)          # texte entre guillemets : intact
        if m.group(2):
            return ' '                 # espaces, retours à la ligne : un seul espace
        return ''                      # commentaire : retiré
    t = JETONS.sub(remplacer, texte)
    # Espaces inutiles autour des accolades et des points-virgules (jamais autour de « : », qui compte dans les sélecteurs)
    t = re.sub(r'\s*([{};])\s*', r'\1', t)
    return t.replace(';}', '}').strip()

morceaux = []
for nom in ORDRE:
    if nom == '60-tableau-de-bord':
        continue   # chargé seulement sur le tableau de bord (wolfflix-core.js)
    with open(os.path.join(CSS, nom + '.css'), encoding='utf-8') as f:
        morceaux.append(compacter(f.read()))
sortie = os.path.join(CSS, 'wolfflix.min.css')
with open(sortie, 'w', encoding='utf-8') as f:
    f.write('/* WolfFlix — thème Sang et acier — tous les styles en un fichier (outils/assembler.py) */\n' + '\n'.join(morceaux) + '\n')
print(sortie, os.path.getsize(sortie), 'octets')
