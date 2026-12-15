# RBWire : synoptiques de câblage et plans de baies

Éditeur de synoptiques (4e outil de RBTools) : on pose des appareils pris dans la base Câblage, on les relie port à port, et l'outil contrôle chaque liaison en direct. Dessin en SVG, aucune installation, fonctionne hors ligne.

**Ouvrir** : dans RBTools, carte **RBWire** : l'accueil crée un projet (titre, client, lieu, date, rédacteur), liste les projets récents et reprend le projet en cours ; Ouvrir, Enregistrer et Imprimer sont dans la barre de RBTools. Pour développer, sans RBTools : double-cliquer sur `index.html`, ou, avec un petit serveur local : `powershell -File src/rbwire/serve.ps1`, puis http://localhost:8767/rbwire/index.html. Le thème clair / sombre suit celui de RBTools.

**Dessiner**
- Bibliothèque (à gauche) : glisser une fiche sur la feuille, ou double-cliquer dessus. Un appareil posé est une copie : modifier la base plus tard ne change pas votre projet (« Mettre à jour depuis la base » dans ses propriétés si vous le voulez).
- « Appareil libre » : un appareil sans fiche, dont vous ajoutez les ports vous-même.
- **Liaison** : glisser d'un port à un autre. Un port accepte une seule liaison, sauf s'il est coché « Multiple ». Double-clic sur un trait pour ajouter un point de passage.
- Outils « Zone » (glisser sur la feuille) et « Texte » (cliquer). « Informations » ouvre le cartouche (titre, client, lieu, date…).
- Glisser le fond pour défiler, Maj + glisser pour sélectionner au rectangle. Raccourcis : Ctrl+Z / Ctrl+Y, Ctrl+C / Ctrl+V, Ctrl+D (dupliquer), Ctrl+A, Suppr, flèches pour déplacer.

**Couleurs et états des liaisons** : la couleur du trait donne la famille du signal (SDI, HDMI, Dante, Ethernet, audio, alimentation…). Le style du trait donne le résultat du contrôle : trait plein = compatible ; « ? » = débit à préciser ; pointillé = avertissement (à vérifier) ; pointillé rouge = incompatible ; pointillé gris = non vérifiable (connecteur ou signal inconnu sur un port).

**À revoir** : le compteur « À revoir : N » (barre du haut) et l'onglet du même nom listent les liaisons qui ne sont pas « ok » ; un clic sélectionne la liaison. Sur un appareil, « Préciser le débit » règle d'un coup toutes ses liaisons « à préciser ».

**Reprendre un projet fait avec un autre logiciel** : « Ouvrir », puis choisir son export `.json` (reconnu à sa structure). Les positions sont mises à l'échelle, puis un rapport s'affiche : appareils reconnus dans la base, ce qui a été déduit (à vérifier), les ports non vérifiables et ce qui n'a pas été repris. Rien n'est deviné en silence.

**Importer un devis** : bouton « Importer un devis… » sous la bibliothèque, sur l'accueil de RBWire, ou fichier déposé sur la feuille. Formats : PDF, Excel (.xlsx, .xls), CSV, ou texte collé. Une fenêtre montre chaque ligne avec sa quantité et l'équipement retrouvé dans la base (« reconnu », « à confirmer » ou « hors base ») : corrigez, décochez, puis « Placer dans le synoptique ». Les appareils sont rangés par domaine sous le dessin existant, sans liaison ; un seul Ctrl+Z les retire. Prestations, câbles et totaux sont écartés (liste repliée en bas) ; une ligne de plus de 20 pièces n'est pas cochée d'office ; un équipement hors base devient un appareil libre, sans ports. Un PDF scanné ou protégé n'est pas lisible : collez son texte. Le fichier est lu sur l'ordinateur, rien n'est envoyé.

**Équipement absent de la base** : bouton « Trouver… » sur une ligne de devis hors base, ou « Équipement absent ? » sous la bibliothèque. « Rechercher sur internet » ouvre la recherche dans le navigateur (seuls la marque et le modèle partent) ; l'adresse de la page ou de la fiche PDF choisie est ensuite lue par RBTools (`../shared/PageWeb.cs`, sites publics seulement), qui propose dimensions, poids et ports (`../cablage/fiche-web.js`). À relire avant « Ajouter à la base » : la fiche va dans la base personnelle, « à vérifier », avec l'adresse de sa source. Si un site refuse la lecture automatique : PDF enregistré ou texte copié.

**Enregistrer et reprendre** : « Enregistrer » / « Ouvrir » (Ctrl+S / Ctrl+O) travaillent sur un fichier `.json` : **c'est lui qui fait foi**. En plus, le navigateur garde une copie de secours : à la réouverture, « Reprendre le projet en cours ? » la propose. Si cette copie est impossible (stockage plein ou désactivé), un bandeau le dit : enregistrez alors le fichier. Quand le navigateur ne peut que télécharger le fichier, le projet reste signalé non enregistré : vérifiez qu'il est bien dans le dossier des téléchargements. Un fichier qui n'est pas un projet RBWire, ou d'une version plus récente, est refusé sans toucher au projet en cours.

**Imprimer / PDF** : bouton « Imprimer » ou Ctrl+P (le Ctrl+P du navigateur et son menu Imprimer impriment aussi le dessin, pas l'écran de l'éditeur). La fenêtre propose le format (A4, A3, A2, A1, A0, ARCH-D), l'orientation, un aperçu et la case « Version client » (sans états de liaison ni « à vérifier » ni « ? »). « Imprimer / PDF » : choisir « Enregistrer au format PDF », marges « Aucune », échelle 100 %. « Exporter SVG » et « Exporter PNG » donnent une image du dessin.

**Traits sur le papier** (lisibles en noir et blanc) : trait-point = avertissement (à vérifier) ; tirets longs = incompatible ; pointillé fin = non vérifiable ; la légende imprimée reprend ces mêmes traits. L'adresse IP d'un port est imprimée sous son nom, à la même taille.

**Onglet « Rack »** : le plan des baies du même projet (même fichier, même Ctrl+Z).
- **Baies** : liste de modèles (19 pouces, 10 pouces, 23 pouces, 21 pouces ETSI et Open Rack ; flight-cases, meubles de régie, coffrets, baies, châssis). Double-clic ou glisser pour l'ajouter. « Créer une baie… » : vos propres cotes, gardées si vous voulez dans la base de racks. Les modèles se modifient aussi dans « Base d'équipements… », onglet Racks. Une cote absente est déduite et signalée.
- **Matériel** : les appareils du câblage pas encore en baie, des accessoires (caches, étagère, tiroir, passe-câbles, bandeaux…) et toute la base d'équipements (l'appareil est alors ajouté aussi au câblage). Glisser à l'endroit voulu, ou double-cliquer : première place libre en partant du haut.
- **Vues** Face, Côté et Arrière, à l'échelle, à afficher ou masquer dans la barre du haut. L'avant est à gauche dans la vue de côté ; l'arrière est en miroir. Le matériel vu de dos est en tirets. Les unités sont numérotées de bas en haut.
- Glisser un matériel pour le déplacer, y compris vers une autre baie ou vers la vue arrière (il passe alors sur les montants arrière). Flèches haut / bas : une unité ; Suppr : retirer de la baie (l'appareil reste dans le câblage) ; Ctrl+D : dupliquer la baie et ses accessoires.
- **À revoir** (à droite) : chevauchement, matériel trop large ou trop profond, avant et arrière qui se touchent, charge dépassée, hauteur en U à vérifier.
- **Imprimer** : toutes les baies sur une page, une page par groupe ou une page par baie ; choix des vues ; échelle entière (1:10 par exemple) ; même cartouche que le synoptique.
- Un projet repris d'un autre logiciel garde ses baies, ses accessoires et le matériel monté.

- **Bandeaux** de patch et de prises : nombre de connectiques, hauteur en U, nombre de rangées, type de connecteur et interrupteur (aucun, à l'avant ou à l'arrière), dans les propriétés du bandeau.

**Ports en bas** : dans les propriétés d'un appareil, colonne « Côté » : Gauche, Droite ou Bas. Dans la base d'équipements, la colonne du même nom fixe la place d'origine (« Auto » : entrées à gauche, sorties à droite).

**Onglet « Rapport »** : points à voir, adresses IP classées par réseau (doublons et erreurs signalés), quantités de matériel, emplacements, liaisons, câbles à prévoir et contenu des baies. Cochez les tableaux voulus ; un clic sur une ligne retrouve l'élément. Impression / PDF et export CSV (Excel).

**Langue** : français ou anglais, celle de RBTools (`../cablage/langue.js` ; `?lang=fr` ou `?lang=en` dans l'adresse pour essayer). Textes : `textes.js` et `textes.en.js`, même forme, contrôlée par les tests.

**Tests** (Chrome requis, aucune fenêtre) :
- `powershell -NoProfile -ExecutionPolicy Bypass -File src/rbwire/tests/lancer-tests.ps1` : moteur (affiche « OK : N tests » ou les échecs).
- `powershell -NoProfile -ExecutionPolicy Bypass -File src/rbwire/tests/lancer-fumee.ps1` : essai de l'éditeur ; `-Mesure` pour les temps de rendu.

**À venir** : étiquettes de câbles, rapport électrique, routage à travers les panneaux de patch, sauts aux croisements, export DXF, insertion automatique d'adaptateurs. Les panneaux de patch (deux faces, avant / arrière) sont déjà gérés.
