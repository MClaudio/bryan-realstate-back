import { Injectable, Logger, UnauthorizedException, BadRequestException } from '@nestjs/common';
import { UsersService } from '../users/users.service';
import { TokensService } from './tokens.service';
import { ConfigService } from '@nestjs/config';
import * as bcrypt from 'bcrypt';
import { LoginDto } from './dto/login.dto';
import { ForgotPasswordDto } from './dto/forgot-password.dto';
import { ResetPasswordDto } from './dto/reset-password.dto';
import { EmailService } from '../email/email.service';
import { PrismaService } from '../prisma/prisma.service';
import * as crypto from 'crypto';
import { ProfilesService } from '../profiles/profiles.service';

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    private usersService: UsersService,
    private tokens: TokensService,
    private configService: ConfigService,
    private emailService: EmailService,
    private prisma: PrismaService,
    private profilesService: ProfilesService,
  ) {}

  async validateUser(username: string, pass: string): Promise<any> {
    const user = await this.usersService.findByUsername(username);
    if (user && (await bcrypt.compare(pass, user.password))) {
      const { password, ...result } = user;
      return result;
    }
    return null;
  }

  async login(loginDto: LoginDto) {
    const user = await this.validateUser(loginDto.username, loginDto.password);
    
    if (!user) {
      throw new UnauthorizedException('Credenciales inválidas');
    }

    if (user.isActive === false) {
      throw new UnauthorizedException('Tu cuenta está desactivada. Contacta al administrador.');
    }

    return {
      ...this.tokens.signPair(user),
      user: this.stripSensitive(user),
      profile: await this.profilesService.getUserProfile(user.id),
      modules: this.profilesService.getModules(),
      first_login: !user.hasChangedDefaultPassword
    };
  }

  private stripSensitive<T extends Record<string, any>>(user: T) {
    const { resetPasswordToken, resetPasswordExpires, tokenVersion, ...safe } = user;
    return safe;
  }

  /** Usuario + perfil actuales (el frontend refresca permisos con esto). */
  async me(userId: string) {
    const user = await this.usersService.findOne(userId);
    if ((user as any).isActive === false) {
      throw new UnauthorizedException('Tu cuenta está desactivada. Contacta al administrador.');
    }
    return {
      user: this.stripSensitive(user as any),
      profile: await this.profilesService.getUserProfile(userId),
      modules: this.profilesService.getModules(),
    };
  }

  async refresh(refreshToken: string) {
    const claims = this.tokens.verifyRefresh(refreshToken);

    const state = await this.usersService.getAuthState(claims.sub);
    if (!state || state.tokenVersion !== claims.tv) {
      throw new UnauthorizedException('Refresh token inválido o expirado');
    }
    if (!state.isActive) {
      throw new UnauthorizedException('Tu cuenta está desactivada. Contacta al administrador.');
    }
    return this.tokens.signPair(state);
  }

  /** En la base solo se guarda el hash del token de recuperación (el token es aleatorio de 256 bits). */
  private hashResetToken(token: string): string {
    return crypto.createHash('sha256').update(token).digest('hex');
  }

  async forgotPassword(forgotPasswordDto: ForgotPasswordDto) {
    const { email } = forgotPasswordDto;
    // Misma respuesta exista o no el correo, y aunque falle el envío.
    const response = { message: 'Si el correo existe, recibirás instrucciones para restablecer tu contraseña' };

    const user = await this.prisma.user.findUnique({ where: { email } });
    if (!user || !user.isActive) return response;

    const resetToken = crypto.randomBytes(32).toString('hex');
    await this.prisma.user.update({
      where: { id: user.id },
      data: {
        resetPasswordToken: this.hashResetToken(resetToken),
        resetPasswordExpires: new Date(Date.now() + 3600000), // 1 hora
      },
    });

    try {
      await this.emailService.sendResetPasswordEmail(email, resetToken, `${user.firstName} ${user.lastName}`);
    } catch (error) {
      this.logger.error(
        `No se pudo enviar el correo de recuperación: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
    return response;
  }

  async resetPassword(resetPasswordDto: ResetPasswordDto) {
    const { token, newPassword } = resetPasswordDto;

    const matchedUser = await this.prisma.user.findFirst({
      where: {
        resetPasswordToken: this.hashResetToken(String(token)),
        resetPasswordExpires: { gte: new Date() },
        isActive: true,
      },
      select: { id: true },
    });
    if (!matchedUser) {
      throw new BadRequestException('Token inválido o expirado');
    }

    // Fija la contraseña, consume el token y cierra las sesiones abiertas.
    await this.usersService.setPassword(matchedUser.id, newPassword, {
      resetPasswordToken: null,
      resetPasswordExpires: null,
    });

    return { message: 'Contraseña actualizada exitosamente' };
  }
}
