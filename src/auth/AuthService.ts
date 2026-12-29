import type { Unsubscribe, User } from '../core/types';

/**
 * Contrato de autenticação.
 * - Hoje: LocalAuthService (contas só neste aparelho).
 * - Depois: FirebaseAuthService (Firebase Authentication), trocado em
 *   src/app/services.ts. O `user.id` passa a ser o uid do Firebase.
 */
export interface AuthService {
  /** Restaura a sessão salva (se houver). Chamado uma vez ao abrir o app. */
  init(): Promise<User | null>;
  currentUser(): User | null;
  signUp(input: {
    email: string;
    password: string;
    displayName?: string;
  }): Promise<User>;
  signIn(email: string, password: string): Promise<User>;
  signOut(): Promise<void>;
  onChange(listener: (user: User | null) => void): Unsubscribe;
}

export type AuthErrorCode =
  | 'invalid-email'
  | 'weak-password'
  | 'email-in-use'
  | 'invalid-credentials';

const MESSAGES: Record<AuthErrorCode, string> = {
  'invalid-email': 'E-mail inválido.',
  'weak-password': 'A senha precisa ter pelo menos 8 caracteres.',
  'email-in-use': 'Já existe uma conta com este e-mail.',
  'invalid-credentials': 'E-mail ou senha incorretos.',
};

export class AuthError extends Error {
  constructor(public code: AuthErrorCode) {
    super(MESSAGES[code]);
    this.name = 'AuthError';
  }
}

export const PASSWORD_MIN = 8;

export function normalizeEmail(email: string): string {
  const e = email.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e)) throw new AuthError('invalid-email');
  return e;
}
