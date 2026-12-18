import { Controller, Get, NotFoundException, Param, Req, Res } from '@nestjs/common'
import { FilesService } from './files.service'

/** Sin sesión: solo el logo y las imágenes de propiedades publicadas (ver FilesService.isPubliclyVisible). */
@Controller('public/files')
export class PublicFilesController {
  constructor(private readonly filesService: FilesService) {}

  @Get(':id')
  async redirectToUrl(@Param('id') id: string, @Req() req: any, @Res() res: any) {
    if (!(await this.filesService.isPubliclyVisible(id))) throw new NotFoundException()
    const { url } = await this.filesService.getUrl(id, req)
    return res.redirect(url)
  }
}
