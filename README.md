<p align="center"><img src="src/assets/logo-wordmark.svg" alt="RBTools" width="600"></p>

# RBTools

🇫🇷 Français · 🇬🇧 [English version](README.en.md)

Suite d'utilitaires pour la régie vidéo, pour **Windows** et **macOS**.

| Outil | État | Rôle |
|---|---|---|
| **RBMagic** | Disponible | Workflow Blackmagic : configuration des mélangeurs **ATEM**, des grilles **Videohub**, des **MultiView**, des **Web Presenter**, des **HyperDeck** et des déports **Smart Control Pro / Master Control Pro**, synoptique, labels et commutation depuis une tablette |
| **RBPattern** | Disponible | Mires de test aux normes vidéo pour mélangeurs, moniteurs, vidéoprojecteurs, murs LED et médias serveurs, avec export en boucle vidéo |
| **RBLED** | Disponible | Préparation de chantiers de murs LED : câblage data et électrique, layer, processeurs NovaStar et CVT, armoires, poids et accroche, matériel, dossier technique, bases de données modifiables |
| **RBWire** | Nouveau | Synoptiques de câblage : appareils pris dans une base d'équipements, liaisons port à port contrôlées en direct, zones, cartouche, impression A4 à A0 et PDF ; plans de baies : base de racks 19 pouces et autres, vues de face, de côté et arrière ; import d'un devis (PDF, Excel, CSV) ; rapport technique (adresses IP, matériel, câbles) |

Au lancement, RBTools affiche un écran d'accueil pour choisir l'outil. Le logo **RBTOOLS**, en haut à gauche, y ramène à tout moment. Chaque outil a son propre accueil : nouveau projet, ouvrir, projets récents de l'outil et reprise du projet en cours (bouton **Accueil** dans la barre du haut de RBLED, RBPattern et RBWire).

**Langue** : français ou anglais, avec les drapeaux en haut de la fenêtre. Par défaut, RBTools prend la langue de l'ordinateur (français si le système est en français, anglais sinon) ; le choix fait avec les drapeaux est mémorisé. Tout est traduit : interface, messages, textes dessinés sur les mires, dossiers imprimés, affiche de la tablette, et la page tablette elle-même (qui suit la langue du PC, transmise par le QR code). RBWire et sa base ont leurs propres fichiers de textes (`textes.js`, `textes.en.js`). Les autres traductions anglaises sont dans la table `rbI18nEn` en tête de `src/app/app.html` et de `src/app/tablet.html` (une ligne `texte français¦texte anglais` par texte affiché).

**Suggestions** : en bas de l'écran d'accueil, le bouton **Suggestions** envoie une idée ou un signalement de bug directement par e-mail à l'auteur (nom et adresse facultatifs). L'envoi passe par le service FormSubmit, sans mot de passe embarqué dans l'application ; dans la version navigateur, ou si l'envoi échoue, la messagerie de l'ordinateur s'ouvre avec le message prêt.

**Départ à zéro** : chaque lancement de RBTools repart d'un état neutre (aucun projet rouvert automatiquement). Seul un rechargement de la fenêtre (Ctrl+R / Cmd+R) retrouve le travail en cours. Pensez à enregistrer vos projets. Exception : RBWire garde une copie du projet en cours, proposée sur son accueil (**Reprendre**).

**Projets récents** : l'écran d'accueil liste les projets enregistrés ou ouverts (RBMagic, RBPattern, RBLED, RBWire), avec filtre par outil et recherche. Un clic rouvre le fichier à son emplacement d'origine ; ✕ le retire de la liste sans supprimer le fichier. Liste vide ou incomplète (nouvel ordinateur, nettoyage) : **Retrouver mes projets** les cherche dans les dossiers habituels. La liste, les bibliothèques et les réglages sont recopiés sur le disque par l'application et repris si le stockage du navigateur est effacé.

**Version et mises à jour** : le numéro de version s'affiche sur l'écran d'accueil. RBTools vérifie sur GitHub au lancement, puis toutes les 6 heures. Quand une nouvelle version est publiée, un bandeau s'affiche en haut de l'écran d'accueil avec les nouveautés principales (celles de toutes les versions manquées) et le détail complet. **Télécharger et installer** la télécharge, remplace l'application, la relance et rouvre les projets en cours. Les nouveautés principales sont les puces du CHANGELOG qui commencent par un passage **en gras**. Plus besoin de recopier le dossier. L'historique des versions est dans [CHANGELOG.md](CHANGELOG.md).

---

## RBMagic : fonctionnalités

**Mode de travail** (choisi au démarrage, modifiable depuis l'accueil)
- **OFFLINE** : préparation avant le chantier, sans matériel. Choix des appareils et de leur nombre, labels, multiviews, routage, export des configurations XML. Les fonctions qui demandent le matériel (réseau, mode direct, Switcher, Médias, Audio, Caméras, routage et panneau de la grille) sont masquées.
- **ONLINE** : sur le chantier, matériel branché. **Détecter le matériel sur le réseau** trouve les ATEM (UDP 9910), Videohub et MultiView (TCP 9990), Web Presenter (TCP 9977) des réseaux de l'ordinateur, lit leur modèle, leur nombre et leur configuration, et prépare le projet avec.

**Projet**
- Dès la première page : appareils du projet par type, modèle et **quantité**.
- Un projet contient **autant de mélangeurs, de grilles et de multiviews que nécessaire**, dans n'importe quelle combinaison. On peut en ajouter, en changer ou en retirer à tout moment (page d'accueil, « Projet en cours »).
- Le menu déroulant en haut à droite des pages Mélangeur, Grille et Multiview choisit l'appareil affiché ; un clic sur un appareil du bandeau du haut l'ouvre aussi.
- Chaque grille est reliée à un mélangeur (entrées alimentées, retours AUX) et chaque multiview à une grille : choix « Mélangeur relié » et « Grille reliée » quand le projet en a plusieurs.
- Configuration de base de chaque modèle (noms d'usine), ou **lecture de la configuration actuelle du matériel** directement depuis l'accueil.
- Adresse IP de chaque appareil avec bouton **Tester**, qui détecte le modèle.
- Projets enregistrés en `.json`, qui s'ouvrent sur Windows comme sur Mac. Les projets des versions précédentes s'ouvrent toujours.

**Mode direct** (bouton **Passer en direct**, en haut à droite de chaque page d'appareil)
- RBTools garde une connexion ouverte avec l'appareil : labels, routages, fenêtres et disposition des multiviews, bus M/E partent **immédiatement**, sans bouton « Envoyer ».
- Tout ce qui change sur l'appareil par un autre moyen (panneau, ATEM Software Control, Videohub Control, tablette, autre RBTools) **remonte en continu** dans le projet.
- Au démarrage du direct, au choix : reprendre l'état de l'appareil dans le projet (conseillé à l'antenne), ou envoyer le projet à l'appareil.
- Coupure réseau ou redémarrage de l'appareil : reconnexion automatique, l'état réel est relu. Seules les différences sont envoyées ; un réglage refusé par l'appareil (sortie verrouillée…) n'est pas renvoyé en boucle.
- Le bandeau du haut indique l'état de chaque appareil (point vert : en direct, orange : connexion, rouge : hors ligne).

**Mélangeur ATEM** (toute la gamme : Mini, SDI, Television Studio, Production / Broadcast Studio, Constellation HD / 4K / 8K)
1. Labels : page **Labels** commune (grille à gauche, mélangeur à droite : entrées, sorties AUX, sources internes)
2. Configuration des multiviews (disposition, sources, VU-mètres, repères de sécurité)
3. Routing : crosspoint des sorties AUX et des fenêtres multiview
4. **Switcher**, façon ATEM Software Control (en mode direct) : programme / préparation de chaque M/E, CUT, AUTO, **barre T**, style et durée des transitions (Mix, Dip, Wipe, DVE, Stinger), transition suivante, aperçu de transition, incrustateurs amont (à l'antenne, fill / key), DSK (TIE, ON AIR, AUTO), fondu au noir, media players (image ou clip de la media pool), SuperSource (boîtes, source, position, taille), macros
5. **Médias** (en direct) : envoi d'images et de clips dans la media pool, choix de ce que lit chaque media player
6. **Audio** (en direct) : mixeur Fairlight ou classique, faders, OFF / ON / AFV, balance, master (sans vu-mètres pour l'instant)
7. **Caméras** (en direct) : contrôle des caméras Blackmagic (iris, mise au point, zoom, gain, balance des blancs, lift / gamma / gain, contraste, saturation)
   - **Type de caméra par entrée** : Blackmagic (réglages reçus par le retour SDI), **PTZ Panasonic** ou **PTZ Sony**. Un RCP ATEM Camera Control Panel (ou ATEM Software Control) règle alors la tourelle comme une caméra Blackmagic. Le mélangeur annonce chaque réglage, RBTools le traduit : commandes HTTP Panasonic (`aw_ptz` / `aw_cam`, AW-UE, AW-HE) ou VISCA over IP Sony (UDP 52381, BRC / SRG). ID caméra = numéro d'entrée ATEM.
   - Toujours relayés : iris (passe en manuel) et iris auto, gain (−3 à +42 dB), obturation (coupée, pas standard 1/60 → 1/10000, ou synchro scan au 1/10 Hz près), filtre ND, balance des blancs (température libre 2000 → 15000 K en mode VAR ; AWB du RCP → AWB A), lift R / V / B → pedestal R / V / B, noir → pedestal master, gain couleur R / B → gain R / B (relatifs au vert, Panasonic n'ayant pas de gain vert), gamma → gamma master (0,30 → 0,75), contraste → black gamma, saturation → niveau de chroma, teinte → phase chroma.
   - Au choix, par caméra : **mise au point** et **zoom** (position et zoom continu).
   - Boutons **Tester** (lit le modèle), **AWB** et **ABB** (balance des blancs / des noirs automatique) sur chaque caméra.
   - **Identifiant et mot de passe** facultatifs par caméra, avec le choix de la **liaison** : *HTTPS* (conseillé ; au premier essai, RBTools montre le certificat de la caméra et demande s'il faut l'accepter), *HTTP sans identifiant*, ou *HTTP Digest* pour une caméra sans HTTPS. RBTools n'envoie jamais un identifiant en HTTP Basic. Même réglage pour le tally Panasonic AW.
   - Le mot de passe n'est pas dans le fichier projet : voir [Mots de passe et clés](#mots-de-passe-et-clés).
   - Commandes d'après la spécification Panasonic AW-UE150 / AW-HE145. Sur un modèle plus ancien qui refuse le gain R / B récent, RBTools repasse seul aux commandes ORI / OBI / OTP. Une commande inconnue du modèle n'est plus renvoyée (signalée dans le journal).
   - Réglages regroupés (seule la dernière valeur part) et espacés de 130 ms par caméra. Fonctionne tant que RBTools est ouvert et le mélangeur en direct.
8. **Tally** (en direct) : le rouge (antenne) et le vert (préparation) du mélangeur partent par le réseau vers les caméras, CCU et ROP. Pour chaque appareil : adresse IP, entrée suivie, couleurs prises et M/E qui comptent. Protocole TSL UMD 5.0 en UDP (Panasonic AK-UCX100, AK-UCU700 / 710, AK-HRP1010, AW-UE récentes, ou tout récepteur TSL 5.0) ou commandes HTTP Panasonic AW. Incrustations, transitions, SuperSource et M/E repris dans un autre sont pris en compte. Boutons d'essai par appareil.
9. Export & envoi : XML pour ATEM Software Control, liste CSV, envoi réseau (UDP 9910)

**Grille Videohub** (toute la gamme : Videohub 12G, Smart, CleanSwitch, Micro, Compact, Universal, Enterprise…)
1. Labels des entrées et sorties (page **Labels**) ; onglet **Câblage** pour les liaisons avec le mélangeur
2. Routage façon Videohub Control : **mode TAKE**, **verrous de sorties** (verrouiller, déverrouiller, forcer), **salvos**, **états de routing** (presets)
3. Crosspoint façon Dante Controller
4. **Panneau** : boutons destinations / sources / salvos personnalisables (couleurs, boutons masqués), plusieurs grilles côte à côte
- Lecture et envoi par le réseau (TCP 9990), ou mode direct (verrous : en direct uniquement)

**Multiviews Blackmagic** (MultiView 4, MultiView 4 HD, MultiView 16)
1. Labels & câblage : label de chaque entrée et sortie de la grille qui l'alimente
2. Fenêtres & routage : disposition (2×2, 3×3, 4×4 sur le MultiView 16) et source de chaque fenêtre
- **Pilotage réseau (IP)** pour tous les modèles, MultiView 4 et 4 HD compris (protocole Ethernet Videohub, TCP 9990) : lecture, envoi et mode direct
- **Pilotage USB** possible par appareil : RBMagic pilote alors chaque fenêtre à travers la sortie de la grille qui l'alimente

**Web Presenter / Streaming Encoder** (HD et 4K)
- Source : sortie de grille ou AUX du mélangeur qui l'alimente, et choix de la source envoyée au stream (commute la grille ou l'AUX)
- Paramètres de streaming : format vidéo, plateforme, serveur, qualité, clé, mot de passe SRT, URL personnalisée ; préparés OFFLINE dans le projet, envoyés en mode direct (protocole Blackmagic, TCP 9977)
- Diffusion : démarrer / arrêter le stream, état, durée, débit, cache

**HyperDeck** (Studio HD Mini / Plus / Pro, Studio 4K Pro, Studio Mini / Plus / Pro / 12G, Extreme 4K / 8K HDR, Shuttle HD)
- OFFLINE : appareils du projet (nom, modèle, adresse IP, source enregistrée, sortie), repris dans le synoptique.
- ONLINE (protocole Ethernet HyperDeck, TCP 9993) : **état en direct** de chaque appareil (grand **timecode**, transport, clip en cours, slot et média, temps d'enregistrement restant, format vidéo, entrée) et **pilotage complet** : lecture, arrêt, enregistrement (avec nom de clip, confirmation demandée), clip précédent / suivant, avance et retour rapides, image par image, vitesse de lecture, boucle, clip seul, aller au timecode, début / fin de clip, aperçu de l'entrée, choix de l'entrée vidéo et du slot, liste des clips avec accès direct, journal des commandes. Vue d'ensemble de tous les HyperDeck du projet.

**Déports de grille** (Videohub Smart Control Pro, Videohub Master Control Pro)
- Blackmagic ne publie pas le protocole de réglage des déports : RBMagic prépare leurs réglages à partir des ports de la grille, les vérifie et les imprime pour les saisir dans **Blackmagic Videohub Hardware Panel Setup**.
- **Réseau** (réglable uniquement en USB) : DHCP ou IP fixe, masque, passerelle, et **IP du Videohub distant** (par défaut celle de la grille pilotée). Contrôles : IP en double avec un autre appareil du projet, Videohub hors du sous-réseau sans passerelle, adresse réseau ou de diffusion, IP fixe obligatoire en branchement direct sans switch. En ONLINE, bouton **Tester la connexion** (ping).
- **Smart Control Pro** (48 boutons sur 2 rangées de 24) : face avant cliquable, 1 destination = **Cut-Bus**, 2 à 24 = **XY** (destinations dorées), **macros** (0 à 10, 16 routages chacune), bouton **Take**, liaison simple, dual ou quad link (Router SDI A à D), Router Remote RS-422, rétroéclairage. Les règles de Hardware Panel Setup sont vérifiées (chaque destination, macro ou Take prend la place d'une source, ports absents de la grille…). Mode **Essai** : les boutons commutent la grille comme le vrai déport.
- **Master Control Pro** (36 boutons, dont 21 assignables) : étiquette de chaque bouton, avec la liste des ports de la grille qu'elle sélectionne, ou macro de 16 routages.
- **Impressions** : fiche de paramétrage par déport (tous les réglages à recopier), **étiquettes des boutons** à glisser sous les capuchons (taille réglable). Les déports apparaissent dans le synoptique.

**Synoptique**
- Sources → mélangeur → destinations, multiviews, grille, MultiView Blackmagic, Web Presenter et HyperDeck, déports de grille, avec les liaisons entre eux.
- Cartouche du projet : titre, client, lieu, date, rédacteur (les mêmes informations que l'accueil de RBLED, modifiables depuis l'accueil RBMagic).
- **Impression** : une page A4 paysage par appareil, avec titre, client, lieu et date en bandeau. Export SVG ou PNG.

**Interface** : thème sombre (façon console), clair ou automatique.

**Tablette** : modification des labels depuis une tablette ou un téléphone pendant le câblage, et commutation de la grille, des presets et des multiviews (voir ci-dessous).

### RBMagic sur tablette (Android, iPad ou téléphone)

Pendant le câblage, renommez les entrées et sorties ATEM et Videohub depuis une tablette, sans retourner au PC. La tablette modifie **le projet ouvert sur le PC**, qui se met à jour en direct.

1. Sur le PC, dans RBMagic, cliquez sur **Tablette** (en haut), puis **Activer l'accès tablette**. Cochez si besoin **Autoriser l'envoi des labels au matériel**.
2. Sur la tablette, connectée au **même réseau** que le PC : scannez le **QR code** avec l'appareil photo, ou ouvrez l'adresse affichée (http://<IP du PC>:47950/) dans Chrome et saisissez le **code à 6 chiffres**.
3. Touchez un port pour le renommer. Le mode **Port suivant** enchaîne les ports après chaque validation, le bouton **N°** ouvre directement un port par son numéro, le champ de recherche filtre par nom. Le nom court ATEM est proposé automatiquement d'après le nom long (« Caméra 3 » → CAM3) tant qu'il garde son nom d'usine.
4. Menu **⋯** de la tablette : envoi des labels au mélangeur ou à la grille (aux adresses IP du projet du PC, **avec confirmation**), plein écran, déconnexion.

**Commutation** (si le PC l'autorise : Tablette › « Autoriser la commutation ») : en haut de la tablette, basculez de **Labels** à **Commutation**.
- **Routage** : touchez une destination de la grille, puis sa source. Le bouton **TAKE** du bas demande une validation avant chaque commutation.
- **Presets** : rappel d'un état de routing de la grille, avec confirmation.
- **Multiview** : l'écran est dessiné comme le multiview. Touchez une fenêtre pour changer sa source ; sur le MultiView 16, choisissez aussi la disposition (2×2, 3×3, 4×4). Sur un MultiView 4 réglé en USB, la tablette commute la sortie de la grille qui alimente la fenêtre.
- Menu **⋯ › Relire l'état réel** : récupère les commutations faites ailleurs (panneau, autre logiciel).
- Chaque commutation part en direct vers le matériel et met à jour le projet du PC (journal dans la fenêtre Tablette).

Fichiers, export XML, configuration de l'ATEM et autres réglages restent sur le PC. Les modifications faites sur le PC apparaissent aussi sur la tablette.

La tablette travaille sur le mélangeur et la grille **affichés sur le PC** (choix en haut à droite des pages Mélangeur et Grille). Quand un appareil est en **mode direct** sur le PC, les labels modifiés depuis la tablette lui sont appliqués immédiatement.

**Sécurité**
- Rien n'écoute sur le réseau tant que l'accès n'est pas activé sur le PC ; il se coupe avec **Désactiver l'accès** ou à la fermeture de RBTools.
- Une tablette doit être appairée (QR code ou code à 6 chiffres). Le **QR code est permanent** (clé enregistrée sur le PC) : on peut l'imprimer et le coller en régie, et une tablette déjà appairée se reconnecte seule quand l'accès est réactivé ou après un redémarrage de RBTools. Le code à 6 chiffres, lui, sert une seule fois et change à chaque activation.
- Après 5 codes faux, l'appareil qui se trompe doit patienter (de 30 secondes à 15 minutes) ; les autres tablettes et le QR code continuent de fonctionner.
- **Déconnecter les tablettes** déconnecte les appareils et change le code à 6 chiffres. **Nouveau QR code** rend l'ancien QR code inutilisable (même imprimé) : à utiliser si un appareil ne doit plus avoir accès.
- L'envoi au matériel depuis la tablette est désactivé par défaut, limité aux noms (ATEM) et aux labels (Videohub), et toujours confirmé sur la tablette. Sans cette autorisation, la tablette ne peut pas non plus modifier les labels d'un appareil en mode direct.
- La commutation est désactivée par défaut et a sa propre autorisation. Seules des commandes de routage (et la disposition des MultiView) sont acceptées, vers les adresses IP du projet du PC.
- Les échanges avec la tablette sont chiffrés et le QR code n'est jamais transmis. La page elle-même est servie en HTTP simple : utilisez l'accès tablette sur le réseau de la régie, pas sur un Wi-Fi public.
- Après une mise à jour de RBTools, rechargez la page sur les tablettes.
- Windows peut demander d'autoriser RBTools dans le pare-feu au premier usage : cochez **Réseaux privés**. Sur Mac, acceptez les connexions entrantes.

**Astuce** : dans Chrome sur la tablette, menu ⋮ › **Ajouter à l'écran d'accueil** pour l'ouvrir en un geste. L'adresse reste la même d'une session à l'autre (port 47950) tant que l'adresse IP du PC ne change pas : pour un QR code vraiment fixe, donnez au PC une adresse IP fixe (ou une réservation DHCP sur le routeur de la régie).

**Affiche à imprimer** : dans la fenêtre Tablette, section « Affiche à imprimer », saisissez le nom du Wi-Fi et son mot de passe, puis **Imprimer l'affiche**. On obtient une page A4 avec le QR code du Wi-Fi, le QR code RBMagic et le mode d'emploi, à coller en régie. Le Wi-Fi est mémorisé sur ce PC seulement.

**Pourquoi pas d'application à installer ?** Un navigateur ne sait pas parler directement à l'ATEM (UDP 9910) ni au Videohub (TCP 9990). C'est donc RBTools sur le PC qui sert l'interface et relaie vers le matériel : un seul projet, synchronisé, et rien à installer sur la tablette ou le téléphone.
---

## RBPattern : fonctionnalités

**Format**
- Broadcast : SD 576 / 486 (ITU-R BT.601, pixels non carrés), HD 720 (SMPTE ST 296), HD 1080 (SMPTE ST 274), UHD 4K / 8K (SMPTE ST 2036-1).
- Cinéma DCI 2K / 4K (plein cadre, Flat, Scope), formats informatiques et vidéoprojecteurs (XGA → 5K), toiles larges pour médias serveurs, mur LED calculé d'après les cabinets, ou taille libre.
- Cadence (23,98 → 120, dont les cadences 1000/1001), balayage p / i / PsF.
- Plage **légale 16–235** (SDI, mélangeurs, moniteurs broadcast) ou **complète 0–255** (HDMI/DP informatique, LED, médias serveurs).

**Mires** : barres SMPTE RP 219 (avec PLUGE), barres EBU 75 % / 100 %, PLUGE ITU-R BT.814, échelle de gris (paliers ou rampe), rampes R/V/B/gris, couleur unie, grille de géométrie, convergence de vidéoprojecteurs (quadrillage fin, points, réticules ou damier de pixels, en blanc, jaune R+V ou une couleur seule, avec 9 zones de mesure), balles rebondissantes (mire animée : saccades, tearing, images perdues), logo DVD rebondissant (le logo des lecteurs DVD d'époque change de couleur à chaque rebond et tape pile dans un coin toutes les 2 min environ), calage labial (flash image et bip 1 kHz synchronisés, période, niveau en dBFS, canaux G / D / alternés, correction de latence, échelle de décalage en images), damier ANSI, multiburst, carte de mur LED (cabinets numérotés, câblage par port en serpentin, alerte de surcharge de port), identification de sortie.

**Pour rire : le poseur de dalles** (modèle « Pour rire · le poseur de dalles ») : un petit technicien en gilet et casque apporte chaque dalle, monte à l'échelle pour les rangées du haut (écran posé) ou descend en rappel (écran suspendu), la clipse (« CLAC ! »), repart en courant chercher la suivante, glisse de temps en temps et commente son travail. Mur terminé : « MUR OK ! », puis on recommence. Taille du mur réglable (ou celle du mur LED), écran posé ou accroché au pont, coin de départ, rythme de « Pause syndicale » à « Ouverture des portes dans 5 min », répliques perso (une par ligne).

**Banques de répliques** du poseur : blagues de plateau RBTools et **punchlines cultes** du cinéma et de la pop culture (Les Bronzés, Les Tontons flingueurs, OSS 117, Kaamelott, Star Wars, Le Parrain…). Chaque réplique reste affichée le temps de la lire, selon sa longueur. On crée, modifie, importe (`.json` ou texte, une réplique par ligne) et exporte ses banques. On lit une banque ou **toute la base** ; chaque réplique n'est lue qu'une fois tant que toute la banque n'a pas été lue.

**Position & départ** : point d'ancrage de la mire (9 points) et décalage X / Y. **Plusieurs mires sur un même départ** : taille de la sortie, mires de la bibliothèque placées chacune à son offset (une seule sortie pour plusieurs écrans LED).

**Superpositions** (cumulables) : cadre, croix centrale, cercles (corrigés pour les pixels non carrés), règles en pixels, cadres de cabinets LED, zones de recouvrement multi-vidéoprojecteurs (avec calcul de la toile), blocs d'information (autant que voulu, position et décalage au pixel, taille, texte libre), mouvement + compteur d'images + timecode.

**Sortie**
- Plein écran sur l'écran de travail, ou **fenêtre de sortie sur un écran externe** : détection des écrans (Chrome / Edge), placement et plein écran automatiques sur l'écran externe (sur Mac ou dans un navigateur : un clic dans la sortie), `F` ou double-clic pour en sortir ou y revenir. Un **journal de sortie** note les écrans débranchés, changements de taille et images en retard.
- Pixel pour pixel (1:1) ou adapté à l'écran. `←` `→` passent d'un pattern de la bibliothèque à l'autre directement sur la sortie.
- **Sortie NDI** (application Windows / Mac) : le pattern devient une source NDI sur le réseau (nom réglable), au format et à la cadence du pattern. Mires animées image par image ; calage labial avec son bip dans le flux NDI (48 kHz stéréo). Demande le runtime NDI de **NDI Tools** (gratuit, ndi.video/tools), qui n'est pas livré avec RBTools. NDI compresse l'image (YUV 4:2:2 8 bits) : ±1 à 2 niveaux et couleur sous-échantillonnée. Les mires animées en haute résolution dépendent de la puissance de l'ordinateur : quand l'interface ne suit pas, l'image précédente est répétée (compteur « images répétées »). NDI® est une marque déposée de Vizrt NDI AB.

**Export** : PNG sans perte à la résolution exacte, pattern `.json` (à rouvrir et modifier), bibliothèque de patterns exportable / importable.

**Export vidéo** (application Windows / Mac) : boucle de **5 ou 10 s** en **HAP**, **Apple ProRes 422 LT**, **ProRes 422**, **H.264** ou **H.265**, à la taille et à la cadence du pattern, rendue image par image exactement comme la sortie 1:1. Les mires non bouclables (poseur de dalles) sont exportées sur la durée complète du montage du mur. Le calage labial est exporté **avec son son** (PCM 48 kHz en .mov, AAC en .mp4). L'encodage utilise **ffmpeg**, fourni avec RBTools : s'il manque, le bouton **Installer ffmpeg** de la fenêtre d'export le télécharge depuis la page des versions (`ffmpeg-windows.zip`, `ffmpeg-mac-x64.zip`, `ffmpeg-mac-arm64.zip`, logiciel libre sous licence GPL v3, livré tel quel). On peut aussi utiliser son propre ffmpeg ([ffmpeg.org](https://ffmpeg.org/download.html) ; Windows : `winget install Gyan.FFmpeg` ; Mac : `brew install ffmpeg`), ou placez `ffmpeg` à côté de RBTools.

---

## RBLED : fonctionnalités

**Projet** : un ou plusieurs écrans (mur principal, latéraux…), enregistrés en `.json`.

**Écrans & dalles**
- Base de dalles courantes en France et pays voisins (ROE Visual, Absen, Unilumin, INFiLED) : taille, résolution, poids, puissance maxi / moyenne, famille d'accroche.
- Chaque valeur est marquée **fiche** (relevée sur une fiche technique) ou **indicatif** (à vérifier sur la dernière fiche du fabricant).
- Dalles personnalisées, ou copie modifiée d'une dalle de la base. Les dalles sans fabricant sont rangées dans **Divers**.

**Bases de données** (accueil RBLED › Bases de données, ou bouton « Base de données… » du Setup)
- Dalles, processeurs, CVT, armoires électriques et bumpers : on ouvre, modifie, duplique, crée ou supprime chaque élément.
- **Vos modifications sont conservées lors des mises à jour** de RBTools (rangées à part ; « Rétablir l'original » revient à la version fournie).
- **Importer une doc constructeur** (PDF, texte ou page web enregistrée, ou texte collé) : RBLED repère les caractéristiques (taille, pitch, résolution, poids, puissances, ports, capacité…) et crée l'élément, à vérifier avant d'enregistrer.
- **Fichiers de configuration par dalle** (NovaLCT `.rcfgx` / `.scr`, calibration, firmware, fiche PDF…) associés à la dalle et retrouvés à chaque chantier.
- Export / import de toutes vos données en `.json` (pour passer d'un ordinateur à l'autre).

**Signal & layer** (dernière étape) : signal du client (média serveur ou captation), ratio du média, modes adapter / remplir / étirer / pixel pour pixel / échelle libre, alignement. RBLED donne la position et la taille du layer, et le recadrage d'entrée quand l'image dépasse du mur.

**Data & processeurs** : processeurs NovaStar (MCTRL, VX, VX Pro, NovaPro, COEX MX20 / MX30 / MX40 Pro / MX6000 Pro, série H), charge par port (650 000 px en 8 bits à 60 Hz, 325 000 px en 10 / 12 bits), colonnes ou lignes entières, boucle backup ou processeur de secours, sortie RJ45 ou fibre avec convertisseurs CVT (CVT10 / CVT10 Pro, CVT4K, CVT310 / 320). Nombre de processeurs, de ports et de CVT calculé.

**Électricité** : armoires types du spectacle (P17 32 / 63 / 125 A, Powerlock, sorties Harting 16 broches et PC16) ou armoire personnalisée. Dalles par circuit selon le disjoncteur et le taux de charge, affectation des circuits aux Harting et aux phases, courant par phase, nombre d'armoires, kW, kVA, BTU/h.

**Poids & accroche** : bumpers d'accroche ou de sol, charge par point, CMU des palans, jambes de force et lest, hauteur maxi.

**Synoptique** : schéma de principe (source → processeurs → CVT → murs, armoires → écrans), câblage data et électrique de chaque mur, vue de face ou de dos. Export SVG / PNG.

**Exports**
- Feuille de préparation matériel (dalles, spares, bumpers, palans, élingues, manilles, processeurs, CVT, fibres, first / link data, multis et fouets Harting mâle / femelle, first / link power, armoires…) : impression / PDF, CSV, HTML.
- Fiche de câblage data : une page par écran avec le dessin du câblage, puis le chaînage dalle par dalle de chaque port (colonne-ligne), port de backup, charge et case « Fait » à cocher au montage : impression / PDF ou HTML.
- Dossier technique complet : impression / PDF ou HTML.
- Configuration NovaStar : position de chaque dalle par port (ordre, colonne, ligne, X, Y), layer et recadrage, en CSV ou JSON, à reporter dans NovaLCT ou VMP. Les fichiers natifs NovaLCT (`.scr`) et VMP (`.ncp` / `.rcfgx`) sont propriétaires et non documentés : RBLED ne les écrit pas.
- Carte du mur envoyée directement dans RBPattern.

---

## Installation

Téléchargez la dernière version depuis la page **Releases** du dépôt. Ensuite, RBTools se met à jour tout seul (bandeau **Nouvelle version disponible** sur l'écran d'accueil).

Sur Windows, gardez `RBTools.exe` dans un dossier personnel (Bureau, Documents…) : la mise à jour remplace le fichier sur place, ce qui n'est pas possible dans `C:\Program Files` sans droits administrateur.

### Windows 10 / 11
1. Téléchargez `RBTools.exe` et lancez-le : rien à installer.
2. L'interface s'ouvre dans une fenêtre dédiée, qui utilise Microsoft Edge, présent sur Windows.

`RBMagic (navigateur).html` est une version qui s'ouvre dans n'importe quel navigateur, **sans liaison réseau** avec le matériel.

### macOS 12 ou plus récent (Intel, et Apple Silicon via Rosetta)
1. Téléchargez `RBTools-mac.tar.gz`, double-cliquez dessus, puis glissez **RBTools.app** dans Applications.
2. Premier lancement : **clic droit > Ouvrir**, car l'application n'est pas signée par Apple. Si macOS bloque : *Réglages Système > Confidentialité et sécurité > Ouvrir quand même*. N'utilisez pas de commande Terminal pour contourner cette vérification.
3. Sur Apple Silicon, acceptez l'installation de **Rosetta** si macOS la propose.
4. Autorisez l'**accès au réseau local** quand macOS le demande : il est nécessaire pour joindre le mélangeur et la grille.

L'application s'ouvre dans Chrome ou Edge s'ils sont installés (conseillé), sinon dans Safari. Elle n'a pas d'icône dans le Dock : pour la fermer, utilisez **Quitter RBTools** sur l'écran d'accueil. Sinon elle se ferme seule 20 minutes après la fermeture de la fenêtre.

---

## Mots de passe et clés

Les mots de passe des caméras, les clés de diffusion et les mots de passe SRT ne sont pas écrits dans les projets. Le fichier contient seulement une référence ; le secret est gardé dans un coffre chiffré par le système (Windows : DPAPI ; Mac : clé dans le Trousseau), sur l'ordinateur où il a été saisi.

- **Sur un autre ordinateur**, il faut les ressaisir une fois. Le projet garde les références des deux.
- Un secret est lié à l'adresse de son appareil : un projet reçu qui reprendrait la référence avec une autre adresse ne l'obtient pas.
- **Anciens projets** : leurs mots de passe en clair sont repris à l'ouverture et retirés du fichier au prochain enregistrement. Les copies déjà envoyées ou sauvegardées les contiennent toujours : changez ces mots de passe si elles ont circulé.
- **Web Presenter** : son protocole réseau n'est pas chiffré. RBTools demande un accord, par appareil et à chaque lancement, avant de lui envoyer une clé ou un mot de passe. Sinon, saisissez-les en USB avec Blackmagic Web Presenter Setup.
- La version navigateur n'enregistre ni clés ni mots de passe.

---

## Structure du dépôt

```
RBTools/
├─ src/
│  ├─ app/app.html          Interface commune (HTML/JS), embarquée dans les deux versions
│  ├─ rbwire/               Éditeur RBWire (voir son README) ; intégré à app.html à la compilation
│  ├─ cablage/              Base d'équipements de RBWire et son éditeur (voir son README)
│  ├─ app/tablet.html       Interface tablette (labels RBMagic), servie sur le réseau local à la demande
│  ├─ shared/AppInfo.cs     Version et dépôt des mises à jour (généré depuis version.json)
│  ├─ shared/Atem.cs        Client réseau ATEM (UDP 9910) pour les lectures et envois ponctuels
│  ├─ shared/Live.cs        Mode direct : connexions permanentes ATEM (UDP), Videohub / MultiView et Web Presenter (TCP)
│  ├─ shared/Updater.cs     Mise à jour depuis les Releases GitHub (téléchargement, remplacement, relance)
│  ├─ shared/Tablet.cs      Accès tablette : serveur réseau local, appairage, synchronisation
│  ├─ shared/Canal.cs       Chiffrement des échanges avec la tablette (X25519, ChaCha20, HMAC-SHA256)
│  ├─ shared/Securite.cs    Accès à la page, politique de contenu (CSP), fichiers connus, lectures bornées
│  ├─ shared/Coffre.cs      Coffre des mots de passe et des clés de diffusion
│  ├─ shared/tests/         Tests de ces protections : lancer-tests.ps1
│  ├─ shared/Ptz.cs         Pont ATEM → caméras PTZ (Panasonic HTTP, Sony VISCA over IP) : réglages caméra du mélangeur traduits
│  ├─ shared/Tally.cs       Tally du mélangeur ATEM vers caméras, CCU et ROP (TSL UMD 5.0 en UDP, HTTP Panasonic AW)
│  ├─ shared/RopPreview.cs  Preview ROP : appui PREVIEW des ROP Panasonic par le réseau → aux ATEM ou sortie Videohub
│  ├─ shared/Memoire.cs     Copie sur disque des réglages et des projets récents, recherche des projets
│  ├─ shared/HyperDeck.cs   Connexions HyperDeck (TCP 9993) : état en direct et commandes de transport
│  ├─ shared/VideoExport.cs Export vidéo RBPattern : images envoyées à ffmpeg (HAP, ProRes, H.264, H.265)
│  ├─ shared/Ndi.cs         Sortie NDI de RBPattern
│  ├─ windows/Program.cs    Lanceur Windows (.NET Framework 4.x, fourni avec Windows)
│  ├─ mac/                  Lanceur macOS (.NET 8) : ProgramMac.cs, RBToolsMac.csproj
│  └─ assets/               Logo : logo.svg (source), logo-wordmark.svg (bandeau),
│                           app.ico (Windows), AppIcon.icns (Mac), logo-1024.png, social-preview.png
├─ build/
│  ├─ version.ps1           lit version.json, écrit src/shared/AppInfo.cs
│  ├─ app-page.ps1          assemble app.html + rbwire + cablage en une seule page (appelé par les deux suivants)
│  ├─ build-windows.ps1     → dist/windows/
│  ├─ build-mac.ps1         → dist/mac/
│  ├─ release.ps1           compile les deux versions et prépare la release (dist/release-x.y.z/)
│  ├─ cle-signature.ps1     crée la clé qui signe les mises à jour (une seule fois)
│  └─ make-logo.ps1         régénère les images du logo dans src/assets/
├─ version.json             numéro de version, étape (Bêta…), dépôt GitHub des mises à jour
├─ CHANGELOG.md             nouveautés de chaque version
└─ dist/                    Fichiers compilés (non versionnés, à joindre aux Releases)
   ├─ windows/  RBTools.exe, RBMagic (navigateur).html
   └─ mac/      RBTools-mac.tar.gz, LISEZMOI.txt
```

**Principe** : chaque version est un petit lanceur natif. Il sert l'interface `app.html` en local (`http://127.0.0.1`), l'ouvre dans une fenêtre de navigateur en mode application, et fournit ce qu'un navigateur ne sait pas faire : les fenêtres Ouvrir / Enregistrer, la connexion à l'ATEM (UDP) et au Videohub (TCP), le mode direct et les mises à jour. Sur demande, il sert aussi l'interface tablette sur le réseau local (port 47950) et relaie ses modifications vers la page RBMagic du PC.

---

## Publier une nouvelle version

1. Changez le numéro dans `version.json` (`1.1.0` → `1.2.0` pour des nouveautés, `1.1.1` pour des corrections) et décrivez les nouveautés en haut de `CHANGELOG.md`.
2. Compilez et préparez la release :
   ```powershell
   powershell -ExecutionPolicy Bypass -File build\release.ps1
   ```
3. Sur GitHub : **Releases › Draft a new release**, tag `v` + numéro (ex. `v1.2.0`), collez le texte de `dist/release-x.y.z/NOTES.md`, joignez `RBTools.exe` et `RBTools-mac.tar.gz` (noms inchangés), publiez.
4. Au lancement suivant, chaque RBTools installé propose la mise à jour.

Le dépôt interrogé est celui indiqué dans `version.json` (`"repo": "proprietaire/depot"`). Le fichier téléchargé doit avoir l'empreinte SHA-256 et la taille annoncées par GitHub ; sans empreinte, la mise à jour est refusée.

**Signature des mises à jour** (conseillé). Une fois pour toutes, créez la clé de signature :
```powershell
powershell -ExecutionPolicy Bypass -File build\cle-signature.ps1
```
La clé privée reste dans `%USERPROFILE%\.rbtools`, hors du dépôt et de OneDrive : gardez-en une copie hors ligne. La partie publique (`build\cle-maj.txt`) est à versionner. Ensuite, `release.ps1` signe la liste des empreintes, et les RBTools installés refusent toute version qui n'est pas signée. Joignez aussi à la release les deux fichiers de signature qu'il prépare.

---

## Compiler depuis les sources

Les deux versions se compilent **depuis Windows**, à la racine du dépôt.

**Windows** : aucun prérequis (le compilateur C# du .NET Framework est fourni avec Windows).
```powershell
powershell -ExecutionPolicy Bypass -File build\build-windows.ps1
```

**macOS** : nécessite le [.NET 8 SDK](https://dotnet.microsoft.com/download/dotnet/8.0). La première compilation télécharge le moteur .NET pour macOS depuis nuget.org.
```powershell
powershell -ExecutionPolicy Bypass -File build\build-mac.ps1
```
Le script produit `RBTools.app` (Mach-O x86_64) et l'archive `.tar.gz` en conservant les droits d'exécution Unix. Une archive `.zip` faite sous Windows les perdrait.

---

## Avertissements

- **Protocole ATEM** : Blackmagic Design ne publie pas le protocole réseau des mélangeurs ATEM. RBMagic suit la documentation des projets libres (Companion, atem-connection…). **Faites toujours un premier essai hors antenne.**
- **Envois sur le matériel** : l'envoi réseau et le mode direct modifient immédiatement le mélangeur, la grille ou le multiview, y compris à l'antenne. Une confirmation est demandée avant chaque envoi et au démarrage du mode direct.
- **Envoi de médias** : chaque image part en Y'CbCr 10 bits non compressé (8 Mo en HD, 33 Mo en 4K) ; un clip est envoyé image par image, ce qui prend plusieurs minutes. Le son des clips n'est pas envoyé.
- **MultiView 4 / 4 HD en réseau** : piloté avec le protocole Ethernet Videohub, comme le MultiView 16. Si un modèle ne répond pas sur le port 9990, choisissez « Pilotage : USB ».
- **Nombre de ports par modèle** : il est tiré des fiches techniques. Seul l'ATEM 2 M/E Constellation 4K a été vérifié sur un vrai profil XML.
- **Projet indépendant** : RBTools n'est ni affilié ni approuvé par Blackmagic Design. ATEM, Videohub et Blackmagic Design sont des marques de Blackmagic Design Pty. Ltd.

## Licence

Distribué sous licence **MIT** : voir le fichier [LICENSE](LICENSE). Vous pouvez utiliser, modifier et redistribuer RBTools librement, y compris pour un usage commercial, à condition de conserver la mention de copyright et le texte de la licence. Le logiciel est fourni « tel quel », sans garantie.
