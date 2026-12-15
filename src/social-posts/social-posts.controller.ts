import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseEnumPipe,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { SocialPlatform } from '@prisma/client';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { PermissionsGuard } from '../profiles/permissions.guard';
import { RequirePermission } from '../profiles/require-permission.decorator';
import {
  CreateSocialPostDto,
  ListSocialPostsQuery,
  PropertyKeywordsDto,
  TestMatchDto,
  UpdateSocialPostDto,
} from './dto/social-post.dto';
import { SocialPostsService } from './social-posts.service';

type AuthReq = { user?: { userId?: string } };

/** Módulo "Publicaciones": publicaciones con palabra clave por propiedad. */
@Controller('social-posts')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class SocialPostsController {
  constructor(private readonly posts: SocialPostsService) {}

  @Get()
  @RequirePermission('social_posts', 'access')
  list(@Query() query: ListSocialPostsQuery) {
    return this.posts.list(query);
  }

  @Get('recent')
  @RequirePermission('social_posts', 'create', { orActions: ['edit'] })
  recent(@Query('platform', new ParseEnumPipe(SocialPlatform)) platform: SocialPlatform) {
    return this.posts.recent(platform);
  }

  @Post('test-match')
  @RequirePermission('social_posts', 'access')
  testMatch(@Body() dto: TestMatchDto) {
    return this.posts.testMatch(dto);
  }

  @Post('migrate-property-urls')
  @RequirePermission('social_posts', 'create')
  migrate(@Req() req: AuthReq) {
    return this.posts.migratePropertyUrls(req.user?.userId ?? null);
  }

  @Get('property/:propertyId/keywords')
  @RequirePermission('social_posts', 'access')
  getKeywords(@Param('propertyId', new ParseUUIDPipe()) propertyId: string) {
    return this.posts.getPropertyKeywords(propertyId);
  }

  @Put('property/:propertyId/keywords')
  @RequirePermission('social_posts', 'edit', { orActions: ['create'] })
  setKeywords(
    @Param('propertyId', new ParseUUIDPipe()) propertyId: string,
    @Body() dto: PropertyKeywordsDto,
  ) {
    return this.posts.setPropertyKeywords(propertyId, dto.keywords);
  }

  @Post()
  @RequirePermission('social_posts', 'create')
  create(@Req() req: AuthReq, @Body() dto: CreateSocialPostDto) {
    return this.posts.create(dto, req.user?.userId ?? null);
  }

  @Patch(':id')
  @RequirePermission('social_posts', 'edit')
  update(@Param('id', new ParseUUIDPipe()) id: string, @Body() dto: UpdateSocialPostDto) {
    return this.posts.update(id, dto);
  }

  @Delete(':id')
  @RequirePermission('social_posts', 'delete')
  remove(@Param('id', new ParseUUIDPipe()) id: string) {
    return this.posts.remove(id);
  }
}
