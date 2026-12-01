import { AuthService } from './auth.service';

/**
 * Registro de un correo que ya existía en Supabase Auth (p. ej. un usuario que se borró de la
 * tienda y vuelve a registrarse): signUp no envía nada si la cuenta vieja sigue ahí, así que
 * debe eliminarse antes de pedir el correo.
 */
function armar(cuentasAuth: { id: string; email: string }[], tieneUsuario = false) {
  const deleteUser = jest.fn().mockResolvedValue({ error: null });
  const listUsers = jest.fn().mockResolvedValue({ data: { users: cuentasAuth }, error: null });
  const signUp = jest.fn().mockResolvedValue({ data: {}, error: null });

  const tabla = () => {
    const q: any = {};
    for (const m of ['select', 'eq', 'insert', 'update']) q[m] = jest.fn(() => q);
    q.maybeSingle = jest.fn().mockResolvedValue({ data: tieneUsuario ? { id: 'u1', email_verified: false } : null, error: null });
    q.then = (cb: any) => Promise.resolve(cb({ data: null, error: null }));
    return q;
  };

  const supabase: any = {
    db: { from: jest.fn(tabla), auth: { admin: { listUsers, deleteUser } } },
    auth: { auth: { signUp } },
  };
  const config: any = { get: (k: string) => ({ WEBAUTHN_ORIGIN: 'https://chaac-xanab-dg.vercel.app' } as any)[k] };
  const svc = new AuthService(supabase, {} as any, config, { registrar: jest.fn() } as any);
  return { svc, deleteUser, signUp };
}

describe('Verificación de correo con cuentas viejas en Supabase Auth', () => {
  it('registro: borra la cuenta vieja y pide el correo con el dominio real del sitio', async () => {
    const { svc, deleteUser, signUp } = armar([{ id: 'auth-viejo', email: 'Ana@Correo.com' }]);
    await svc.register({ name: 'Ana', email: 'ana@correo.com', password: 'Segura#2026' } as any);
    expect(deleteUser).toHaveBeenCalledWith('auth-viejo');
    expect(signUp).toHaveBeenCalledWith(expect.objectContaining({
      email: 'ana@correo.com',
      options: { emailRedirectTo: 'https://chaac-xanab-dg.vercel.app/verify-email' },
    }));
    expect(deleteUser.mock.invocationCallOrder[0]).toBeLessThan(signUp.mock.invocationCallOrder[0]);
  });

  it('registro sin cuenta vieja: no borra nada y pide el correo', async () => {
    const { svc, deleteUser, signUp } = armar([{ id: 'otro', email: 'otro@correo.com' }]);
    await svc.register({ name: 'Ana', email: 'ana@correo.com', password: 'Segura#2026' } as any);
    expect(deleteUser).not.toHaveBeenCalled();
    expect(signUp).toHaveBeenCalledTimes(1);
  });

  it('reenvío a un usuario sin verificar: limpia la cuenta vieja y vuelve a enviar', async () => {
    const { svc, deleteUser, signUp } = armar([{ id: 'auth-viejo', email: 'ana@correo.com' }], true);
    const r = await svc.resendVerification('ana@correo.com');
    expect(deleteUser).toHaveBeenCalledWith('auth-viejo');
    expect(signUp).toHaveBeenCalledTimes(1);
    expect(r.message).toContain('Si el correo existe');
  });
});
