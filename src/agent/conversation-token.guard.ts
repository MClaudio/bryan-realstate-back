import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { verifyConversationToken } from './conversation-token';

/** Exige el token de conversación en el body y deja los claims en req.conversation. */
@Injectable()
export class ConversationTokenGuard implements CanActivate {
  constructor(private readonly config: ConfigService) {}

  canActivate(context: ExecutionContext): boolean {
    const req = context.switchToHttp().getRequest();
    const token = String(req.body?.conversationToken ?? '');
    try {
      req.conversation = verifyConversationToken(this.config.get<string>('N8N_JWT_SECRET') ?? '', token);
      return true;
    } catch {
      throw new UnauthorizedException('Token de conversación inválido o vencido.');
    }
  }
}
