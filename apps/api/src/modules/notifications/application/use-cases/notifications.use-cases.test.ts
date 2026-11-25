import { describe, expect, it } from 'vitest';
import type { Mail } from '../mailer.js';
import { makeNotificationsUseCases } from './notifications.use-cases.js';

/** Unit tests of the mail use cases (SPEC R186, R188): a fake mailer keeps the mails. */

function setup() {
  const sent: Mail[] = [];
  const useCases = makeNotificationsUseCases({
    mailer: { send: async (mail) => void sent.push(mail) },
    mailFrom: 'Test <test@example.com>',
  });
  return { sent, ...useCases };
}

const ANA = { userId: 'u1', email: 'ana@example.com', name: 'Ana' };

describe('notifications use cases (no SMTP)', () => {
  it('R188 R174 R186: sendWelcome writes the welcome mail from MAIL_FROM, with the name', async () => {
    const { sendWelcome, sent } = setup();

    await sendWelcome(ANA);

    expect(sent).toEqual([
      expect.objectContaining({
        from: 'Test <test@example.com>',
        to: 'ana@example.com',
        subject: 'Bienvenue sur Alternance Tracker',
      }),
    ]);
    expect(sent[0]!.text).toContain('Bonjour Ana,');
  });

  it('R188 R174: sendLoginAlert gives the Paris time and the advice', async () => {
    const { sendLoginAlert, sent } = setup();

    await sendLoginAlert({ ...ANA, at: new Date('2026-11-18T13:05:00Z') });

    expect(sent[0]!.subject).toBe('Nouvelle connexion à ton compte');
    expect(sent[0]!.text).toContain('mercredi 18 novembre 2026 à 14:05');
    expect(sent[0]!.text).toContain("Si ce n'est pas toi, change ton mot de passe.");
  });

  it('R188 R174: sendProfileUpdated gives the new name', async () => {
    const { sendProfileUpdated, sent } = setup();

    await sendProfileUpdated({ ...ANA, name: 'Ana Martin' });

    expect(sent[0]!.subject).toBe('Ton profil a été modifié');
    expect(sent[0]!.text).toContain('Ton nom est maintenant : Ana Martin.');
  });

  it('R188 R174 R136: sendReuseAlert says a session was closed, with the Paris time and the advice', async () => {
    const { sendReuseAlert, sent } = setup();

    await sendReuseAlert({ ...ANA, at: new Date('2026-11-18T13:05:00Z') });

    expect(sent[0]).toMatchObject({
      to: 'ana@example.com',
      subject: 'Alerte : une session a été fermée',
    });
    expect(sent[0]!.text).toContain('mercredi 18 novembre 2026 à 14:05');
    expect(sent[0]!.text).toContain('un ancien jeton de connexion a été réutilisé');
    expect(sent[0]!.text).toContain("Si ce n'est pas toi, change ton mot de passe.");
  });
});
