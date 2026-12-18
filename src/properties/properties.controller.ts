import { Controller, Get, Post, Body, Patch, Param, Delete, UseGuards, Query, BadRequestException, Req, Res } from '@nestjs/common';
import type { Response } from 'express';
import { PropertiesService } from './properties.service';
import { CreatePropertyDto } from './dto/create-property.dto';
import { UpdatePropertyDto } from './dto/update-property.dto';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { PermissionsGuard } from '../profiles/permissions.guard';
import { RequirePermission } from '../profiles/require-permission.decorator';
import { GeneratePropertyDescriptionsDto } from './dto/generate-property-descriptions.dto';
import { PropertyProposalService } from './property-proposal.service';

@Controller('properties')
export class PropertiesController {
  constructor(
    private readonly propertiesService: PropertiesService,
    private readonly proposalService: PropertyProposalService,
  ) { }

  private getUserId(req: any): string {
    return String(req?.user?.userId ?? '');
  }

  /** Resolves a Google Maps short/full URL and returns extracted lat/lng */
  @Get('resolve-maps-url')
  @RequirePermission('properties', 'create', { orActions: ['edit'] })
  @UseGuards(JwtAuthGuard, PermissionsGuard)
  async resolveMapsUrl(@Query('url') url: string) {
    if (!url) throw new BadRequestException('url query param is required');
    return this.propertiesService.resolveMapsUrl(url);
  }

  /** Genera con IA la descripción corta y larga pública con los datos del formulario (no guarda). */
  @Post('generate-descriptions')
  @RequirePermission('properties', 'create', { orActions: ['edit'] })
  @UseGuards(JwtAuthGuard, PermissionsGuard)
  generateDescriptions(@Body() dto: GeneratePropertyDescriptionsDto) {
    return this.propertiesService.generatePublicDescriptions(dto);
  }

  @Post()
  @RequirePermission('properties', 'create')
  @UseGuards(JwtAuthGuard, PermissionsGuard)
  create(@Body() createPropertyDto: CreatePropertyDto, @Req() req: any) {
    return this.propertiesService.create(createPropertyDto, this.getUserId(req));
  }

  @Get()
  @RequirePermission('properties', 'access')
  @UseGuards(JwtAuthGuard, PermissionsGuard)
  findAll() {
    return this.propertiesService.findAll();
  }

  @Get('public')
  findAllPublic() {
    return this.propertiesService.findAllPublic();
  }

  @Get('featured')
  findFeatured() {
    return this.propertiesService.findFeatured();
  }

  @Get('cities')
  @UseGuards(JwtAuthGuard, PermissionsGuard)
  findCities() {
    return this.propertiesService.findCities();
  }

  @Get('current-sequence')
  @UseGuards(JwtAuthGuard, PermissionsGuard)
  getCurrentSequence() {
    return this.propertiesService.getCurrentSequence();
  }

  @Get('public/:id')
  findOnePublic(@Param('id') id: string) {
    return this.propertiesService.findOnePublic(id);
  }

  /** PDF de propuesta de valor para el cliente (solo datos públicos, sin mapa ni redes). */
  @Get(':id/proposal-pdf')
  @RequirePermission('properties', 'print')
  @UseGuards(JwtAuthGuard, PermissionsGuard)
  async proposalPdf(
    @Param('id') id: string,
    @Query('clientId') clientId: string | undefined,
    @Res() res: Response,
  ) {
    const { buffer, fileName } = await this.proposalService.generate(
      id,
      clientId || undefined,
    );
    res.set({
      'Content-Type': 'application/pdf',
      'Content-Disposition': `inline; filename="${fileName}"`,
      'Content-Length': String(buffer.length),
      'Cache-Control': 'no-store',
    });
    res.end(buffer);
  }

  @Get(':id')
  @RequirePermission('properties', 'view', { orActions: ['edit'] })
  @UseGuards(JwtAuthGuard, PermissionsGuard)
  findOne(@Param('id') id: string) {
    return this.propertiesService.findOne(id);
  }

  @Patch(':id')
  @RequirePermission('properties', 'edit')
  @UseGuards(JwtAuthGuard, PermissionsGuard)
  update(@Param('id') id: string, @Body() updatePropertyDto: UpdatePropertyDto, @Req() req: any) {
    return this.propertiesService.update(id, updatePropertyDto, this.getUserId(req));
  }

  @Delete(':id')
  @RequirePermission('properties', 'delete')
  @UseGuards(JwtAuthGuard, PermissionsGuard)
  remove(@Param('id') id: string) {
    return this.propertiesService.remove(id);
  }
}
