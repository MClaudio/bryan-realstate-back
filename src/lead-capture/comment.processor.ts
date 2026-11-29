import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import {
  CommentStatus,
  IdentityKind,
  IntegrationEvent,
  IntegrationSource,
  LeadChannel,
  LeadStage,
  Prisma,
  SocialPlatform,
} from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { N8nClientService } from '../integrations/n8n/n8n-client.service';
import { InboundQueueService } from '../internal/inbound-queue.service';
import { CaptureCoreService } from './capture-core.service';
import { KeywordMatcherService } from './keyword-matcher.service';
import {
  DEFAULT_PUBLIC_REPLIES,
  DEFAULT_TIKTOK_REPLIES,
  renderTiktokReply,
  DmProperty,
  pickVariant,
  renderAmbiguousDm,
  renderDm,
  whatsappLink,
} from './comment-dm';

/** Comentario normalizado por n8n (BRE-10, Facebook Trigger con firma de Meta validada). */
export interface MetaCommentData {
  platform: 'FACEBOOK' | 'INSTAGRAM' | 'TIKTOK';
  commentId: string;
  /** FB: post_id · IG: media.id · TikTok: video_id */
  postId: string | null;
  parentId?: string | null;
  text: string;
  authorId: string | null;
  authorName?: string | null;
  createdTime?: number | string | null;
  verb?: string | null;
  /** entry.id del webhook de Meta: la página (FB) o la cuenta de Instagram que recibió el comentario. */
  accountId?: string | null;
}

export interface Bre13Result {
  reply?: { ok: boolean; id?: string | null; error?: string | null };
}

export interface Bre11Result {
  dm?: { ok: boolean; id?: string | null; error?: string | null };
  publicReply?: { ok: boolean; id?: string | null; error?: string | null };
}

const PROPERTY_FOR_DM = {
  id: true,
  code: true,
  propertyType: true,
  referenceSector: true,
  landArea: true,
  constructionArea: true,
  price: true,
  hasBasicServices: true,
  basicServices: true,
  advisorId: true,
  city: { select: { name: true } },
} satisfies Prisma.PropertySelect;

type PropertyForDm = Prisma.PropertyGetPayload<{
  select: typeof PROPERTY_FOR_DM;
}>;

const toDmProperty = (p: PropertyForDm): DmProperty => ({
  code: p.code,
  propertyType: p.propertyType,
  cityName: p.city?.name ?? null,
  referenceSector: p.referenceSector,
  landArea: Number(p.landArea) || null,
  constructionArea: Number(p.constructionArea) || null,
  price: Number(p.price) || 0,
  basicServices:
    p.hasBasicServices && Array.isArray(p.basicServices)
      ? (p.basicServices as string[]).map(String)
      : [],
});

/**
 * Comentarios de Facebook e Instagram. La propiedad la define el POST (no la palabra): ver
 * KeywordMatcherService. Con coincidencia: lead + DM privado SOLO TEXTO (sin fotos ni ubicación)
 * con el wa.me de la empresa y el ref del lead + respuesta pública variada (n8n BRE-11).
 */
@Injectable()
export class CommentProcessor implements OnModuleInit {
  private readonly logger = new Logger(CommentProcessor.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly queue: InboundQueueService,
    private readonly core: CaptureCoreService,
    private readonly matcher: KeywordMatcherService,
    private readonly n8n: N8nClientService,
  ) {}

  onModuleInit(): void {
    this.queue.register(IntegrationSource.META, (event) => this.handle(event));
    // TikTok entra por polling (BRE-12) con el mismo formato; la respuesta es solo pública (BRE-13).
    this.queue.register(IntegrationSource.TIKTOK, (event) =>
      this.handle(event),
    );
  }

  /**
   * ¿El comentario llegó a la página o a la cuenta de Instagram conectada? Sin accountId (eventos viejos), con
   * el id "0" de las pruebas del panel de Meta o si Meta aún no está conectada, se acepta como antes.
   */
  private async isOwnAccount(
    platform: SocialPlatform,
    accountId?: string | null,
  ): Promise<boolean> {
    const id = String(accountId ?? '').trim();
    if (!id || id === '0') return true;
    const row = await this.prisma.integrationCredential.findUnique({
      where: { provider: 'META' },
      select: { config: true },
    });
    const config = (row?.config ?? {}) as {
      pageId?: string;
      igUserId?: string;
    };
    if (!config.pageId) return true; // Meta aún no conectada en la plataforma
    const own =
      platform === SocialPlatform.INSTAGRAM ? config.igUserId : config.pageId;
    return !!own && String(own) === id;
  }

  async handle(event: IntegrationEvent): Promise<void | 'IGNORED'> {
    const data = event.payload as unknown as MetaCommentData;
    if (!data?.commentId || !data.text || (data.verb && data.verb !== 'add'))
      return 'IGNORED';
    const platform =
      data.platform === 'INSTAGRAM'
        ? SocialPlatform.INSTAGRAM
        : data.platform === 'TIKTOK'
          ? SocialPlatform.TIKTOK
          : SocialPlatform.FACEBOOK;
    const isTiktok = platform === SocialPlatform.TIKTOK;
    // La app de Meta la comparten la plataforma y Chatwoot (otras empresas): solo cuentan los comentarios de la
    // página / cuenta de Instagram conectada en Configuración → Conexiones. Los demás ni se guardan.
    if (!isTiktok && !(await this.isOwnAccount(platform, data.accountId))) {
      this.logger.debug(
        `Comentario de otra cuenta (${data.accountId}) ignorado`,
      );
      return 'IGNORED';
    }
    const commentedAt = this.toDate(data.createdTime);
    const settings = await this.prisma.leadCaptureSettings.findFirst();
    const windowDays = settings?.commentWindowDays ?? 7;

    let comment;
    try {
      comment = await this.prisma.socialComment.create({
        data: {
          platform,
          externalCommentId: data.commentId,
          externalPostId: data.postId,
          authorExternalId: data.authorId,
          authorName: data.authorName ?? null,
          text: data.text.slice(0, 2000),
          commentedAt,
          status: CommentStatus.RECEIVED,
        },
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      )
        return 'IGNORED';
      throw error;
    }

    // Meta solo permite la respuesta privada dentro de los 7 días; en TikTok evita responder
    // comentarios viejos que aparecen en el primer polling.
    if (Date.now() - commentedAt.getTime() > windowDays * 86_400_000) {
      await this.setStatus(comment.id, CommentStatus.EXPIRED);
      return 'IGNORED';
    }

    const match = await this.matcher.matchComment(
      platform,
      data.postId,
      data.text,
    );
    if (!match.propertyId && !match.ambiguousPropertyIds.length) {
      await this.setStatus(comment.id, CommentStatus.NO_MATCH);
      return;
    }

    const channel = isTiktok
      ? LeadChannel.TIKTOK_COMMENT
      : platform === SocialPlatform.INSTAGRAM
        ? LeadChannel.INSTAGRAM_COMMENT
        : LeadChannel.FACEBOOK_COMMENT;
    if (!data.authorId) {
      await this.setStatus(
        comment.id,
        CommentStatus.IGNORED,
        'Comentario sin autor identificable',
      );
      return;
    }
    const identity = await this.core.upsertIdentity({
      kind: isTiktok
        ? IdentityKind.TIKTOK_USER
        : platform === SocialPlatform.INSTAGRAM
          ? IdentityKind.INSTAGRAM_IGSID
          : IdentityKind.FACEBOOK_USER,
      externalId: data.authorId,
      displayName: data.authorName ?? null,
      username:
        platform === SocialPlatform.FACEBOOK ? null : (data.authorName ?? null),
    });

    const property = match.propertyId
      ? await this.prisma.property.findUnique({
          where: { id: match.propertyId },
          select: PROPERTY_FOR_DM,
        })
      : null;

    const { lead, created } = await this.core.ensureLead({
      identity,
      source: channel,
      stage: LeadStage.NUEVO,
      // Regla provisional mientras se define el reparto entre asesores: el asesor de la propiedad.
      assignedUserId: property?.advisorId ?? null,
      propertyId: property?.id ?? null,
      socialPostId: match.socialPostId,
      firstContactAt: commentedAt,
    });
    if (!created && property && !lead.propertyId) {
      await this.prisma.lead.update({
        where: { id: lead.id },
        data: {
          propertyId: property.id,
          socialPostId: lead.socialPostId ?? match.socialPostId,
        },
      });
    }

    await this.prisma.socialComment.update({
      where: { id: comment.id },
      data: {
        leadId: lead.id,
        propertyId: property?.id ?? null,
        socialPostId: match.socialPostId,
        matchedKeyword: match.keyword,
      },
    });
    await this.core.addEvent(
      lead.id,
      'comentario',
      {
        plataforma: platform,
        comentario: data.text.slice(0, 300),
        via: match.via,
        keyword: match.keyword,
        ambiguo: match.ambiguousPropertyIds,
      },
      'sistema',
    );

    const post = match.socialPostId
      ? await this.prisma.socialPost.findUnique({
          where: { id: match.socialPostId },
        })
      : null;

    if (isTiktok) {
      const template = pickVariant(
        post?.publicReplyVariants ?? settings?.tiktokReplyVariants,
        DEFAULT_TIKTOK_REPLIES,
      );
      const replyText = renderTiktokReply(template, {
        username: data.authorName ?? null,
        refCode: lead.refCode,
      });
      if (post && !post.autoReplyEnabled) {
        await this.setStatus(
          comment.id,
          CommentStatus.RECEIVED,
          'Respuesta automática desactivada en la publicación',
        );
      } else {
        await this.replyTiktok(
          comment.id,
          lead.id,
          data.postId,
          data.commentId,
          replyText,
        );
      }
      if (match.ambiguousPropertyIds.length && !property) {
        await this.core.notifyOwnerOrAdmins(
          null,
          'Comentario en un video sin registrar',
          `"${data.text.slice(0, 80)}" en TikTok coincide con varias propiedades. Registra el video en su propiedad.`,
          lead,
        );
      }
      if (created) {
        await this.core.notifyOwnerOrAdmins(
          lead.assignedUserId,
          'Nuevo lead por comentario – TikTok',
          `${data.authorName ? '@' + data.authorName : 'Alguien'} comentó "${data.text.slice(0, 80)}"${property ? ` en ${property.code}` : ''}. Escribirá por WhatsApp con ${lead.refCode}.`,
          lead,
          { push: true },
        );
      }
      return;
    }

    // Mensajes (solo texto). Si la palabra es ambigua: se pregunta cuál, sin adivinar.
    let dmText: string;
    if (property) {
      dmText = renderDm(post?.dmTemplate ?? settings?.defaultDmTemplate, {
        authorName: data.authorName ?? null,
        property: toDmProperty(property),
        link: whatsappLink(
          settings?.companyWaNumber,
          property.code,
          lead.refCode,
        ),
      });
    } else {
      const options = await this.prisma.property.findMany({
        where: { id: { in: match.ambiguousPropertyIds } },
        select: PROPERTY_FOR_DM,
      });
      dmText = renderAmbiguousDm(
        data.authorName ?? null,
        options.map(toDmProperty),
        whatsappLink(settings?.companyWaNumber, null, lead.refCode),
      );
      await this.core.notifyOwnerOrAdmins(
        null,
        'Comentario en una publicación sin registrar',
        `"${data.text.slice(0, 80)}" en ${platform === SocialPlatform.INSTAGRAM ? 'Instagram' : 'Facebook'} coincide con ${options.map((o) => o.code).join(', ')}. Registra la publicación en su propiedad para responder con precisión.`,
        lead,
      );
    }
    const publicReply = pickVariant(
      post?.publicReplyVariants ?? settings?.publicReplyVariants,
      DEFAULT_PUBLIC_REPLIES,
    );

    if (post && !post.autoReplyEnabled) {
      await this.setStatus(
        comment.id,
        CommentStatus.RECEIVED,
        'Respuesta automática desactivada en la publicación',
      );
    } else {
      await this.reply(
        comment.id,
        lead.id,
        platform,
        data.commentId,
        dmText,
        publicReply,
      );
    }

    if (created) {
      await this.core.notifyOwnerOrAdmins(
        lead.assignedUserId,
        `Nuevo lead por comentario – ${platform === SocialPlatform.INSTAGRAM ? 'Instagram' : 'Facebook'}`,
        `${data.authorName ?? 'Alguien'} comentó "${data.text.slice(0, 80)}"${property ? ` en ${property.code}` : ''}.`,
        lead,
        { push: true },
      );
    }
  }

  /** n8n BRE-11 envía el DM privado y, si sale bien, la respuesta pública. No reintenta (evita duplicados). */
  private async reply(
    commentId: string,
    leadId: string,
    platform: SocialPlatform,
    externalCommentId: string,
    dmText: string,
    publicReply: string,
  ): Promise<void> {
    const result = await this.n8n.call<Bre11Result>(
      'bre-11-responder-comentario-meta',
      {
        socialCommentId: commentId,
        platform,
        commentId: externalCommentId,
        dmText,
        publicReply,
      },
      30_000,
    );
    const dm = result.data?.dm;
    const pub = result.data?.publicReply;
    const ok = result.ok && dm?.ok === true;
    await this.prisma.socialComment.update({
      where: { id: commentId },
      data: {
        status: ok ? CommentStatus.DM_SENT : CommentStatus.DM_FAILED,
        repliedAt: ok ? new Date() : null,
        replyExternalId: pub?.id ?? null,
        error: ok
          ? pub && !pub.ok
            ? `Respuesta pública: ${pub.error ?? 'falló'}`
            : null
          : String(dm?.error ?? result.error ?? 'Sin respuesta de n8n').slice(
              0,
              500,
            ),
      },
    });
    await this.core.addEvent(
      leadId,
      ok ? 'dm_enviado' : 'dm_fallido',
      { error: ok ? null : (dm?.error ?? result.error) },
      'sistema',
    );
  }

  /** n8n BRE-13: respuesta pública al comentario de TikTok (sin enlaces, con el ref). */
  private async replyTiktok(
    commentId: string,
    leadId: string,
    videoId: string | null,
    externalCommentId: string,
    text: string,
  ): Promise<void> {
    const result = await this.n8n.call<Bre13Result>(
      'bre-13-responder-comentario-tiktok',
      {
        socialCommentId: commentId,
        videoId,
        commentId: externalCommentId,
        text,
      },
      30_000,
    );
    const ok = result.ok && result.data?.reply?.ok === true;
    await this.prisma.socialComment.update({
      where: { id: commentId },
      data: {
        status: ok ? CommentStatus.REPLIED : CommentStatus.REPLY_FAILED,
        repliedAt: ok ? new Date() : null,
        replyExternalId: result.data?.reply?.id ?? null,
        error: ok
          ? null
          : String(
              result.data?.reply?.error ??
                result.error ??
                'Sin respuesta de n8n',
            ).slice(0, 500),
      },
    });
    await this.core.addEvent(
      leadId,
      ok ? 'respuesta_tiktok' : 'respuesta_tiktok_fallida',
      { texto: text },
      'sistema',
    );
  }

  private setStatus(id: string, status: CommentStatus, error?: string) {
    return this.prisma.socialComment.update({
      where: { id },
      data: { status, error: error ?? null },
    });
  }

  private toDate(value: number | string | null | undefined): Date {
    if (typeof value === 'number')
      return new Date(value < 1e12 ? value * 1000 : value);
    const d = value ? new Date(value) : new Date();
    return Number.isNaN(d.getTime()) ? new Date() : d;
  }
}
