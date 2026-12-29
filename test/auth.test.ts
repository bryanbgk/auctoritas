import { describe, expect, it } from 'vitest';
import { AuthError } from '../src/auth/AuthService';
import { LocalAuthService } from '../src/auth/LocalAuthService';
import { MemoryStore } from '../src/data/storage';

describe('LocalAuthService', () => {
  it('cadastra, mantém sessão, sai e entra de novo', async () => {
    const store = new MemoryStore();
    const auth = new LocalAuthService(store);
    const u = await auth.signUp({ email: 'Eu@Teste.com ', password: 'segredo123' });
    expect(u.email).toBe('eu@teste.com');
    expect(u.displayName).toBe('eu');

    // Senha nunca fica salva em texto.
    expect((await store.get('auth.users.v1'))!).not.toContain('segredo123');

    const reopened = new LocalAuthService(store);
    expect((await reopened.init())?.id).toBe(u.id);

    await reopened.signOut();
    expect(await new LocalAuthService(store).init()).toBeNull();

    const again = await reopened.signIn('eu@teste.com', 'segredo123');
    expect(again.id).toBe(u.id);
  });

  it('recusa senha errada, e-mail repetido e senha fraca', async () => {
    const auth = new LocalAuthService(new MemoryStore());
    await auth.signUp({ email: 'a@b.co', password: '12345678' });
    await expect(auth.signIn('a@b.co', 'errada00')).rejects.toMatchObject({
      code: 'invalid-credentials',
    });
    await expect(auth.signIn('x@b.co', '12345678')).rejects.toBeInstanceOf(AuthError);
    await expect(
      auth.signUp({ email: 'a@b.co', password: '12345678' }),
    ).rejects.toMatchObject({ code: 'email-in-use' });
    await expect(
      auth.signUp({ email: 'c@b.co', password: '123' }),
    ).rejects.toMatchObject({ code: 'weak-password' });
  });
});
