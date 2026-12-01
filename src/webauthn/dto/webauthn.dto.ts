import { IsEmail, IsString, IsNotEmpty, IsOptional } from 'class-validator';

// En el registro el usuario sale del token (JwtAuthGuard). El correo se acepta solo para
// que los clientes que ya lo envían sigan funcionando, pero se ignora.
export class RegisterChallengeDto {
  @IsOptional() @IsEmail()
  email?: string;

  @IsOptional() @IsString() @IsNotEmpty()
  displayName?: string;
}

export class RegisterVerifyDto {
  @IsOptional() @IsEmail()
  email?: string;

  @IsString() @IsNotEmpty()
  credentialId: string;       // base64url

  @IsString() @IsNotEmpty()
  clientDataJSON: string;     // base64url

  @IsString() @IsNotEmpty()
  attestationObject: string;  // base64url
}

export class LoginChallengeDto {
  @IsEmail()
  email: string;
}

export class LoginVerifyDto {
  @IsEmail()
  email: string;

  @IsString() @IsNotEmpty()
  credentialId: string;       // base64url

  @IsString() @IsNotEmpty()
  clientDataJSON: string;     // base64url

  @IsString() @IsNotEmpty()
  authenticatorData: string;  // base64url

  @IsString() @IsNotEmpty()
  signature: string;          // base64url
}
