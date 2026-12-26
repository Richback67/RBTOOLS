# Historique des versions

Numérotation `MAJEUR.MINEUR.CORRECTIF` : le deuxième chiffre augmente avec les nouveautés, le troisième pour les corrections seules. Le numéro de la version en cours est dans `version.json`.

## 3.0.3 (2026-12-26)

Corrections de sécurité, à la suite d'un audit.

**RBTools**
- **Fenêtre protégée** : l'interface locale ne répond plus qu'à la fenêtre ouverte par RBTools, et ne relit que des projets déjà ouverts ou enregistrés sur cet ordinateur. Un projet récent venu d'ailleurs demande une confirmation la première fois.
- **Projets reçus** : leur contenu est contrôlé à l'ouverture, et ne peut plus agir sur l'interface. Ouvrir un projet ne met jamais un appareil en mode direct ; la confirmation liste aussi les caméras, tallies et ROP qui seront reliés.
- **Mises à jour et ffmpeg** : refusés sans empreinte valide. Les prochaines versions peuvent être signées.
- **Exports CSV** (RBMagic, RBLED, RBWire) : un texte qui ressemble à une formule est neutralisé, les nombres restent des nombres.

**RBMagic**
- **Mots de passe et clés de diffusion** : ils ne sont plus écrits dans les projets, mais chiffrés sur l'ordinateur. À ressaisir une fois sur un autre PC. Enregistrez à nouveau vos anciens projets pour en retirer les mots de passe en clair.
- **Caméras et tally Panasonic** : nouvelle liaison HTTPS. Une caméra protégée par mot de passe demande de choisir HTTPS, ou HTTP Digest si elle n'a pas HTTPS.
- **Web Presenter** : RBTools demande un accord avant d'envoyer une clé, car l'appareil n'a pas de liaison chiffrée. L'envoi du projet ne peut plus être écrasé par les anciens réglages de l'appareil.
- **Tablette** : échanges chiffrés, code à 6 chiffres à usage unique, attente par appareil après 5 codes faux au lieu d'un blocage de tout le monde. Sans l'autorisation d'envoi, une tablette ne peut plus modifier les labels d'un appareil en direct. Rechargez la page sur les tablettes après la mise à jour.
- **Preview ROP (bêta)**, onglet Tally : l'appui sur PREVIEW d'un ROP Panasonic, reçu par le réseau, envoie la caméra sur l'écran de l'ingénieur vision (aux ATEM ou sortie Videohub). Panasonic ne publie pas le format du message et la fonction n'a pas encore été validée sur un vrai ROP : à essayer hors antenne.

## 🇬🇧 English

Security fixes, following an audit.

**RBTools**
- **Protected window**: the local interface only answers the window opened by RBTools, and only reads projects already opened or saved on this computer. A recent project from elsewhere asks for confirmation the first time.
- **Received projects**: their content is checked when opened and can no longer act on the interface. Opening a project never puts a device in live mode; the confirmation also lists the cameras, tallies and ROPs that will be linked.
- **Updates and ffmpeg**: refused without a valid fingerprint. Future versions can be signed.
- **CSV exports** (RBMagic, RBLED, RBWire): text that looks like a formula is neutralised, numbers stay numbers.

**RBMagic**
- **Passwords and stream keys**: no longer written in projects, but encrypted on the computer. Type them again once on another PC. Save your old projects again to remove their unencrypted passwords.
- **Panasonic cameras and tally**: new HTTPS link. A password-protected camera asks you to choose HTTPS, or HTTP Digest if it has no HTTPS.
- **Web Presenter**: RBTools asks for your agreement before sending a key, as the device has no encrypted link. Sending the project can no longer be overwritten by the device's old settings.
- **Tablet**: encrypted exchanges, single-use 6-digit code, and a per-device wait after 5 wrong codes instead of locking everyone out. Without permission to send, a tablet can no longer change the labels of a live device. Reload the page on the tablets after the update.
- **Preview ROP (beta)**, Tally tab: pressing PREVIEW on a Panasonic ROP, received over the network, sends the camera to the vision engineer's monitor (ATEM aux or Videohub output). Panasonic does not publish the message format and the feature has not been validated on a real ROP yet: try it off air.

## 3.0.2 (2026-12-17)

**RBTools**
- **Anciens projets absents de la liste.** La liste des projets récents, les bibliothèques et les réglages étaient gardés uniquement dans le stockage du navigateur, qu'un nettoyage du PC peut effacer. RBTools en garde maintenant une copie sur le disque et la reprend tout seul.
- **Nouveau bouton « Retrouver mes projets »** sur l'accueil : il cherche les projets RBTools dans Documents, Bureau, Téléchargements et le dernier dossier utilisé, puis les remet dans la liste.

**RBLED**
- **Câblage data et élec au clavier**, en mode Manuel. Flèches : tracer de dalle en dalle, revenir en arrière annule. Maj + flèches : déplacer le repère. Espace : prendre ou couper. Retour arrière : enlever la dernière dalle. Entrée : port ou circuit suivant.

**RBPattern**
- **Poseur de dalles** : ses bulles restent dans les pixels du mur, sur plusieurs lignes si le mur est étroit. Il passe devant le bloc d'information et les autres superpositions, et fête la fin du montage sur le mur.

## 🇬🇧 English

**RBTools**
- **Old projects missing from the list.** The recent projects list, libraries and settings were kept only in the browser's storage, which a PC clean-up can erase. RBTools now keeps a copy on disk and restores it by itself.
- **New "Find my projects" button** on the home screen: it looks for RBTools projects in Documents, Desktop, Downloads and the last folder used, then puts them back in the list.

**RBLED**
- **Data and power cabling from the keyboard**, in Manual mode. Arrows: trace from panel to panel, going back undoes. Shift + arrows: move the marker. Space: take or cut. Backspace: remove the last panel. Enter: next port or circuit.

**RBPattern**
- **Panel installer**: his speech bubbles stay within the wall's pixels, on several lines if the wall is narrow. He passes in front of the info block and the other overlays, and celebrates the end of the build on the wall.

## 3.0.1 (2026-12-17)

**RBMagic**
- **Nouvel onglet Tally dans le Mélangeur.** Ajoutez chaque appareil (CCU, ROP, caméra) avec son adresse IP et l'entrée qu'il suit, cochez rouge et / ou vert, et les M/E qui comptent pour lui. En direct, RBTools lui envoie l'antenne et la préparation en tenant compte des transitions, des incrustations, de la SuperSource et d'un M/E repris dans un autre. Protocole TSL UMD 5.0 (Panasonic AK-UCX100, AK-UCU700 / 710, AK-HRP1010, AW-UE récentes…) ou commandes HTTP Panasonic AW. Boutons « Essai rouge » et « Essai vert » sur chaque appareil. Le AK-HRP1015 reste à vérifier : Panasonic ne précise pas le format qu'il attend.

**RBPattern**
- **Sortie externe en plein écran d'office**, sur l'écran externe. Sur Mac et dans un navigateur, un clic dans la sortie suffit.
- **Coupures noires sur la sortie** : l'image passe maintenant par le bureau Windows au lieu d'un plan matériel de la carte graphique, cause probable des coupures. Fermez puis rouvrez RBTools pour en profiter. Un journal de sortie note les écrans débranchés, les changements de taille et les images en retard.
- **Blocs d'information** : position, décalage X / Y au pixel et taille réglables, et autant de blocs de texte supplémentaires que voulu (12 au maximum).
- **Poseur de dalles** : écran suspendu, il descend en rappel avec sa dalle et remonte à la corde. Écran posé, il garde son échelle.

**RBWire**
- **La colonne « Signaux » des ports est retirée.** Un port ajouté, ou dont on change la prise, se juge sur le sens et le connecteur. Les ports venus de la base gardent leur contrôle complet.

## 🇬🇧 English

**RBMagic**
- **New Tally tab in the Switcher page.** Add each device (CCU, ROP, camera) with its IP address and the input it follows, tick red and / or green, and the M/Es that count for it. In live mode, RBTools sends it on-air and preview, taking transitions, keyers, SuperSource and an M/E used in another one into account. TSL UMD 5.0 protocol (Panasonic AK-UCX100, AK-UCU700 / 710, AK-HRP1010, recent AW-UE…) or Panasonic AW HTTP commands. "Test red" and "Test green" buttons on each device. The AK-HRP1015 is still to be checked: Panasonic does not state the format it expects.

**RBPattern**
- **External output full screen by default**, on the external display. On Mac and in a browser, one click in the output is enough.
- **Black drops on the output**: the picture now goes through the Windows desktop instead of a hardware plane of the graphics card, the likely cause of the drops. Close and reopen RBTools to benefit from it. An output log records unplugged displays, size changes and late frames.
- **Info blocks**: adjustable position, X / Y pixel offset and size, and as many extra text blocks as needed (12 at most).
- **Panel installer**: on a flown wall he abseils down with his panel and climbs back up the rope. On a ground-stacked wall he keeps his ladder.

**RBWire**
- **The "Signals" column of the ports is removed.** A port you add, or whose connector you change, is judged on direction and connector. Ports from the database keep their full check.

## 3.0.0 (2026-12-15)

**RBWire, un nouvel outil**
- **RBWire : les synoptiques de câblage.** Placez les appareils, tracez les liaisons port à port : le connecteur, le signal et le sens sont contrôlés en direct, et ce qui ne va pas est listé dans « À revoir ». Zones, textes, numéros de câbles, adresses IP, cartouche, impression de A4 à A0, PDF, SVG et PNG, avec une version pour le client.
- **Plans de baies.** L'onglet Rack montre les baies de face, de côté et de l'arrière : près de 200 modèles de racks (19 pouces et autres largeurs), vos propres baies, bandeaux de patch et de prises réglables, accessoires, contrôle de la place et de la charge.
- **Rapport technique.** Adresses IP classées par réseau avec les doublons signalés, matériel, liaisons, câbles à prévoir et contenu des baies.
- **Import d'un devis.** PDF, Excel, CSV ou texte collé : les équipements reconnus sont posés dans le synoptique avec leurs quantités, sans liaison. Chaque ligne se vérifie avant la pose.
- **Base d'équipements de près de 390 appareils** vidéo, audio, intercom, réseau, lumière et électrique, avec leurs ports. Elle se complète et se corrige, s'importe depuis Excel ou CSV, et un équipement peut être proposé pour la base commune. Les fiches incertaines sont marquées « à vérifier ».
- **Équipement absent de la base.** RBWire ouvre la recherche dans votre navigateur, puis lit la page ou la fiche PDF choisie et propose dimensions, poids et ports, à relire avant l'ajout. Seuls la marque et le modèle sont envoyés au moteur de recherche. Certains sites refusent la lecture automatique : il reste le copier-coller.

**RBTools**
- RBWire a son accueil, ses projets récents et sa reprise du projet en cours, comme les autres outils. Il est en français et en anglais.

## 🇬🇧 English

**RBWire, a new tool**
- **RBWire: wiring diagrams.** Place devices and draw port-to-port links: connector, signal and direction are checked live, and anything wrong is listed under "To review". Areas, texts, cable numbers, IP addresses, title block, printing from A4 to A0, PDF, SVG and PNG, with a client version.
- **Rack plans.** The Rack tab shows racks from the front, side and rear: nearly 200 rack models (19-inch and other widths), your own racks, adjustable patch and power strips, accessories, space and load checks.
- **Technical report.** IP addresses sorted by network with duplicates flagged, equipment, links, cables to prepare and rack contents.
- **Quote import.** PDF, Excel, CSV or pasted text: recognised equipment is placed in the diagram with its quantities, without links. Each line can be checked before placing.
- **Equipment database with nearly 390 devices** for video, audio, intercom, network, lighting and power, with their ports. You can extend and correct it, import from Excel or CSV, and submit equipment for the shared database. Uncertain entries are marked "to check".
- **Equipment missing from the database.** RBWire opens the search in your browser, then reads the page or PDF datasheet you choose and suggests dimensions, weight and ports, to review before adding. Only the brand and model are sent to the search engine. Some sites refuse automatic reading: copy and paste still works.

**RBTools**
- RBWire has its own home page, recent projects and resume of the current project, like the other tools. It is available in French and English.

## 2.6.4 (2026-12-14)

**RBLED**
- **Nouvel export : fiche de câblage data.** Dans l'étape Exports, une page par écran : processeur, capacité et nombre de ports, mode de câblage, longueur de first data, le dessin du câblage data (vue de face ou de dos selon le réglage du Synoptique), puis un tableau port par port avec le port de backup, le nombre de dalles, les pixels, la charge, le chaînage dalle par dalle (C = colonne, L = ligne) et une case « Fait » à cocher pendant le montage. Impression / PDF ou HTML.
- **Le dossier technique complet imprimé (PDF) montre bien le dessin « Câblage data » de chaque écran.** Le dessin était écrasé à quelques millimètres de haut à l'impression et n'apparaissait pas ; il a maintenant sa propre page, suivi du câblage électrique. La nouvelle fiche de câblage data imprime aussi correctement chaque écran sur sa page.

## 🇬🇧 English

**RBLED**
- **New export: data cabling sheet.** In the Exports step, one page per screen: processor, capacity and number of ports, cabling mode, first data length, the data cabling drawing (front or rear view, as set in Block diagram), then a port-by-port table with backup port, panel count, pixels, load, panel-by-panel chaining (C = column, L = row) and a "Done" box to tick during the build. Print / PDF or HTML.
- **The printed complete technical file (PDF) now shows each screen's "Data wiring" drawing.** The drawing was squashed to a few millimetres when printing and did not show; it now has its own page, followed by the power wiring. The new data cabling sheet also prints each screen correctly on its own page.

## 2.6.3 (2026-12-11)

**RBTools**
- **Windows : la fenêtre Ouvrir / Enregistrer passe toujours au premier plan.** Elle s'ouvrait parfois derrière les autres fenêtres : le clic sur « Ouvrir… » (RBLED, RBMagic, RBPattern) semblait ne rien faire, et les clics suivants restaient bloqués.
- **Mac : si le dernier dossier utilisé n'existe plus** (clé USB retirée, dossier renommé), les fenêtres Ouvrir et Enregistrer partent du dossier Documents au lieu de ne pas s'ouvrir.

## 🇬🇧 English

**RBTools**
- **Windows: the Open / Save window always comes to the front.** It sometimes opened behind other windows: clicking "Open…" (RBLED, RBMagic, RBPattern) seemed to do nothing, and later clicks stayed stuck.
- **Mac: if the last folder used no longer exists** (USB drive removed, folder renamed), the Open and Save windows start from the Documents folder instead of not opening.

## 2.6.2 (2026-12-11)

**RBPattern**
- **Export vidéo bien plus rapide** : les images partent vers ffmpeg pendant le rendu des suivantes, sans attendre l'encodage, et une mire fixe n'est envoyée qu'une fois.

## 🇬🇧 English

**RBPattern**
- **Much faster video export**: frames go to ffmpeg while the next ones are rendered, without waiting for the encoder, and a still pattern is sent only once.

## 2.6.1 (2026-12-11)

**RBPattern**
- **ffmpeg fourni avec RBTools** : s'il manque, le bouton **Installer ffmpeg** de la fenêtre d'export vidéo le télécharge depuis la page des versions et l'installe (Windows, Mac Intel et Apple Silicon). Plus besoin de le chercher soi-même. ffmpeg est un logiciel libre sous licence GPL v3, livré tel quel.
- Le lien d'installation manuelle de ffmpeg pour Windows pointe vers la version complète (la version « essentials » ne sait pas faire le HAP).

**RBTools**
- La mise à jour automatique ne prend que les fichiers RBTools de la release.

## 🇬🇧 English

**RBPattern**
- **ffmpeg provided with RBTools**: if it is missing, the **Install ffmpeg** button in the video export window downloads it from the releases page and installs it (Windows, Intel and Apple Silicon Macs). No need to find it yourself. ffmpeg is free software under the GPL v3, shipped unmodified.
- The manual ffmpeg install link for Windows points to the full build (the "essentials" build cannot encode HAP).

**RBTools**
- Automatic updates only pick the RBTools files of the release.

## 2.6.0 (2026-12-11)

**RBMagic**
- **Déports de grille Videohub Smart Control Pro et Master Control Pro** : nouvelle page Déports. Réseau du déport (DHCP ou IP fixe, masque, passerelle, IP du Videohub distant), boutons sur une face avant cliquable (Cut-Bus ou XY jusqu'à 24 destinations, macros, Take, dual et quad link, RS-422), vérification des règles de Hardware Panel Setup et des adresses, mode Essai, test de connexion en ONLINE.
- **Fiche de paramétrage et étiquettes des boutons** : tout ce qu'il faut recopier dans Blackmagic Videohub Hardware Panel Setup, et les étiquettes à glisser sous les capuchons. Les déports apparaissent dans le synoptique.

## 🇬🇧 English

**RBMagic**
- **Videohub Smart Control Pro and Master Control Pro router panels**: new Panels page. Panel network (DHCP or static IP, subnet mask, gateway, remote Videohub IP), buttons on a clickable front panel (Cut-Bus or XY up to 24 destinations, macros, Take, dual and quad link, RS-422), checks against the Hardware Panel Setup rules and addresses, Test mode, connection test in ONLINE.
- **Setup sheet and button labels**: everything to copy into Blackmagic Videohub Hardware Panel Setup, and the labels to slip under the keycaps. Panels appear in the block diagram.

## 2.5.0 (2026-12-11)

**RBPattern**
- **Logo DVD rebondissant** : nouvelle mire animée, comme les balles, avec le logo des lecteurs DVD d'époque. Il change de couleur à chaque rebond et tape pile dans un coin toutes les 2 minutes environ (petite fête à l'écran, désactivable).
- **Punchlines cultes** : les banques par film du poseur de dalles sont regroupées dans une seule banque, enrichie de répliques cultes du cinéma et de la pop culture. Vos banques de films modifiées sont conservées comme banques perso.
- **Temps de lecture** : le poseur de dalles reste sur son échelle le temps qu'on lise sa réplique (selon sa longueur).
- **Export vidéo avec le son** : le calage labial est exporté avec ses bips (PCM 48 kHz en .mov, AAC en .mp4), calés à l'image près.
- Si ffmpeg n'est pas installé, la fenêtre d'export donne le lien de téléchargement et un bouton « Vérifier à nouveau ».

**RBTools**
- Le message de mise à jour en bas à droite est retiré : le bandeau de l'écran d'accueil suffit.
- Relecture de la version anglaise : textes restés en français (RBLED, RBMagic, imports, messages), guillemets et ponctuation à l'anglaise.

## 🇬🇧 English

**RBPattern**
- **Bouncing DVD logo**: new animated pattern, like the balls, with the logo of vintage DVD players. It changes colour at every bounce and hits a corner exactly about every 2 minutes (a little on-screen celebration, can be turned off).
- **Cult punchlines**: the installer's per-film banks are merged into a single bank, extended with cult quotes from film and pop culture. Your edited film banks are kept as custom banks.
- **Reading time**: the panel installer stays on his ladder long enough to read his line (depending on its length).
- **Video export with sound**: lip sync is exported with its beeps (48 kHz PCM in .mov, AAC in .mp4), frame-accurate.
- If ffmpeg is not installed, the export window gives the download link and a "Check again" button.

**RBTools**
- The update message at the bottom right is removed: the banner on the home screen is enough.
- English version reviewed: texts left in French (RBLED, RBMagic, imports, messages), English quotation marks and punctuation.

## 2.4.0 (2026-12-11)

**RBTools**
- **Version anglaise complète** : messages, alertes, textes dessinés sur les mires, dossiers imprimés, affiche de la tablette et page tablette (qui suit la langue du PC).
- **Accueil RBLED et RBPattern**, comme celui de RBMagic : nouveau projet, ouvrir, projets récents de l'outil, reprise du projet en cours (bouton « Accueil » dans la barre du haut).
- « RB Pattern » s'écrit désormais **RBPattern**. Les notes de version s'affichent dans la langue choisie.

**RBMagic**
- **HyperDeck** : nouvelle page pour tous les HyperDeck du projet. En ONLINE : état en direct (timecode, transport, clip, slot, temps restant, format) et pilotage complet (lecture, arrêt, enregistrement, clips, vitesse, boucle, aller au timecode, aperçu de l'entrée, choix de l'entrée et du slot, liste des clips).
- **Informations du projet** reprises de RBLED (titre, client, lieu, date, rédacteur, notes), modifiables depuis l'accueil et reprises dans le synoptique.
- **Impression du synoptique** : une page A4 paysage par appareil, titre, client, lieu et date en bandeau. La légende colorée et la page de garde sont retirées.
- L'accueil parle de **Workflow Blackmagic**. Les exemples de noms sont retirés des champs du projet.

**RBPattern**
- **Export vidéo** en boucle de 5 ou 10 s : HAP, ProRes LT, ProRes, H.264, H.265 (avec ffmpeg, à installer). Le poseur de dalles s'exporte sur la durée complète du mur.
- **Banques de répliques** pour le poseur de dalles : banques de films cultes, création, import et export, lecture d'une banque ou de toute la base, chaque réplique lue une fois avant de repasser.

**RBLED**
- **Bases de données modifiables** : dalles, processeurs, CVT, armoires et bumpers. Vos modifications sont conservées lors des mises à jour.
- **Import d'une doc constructeur** (PDF, texte, page web) pour créer une dalle, un processeur, un CVT, une armoire ou un bumper.
- **Fichiers de configuration** associés à chaque dalle (NovaLCT, calibration, firmware, fiches).
- La catégorie « Calculateur LED » devient **Divers**, qui regroupe aussi les dalles sans fabricant. Le bouton « Importer des dalles » est retiré.

## 🇬🇧 English

**RBTools**
- **Complete English version**: messages, alerts, text drawn on the patterns, printed documents, tablet poster and tablet page (which follows the PC's language).
- **RBLED and RBPattern home pages**, like RBMagic's: new project, open, the tool's recent projects, resume the current project ("Home" button in the title bar).
- "RB Pattern" is now spelt **RBPattern**. Release notes are shown in the chosen language.

**RBMagic**
- **HyperDeck**: new page for all the project's HyperDecks. ONLINE: live status (timecode, transport, clip, slot, time left, format) and full control (play, stop, record, clips, speed, loop, go to timecode, input preview, input and slot selection, clip list).
- **Project information** taken from RBLED (title, client, venue, date, author, notes), editable from the home page and shown in the block diagram.
- **Block diagram printing**: one A4 landscape page per device, with title, client, venue and date in the header. The colour legend and the cover page are removed.
- The home page now says **Blackmagic workflow**. Example names are removed from the project fields.

**RBPattern**
- **Video export** as a 5 or 10 s loop: HAP, ProRes LT, ProRes, H.264, H.265 (with ffmpeg, to be installed). The panel installer exports over the full time it takes to build the wall.
- **Quote banks** for the panel installer: cult film banks, create, import and export, play one bank or the whole database, each quote played once before repeating.

**RBLED**
- **Editable databases**: panels, processors, CVTs, distros and bumpers. Your changes are kept across updates.
- **Import a manufacturer document** (PDF, text, web page) to create a panel, processor, CVT, distro or bumper.
- **Configuration files** attached to each panel (NovaLCT, calibration, firmware, sheets).
- The "LED Calculator" category becomes **Miscellaneous**, which also holds panels with no manufacturer. The "Import panels" button is removed.

## 2.3.0 (2026-12-10)

**RBTools**
- **English version** : choix de la langue avec les drapeaux 🇫🇷 / 🇬🇧 en haut de la fenêtre. Au premier lancement, RBTools prend la langue de l'ordinateur (français si le système est en français, anglais sinon) ; le choix est ensuite mémorisé.
- **Suggestions** : nouveau bouton en bas de l'écran d'accueil pour envoyer une idée ou signaler un bug directement à l'auteur, avec ou sans nom et adresse de réponse.
- Mention « Pensée par Richback, fait par Claude. » en bas de l'écran d'accueil.
- Sécurité : le serveur local de l'application refuse les requêtes venues d'un autre nom d'hôte ou d'une autre page (protection contre le DNS rebinding et l'intégration dans une autre page) ; le serveur tablette limite le nombre de connexions simultanées.

## 2.2.0 (2026-12-10)

**RBTools**
- **Alerte de nouvelle version** : quand une version plus récente est publiée, un petit message apparaît dans n'importe quel outil, avec les nouveautés principales et un bouton « Télécharger et installer ». Vérification au lancement puis toutes les 6 heures ; « Plus tard » le masque jusqu'au prochain lancement.

**RBLED**
- Onglet **Setup** (remplace « Écrans & dalles ») : nombre d'écrans, dalles, processeur, armoire et signal de chaque écran au même endroit.
- **Processeurs et armoires partagés** : on crée les processeurs et les armoires du projet, puis on choisit lesquels alimentent chaque écran. Les ports d'un processeur sont attribués écran après écran (ou à partir d'un « port de départ ») ; avertissements si deux écrans se recouvrent dans la sortie ou n'ont pas la même cadence.
- **Écrans mixtes** : une dalle principale plus des bandes d'autres dalles sur les bords (ex. 500 × 1000 complété par une rangée de 500 × 500). Chaînage data / power, charge des ports, poids, bumpers et carte NovaStar en tiennent compte.
- **Links par longueur** : la feuille de prépa compte les links data et power par longueur, d'après la distance entre les dalles reliées (liste de longueurs standard et marge réglables).
- **Dalles du calculateur LED v40** ajoutées (Starter, Lyra V2, Krystal, Polaris, ODA, Yestech, MG7S, Orion…), avec bumper (poids, charge maxi, points), flight case et poids des links. Flight cases comptés dans le matériel, charge du bumper vérifiée.
- Onglet **Routing data** (ex-Data) : réglages du câblage, dessin et charge de tous les ports du processeur. Onglet **Routing élec** (ex-Électricité) : réglages, phases par armoire, dessin des circuits.
- Onglet **Signal & layer** placé juste après Setup.
- **Flux partagés** : un même signal (ex. UHD 3840 × 2160) peut porter plusieurs murs. On place chaque mur dans le flux (coordonnées, glisser sur la carte avec aimantation, ou « Répartir les murs »). Pour chaque processeur, RBLED donne le point d'ancrage, le crop d'entrée et le layer à entrer, ou un seul layer pour plusieurs murs calés pareil. Sur un contrôleur sans scaler (MCTRL), il donne le point de départ dans l'entrée. Avertissements si des zones se recouvrent, dépassent du flux ou n'ont pas le ratio du mur. Mapping exportable en CSV, repris dans le dossier technique et dans les exports NovaStar.
- Onglet Projet : la synthèse est retirée ; il ne reste que les points d'attention.
- Le dessin du câblage data n'apparaît plus dans la page des écrans (remplacé par la composition de l'écran).
- Les projets enregistrés avec la version précédente s'ouvrent (un processeur et une armoire par écran, comme avant).

**RB Pattern**
- **Sortie NDI** : le pattern est diffusé comme source NDI (nom réglable), au format et à la cadence du pattern. Mires animées image par image, calage labial avec le bip dans le son NDI. Utilise le runtime de NDI Tools installé sur l'ordinateur (non livré avec RBTools) ; indicateur de récepteurs connectés, de cadence et d'images répétées. Les mires animées sont calées sur l'horloge de l'aperçu (même image que l'aperçu et la sortie écran).

**RBMagic**
- Retour à l'accueil RBTools : avec un projet ouvert, la carte RBMagic propose de **reprendre le projet** ou de **démarrer un nouveau projet** (avec ou sans enregistrement).
- Bouton « Exporter XML ATEM » retiré de la barre du haut (toujours disponible dans Mélangeur › Export & envoi).
- **Synoptique** : tous les IN / OUT sont affichés ; un port renommé, avec équipement, note ou liaison compte comme utilisé et apparaît tout de suite. Cases « Masquer les IN non utilisés » et « Masquer les OUT non utilisés ».
- Synoptique : choix des **multiviews** à afficher (multiviews du mélangeur et appareils MultiView).
- Synoptique : nouvel ordre : grille, mélangeur, multiviews du mélangeur, appareils MultiView, Web Presenter.

## 2.1.0 (2026-12-02)

**RBTools**
- Retour à l'accueil explicite : bouton **« Accueil RBTools »** dans la barre du haut de chaque outil, suivi du nom de l'outil ouvert (plus besoin de savoir qu'il faut cliquer sur le logo).

**RBMagic**
- Nouvelle page **Web Presenter** (Web Presenter HD / 4K, Streaming Encoder HD / 4K), plusieurs par projet, ajoutés depuis l'accueil ou la page elle-même.
  - **Source** : on indique ce qui alimente le Web Presenter (sortie de grille ou AUX du mélangeur) et on choisit la source envoyée au stream ; la grille ou l'AUX est commuté (en direct si l'appareil est en direct, sinon enregistré dans le projet).
  - **Paramètres de streaming** : format vidéo, plateforme, serveur, qualité, clé de stream, mot de passe SRT, URL personnalisée. OFFLINE : préparés et enregistrés dans le projet. ONLINE en mode direct (protocole Blackmagic, TCP 9977) : chaque changement part immédiatement, les listes (plateformes, serveurs, qualités, formats) sont relues sur l'appareil, les changements faits ailleurs remontent ; « Relire l'appareil » et « Envoyer tout ».
  - **Diffusion** : démarrer / arrêter le stream, état (arrêté, connexion, en direct, interrompu), durée, débit, cache.
  - **Détection réseau** : « Détecter le matériel sur le réseau » trouve aussi les Web Presenter (TCP 9977) et lit leur modèle, leur nom et leurs paramètres de streaming ; l'assistant « Nouveau projet » a une rubrique Web Presenter (modèle, quantité, IP).
  - Détection réseau : un mélangeur ATEM (qui répond aussi en protocole Videohub sur TCP 9990) n'est plus pris pour une grille, et un HyperDeck (port TCP 9977 ouvert) n'est plus pris pour un Web Presenter. Chaque appareil est classé d'après le modèle qu'il annonce ; les appareils non pris en charge sont listés comme ignorés.
  - **Synoptique** : la sortie de grille ou l'AUX qui alimente un Web Presenter l'indique, et chaque Web Presenter a son bloc (source → plateforme, serveur, qualité). Case « Web Presenter » pour l'afficher ou non.
- Onglet **Caméras** : **caméras PTZ Panasonic pilotées par le mélangeur**. Un RCP ATEM Camera Control Panel (ou ATEM Software Control, ou l'onglet Caméras) règle une PTZ Panasonic comme une caméra Blackmagic. Tout est relayé : iris et iris auto, gain, obturation (pas ou synchro scan), filtre ND, balance des blancs (température libre en VAR, AWB), pedestal R / V / B et master, gain R / B, gamma, contraste (black gamma), saturation et teinte (chroma). Mise au point et zoom au choix, par caméra. Une ligne par entrée ATEM : adresse IP, **identifiant et mot de passe** (Basic ou Digest), boutons **Tester**, **AWB**, **ABB**, journal des commandes. Actif en mode direct ; configuration enregistrée dans le projet.
- Onglet **Caméras** : **type de caméra par entrée** : Blackmagic (réglages reçus par le retour SDI), PTZ Panasonic ou **PTZ Sony** (BRC / SRG, VISCA over IP, UDP 52381). Pour Sony : iris, gain, obturation (passage automatique en exposition manuelle), température → préréglage intérieur / extérieur, gain couleur R / B → balance manuelle, AWB one push, niveau de noir, gamma, black gamma, saturation, teinte, mise au point et zoom ; « Tester » lit le modèle (CAM_VersionInq). Les commandes refusées par un modèle ne sont plus renvoyées.
- Relais RCP → PTZ : le type de chaque réglage caméra annoncé par le mélangeur est lu d'après la table du protocole Blackmagic (et non plus d'après un octet dont la position varie), ce qui pouvait empêcher tout relais. Diagnostic dans l'onglet Caméras : état du mode direct, dernier réglage reçu du mélangeur par entrée, et avertissement quand un réglage arrive pour une PTZ sans être relayé.
- Panasonic : erreurs de la caméra mieux reconnues (aw_ptz et aw_cam) ; « occupée » réessayé deux fois puis expliqué (réglage verrouillé par le mode de la caméra : Full Auto, ATW…) au lieu de boucler ; iris manuel redemandé à chaque manipulation et après un refus ; iris envoyé en ouverture (f-stop) par le RCP pris en charge ; « Tester » indique aussi le mode iris et le mode de balance des blancs de la caméra.

**RB Pattern**
- Poseur de dalles : **choix du poseur** (le technicien, un pingouin, un chat ou un chien Spitz, tous casqués).
- Poseur de dalles : sur la rangée du haut, les bulles de dialogue passent à côté de la tête au lieu de sortir de l'image.
- Les **superpositions** (cadre, croix, cercles, règles, bloc d'information…) sont maintenant toujours **au-dessus** des mires animées (balles, calage labial, poseur de dalles), à l'écran comme dans le PNG.
- Superposition « Zones de sécurité » retirée.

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
