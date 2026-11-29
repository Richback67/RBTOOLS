# Historique des versions

Numérotation `MAJEUR.MINEUR.CORRECTIF` : le deuxième chiffre augmente avec les nouveautés, le troisième pour les corrections seules. Le numéro de la version en cours est dans `version.json`.

## Prochaine version (non publiée)

**RBMagic**
- Onglet **Caméras** : **caméras PTZ Panasonic pilotées par le mélangeur**. Un RCP ATEM Camera Control Panel (ou ATEM Software Control, ou l'onglet Caméras) règle une PTZ Panasonic comme une caméra Blackmagic. Tout est relayé : iris et iris auto, gain, obturation (pas ou synchro scan), filtre ND, balance des blancs (température libre en VAR, AWB), pedestal R / V / B et master, gain R / B, gamma, contraste (black gamma), saturation et teinte (chroma). Mise au point et zoom au choix, par caméra. Une ligne par entrée ATEM : adresse IP, **identifiant et mot de passe** (Basic ou Digest), boutons **Tester**, **AWB**, **ABB**, journal des commandes. Actif en mode direct ; configuration enregistrée dans le projet.

## 2.0.0 (2026-11-27)

**Nouvelle identité** : interface, tablette, logo et icônes passent au **violet** sur fond anthracite (fini le noir et orange). Le rouge et le vert restent réservés au programme et à la préparation.

**RBMagic**
- Au démarrage, choix du mode de travail : **OFFLINE** (préparation avant le chantier, sans matériel : configs XML, labels, multiviews, routage ; pas de réseau, de commutation ni de mode direct) ou **ONLINE** (sur le chantier, matériel branché). On change de mode à tout moment depuis l'accueil.
- Nouveau projet : choix des appareils **et de leur quantité** dès la première page (plusieurs modèles par type), pour les mélangeurs, les grilles et les multiviews.
- ONLINE : **détection automatique** des appareils Blackmagic du réseau (ATEM, Videohub, MultiView) : type, modèle, nombre et configuration lus directement, projet créé avec.
- Page **Labels** unique : entrées et sorties de la grille à gauche, entrées et sorties AUX du mélangeur à droite (sources internes repliées). Seulement le port et ses labels : plus de case « Util. », de type ni d'équipement.
- La grille garde un onglet **Câblage** pour les liaisons avec le mélangeur (synoptique).
- Multiview du mélangeur : **repères de sécurité** par fenêtre, boutons « partout » ; les VU-mètres et repères sont maintenant envoyés au mélangeur (envoi réseau et mode direct) et relus.
- Routing du mélangeur : seulement le crosspoint (les bus M/E restent dans l'onglet Switcher).
- Correction : MultiView en quad (2×2), fenêtres dans l'ordre Blackmagic : 1 en haut à gauche, 2 en bas à gauche, 3 en haut à droite, 4 en bas à droite (page Multiview, synoptique, tablette).

**RB Pattern**
- Poseur de dalles **au pixel** : résolution des dalles réglable, dalles pleines (cadre de 1 px), mur placé par **point d'ancrage** et décalage X / Y, plus de bandeau en bas ; bouton « Image = taille du mur ». Écran **posé** ou **accroché au pont** (pont, palans, bumper, dessinés hors du mur), **coin de départ** (haut / bas, gauche / droite), **répliques perso** (une par ligne, ajoutées aux blagues ou seules).
- **Point d'ancrage** de la mire (9 points) et décalage X / Y.
- **Plusieurs mires sur un même départ** : taille du départ, mires de la bibliothèque placées chacune à son offset (une sortie pour plusieurs écrans LED), alertes de chevauchement et de dépassement. Aperçu, sortie écran et PNG à la taille du départ.

**RBLED** : l'étape « Signal & layer » passe en dernier.

## 1.3.0 · Bêta (2026-11-27)

**RBMagic · Mélangeur**, en mode direct
- Onglet **Médias** : envoi d'images dans la media pool (PNG, JPG… mises à la résolution du mélangeur, transparence conservée, glisser-déposer sur une case), envoi de clips depuis une vidéo ou une suite d'images, choix de ce que lit chaque media player. Progression et temps restant affichés.
- Onglet **Audio** : mixeur Fairlight (Constellation…) ou mixeur classique ; faders, OFF / ON / AFV, balance, master.
- Onglet **Caméras** : contrôle des caméras Blackmagic par le mélangeur ; iris, mise au point, zoom, iris et mise au point auto, gain, balance des blancs et teinte, lift / gamma / gain (R, V, B, luminance), contraste, saturation, réinitialisation.

**Corrections**
- Mode direct : en remplaçant le projet pendant qu'un appareil était en direct, la nouvelle connexion pouvait rester affichée « hors ligne ». Une connexion perdue par le lanceur est aussi rouverte automatiquement.

## 1.2.0 · Bêta (2026-11-26)

**RBMagic · Mélangeur : onglet Switcher (façon ATEM Software Control)**, en mode direct
- Programme et préparation pour chaque M/E, CUT, AUTO, barre T.
- Transitions : style (Mix, Dip, Wipe, DVE, Stinger), transition suivante (fond et keyers), durée, source du Dip, motif du Wipe, aperçu de transition.
- Incrustateurs amont : à l'antenne, sources de remplissage et de découpe.
- DSK : TIE, à l'antenne, AUTO, durée, sources. Fondu au noir avec durée.
- Media players : choix de l'image ou du clip, avec les noms de la media pool.
- SuperSource : boîtes actives, source, position, taille.
- Macros : lancer, arrêter, macro en cours affichée.

**RBMagic · Grille (façon Videohub Control)**
- Mode TAKE : destination, source, puis TAKE.
- Verrous de sorties : verrouiller, déverrouiller, forcer ; les sorties verrouillées par un autre poste sont signalées et protégées.
- Salvos : plusieurs sorties commutées d'un coup.
- Nouvel onglet Panneau : boutons de destinations, sources et salvos, couleurs et boutons affichés personnalisables, plusieurs grilles côte à côte.

## 1.1.0 · Bêta (2026-11-26)

**Mises à jour**
- Numéro de version affiché sur l'écran d'accueil.
- Mise à jour en un clic : RBTools vérifie les nouvelles versions publiées sur GitHub, les télécharge, se remplace et se relance en rouvrant les projets en cours. Plus besoin de recopier le dossier.

**RBMagic**
- Autant de mélangeurs ATEM, de grilles Videohub et de multiviews que nécessaire dans un même projet. Choix de l'appareil affiché en haut à droite des pages, ou d'un clic dans le bandeau.
- Liaisons entre appareils : chaque grille est reliée à un mélangeur, chaque multiview à une grille. Le synoptique montre tous les appareils.
- **Mode direct** pour le mélangeur, la grille et les multiviews : labels, routage AUX, fenêtres et disposition des multiviews, bus M/E partent immédiatement, sans « Envoyer ». Les changements faits ailleurs (panneau, ATEM Software Control, Videohub Control, tablette) remontent en continu. Reconnexion automatique.
- Bus M/E du mélangeur : programme, préparation, CUT et AUTO (onglet Routing).
- MultiView 4 et 4 HD pilotables en réseau (IP), comme le MultiView 16 ; le pilotage USB reste possible par appareil.
- Les projets des versions précédentes s'ouvrent toujours ; les nouveaux projets restent lisibles par la 1.0 (premier mélangeur et première grille).

**RB Pattern**
- Nouvelle mire animée « Poseur de dalles » : un petit technicien monte le mur LED dalle par dalle. Pour détendre l'équipe.

## 1.0.0 · Bêta 1.0

Première version publique : RBMagic (configuration hors ligne ATEM, Videohub et MultiView, synoptique, tablette), RB Pattern (mires de test), RBLED (préparation de murs LED), versions Windows et Mac.
