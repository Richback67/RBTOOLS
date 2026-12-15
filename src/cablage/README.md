# Câblage : base d'équipements

Base des appareils audio, vidéo, réseau, lumière et électrique (ports, connecteurs, signaux, câbles) utilisée par RBWire. Moteur : `base.js` (`window.CB`) ; données fournies : `donnees/*.js` ; éditeur : `editeur.html`.

**Ouvrir l'éditeur** : dans RBTools, RBWire › Accueil › **Base d'équipements…**. Pour développer, sans RBTools : double-cliquer sur `editeur.html`, ou `powershell -File src/rbwire/serve.ps1`, puis http://localhost:8767/cablage/editeur.html.

**Où vont vos modifications** : dans le stockage local de *ce navigateur, sur ce PC* (clé `rbtools.cablage.db.v1`). Elles ne suivent **pas** OneDrive d'un PC à l'autre. Pour les transporter : « Exporter ma base » (fichier JSON) sur un PC, « Importer » sur l'autre (un aperçu demande confirmation). Si le stockage est illisible, une copie brute est gardée sous `rbtools.cablage.db.v1.illisible` ; s'il est indisponible, un bandeau prévient que rien n'est enregistré.

**Ajouter un appareil** :
- « Nouveau » (onglet Appareils) : marque et modèle proposent l'identifiant ; ou « Dupliquer » une fiche proche puis la modifier.
- Ports : « Ajouter un port », ou « Ajouter une série » (ex. préfixe « SDI In », 12 ports, connecteur BNC, signaux, sens).
- Une fiche neuve ou copiée est marquée **« à vérifier »** : ses ports n'ont pas encore été confirmés sur la fiche constructeur. Cochez « Fiche vérifiée » une fois contrôlée.

**Importer un tableau** : « Importer », « Choisir un fichier… » : Excel (.xlsx, .xls) ou CSV. Associez les colonnes, vérifiez l'aperçu, importez. « Télécharger le modèle » donne un tableau d'exemple. Une ligne par appareil ; pour les ports, une ligne par port ou par série.

**Base commune** : « Proposer à la base commune », sur une fiche enregistrée, envoie la fiche par e-mail à l'auteur de RBTools (dans un navigateur : texte à copier). L'e-mail reçu contient un code `RBT1.…`. Pour l'ajouter :
- à sa propre base : « Importer », « Coller une proposition… » ;
- à la base livrée avec RBTools : enregistrer l'e-mail dans un fichier texte, puis `powershell -ExecutionPolicy Bypass -File build/base-commune.ps1 -Fichier <fichier>` (écrit `donnees/communaute.js`, lance les tests et annule tout en cas d'échec ; `-Liste` montre le contenu), puis recompiler.

**Langue** : français ou anglais (`langue.js`, `textes.js`, `textes.en.js`) ; noms fournis traduits par `donnees/anglais.js`.

**Racks** (onglet Racks, servent au plan des baies de RBWire) : largeur normalisée (19, 10, 23 pouces, ETSI, Open Rack ou libre), hauteur en U, cotes extérieures et profondeur utile en mm. « Nouveau » ou « Dupliquer » pour créer le vôtre. Sources des modèles fournis : pages produits (lien dans la fiche) et bibliothèque NetBox devicetype-library (domaine public) ; « à vérifier » = cotes incomplètes. Les appareils ont aussi une hauteur en U, une largeur et une profondeur, reprises dans les baies.

**Badges** : « fourni » (livré avec l'outil), « modifié » (fiche fournie que vous avez changée ; « Rétablir l'original » l'annule), « perso » (créée par vous), « à vérifier » (voir ci-dessus).

**Tests** : `powershell -NoProfile -ExecutionPolicy Bypass -File src/cablage/tests/lancer-tests.ps1` (Chrome sans fenêtre ; affiche « OK : N tests » ou la liste des échecs). On peut aussi ouvrir `tests/tests.html`.

**Compatibilité d'une liaison** (`CB.compatibilite(base, source, destination, signal?)`, testeur de liaison) :
- Les signaux d'un port sont ses capacités ; sans signal précisé, un signal commun suffit. Avec le signal transporté, seul ce signal est jugé (ex. 12G vers une entrée 3G : débit insuffisant).
- Alimentation : la source doit fournir au moins ce que demande la destination ; un câble du catalogue entre les deux embases évite l'avertissement « adaptateur ».
- Câbles : chaque extrémité nomme la fiche montée sur le câble (XLR mâle dans une embase femelle, C13 dans une C14) ; détails en tête de `donnees/references.js`.
