import { Controller, Get, Post, Param, Delete, UseGuards, UseInterceptors, UploadedFile, Body, BadRequestException, Req, Logger } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { FilesService } from './files.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { PermissionsGuard } from '../profiles/permissions.guard';
import { RequirePermission } from '../profiles/require-permission.decorator';
import * as multer from 'multer';
import * as path from 'path';
import * as fs from 'fs';
import { v4 as uuidv4 } from 'uuid';
import { UPLOAD_REJECTED_MESSAGE, uploadTypeOf } from './upload-policy';

const DEFAULT_MAX_FILE_SIZE_MB = 10;
const getMaxFileSizeBytes = (): number => {
  const raw = process.env.MAX_UPLOAD_MB;
  const mb = raw ? Number.parseInt(raw, 10) : NaN;
  const safe = Number.isFinite(mb) && mb > 0 ? mb : DEFAULT_MAX_FILE_SIZE_MB;
  return safe * 1024 * 1024;
};

const tmpDir = path.join(process.cwd(), '.tmp', 'multer');
try { fs.mkdirSync(tmpDir, { recursive: true }); } catch { /* noop */ }

@Controller('files')
export class FilesController {
  private readonly logger = new Logger(FilesController.name);
  constructor(private readonly filesService: FilesService) { }

  /**
   * Diagnóstico de la configuración S3. Requiere sesión y acceso a Configuración
   * (revela bucket, región y rutas del servidor). No expone secretos.
   */
  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @RequirePermission('configuration', 'access')
  @Get('s3-diag')
  s3Diag() {
    try {
      return this.filesService.getS3Diagnostic();
    } catch (e: any) {
      this.logger.error(`s3-diag error: ${e?.name ?? 'Error'}: ${e?.message || String(e)}`);
      return {
        ok: false,
        error: e?.message || String(e),
        hint: 'See backend logs. Check FilesService constructor throwed?',
      };
    }
  }

  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @RequirePermission('files', 'create', {
    orAny: [['properties', 'create'], ['properties', 'edit'], ['configuration', 'edit'], ['processes', 'create'], ['processes', 'edit']],
  })
  @Post('upload')
  @UseInterceptors(
    FileInterceptor('file', {
      storage: multer.diskStorage({
      destination: (_req, _file, cb) => cb(null, tmpDir),
      filename: (_req, file, cb) => {
        const ext = (file.originalname.split('.').pop() || 'bin').replace(/[^a-z0-9]/gi, '');
        cb(null, `${uuidv4()}.${ext}`);
      },
    }),
      fileFilter: (_req, file, cb) => {
        if (!uploadTypeOf(file.originalname)) return cb(new BadRequestException(UPLOAD_REJECTED_MESSAGE), false);
        cb(null, true);
      },
      limits: {
        fileSize: getMaxFileSizeBytes(),
        fields: 10,
        headerPairs: 200,
      },
    }),
  )
  uploadFile(
    @UploadedFile() file: Express.Multer.File,
    @Body('description') description?: string,
    @Req() req?: any,
  ) {
    const t0 = Date.now();
    const bufferLen = (file && !file.path && Buffer.isBuffer(file.buffer)) ? file.buffer.length : null;
    this.logger.debug(
      `[uploadFile.ctrl] received Multer file at t=${Date.now() - t0}ms original=${file?.originalname} size=${file?.size}B type=${file?.mimetype} path=${file?.path ?? '(no disk path)'} bufferLen=${bufferLen ?? 'N/A'} content-length=${req?.headers?.['content-length'] ?? '?'}B`,
    );
    if (!file) throw new BadRequestException('No file provided');
    // Return the record WITH presigned URL / placeholder already enriched so the
    // frontend doesn't need a second GET /files/:id/url roundtrip.
    return this.filesService.uploadFile(file, description).then((record) => this.filesService.enrichFile(record));
  }

  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @Get()
  @RequirePermission('files', 'access')
  findAll() {
    return this.filesService.findAll();
  }

  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @Get(':id')
  @RequirePermission('files', 'access', { orAny: [['properties', 'access'], ['processes', 'access'], ['configuration', 'access']] })
  findOne(@Param('id') id: string) {
    return this.filesService.findOne(id);
  }

  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @Get(':id/url')
  @RequirePermission('files', 'access', { orAny: [['properties', 'access'], ['processes', 'access'], ['configuration', 'access']] })
  getUrl(@Param('id') id: string, @Req() req: any) {
    return this.filesService.getUrl(id, req);
  }

  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @Delete(':id')
  @RequirePermission('files', 'delete')
  remove(@Param('id') id: string) {
    return this.filesService.remove(id);
  }
}
