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
  DmProperty,
  pickVariant,
  renderAmbiguousDm,
  renderDm,
  whatsappLink,
} from './comment-dm';

/** Comentario normalizado por n8n (BRE-10, Facebook Trigger con firma de Meta validada). */
export interface MetaCommentData {
  platform: 'FACEBOOK' | 'INSTAGRAM';
  commentId: string;
  /** FB: post_id · IG: media.id */
  postId: string | null;
  parentId?: string | null;
  text: string;
  authorId: string | null;
  authorName?: string | null;
  createdTime?: number | string | null;
  verb?: string | null;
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

type PropertyForDm = Prisma.PropertyGetPayload<{ select: typeof PROPERTY_FOR_DM }>;

const toDmProperty = (p: PropertyForDm): DmProperty => ({
  code: p.code,
  propertyType: p.propertyType,
  cityName: p.city?.name ?? null,
  referenceSector: p.referenceSector,
  landArea: Number(p.landArea) || null,
  constructionArea: Number(p.constructionArea) || null,
  price: Number(p.price) || 0,
  basicServices: p.hasBasicServices && Array.isArray(p.basicServices) ? (p.basicServices as string[]).map(String) : [],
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
  }

  async handle(event: IntegrationEvent): Promise<void | 'IGNORED'> {
    const data = event.payload as unknown as MetaCommentData;
    if (!data?.commentId || !data.text || (data.verb && data.verb !== 'add')) return 'IGNORED';
    const platform = data.platform === 'INSTAGRAM' ? SocialPlatform.INSTAGRAM : SocialPlatform.FACEBOOK;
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
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') return 'IGNORED';
      throw error;
    }

    // Meta solo permite la respuesta privada dentro de los 7 días posteriores al comentario.
    if (Date.now() - commentedAt.getTime() > windowDays * 86_400_000) {
      await this.setStatus(comment.id, CommentStatus.EXPIRED);
      return 'IGNORED';
    }

    const match = await this.matcher.matchComment(platform, data.postId, data.text);
    if (!match.propertyId && !match.ambiguousPropertyIds.length) {
      await this.setStatus(comment.id, CommentStatus.NO_MATCH);
      return;
    }

    const channel = platform === SocialPlatform.INSTAGRAM ? LeadChannel.INSTAGRAM_COMMENT : LeadChannel.FACEBOOK_COMMENT;
    if (!data.authorId) {
      await this.setStatus(comment.id, CommentStatus.IGNORED, 'Comentario sin autor identificable');
      return;
    }
    const identity = await this.core.upsertIdentity({
      kind: platform === SocialPlatform.INSTAGRAM ? IdentityKind.INSTAGRAM_IGSID : IdentityKind.FACEBOOK_USER,
      externalId: data.authorId,
      displayName: data.authorName ?? null,
      username: platform === SocialPlatform.INSTAGRAM ? data.authorName ?? null : null,
    });

    const property = match.propertyId
      ? await this.prisma.property.findUnique({ where: { id: match.propertyId }, select: PROPERTY_FOR_DM })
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
        data: { propertyId: property.id, socialPostId: lead.socialPostId ?? match.socialPostId },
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
      { plataforma: platform, comentario: data.text.slice(0, 300), via: match.via, keyword: match.keyword, ambiguo: match.ambiguousPropertyIds },
      'sistema',
    );

    const post = match.socialPostId
      ? await this.prisma.socialPost.findUnique({ where: { id: match.socialPostId } })
      : null;

    // Mensajes (solo texto). Si la palabra es ambigua: se pregunta cuál, sin adivinar.
    let dmText: string;
    if (property) {
      dmText = renderDm(post?.dmTemplate ?? settings?.defaultDmTemplate, {
        authorName: data.authorName ?? null,
        property: toDmProperty(property),
        link: whatsappLink(settings?.companyWaNumber, property.code, lead.refCode),
      });
    } else {
      const options = await this.prisma.property.findMany({
        where: { id: { in: match.ambiguousPropertyIds } },
        select: PROPERTY_FOR_DM,
      });
      dmText = renderAmbiguousDm(data.authorName ?? null, options.map(toDmProperty), whatsappLink(settings?.companyWaNumber, null, lead.refCode));
      await this.core.notifyOwnerOrAdmins(
        null,
        'Comentario en una publicación sin registrar',
        `"${data.text.slice(0, 80)}" en ${platform === SocialPlatform.INSTAGRAM ? 'Instagram' : 'Facebook'} coincide con ${options.map((o) => o.code).join(', ')}. Registra la publicación en su propiedad para responder con precisión.`,
        lead,
      );
    }
    const publicReply = pickVariant(post?.publicReplyVariants ?? settings?.publicReplyVariants, DEFAULT_PUBLIC_REPLIES);

    if (post && !post.autoReplyEnabled) {
      await this.setStatus(comment.id, CommentStatus.RECEIVED, 'Respuesta automática desactivada en la publicación');
    } else {
      await this.reply(comment.id, lead.id, platform, data.commentId, dmText, publicReply);
    }

    if (created) {
      await this.core.notifyOwnerOrAdmins(
        lead.assignedUserId,
        `Nuevo lead por comentario – ${platform === SocialPlatform.INSTAGRAM ? 'Instagram' : 'Facebook'}`,
        `${data.authorName ?? 'Alguien'} comentó "${data.text.slice(0, 80)}"${property ? ` en ${property.code}` : ''}.`,
        lead,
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
      { socialCommentId: commentId, platform, commentId: externalCommentId, dmText, publicReply },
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
        error: ok ? (pub && !pub.ok ? `Respuesta pública: ${pub.error ?? 'falló'}` : null) : String(dm?.error ?? result.error ?? 'Sin respuesta de n8n').slice(0, 500),
      },
    });
    await this.core.addEvent(leadId, ok ? 'dm_enviado' : 'dm_fallido', { error: ok ? null : dm?.error ?? result.error }, 'sistema');
  }

  private setStatus(id: string, status: CommentStatus, error?: string) {
    return this.prisma.socialComment.update({ where: { id }, data: { status, error: error ?? null } });
  }

  private toDate(value: number | string | null | undefined): Date {
    if (typeof value === 'number') return new Date(value < 1e12 ? value * 1000 : value);
    const d = value ? new Date(value) : new Date();
    return Number.isNaN(d.getTime()) ? new Date() : d;
  }
}
