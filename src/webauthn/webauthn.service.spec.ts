import { Test, TestingModule } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { BadRequestException, NotFoundException, ConflictException } from '@nestjs/common';
import { WebAuthnService } from './webauthn.service';
import { SupabaseService } from '../supabase/supabase.service';

function buildChain(data: unknown, error: unknown = null) {
  const self: Record<string, jest.Mock> = {};
  const resolve = { data, error };
  self['select']      = jest.fn(() => self);
  self['insert']      = jest.fn(() => self);
  self['update']      = jest.fn(() => self);
  self['delete']      = jest.fn(() => self);
  self['eq']          = jest.fn(() => self);
  self['gt']          = jest.fn(() => self);
  self['lt']          = jest.fn(() => self);
  self['order']       = jest.fn(() => self);
  self['limit']       = jest.fn(() => self);
  self['maybeSingle'] = jest.fn().mockResolvedValue(resolve);
  self['single']      = jest.fn().mockResolvedValue(resolve);
  self['then']        = jest.fn((cb: (v: typeof resolve) => unknown) => Promise.resolve(cb(resolve)));
  return self;
}

describe('WebAuthnService', () => {
  const sesion = { sub: 'user-1', email: 'a@b.com', role: 'customer', name: 'Ana' };
  let service: WebAuthnService;
  let mockFrom: jest.Mock;

  beforeEach(async () => {
    mockFrom = jest.fn();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        WebAuthnService,
        { provide: SupabaseService, useValue: { db: { from: mockFrom } } },
        { provide: JwtService, useValue: { sign: jest.fn().mockReturnValue('webauthn-token') } },
        {
          provide: ConfigService,
          useValue: {
            getOrThrow: (key: string) => {
              const map: Record<string, string> = {
                WEBAUTHN_RP_ID:   'localhost',
                WEBAUTHN_RP_NAME: 'CHAAC XANAB',
                WEBAUTHN_ORIGIN:  'http://localhost:4200',
              };
              if (!map[key]) throw new Error(`Missing: ${key}`);
              return map[key];
            },
          },
        },
      ],
    }).compile();

    service = module.get<WebAuthnService>(WebAuthnService);
  });

  describe('generateRegistrationChallenge', () => {
    it('retorna opciones de registro si el usuario existe y no tiene credencial', async () => {
      mockFrom
        .mockReturnValueOnce(buildChain({ id: 'user-1', email: 'a@b.com' })) // usuario existe
        .mockReturnValueOnce(buildChain(null))   // sin credencial existente
        .mockReturnValueOnce(buildChain(null))   // cleanExpired
        .mockReturnValueOnce(buildChain(null));  // saveChallenge

      const result = await service.generateRegistrationChallenge(sesion, { displayName: 'Ana' });

      expect(result).toHaveProperty('challenge');
      expect(result).toHaveProperty('rp');
    });

    it('lanza NotFoundException si el usuario no existe', async () => {
      mockFrom.mockReturnValueOnce(buildChain(null));

      await expect(
        service.generateRegistrationChallenge(sesion, { displayName: 'X' }),
      ).rejects.toThrow(NotFoundException);
    });

    it('lanza ConflictException si ya tiene credencial registrada', async () => {
      mockFrom
        .mockReturnValueOnce(buildChain({ id: 'user-1', email: 'a@b.com' }))
        .mockReturnValueOnce(buildChain({ id: 'cred-1' })); // ya existe credencial

      await expect(
        service.generateRegistrationChallenge(sesion, { displayName: 'Ana' }),
      ).rejects.toThrow(ConflictException);
    });

    it('usa el usuario del token aunque el cuerpo traiga otro correo', async () => {
      const usuarios = buildChain({ id: 'user-1', email: 'a@b.com', name: 'Ana' });
      mockFrom
        .mockReturnValueOnce(usuarios)
        .mockReturnValueOnce(buildChain(null))
        .mockReturnValueOnce(buildChain(null))
        .mockReturnValueOnce(buildChain(null));

      const r = await service.generateRegistrationChallenge(sesion, { email: 'victima@b.com', displayName: 'X' });

      expect(usuarios['eq']).toHaveBeenCalledWith('id', 'user-1');
      expect(r.user.name).toBe('a@b.com');
    });
  });

  describe('estado y eliminación de la huella', () => {
    it('estado: registrada con fecha o no registrada', async () => {
      mockFrom.mockReturnValueOnce(buildChain({ created_at: '2026-12-01T10:00:00Z' }));
      await expect(service.estado(sesion)).resolves.toEqual({ registrada: true, creada: '2026-12-01T10:00:00Z' });
      mockFrom.mockReturnValueOnce(buildChain(null));
      await expect(service.estado(sesion)).resolves.toEqual({ registrada: false });
    });

    it('eliminarCredencial borra solo la del usuario de la sesión', async () => {
      const cadena = buildChain([{ id: 'cred-1' }]);
      mockFrom.mockReturnValueOnce(cadena);
      await expect(service.eliminarCredencial(sesion)).resolves.toEqual({ eliminada: true });
      expect(cadena['eq']).toHaveBeenCalledWith('user_id', 'user-1');
    });
  });

  describe('generateLoginChallenge', () => {
    it('lanza NotFoundException si el usuario no tiene credencial', async () => {
      mockFrom
        .mockReturnValueOnce(buildChain({ id: 'user-1', activo: true, deleted_at: null })) // usuario existe y activo
        .mockReturnValueOnce(buildChain(null));             // sin credencial

      await expect(
        service.generateLoginChallenge({ email: 'a@b.com' }),
      ).rejects.toThrow(NotFoundException);
    });

    it('lanza NotFoundException si el usuario no existe', async () => {
      mockFrom.mockReturnValueOnce(buildChain(null));

      await expect(
        service.generateLoginChallenge({ email: 'no@existe.com' }),
      ).rejects.toThrow(NotFoundException);
    });
  });

  describe('consumeChallenge (via verifyLogin)', () => {
    it('lanza BadRequestException si no hay challenge activo', async () => {
      mockFrom
        .mockReturnValueOnce(buildChain(null))  // cleanExpired
        .mockReturnValueOnce(buildChain(null)); // consumeChallenge → sin challenge

      await expect(
        service.verifyLogin({
          email: 'a@b.com',
          credentialId: 'cred-id',
          clientDataJSON: 'data',
          authenticatorData: 'auth',
          signature: 'sig',
        }),
      ).rejects.toThrow(BadRequestException);
    });
  });
});
