import { Module } from '@nestjs/common';
import { PassportModule } from '@nestjs/passport';
import { ThrottlerModule } from '@nestjs/throttler';
import { ConfigService, ConfigModule } from '@nestjs/config';
import { AuthService } from './auth.service';
import { AuthController } from './auth.controller';
import { UsersModule } from '../users/users.module';
import { JwtStrategy } from './jwt.strategy';
import { TokensModule } from './tokens.service';
import { EmailModule } from '../email/email.module';
import { PrismaModule } from '../prisma/prisma.module';

@Module({
  imports: [
    UsersModule,
    EmailModule,
    PrismaModule,
    PassportModule,
    // Rate limit de login, recuperación de contraseña y refresh (ThrottlerGuard en el controller).
    // Configurable vía LOGIN_RATE_LIMIT (intentos) y LOGIN_RATE_TTL_MS (ventana).
    ThrottlerModule.forRootAsync({
      imports: [ConfigModule],
      useFactory: (configService: ConfigService) => ({
        throttlers: [
          {
            name: 'login',
            limit: Number(configService.get<string>('LOGIN_RATE_LIMIT')) || 5,
            ttl: Number(configService.get<string>('LOGIN_RATE_TTL_MS')) || 60_000,
          },
        ],
        errorMessage: 'Demasiados intentos. Intenta de nuevo en un minuto.',
      }),
      inject: [ConfigService],
    }),
    TokensModule,
  ],
  controllers: [AuthController],
  providers: [AuthService, JwtStrategy],
})
export class AuthModule {}
