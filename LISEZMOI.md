# Cadence : séances de renforcement

À lire en premier pour reprendre le projet.

## Objectif
Timer d'intervalles, historique, progression et calories estimées pour des séances de renforcement. Application web installable (Android) et utilisable sur PC. Données **uniquement sur l'appareil**.

## Fichiers
- `core.js` : calculs (MET, calories, déroulé, records, semaines, import, lien Mon quotidien). `tests.js` : `node tests.js`.
- `app.js` : affichage et déroulé des séances. `style.css`, `index.html`, `sora.woff2` et `manrope.woff2` (polices, licence OFL).
- `mouvements.js` : animations dessinées (squat, pompes, soulevé de terre) et consignes. Un exercice de plus = une entrée dans `MOVES`, même identifiant que dans `core.js`.
- `sw.js` (hors connexion), `manifest.webmanifest`, icônes.
- `lancer_pc.bat` : essai sur le PC (Python requis), http://localhost:8766.
- `installer_github.bat` (une fois), `publier.bat` (à chaque mise à jour).

## Publication sur GitHub Pages (une seule fois)
1. Dans l'ancienne version (lien claude.ai), sur le téléphone : Profil > « Copier avec l'historique ». Garder le code (message à soi-même).
2. Sur github.com : « New », nom `cadence`, visibilité **Public**, ne rien cocher d'autre.
3. Double-cliquer `installer_github.bat` et coller `https://github.com/y8wnje-alt/cadence.git`.
4. Sur GitHub : dépôt > Settings > Pages > « Deploy from a branch », branche `main`, dossier `/ (root)`, Save.
5. Sur le téléphone, dans le **même navigateur que Mon quotidien** : ouvrir `https://y8wnje-alt.github.io/cadence/` > menu ⋮ > « Installer l'application ».
6. Cadence > Réglages > coller le code > Importer.

Mises à jour ensuite : `publier.bat`.

## Lien avec Mon quotidien
Les deux applis publiées sous `y8wnje-alt.github.io` partagent le stockage du navigateur. Cadence :
- lit la journée en cours (batterie, sommeil, cervicales, bas du dos, santé) et l'affiche à l'accueil ;
- écrit, si la case est cochée en fin de séance, `sport` (doux ou intense), `sport_type` = renfo et `sport_duree`, dans la clé `suivi_quotidien_v1`. Rien d'autre n'est modifié. Sport déjà noté : case décochée par défaut.
Supprimer une séance dans Cadence n'efface pas le sport noté dans Mon quotidien. Ne pas renommer ces identifiants dans l'une des applis sans adapter l'autre. Le lien ne marche pas sur PC avec les fichiers `lancer_pc.bat` (adresses différentes).

## Règles de calcul
- kcal = MET × (repos Mifflin-St Jeor ÷ 24) × heures ; ± 20-30 %. MET : Compendium 2024. Répétition = 3 s (hypothèse).
- Durée : hors pauses et hors compte à rebours. Exercice minuté passé avant la moitié : temps gardé, série non comptée.
- Record : charge d'abord, puis répétitions à charge égale ; plus longue tenue ; volume d'une séance. La première fois n'est pas un record.
- Effort 1 à 5 = « doux », 6 à 10 ou non renseigné = « intense » (modifiable en fin de séance).

## Mouvements et vidéos
- Fiche « Voir le mouvement » (onglet Exercices et séance), petite animation de l'exercice suivant au départ et pendant le repos (réglage « Animation des mouvements »).
- Chaque exercice de renforcement peut avoir un lien YouTube avec début et fin. La vidéo est lue depuis YouTube (réseau requis), jamais copiée : le dépôt est public.
- Pendant la série, le mouvement passe en continu à vitesse normale (vidéo de l'appareil, sinon animation dessinée). `BOUCLES` dans `mouvements.js` donne le passage à répéter dans les tutos kettlebell ; toute autre vidéo est lue en entier. Toucher l'image ouvre la fiche. Depuis l'onglet Exercices, la fiche s'ouvre en continu, avec un bouton vers le tuto au ralenti.
- Chaque exercice peut aussi avoir une vidéo gardée sur l'appareil (IndexedDB `cadence-videos`, clé = identifiant de l'exercice), lue sans réseau. À ajouter sur chaque appareil, depuis la fiche ou par un fichier d'import (`videos` : { identifiant : MP4 en base64 }). Absente des sauvegardes. **Ne jamais déposer ces vidéos dans ce dossier** : `publier.bat` les mettrait en ligne.
- `cadence_kettlebell.json` (hors dossier) : 9 exercices kettlebell (`kb-…`), leurs vidéos tuto et la séance « Kettlebell full body ».

## Points ouverts
- Animations à faire après validation du style : fentes, tractions, burpees, rowing, développé épaules, curl, gainage.
- Montre Garmin : laissée de côté.
- `sw.js` de Mon quotidien et de Mon cycle vident les caches de toutes les applis de la même adresse à chaque mise à jour. Cadence remet le sien à l'ouverture suivante avec réseau ; les données ne sont pas touchées.
