import { connectDatabase, disconnectDatabase, ensureIndexes } from '../config/database';
import { env } from '../config/env';
import { Association } from '../models/Association';
import { Event } from '../models/Event';
import { Registration } from '../models/Registration';
import { User } from '../models/User';
import { register } from '../services/registration.service';
import { hashPassword } from '../utils/password';

const PASSWORD = process.env.SEED_PASSWORD ?? 'Passw0rd!';

function inDays(days: number, hour: number, minute = 0): Date {
  const date = new Date();
  date.setDate(date.getDate() + days);
  date.setHours(hour, minute, 0, 0);
  return date;
}

async function main(): Promise<void> {
  if (env.isProduction) throw new Error('Le seed est désactivé en production.');
  await connectDatabase();
  await ensureIndexes();
  await Promise.all([Registration.deleteMany({}), Event.deleteMany({}), User.deleteMany({}), Association.deleteMany({})]);

  const [bde, robotique, voile, cine, photo] = await Association.create([
    { name: 'Bureau des étudiants', description: "Le BDE organise les soirées, les week-ends d'intégration et la vie festive de l'école tout au long de l'année.", contactEmail: 'bde@ecole.test', contactPhone: '04 94 00 00 01' },
    { name: 'Club Robotique', description: 'Conception, programmation et compétitions de robots. Ouvert à tous les niveaux, du premier prototype au concours national.', contactEmail: 'robotique@ecole.test' },
    { name: 'Club Voile', description: "Régates, sorties en mer et initiation à la voile sur la rade, avec le soutien d'un moniteur diplômé.", contactEmail: 'voile@ecole.test' },
    { name: 'Ciné-club', description: 'Une séance par mois suivie d’un débat : classiques, cinéma indépendant et courts-métrages d’étudiants.', contactEmail: 'cine@ecole.test' },
    { name: 'Club Photo', description: 'Sorties photo et expositions. Association en pause cette année.', contactEmail: 'photo@ecole.test', isActive: false },
  ]);

  const passwordHash = await hashPassword(PASSWORD);
  const [admin, , , alice, bob, chloe, david] = await User.create([
    { firstName: 'Camille', lastName: 'Admin', email: 'admin@ecole.test', passwordHash, role: 'admin' },
    { firstName: 'Brice', lastName: 'Dupont', email: 'bde.resp@ecole.test', passwordHash, role: 'association_manager', association: bde._id },
    { firstName: 'Rania', lastName: 'Benali', email: 'robotique.resp@ecole.test', passwordHash, role: 'association_manager', association: robotique._id },
    { firstName: 'Alice', lastName: 'Martin', email: 'alice@ecole.test', passwordHash, role: 'student' },
    { firstName: 'Bob', lastName: 'Leroy', email: 'bob@ecole.test', passwordHash, role: 'student' },
    { firstName: 'Chloé', lastName: 'Garcia', email: 'chloe@ecole.test', passwordHash, role: 'student' },
    { firstName: 'David', lastName: 'Nguyen', email: 'david@ecole.test', passwordHash, role: 'student' },
  ]);

  const events = await Event.create([
    { title: 'Soirée de rentrée', description: "La grande soirée d'ouverture de l'année : DJ set, buffet et jeux.\nEntrée sur inscription, pièce d'identité demandée.", date: inDays(6, 21), location: 'Salle polyvalente', capacity: 120, category: 'soiree', association: bde._id, createdBy: admin._id, isPublished: true },
    { title: 'Tournoi de football à 5', description: "Équipes de 5 joueurs, formule poules puis phases finales. Inscrivez-vous individuellement, les équipes sont tirées au sort.", date: inDays(9, 14), location: 'Stade municipal', capacity: 40, category: 'sport', association: bde._id, createdBy: admin._id, isPublished: true },
    { title: 'Atelier : premier robot suiveur de ligne', description: 'Montage et programmation en C d’un robot suiveur de ligne. Matériel fourni, apportez votre ordinateur.', date: inDays(4, 18, 30), location: 'Salle B204', capacity: 12, category: 'atelier', association: robotique._id, createdBy: admin._id, isPublished: true },
    { title: 'Conférence : la robotique marine', description: 'Un ingénieur présente les robots sous-marins autonomes et les débouchés du secteur.', date: inDays(14, 17), location: 'Amphi A', capacity: 150, category: 'conference', association: robotique._id, createdBy: admin._id, isPublished: true },
    { title: 'Coupe de France des robots (inscriptions équipes)', description: 'Réunion de préparation pour la sélection des équipes. Places limitées.', date: inDays(3, 12, 15), location: 'Salle B101', capacity: 3, category: 'sport', association: robotique._id, createdBy: admin._id, isPublished: true },
    { title: 'Initiation à la voile', description: 'Une demi-journée en mer sur dériveur. Savoir nager 25 mètres est obligatoire.', date: inDays(12, 9), location: 'Port de Toulon', capacity: 16, category: 'sport', association: voile._id, createdBy: admin._id, isPublished: true },
    { title: 'Régate inter-écoles', description: "Journée de régate ouverte aux équipages de l'école.", date: inDays(35, 9), location: 'Rade de Toulon', capacity: 24, category: 'sport', association: voile._id, createdBy: admin._id, isPublished: false },
    { title: 'Ciné-club : projection et débat', description: 'Projection d’un classique suivie d’un échange avec les spectateurs.', date: inDays(20, 20), location: 'Amphi B', capacity: 80, category: 'culture', association: cine._id, createdBy: admin._id, isPublished: true },
    { title: 'Collecte solidaire de fournitures', description: 'Collecte de fournitures scolaires pour les écoles partenaires. Venez avec un carton, repartez avec le sourire.', date: inDays(26, 10), location: 'Hall principal', capacity: 30, category: 'solidarite', association: bde._id, createdBy: admin._id, isPublished: true },
    { title: 'Sortie photo sur le Mont Faron', description: 'Balade photo au lever du soleil.', date: inDays(18, 6, 30), location: 'Téléphérique du Faron', capacity: 15, category: 'culture', association: photo._id, createdBy: admin._id, isPublished: true },
  ]);

  const past = await Event.create({
    title: 'Soirée karaoké',
    description: 'Une soirée karaoké pour se détendre avant les examens.',
    date: inDays(-12, 20),
    location: 'Foyer étudiant',
    capacity: 50,
    category: 'soiree',
    association: bde._id,
    createdBy: admin._id,
    isPublished: true,
    registeredCount: 2,
  });
  await Registration.create([
    { user: alice._id, event: past._id },
    { user: bob._id, event: past._id },
  ]);

  const byTitle = (title: string) => events.find((e) => e.title === title)!;
  const plan: [typeof alice, string][] = [
    [alice, 'Soirée de rentrée'],
    [bob, 'Soirée de rentrée'],
    [alice, 'Atelier : premier robot suiveur de ligne'],
    [chloe, 'Atelier : premier robot suiveur de ligne'],
    [alice, 'Coupe de France des robots (inscriptions équipes)'],
    [bob, 'Coupe de France des robots (inscriptions équipes)'],
    [chloe, 'Coupe de France des robots (inscriptions équipes)'],
    [david, 'Initiation à la voile'],
    [bob, 'Ciné-club : projection et débat'],
  ];
  for (const [user, title] of plan) await register(user, byTitle(title).id);

  console.log('Données de démonstration créées.');
  console.log(`Mot de passe de tous les comptes : ${PASSWORD}`);
  console.log('Comptes : admin@ecole.test, bde.resp@ecole.test, robotique.resp@ecole.test, alice@ecole.test, bob@ecole.test, chloe@ecole.test, david@ecole.test');
  await disconnectDatabase();
}

main().catch(async (err) => {
  console.error(err);
  await disconnectDatabase();
  process.exit(1);
});
