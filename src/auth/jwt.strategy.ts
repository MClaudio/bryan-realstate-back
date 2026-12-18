import { ExtractJwt, Strategy } from 'passport-jwt';
import { PassportStrategy } from '@nestjs/passport';
import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { UsersService } from '../users/users.service';
import type { SessionClaims } from './tokens.service';

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(
    configService: ConfigService,
    private readonly usersService: UsersService,
  ) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      algorithms: ['HS256'],
      secretOrKey: configService.getOrThrow<string>('JWT_SECRET'),
    });
  }

  /**
   * Además de la firma: solo tokens de acceso, de un usuario que siga activo y cuya versión de
   * sesión no haya cambiado (cambio de contraseña o desactivación invalidan los tokens anteriores).
   */
  async validate(payload: SessionClaims) {
    if (payload?.typ !== 'access' || !payload.sub) throw new UnauthorizedException();
    const state = await this.usersService.getAuthState(payload.sub);
    if (!state || !state.isActive || state.tokenVersion !== payload.tv) {
      throw new UnauthorizedException('Sesión no válida. Inicia sesión de nuevo.');
    }
    return { userId: payload.sub, username: state.username, type: state.type };
  }
}
