# Application de fitness

PulseFit est une application mobile-first de fitness centrée sur un flux simple :

```text
Mes entraînements → ouvrir un entraînement → ajouter sections/exercices → choisir cette séance → commencer l’entraînement
```

## Écrans

- `Séance` : affiche uniquement l’entraînement actif et permet de lancer le mode entraînement.
- `Mes entraînements` : liste, création, détail, modification et suppression des entraînements.

## Fonctionnalités

- Créer, modifier, supprimer un entraînement.
- Ajouter une image de couverture et une vidéo optionnelle à un entraînement.
- Choisir un entraînement comme séance active.
- Créer, modifier, supprimer et réordonner les sections.
- Ajouter, modifier, supprimer et réordonner les exercices dans chaque section.
- Ajouter image, vidéo, séries, répétitions, poids, repos et notes à chaque exercice.
- Adapter les champs d’exercice selon la section : cardio, étirements ou entraînement classique.
- Mode séance avec exercices dans l’ordre, valeurs réellement effectuées modifiables, bouton `Série terminée`, `Exercice suivant` et `Terminer la séance`.
- Afficher la dernière performance utile directement dans le mode séance.
- Sauvegarde en `localStorage`, y compris l’entraînement actif et les médias importés quand le navigateur le permet.
- PWA installable avec `manifest.json`, icône et service worker.
- Aucun entraînement exemple n’est créé automatiquement au premier lancement.

## Lancer

Ouvrir `index.html` dans un navigateur moderne, ou déployer le dossier sur Netlify.

Le fichier `netlify.toml` est déjà inclus pour un déploiement statique.
