import {
  Controller,
  Get,
  Post,
  Body,
  Patch,
  Param,
  Delete,
  UseGuards,
  Query,
  BadRequestException,
} from '@nestjs/common';
import { PropertyInterestsService } from './property-interests.service';
import { CreatePropertyInterestDto } from './dto/create-property-interest.dto';
import { UpdatePropertyInterestDto } from './dto/update-property-interest.dto';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { PermissionsGuard } from '../profiles/permissions.guard';
import { RequirePermission } from '../profiles/require-permission.decorator';
import { RecommendationFeedbackService } from './recommendation-feedback.service';

@Controller('property-interests')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@RequirePermission('properties', 'access')
export class PropertyInterestsController {
  constructor(
    private readonly service: PropertyInterestsService,
    private readonly feedbackService: RecommendationFeedbackService,
  ) {}

  /** Calificaciones activas (like / dislike) de las recomendaciones de una propiedad. */
  @Get('feedback')
  getFeedback(@Query('propertyId') propertyId?: string) {
    if (!propertyId) throw new BadRequestException('propertyId es requerido');
    return this.feedbackService.getActiveForProperty(propertyId);
  }

  /** Deshacer una calificación (eliminado lógico: queda en el histórico). */
  @Delete('feedback')
  clearFeedback(
    @Query('propertyId') propertyId?: string,
    @Query('clientId') clientId?: string,
  ) {
    if (!propertyId || !clientId)
      throw new BadRequestException('propertyId y clientId son requeridos');
    return this.feedbackService.clear(propertyId, clientId);
  }

  @Post()
  create(@Body() dto: CreatePropertyInterestDto) {
    return this.service.create(dto);
  }

  @Get()
  findAll(
    @Query('propertyId') propertyId?: string,
    @Query('clientId') clientId?: string,
  ) {
    if (propertyId) return this.service.findAllByProperty(propertyId);
    if (clientId) return this.service.findAllByClient(clientId);
    return [];
  }

  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.service.findOne(id);
  }

  @Patch(':id')
  update(@Param('id') id: string, @Body() dto: UpdatePropertyInterestDto) {
    return this.service.update(id, dto);
  }

  @Delete(':id')
  remove(@Param('id') id: string) {
    return this.service.remove(id);
  }
}
