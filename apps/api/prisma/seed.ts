import { z } from 'zod';
import { createApplicationSchema } from '../src/modules/applications/application/applications.schemas.js';
import {
  changeStatus,
  createApplication,
  type ApplicationStatus,
  type StatusMove,
} from '../src/modules/applications/domain/application.js';
import { prismaApplicationRepository } from '../src/modules/applications/infrastructure/prisma-application.repository.js';
import { createInterviewSchema } from '../src/modules/interviews/application/interviews.schemas.js';
import { createInterview } from '../src/modules/interviews/domain/interview.js';
import { prismaInterviewRepository } from '../src/modules/interviews/infrastructure/prisma-interview.repository.js';
import {
  createCompanySchema,
  createContactSchema,
} from '../src/modules/companies/application/companies.schemas.js';
import { createCompany } from '../src/modules/companies/domain/company.js';
import { createContact } from '../src/modules/companies/domain/contact.js';
import { prismaCompanyRepository } from '../src/modules/companies/infrastructure/prisma-company.repository.js';
import { prismaContactRepository } from '../src/modules/companies/infrastructure/prisma-contact.repository.js';
import { DUPLICATE_EMAIL } from '../src/modules/identity/application/user.repository.js';
import { ROLES } from '../src/modules/identity/domain/role.js';
import {
  changeRole,
  emailSchema,
  passwordSchema,
  registerUser,
  userNameSchema,
  type User,
} from '../src/modules/identity/domain/user.js';
import { argon2PasswordHasher } from '../src/modules/identity/infrastructure/argon2-password-hasher.js';
import { prismaUserRepository } from '../src/modules/identity/infrastructure/prisma-user.repository.js';
import { createOfferSchema } from '../src/modules/offers/application/offers.schemas.js';
import { createOffer } from '../src/modules/offers/domain/offer.js';
import { prismaOfferRepository } from '../src/modules/offers/infrastructure/prisma-offer.repository.js';
import { disconnectDatabase, prisma } from '../src/shared/infrastructure/db/prisma.js';
import { systemClock } from '../src/shared/infrastructure/system-clock.js';
import { uuidGenerator } from '../src/shared/infrastructure/uuid-generator.js';

/**
 * Sample data for development: `pnpm db:seed`.
 * Creates a READ-ONLY demo account (SPEC R160, R316) that owns fictional
 * companies, and an admin if ADMIN_EMAIL and ADMIN_PASSWORD are set (SPEC R317).
 * Running the seed twice creates no duplicate: what already exists is skipped (SPEC R92).
 *
 * The entities are built by the domain (so the data follows the same rules as
 * through the API) and saved by the adapters directly: no use case runs, so
 * no event is published and no mail is sent (SPEC R176).
 */
const DEMO_USER = { email: 'demo@example.com', name: 'Demo', password: 'demo-password' };

// Raw data, checked below by the same schema as the API (SPEC R61-R65).
const companies = [
  {
    name: 'Garonne Digital',
    sector: 'Agence web',
    city: 'Bordeaux',
    website: 'https://garonne-digital.example',
    size: 'PME',
    notes: 'Stack Node.js / React. Recrute des alternants chaque année.',
  },
  {
    name: 'Chartrons Studio',
    sector: 'Jeu vidéo',
    city: 'Bordeaux',
    website: 'https://chartrons-studio.example',
    size: 'TPE',
  },
  {
    name: 'Atelier Darwin',
    sector: 'Design produit',
    city: 'Bordeaux',
    size: 'TPE',
    notes: 'Petite équipe, plutôt profils fullstack.',
  },
  {
    name: 'Aquitaine Systèmes',
    sector: 'ESN',
    city: 'Mérignac',
    website: 'https://aquitaine-systemes.example',
    size: 'ETI',
    notes: 'Missions chez des clients aéronautiques.',
  },
  {
    name: 'Mériadeck Assurances',
    sector: 'Assurance',
    city: 'Bordeaux',
    website: 'https://meriadeck-assurances.example',
    size: 'GE',
  },
  {
    name: 'Pessac Robotics',
    sector: 'Robotique',
    city: 'Pessac',
    website: 'https://pessac-robotics.example',
    size: 'PME',
  },
  {
    name: 'Talence Data Lab',
    sector: 'Data / IA',
    city: 'Talence',
    size: 'PME',
    notes: 'Proche du campus, beaucoup de Python.',
  },
  {
    name: 'Bassin Logistique',
    sector: 'Logistique',
    city: 'Bègles',
    size: 'ETI',
  },
];

/**
 * SPEC R317: read by the seed only, never by the API. Both optional: without
 * them, no admin is created. An empty value counts as absent.
 */
const adminEnv = z
  .object({
    ADMIN_EMAIL: emailSchema.optional(),
    ADMIN_PASSWORD: passwordSchema.optional(),
  })
  .parse({
    ADMIN_EMAIL: process.env.ADMIN_EMAIL || undefined,
    ADMIN_PASSWORD: process.env.ADMIN_PASSWORD || undefined,
  });

/**
 * Finds the account, or creates it with this password. Then gives it the
 * `role`, without touching its password (SPEC R317).
 */
async function ensureAccount(
  rawEmail: string,
  name: string,
  password: string,
  role: 'demo' | 'admin',
): Promise<User> {
  const email = emailSchema.parse(rawEmail);
  let user = await prismaUserRepository.findByEmail(email);
  if (!user) {
    user = registerUser({
      id: uuidGenerator.newId(),
      email,
      name: userNameSchema.parse(name),
      passwordHash: await argon2PasswordHasher.hash(passwordSchema.parse(password)),
      now: systemClock.now(),
    });
    // Only possible if another process creates the same account during the seed.
    if ((await prismaUserRepository.insert(user)) === DUPLICATE_EMAIL) {
      throw new Error(`${rawEmail} created twice, run the seed again`);
    }
  }
  if (user.permissions !== ROLES[role]) {
    user = changeRole(user, role, systemClock.now());
    await prismaUserRepository.update(user);
  }
  return user;
}

// SPEC R316: the demo account is read only, so a demonstration cannot break its data.
const user = await ensureAccount(DEMO_USER.email, DEMO_USER.name, DEMO_USER.password, 'demo');

let adminLine = 'no admin (set ADMIN_EMAIL and ADMIN_PASSWORD to create one)';
if (adminEnv.ADMIN_EMAIL && adminEnv.ADMIN_PASSWORD) {
  await ensureAccount(adminEnv.ADMIN_EMAIL, 'Admin', adminEnv.ADMIN_PASSWORD, 'admin');
  adminLine = `admin: ${adminEnv.ADMIN_EMAIL}`;
}

let created = 0;
for (const raw of companies) {
  const fields = createCompanySchema.parse(raw);
  if (await prismaCompanyRepository.findByName(user.id, fields.name)) continue;
  await prismaCompanyRepository.insert(
    createCompany({ id: uuidGenerator.newId(), userId: user.id, fields, now: systemClock.now() }),
  );
  created++;
}

// --- core domain (SPEC R296): 3 contacts, 4 offers, 5 applications with their history ---

const DAY = 24 * 60 * 60 * 1000;
const daysAgo = (days: number) => new Date(systemClock.now().getTime() - days * DAY);
const idOf = async (name: string) => (await prismaCompanyRepository.findByName(user.id, name))!.id;

const contacts = [
  {
    company: 'Garonne Digital',
    firstName: 'Léa',
    lastName: 'Martin',
    role: 'Chargée de recrutement',
    email: 'lea.martin@garonne-digital.example',
  },
  { company: 'Chartrons Studio', firstName: 'Paul', lastName: 'Durand', role: 'Lead développeur' },
  {
    company: 'Talence Data Lab',
    firstName: 'Inès',
    lastName: 'Moreau',
    role: 'CTO',
    phone: '05 56 00 00 00',
  },
];
const offers = [
  {
    key: 'fullstack',
    company: 'Garonne Digital',
    title: 'Développeur fullstack Node.js / React',
    contractType: 'apprenticeship',
    remote: 'hybrid',
    source: 'welcome_to_the_jungle',
    location: 'Bordeaux',
  },
  {
    key: 'data',
    company: 'Talence Data Lab',
    title: 'Data engineer Python',
    contractType: 'apprenticeship',
    remote: 'on_site',
    source: 'school',
    location: 'Talence',
  },
  {
    key: 'java',
    company: 'Aquitaine Systèmes',
    title: 'Développeur Java',
    contractType: 'professionalization',
    source: 'indeed',
    location: 'Mérignac',
  },
  {
    key: 'embedded',
    company: 'Pessac Robotics',
    title: 'Développeur embarqué C++',
    contractType: 'apprenticeship',
    source: 'company_site',
    closed: true,
  },
];
/** Each application: its company, its offer (or none: spontaneous), its contact, and its moves. */
const applications: Array<{
  company: string;
  offer?: string;
  contact?: string;
  channel: string;
  moves: ApplicationStatus[];
}> = [
  {
    company: 'Garonne Digital',
    offer: 'fullstack',
    contact: 'Léa',
    channel: 'job_board',
    moves: ['sent', 'viewed', 'interview'],
  },
  {
    company: 'Talence Data Lab',
    offer: 'data',
    contact: 'Inès',
    channel: 'email',
    moves: ['sent', 'viewed'],
  },
  {
    company: 'Aquitaine Systèmes',
    offer: 'java',
    channel: 'job_board',
    moves: ['sent', 'rejected'],
  },
  { company: 'Chartrons Studio', contact: 'Paul', channel: 'email', moves: [] },
  { company: 'Mériadeck Assurances', channel: 'company_site', moves: ['sent', 'no_response'] },
];

// SPEC R296: run again, it creates no duplicate (the demo account already has offers).
let coreLine = 'core data already there';
if ((await prisma.offer.count({ where: { userId: user.id } })) === 0) {
  const contactIds = new Map<string, string>();
  for (const { company, ...raw } of contacts) {
    const fields = createContactSchema.parse(raw);
    const contact = createContact({
      id: uuidGenerator.newId(),
      userId: user.id,
      companyId: await idOf(company),
      fields,
      now: daysAgo(30),
    });
    await prismaContactRepository.insert(contact);
    contactIds.set(raw.firstName, contact.id);
  }

  const offerIds = new Map<string, string>();
  for (const { key, company, ...raw } of offers) {
    const companyId = await idOf(company);
    // The fields only: the company is given apart, as in the use case.
    const fields = createOfferSchema.omit({ companyId: true }).parse(raw);
    const offer = createOffer({
      id: uuidGenerator.newId(),
      userId: user.id,
      companyId,
      fields,
      now: daysAgo(28),
    });
    await prismaOfferRepository.insert(offer);
    offerIds.set(key, offer.id);
  }

  for (const raw of applications) {
    const fields = createApplicationSchema.parse({
      companyId: await idOf(raw.company),
      offerId: raw.offer ? offerIds.get(raw.offer) : undefined,
      contactId: raw.contact ? contactIds.get(raw.contact) : undefined,
      channel: raw.channel,
    });
    // Built by the domain, so the moves follow the state machine (R241); one move every 4 days.
    const created = createApplication({
      id: uuidGenerator.newId(),
      changeId: uuidGenerator.newId(),
      userId: user.id,
      fields,
      now: daysAgo(25),
    });
    await prismaApplicationRepository.insert(created);
    let current: StatusMove['application'] = created.application;
    for (const [index, status] of raw.moves.entries()) {
      const move = changeStatus(current, status, {
        changeId: uuidGenerator.newId(),
        comment: null,
        source: 'user',
        now: daysAgo(24 - index * 4),
      });
      await prismaApplicationRepository.saveMove(move);
      current = move.application;
    }
  }
  coreLine = `${contacts.length} contacts, ${offers.length} offers, ${applications.length} applications created`;
}

// --- interviews (SPEC R296): 2, on the application already at `interview` ---
// Its own check, so a database seeded before the interviews gets them too.
// Inserted directly: no event, so the status does not move (it is already `interview`).
let interviewLine = 'interviews already there';
const garonne = await prisma.application.findFirst({
  where: { userId: user.id, company: { name: 'Garonne Digital' } },
});
if (garonne && (await prisma.interview.count({ where: { userId: user.id } })) === 0) {
  const interviews = [
    {
      scheduledAt: daysAgo(14).toISOString(),
      type: 'phone',
      interviewer: 'Léa Martin',
      report: 'Échange de 20 minutes sur le parcours. Second entretien proposé avec l’équipe.',
    },
    {
      scheduledAt: daysAgo(-3).toISOString(), // in 3 days
      type: 'on_site',
      interviewer: 'Léa Martin et le lead technique',
      location: '12 quai des Chartrons, Bordeaux',
      preparation: 'Revoir le projet de cours (API Fastify) et préparer une démo de 5 minutes.',
    },
  ];
  for (const raw of interviews) {
    await prismaInterviewRepository.insert(
      createInterview({
        id: uuidGenerator.newId(),
        userId: user.id,
        applicationId: garonne.id,
        fields: createInterviewSchema.parse(raw),
        now: daysAgo(15),
      }),
    );
  }
  interviewLine = `${interviews.length} interviews created`;
}

console.log(
  `Seed done for ${DEMO_USER.email} (password: ${DEMO_USER.password}, read only): ` +
    `${created} companies created, ${companies.length - created} already there; ${coreLine}; ` +
    `${interviewLine}; ${adminLine}.`,
);
await disconnectDatabase();
