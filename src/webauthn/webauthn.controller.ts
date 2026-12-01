import { Controller, Post, Get, Delete, Body, UseGuards } from '@nestjs/common';
import { WebAuthnService } from './webauthn.service';
import {
  RegisterChallengeDto,
  RegisterVerifyDto,
  LoginChallengeDto,
  LoginVerifyDto,
} from './dto/webauthn.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { JwtPayload } from '../auth/strategies/jwt.strategy';

@Controller('webauthn')
export class WebAuthnController {
  constructor(private readonly webAuthnService: WebAuthnService) {}

  // Registrar una huella exige sesión: la credencial se asocia al usuario del token,
  // nunca a un correo enviado en el cuerpo (antes cualquiera podía registrar su huella
  // en la cuenta de otra persona que aún no tuviera una).
  @UseGuards(JwtAuthGuard)
  @Post('register-challenge')
  registerChallenge(@CurrentUser() user: JwtPayload, @Body() dto: RegisterChallengeDto) {
    return this.webAuthnService.generateRegistrationChallenge(user, dto);
  }

  @UseGuards(JwtAuthGuard)
  @Post('register-verify')
  registerVerify(@CurrentUser() user: JwtPayload, @Body() dto: RegisterVerifyDto) {
    return this.webAuthnService.verifyRegistration(user, dto);
  }

  /** ¿El usuario de la sesión ya tiene una huella registrada? */
  @UseGuards(JwtAuthGuard)
  @Get('estado')
  estado(@CurrentUser() user: JwtPayload) {
    return this.webAuthnService.estado(user);
  }

  /** Quita la huella del usuario de la sesión (para volver a registrarla o desactivarla). */
  @UseGuards(JwtAuthGuard)
  @Delete('credencial')
  eliminar(@CurrentUser() user: JwtPayload) {
    return this.webAuthnService.eliminarCredencial(user);
  }

  @Post('login-challenge')
  loginChallenge(@Body() dto: LoginChallengeDto) {
    return this.webAuthnService.generateLoginChallenge(dto);
  }

  @Post('login-verify')
  loginVerify(@Body() dto: LoginVerifyDto) {
    return this.webAuthnService.verifyLogin(dto);
  }
}
