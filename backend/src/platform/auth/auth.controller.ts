import {
  Body,
  Controller,
  Get,
  HttpCode,
  Inject,
  Post,
  Req,
  Res,
  UnauthorizedException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import type { Request, Response } from 'express';
import { AUTH_PROVIDER, type AuthenticatedUser, type AuthProvider } from './auth.types.js';
import { AuthCookies } from './cookies.js';
import { CsrfService } from './csrf.service.js';
import { CurrentUser } from './current-user.decorator.js';
import { LoginDto, RegisterDto } from './login.dto.js';
import { Public } from './public.decorator.js';

@Controller('auth')
export class AuthController {
  constructor(
    @Inject(AUTH_PROVIDER) private readonly provider: AuthProvider,
    @Inject(AuthCookies) private readonly cookies: AuthCookies,
    @Inject(CsrfService) private readonly csrf: CsrfService,
  ) {}

  /** El front lo llama antes de cualquier POST: deja la cookie CSRF y devuelve el mismo token. */
  @Public()
  @Get('csrf')
  getCsrf(@Res({ passthrough: true }) res: Response) {
    const csrfToken = this.csrf.issue();
    this.cookies.setCsrf(res, csrfToken);
    return { csrfToken };
  }

  // Más estricto que el límite global: frena la fuerza bruta de contraseñas.
  @Public()
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @HttpCode(200)
  @Post('login')
  async login(@Body() dto: LoginDto, @Res({ passthrough: true }) res: Response) {
    const result = await this.provider.signIn(dto.email, dto.password);
    if (!result.ok) throw new UnauthorizedException(result.error.message);
    this.cookies.setSession(res, result.value);
    return { user: result.value.user }; // los tokens solo viajan en cookies httpOnly
  }

  // Alta pública: límite bajo para frenar la creación masiva de cuentas.
  @Public()
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @HttpCode(200)
  @Post('register')
  async register(@Body() dto: RegisterDto, @Res({ passthrough: true }) res: Response) {
    const result = await this.provider.signUp(dto.email.toLowerCase(), dto.password);
    if (!result.ok) throw new UnprocessableEntityException(result.error.message);
    if (result.value) this.cookies.setSession(res, result.value);
    return { user: result.value?.user ?? null }; // null: falta confirmar el correo
  }

  @Public()
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  @HttpCode(200)
  @Post('refresh')
  async refresh(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    const token = this.cookies.refresh(req);
    const result = token ? await this.provider.refresh(token) : null;
    if (!result?.ok) {
      this.cookies.clearSession(res);
      throw new UnauthorizedException('Sesión inválida o expirada');
    }
    this.cookies.setSession(res, result.value);
    return { user: result.value.user };
  }

  @Public()
  @HttpCode(204)
  @Post('logout')
  async logout(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    const access = this.cookies.access(req);
    if (access) await this.provider.signOut(access);
    this.cookies.clearSession(res);
  }

  @Get('me')
  me(@CurrentUser() user: AuthenticatedUser) {
    return { user };
  }
}
