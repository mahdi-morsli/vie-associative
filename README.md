# Vie de campus

Application web de vie associative et d'événements de l'école (projet fil rouge, cours Développement Web).

- Les **étudiants** créent un compte, consultent les associations et le programme, filtrent les événements, s'inscrivent et annulent.
- Les **responsables associatifs** gèrent depuis un back-office les événements de leur association.
- Les **administrateurs** gèrent tout : associations, événements, utilisateurs et rôles.

Stack : TypeScript, Node.js, Express 5, MongoDB, Mongoose 8, EJS. Architecture MVC avec une couche de services.

## Démarrage rapide

Prérequis : Node.js 20 ou plus, et une base MongoDB (locale, Docker ou Atlas).

```bash
npm install
cp .env.example .env
docker compose up -d
npm run seed
npm run dev
```

L'application est servie sur http://localhost:3000 (site public) et http://localhost:3000/admin (back-office).

Sans Docker, installez MongoDB Community ou créez un cluster Atlas, puis renseignez `MONGODB_URI` dans `.env`.

### Scripts

| Commande | Rôle |
| --- | --- |
| `npm run dev` | Serveur en mode développement avec rechargement |
| `npm run build` puis `npm start` | Compilation TypeScript vers `dist/` et lancement en production |
| `npm run seed` | Remplace les données par un jeu de démonstration (refusé en production) |
| `npm run typecheck` | Vérification des types sans compilation |
| `npm test` | Tests unitaires (sans base de données) |
| `npm run test:e2e` | Tests de bout en bout sur une base dédiée `vie_associative_test` |

### Comptes de démonstration

Après `npm run seed`, tous les comptes ont le mot de passe `Passw0rd!` (modifiable avec la variable `SEED_PASSWORD`).

| Compte | Rôle |
| --- | --- |
| `admin@ecole.test` | Administrateur |
| `bde.resp@ecole.test` | Responsable du Bureau des étudiants |
| `robotique.resp@ecole.test` | Responsable du Club Robotique |
| `alice@ecole.test`, `bob@ecole.test`, `chloe@ecole.test`, `david@ecole.test` | Étudiants |

### Variables d'environnement

| Variable | Défaut | Rôle |
| --- | --- | --- |
| `PORT` | `3000` | Port HTTP |
| `MONGODB_URI` | `mongodb://127.0.0.1:27017/vie_associative` | Connexion MongoDB |
| `SESSION_SECRET` | valeur de développement | Secret de signature des sessions. **Obligatoire (32 caractères minimum) en production** |
| `BCRYPT_ROUNDS` | `12` | Coût du hachage des mots de passe |
| `NODE_ENV` | `development` | `production` active les cookies sécurisés et le cache statique |

## Fonctionnalités

**Site public** : inscription et connexion, liste et fiche des associations, programme des événements avec recherche (titre, description, lieu), filtres par catégorie, association et période (à venir, passés, tous), pagination, inscription et annulation en un clic, page « Mes inscriptions ».

**Back-office** (`/admin`) : tableau de bord, gestion des associations (création, modification, activation et désactivation), gestion des événements (création, modification, suppression, publication et dépublication), liste des inscrits par événement avec annulation, gestion des utilisateurs et des rôles (administrateur uniquement).

**API JSON** (`/api`) : CRUD complet sur les utilisateurs, associations, événements et inscriptions. Voir [docs/API.md](docs/API.md).

## Rôles et droits

| Action | Étudiant | Responsable associatif | Administrateur |
| --- | :---: | :---: | :---: |
| Voir les événements publiés des associations actives | oui | oui | oui |
| Voir les brouillons et événements d'une association désactivée | non | de son association | tous |
| S'inscrire, annuler son inscription | oui | oui | oui |
| Créer, modifier, publier, supprimer un événement | non | de son association | tous |
| Consulter et annuler les inscriptions d'un événement | non | de son association | tous |
| Modifier la fiche d'une association | non | la sienne, hors statut | toutes |
| Créer, activer ou désactiver une association | non | non | oui |
| Gérer les utilisateurs et les rôles | non | non | oui |

Les droits sont contrôlés côté serveur dans la couche services (`src/utils/permissions.ts`), pas seulement masqués dans l'interface. Un responsable qui tente d'agir sur une autre association reçoit un `403`.

## Règles métier

- Une personne ne peut pas s'inscrire deux fois au même événement (index unique `user + event` et contrôle applicatif).
- La capacité maximale est respectée, y compris sous inscriptions simultanées : la place est réservée par une mise à jour conditionnelle atomique du compteur `registeredCount`, annulée si l'enregistrement échoue.
- On ne peut pas s'inscrire à un événement passé, non publié, ou dont l'association est désactivée.
- On ne peut pas baisser la capacité sous le nombre d'inscrits.
- Annuler une inscription libère la place. Se réinscrire après une annulation réactive la même inscription.
- Supprimer un événement supprime ses inscriptions. Supprimer un utilisateur libère ses places.
- Une association qui a des événements ou des responsables ne peut pas être supprimée, seulement désactivée.
- Le dernier administrateur ne peut être ni supprimé ni rétrogradé.
- Seul un administrateur modifie un rôle. Les champs sensibles envoyés par un autre profil sont ignorés (liste blanche).

## Architecture

```
src/
  server.ts, app.ts          démarrage, assemblage des middlewares et des routes
  config/                    variables d'environnement, connexion MongoDB
  models/                    schémas Mongoose : User, Association, Event, Registration
  services/                  règles métier, validation, droits (aucune dépendance à Express)
  controllers/
    web/                     pages publiques, authentification, inscriptions
    admin/                   back-office : tableau de bord, associations, événements, utilisateurs
    api/                     contrôleurs JSON
  routes/                    web.routes, admin.routes, api.routes
  middleware/                session, auth, csrf, erreurs, limitation de débit
  utils/                     erreurs, validation, permissions, pagination, helpers de vues
  scripts/seed.ts            données de démonstration
views/                       EJS : public/, admin/, partials/
public/                      CSS, JavaScript client, polices auto-hébergées
tests/unit, tests/e2e        tests
docs/                        cahier des charges, schéma de données, API, feuille de route, journal
```

Flux d'une requête : route, middlewares (session, CSRF, utilisateur courant), contrôleur, service, modèle Mongoose. Le front public (`/`) et le back-office (`/admin`) ont des routes, des contrôleurs, des vues et des feuilles de style distincts.

Le modèle de données et les relations sont décrits dans [docs/SCHEMA_DONNEES.md](docs/SCHEMA_DONNEES.md).

## Sécurité

- Mots de passe hachés avec bcrypt (`bcryptjs`), jamais renvoyés par l'API (`select: false` et transformation JSON).
- Sessions côté serveur stockées dans MongoDB, cookie `httpOnly`, `sameSite=lax`, `secure` en production, identifiant régénéré à la connexion.
- Protection CSRF par jeton de session sur toutes les requêtes modifiantes, formulaires et API (en-tête `X-CSRF-Token`).
- En-têtes `helmet` avec une politique CSP stricte : aucun script ni style en ligne, polices et ressources auto-hébergées.
- Limitation de débit sur la connexion et l'inscription, message d'erreur identique pour un email inconnu ou un mauvais mot de passe.
- Validation des entrées côté serveur (types, longueurs, énumérations) en plus de la validation Mongoose. Les valeurs non textuelles sont rejetées, ce qui bloque l'injection d'opérateurs MongoDB (`{ "$ne": null }`).
- Recherche par expression régulière échappée. Redirection `next` limitée aux chemins locaux.
- Échappement automatique des variables dans EJS.

## Tests

`npm test` exécute 17 tests unitaires : validation, droits par rôle, analyse des formulaires.

`npm run test:e2e` démarre l'application et exerce de vrais appels HTTP contre une base MongoDB dédiée (le nom doit contenir `_test`, les collections sont vidées) : CSRF, authentification, droits de chaque rôle, doublons, capacité, annulation et réinscription, injection d'opérateurs, suppression en cascade, pages web et back-office. Le scénario d'inscriptions simultanées vérifie d'abord que le serveur honore l'atomicité des mises à jour conditionnelles et s'ignore sinon. Lancez-le sur un vrai MongoDB pour qu'il s'exécute.

## Organisation du travail

La feuille de route est dans [docs/ROADMAP.md](docs/ROADMAP.md) et le journal de suivi dans [docs/JOURNAL.md](docs/JOURNAL.md). Ces deux documents sont un point de départ à faire vivre par l'équipe : transformez les entrées de la feuille de route en *issues* GitHub ou GitLab, assignez-les, et tenez le journal à chaque séance.

Convention suggérée : une branche par fonctionnalité (`feature/...`), une *pull request* relue par un autre membre, des messages de commit à l'impératif, et un `main` toujours exécutable.

## Limites connues et pistes

- Pas d'envoi d'emails (confirmation d'inscription, réinitialisation de mot de passe).
- Pas de liste d'attente quand un événement est complet.
- Les logos sont des adresses d'images externes, sans téléversement de fichier.
- Pas de création d'utilisateur depuis le back-office (l'API le permet).
- Le tableau de bord et la liste des événements du back-office se limitent aux 300 événements les plus récents.

## Licences

Les polices Bricolage Grotesque et Atkinson Hyperlegible (SIL OFL 1.1) sont incluses dans `public/fonts/`.
