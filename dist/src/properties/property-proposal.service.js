"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
var PropertyProposalService_1;
Object.defineProperty(exports, "__esModule", { value: true });
exports.PropertyProposalService = exports.proposalPropertySelect = void 0;
exports.buildProposalPdf = buildProposalPdf;
const common_1 = require("@nestjs/common");
const pdfkit_1 = __importDefault(require("pdfkit"));
const sharp_1 = __importDefault(require("sharp"));
const prisma_service_1 = require("../prisma/prisma.service");
const files_service_1 = require("../files/files.service");
exports.proposalPropertySelect = {
    code: true,
    address: true,
    referenceSector: true,
    propertyType: true,
    constructionArea: true,
    landArea: true,
    constructionYears: true,
    zone: true,
    topography: true,
    cityTime: true,
    basicServices: true,
    features: true,
    publicShortDescription: true,
    publicLongDescription: true,
    price: true,
    city: { select: { name: true } },
    files: {
        where: { fileType: 'image' },
        orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
        select: { file: { select: { id: true, path: true } } },
    },
};
const MAX_IMAGES = 24;
const IMAGE_CONCURRENCY = 4;
const PROPERTY_TYPE_LABELS = {
    Casa: 'Casa',
    Terreno: 'Terreno',
    Casa_y_terreno: 'Casa y terreno',
    Departamento: 'Departamento',
    Finca: 'Finca',
    Lote: 'Lote',
};
const ZONE_LABELS = {
    Rural: 'Rural',
    Urbano: 'Urbano',
    Urbanizacion: 'Urbanización',
};
const COLORS = {
    text: '#1f2937',
    muted: '#6b7280',
    accent: '#1e3a5f',
    rule: '#d1d5db',
    soft: '#f3f4f6',
    white: '#ffffff',
};
const PAGE_MARGIN = 50;
const FOOTER_SPACE = 30;
const money = (value, decimals = 0) => new Intl.NumberFormat('es-EC', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: decimals,
    maximumFractionDigits: 2,
}).format(value);
const area = (value) => `${new Intl.NumberFormat('es-EC', { maximumFractionDigits: 2 }).format(value)} m²`;
const parseServices = (raw) => {
    let list = raw;
    if (typeof raw === 'string') {
        try {
            list = JSON.parse(raw);
        }
        catch {
            list = [];
        }
    }
    return Array.isArray(list)
        ? list.map((s) => String(s).trim()).filter(Boolean)
        : [];
};
async function mapLimit(items, limit, fn) {
    const results = new Array(items.length);
    let next = 0;
    const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
        while (next < items.length) {
            const i = next++;
            results[i] = await fn(items[i]);
        }
    });
    await Promise.all(workers);
    return results;
}
let PropertyProposalService = PropertyProposalService_1 = class PropertyProposalService {
    prisma;
    filesService;
    logger = new common_1.Logger(PropertyProposalService_1.name);
    constructor(prisma, filesService) {
        this.prisma = prisma;
        this.filesService = filesService;
    }
    async generate(id, clientId) {
        const property = await this.prisma.property.findFirst({
            where: { id, deletedAt: null },
            select: exports.proposalPropertySelect,
        });
        if (!property)
            throw new common_1.NotFoundException(`Property with ID ${id} not found`);
        let clientName = null;
        if (clientId) {
            const client = await this.prisma.client.findUnique({
                where: { id: clientId },
                select: { firstName: true, lastName: true },
            });
            if (!client)
                throw new common_1.NotFoundException(`Client with ID ${clientId} not found`);
            clientName = `${client.firstName} ${client.lastName}`.trim();
        }
        const config = await this.prisma.configuration.findFirst({
            select: {
                companyName: true,
                phone: true,
                email: true,
                logo: { select: { id: true, path: true } },
            },
        });
        const imageFiles = property.files.slice(0, MAX_IMAGES).map((pf) => pf.file);
        const [logo, images] = await Promise.all([
            config?.logo ? this.loadLogo(config.logo) : Promise.resolve(null),
            mapLimit(imageFiles, IMAGE_CONCURRENCY, (file) => this.loadPhoto(file)),
        ]);
        const photos = images.filter((b) => !!b);
        const price = Number(property.price);
        const landArea = Number(property.landArea);
        const constructionArea = Number(property.constructionArea);
        const typeLabel = PROPERTY_TYPE_LABELS[property.propertyType] ??
            String(property.propertyType);
        const cityName = property.city?.name ?? null;
        const location = [property.address, property.referenceSector, cityName]
            .filter(Boolean)
            .join(', ');
        const characteristics = [
            { label: 'Tipo de propiedad', value: typeLabel },
            { label: 'Ubicación', value: location },
            { label: 'Área de terreno', value: landArea > 0 ? area(landArea) : '' },
            {
                label: 'Área de construcción',
                value: constructionArea > 0 ? area(constructionArea) : '',
            },
            {
                label: 'Años de construcción',
                value: Number(property.constructionYears) > 0
                    ? String(property.constructionYears)
                    : '',
            },
            {
                label: 'Zona',
                value: ZONE_LABELS[property.zone] ?? String(property.zone ?? ''),
            },
            { label: 'Topografía', value: String(property.topography ?? '') },
            {
                label: 'Tiempo a la ciudad',
                value: Number(property.cityTime) > 0 ? `${property.cityTime} minutos` : '',
            },
        ].filter((row) => row.value);
        const indicators = [];
        if (price > 0 && landArea > 0)
            indicators.push({
                label: 'Precio por m² de terreno',
                value: money(price / landArea, 2),
            });
        if (price > 0 && constructionArea > 0) {
            indicators.push({
                label: 'Precio por m² de construcción',
                value: money(price / constructionArea, 2),
            });
        }
        const freeLand = landArea - constructionArea;
        if (constructionArea > 0 && freeLand > 0) {
            indicators.push({
                label: 'Área libre de terreno',
                value: area(freeLand),
            });
        }
        const buffer = await buildProposalPdf({
            companyName: config?.companyName ?? '',
            companyPhone: config?.phone,
            companyEmail: config?.email,
            logo,
            code: property.code,
            title: cityName ? `${typeLabel} en ${cityName}` : typeLabel,
            subtitle: property.referenceSector
                ? `Sector ${property.referenceSector}`
                : property.address,
            price,
            shortDescription: property.publicShortDescription,
            description: property.publicLongDescription || property.features,
            characteristics,
            indicators,
            services: parseServices(property.basicServices),
            clientName,
            coverImage: photos[0] ?? null,
            galleryImages: photos.slice(1),
            issuedAt: new Date(),
        });
        const safeCode = String(property.code).replace(/[^\w.-]+/g, '_');
        return { buffer, fileName: `Propuesta-${safeCode}.pdf` };
    }
    async loadPhoto(file) {
        const raw = await this.filesService.getFileBuffer(file);
        if (!raw)
            return null;
        try {
            return await (0, sharp_1.default)(raw)
                .rotate()
                .resize(1500, 1000, { fit: 'cover' })
                .jpeg({ quality: 78 })
                .toBuffer();
        }
        catch (e) {
            this.logger.warn(`[proposal] image ${file.id} skipped: ${e instanceof Error ? e.message : String(e)}`);
            return null;
        }
    }
    async loadLogo(file) {
        const raw = await this.filesService.getFileBuffer(file);
        if (!raw)
            return null;
        try {
            return await (0, sharp_1.default)(raw)
                .resize({ height: 200, withoutEnlargement: true })
                .png()
                .toBuffer();
        }
        catch (e) {
            this.logger.warn(`[proposal] logo ${file.id} skipped: ${e instanceof Error ? e.message : String(e)}`);
            return null;
        }
    }
};
exports.PropertyProposalService = PropertyProposalService;
exports.PropertyProposalService = PropertyProposalService = PropertyProposalService_1 = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService,
        files_service_1.FilesService])
], PropertyProposalService);
function buildProposalPdf(data, options = {}) {
    return new Promise((resolve, reject) => {
        const doc = new pdfkit_1.default({
            size: 'A4',
            margin: PAGE_MARGIN,
            bufferPages: true,
            compress: options.compress ?? true,
            info: {
                Title: `Propuesta ${data.code}`,
                Subject: data.title,
                ...(data.companyName ? { Author: data.companyName } : {}),
            },
        });
        const chunks = [];
        doc.on('data', (c) => chunks.push(c));
        doc.on('end', () => resolve(Buffer.concat(chunks)));
        doc.on('error', reject);
        const left = PAGE_MARGIN;
        const width = doc.page.width - PAGE_MARGIN * 2;
        const bottom = () => doc.page.height - PAGE_MARGIN - FOOTER_SPACE;
        const ensureSpace = (needed) => {
            if (doc.y + needed > bottom())
                doc.addPage();
        };
        const heading = (text) => {
            ensureSpace(60);
            doc.moveDown(0.6);
            doc
                .font('Helvetica-Bold')
                .fontSize(13)
                .fillColor(COLORS.accent)
                .text(text, left, doc.y, { width });
            const y = doc.y + 4;
            doc
                .moveTo(left, y)
                .lineTo(left + width, y)
                .lineWidth(0.7)
                .strokeColor(COLORS.rule)
                .stroke();
            doc.y = y + 10;
        };
        const paragraph = (text, size = 10.5) => {
            doc
                .font('Helvetica')
                .fontSize(size)
                .fillColor(COLORS.text)
                .text(text.trim(), left, doc.y, {
                width,
                align: 'justify',
                lineGap: 3,
            });
        };
        let headerBottom = PAGE_MARGIN;
        if (data.logo) {
            try {
                doc.image(data.logo, left, PAGE_MARGIN, { fit: [140, 50] });
                headerBottom = PAGE_MARGIN + 50;
            }
            catch {
            }
        }
        if (data.companyName) {
            doc
                .font('Helvetica-Bold')
                .fontSize(11)
                .fillColor(COLORS.text)
                .text(data.companyName, left, PAGE_MARGIN + 8, {
                width,
                align: 'right',
            });
            headerBottom = Math.max(headerBottom, doc.y);
        }
        const contactLine = [data.companyPhone, data.companyEmail]
            .filter(Boolean)
            .join('   |   ');
        if (contactLine) {
            doc
                .font('Helvetica')
                .fontSize(9)
                .fillColor(COLORS.muted)
                .text(contactLine, left, doc.y + 2, { width, align: 'right' });
            headerBottom = Math.max(headerBottom, doc.y);
        }
        const ruleY = headerBottom + 12;
        doc
            .moveTo(left, ruleY)
            .lineTo(left + width, ruleY)
            .lineWidth(0.7)
            .strokeColor(COLORS.rule)
            .stroke();
        doc
            .font('Helvetica-Bold')
            .fontSize(9.5)
            .fillColor(COLORS.accent)
            .text('PROPUESTA', left, ruleY + 22, {
            width,
            characterSpacing: 2,
        });
        if (data.clientName) {
            doc
                .font('Helvetica-Oblique')
                .fontSize(10)
                .fillColor(COLORS.muted)
                .text('Elaborada exclusivamente para', left, doc.y + 8, { width });
            doc
                .font('Helvetica-Bold')
                .fontSize(16)
                .fillColor(COLORS.accent)
                .text(data.clientName, left, doc.y + 2, { width });
        }
        doc
            .font('Helvetica-Bold')
            .fontSize(24)
            .fillColor(COLORS.text)
            .text(data.title, left, doc.y + 6, { width });
        if (data.subtitle) {
            doc
                .font('Helvetica')
                .fontSize(12)
                .fillColor(COLORS.muted)
                .text(data.subtitle, left, doc.y + 2, { width });
        }
        let y = doc.y + 16;
        if (data.coverImage) {
            const imgHeight = Math.round(width / 1.5);
            doc.image(data.coverImage, left, y, { width, height: imgHeight });
            y += imgHeight;
        }
        const bandHeight = 74;
        doc.rect(left, y, width, bandHeight).fill(COLORS.accent);
        doc
            .font('Helvetica')
            .fontSize(9)
            .fillColor(COLORS.white)
            .text('PRECIO', left + 20, y + 16, { characterSpacing: 1.5 });
        doc
            .font('Helvetica-Bold')
            .fontSize(26)
            .fillColor(COLORS.white)
            .text(money(data.price), left + 20, y + 30);
        doc
            .font('Helvetica')
            .fontSize(9)
            .fillColor(COLORS.white)
            .text(`Código ${data.code}`, left, y + 22, {
            width: width - 20,
            align: 'right',
        })
            .text(`Emitida el ${data.issuedAt.toLocaleDateString('es-EC', { day: '2-digit', month: 'long', year: 'numeric' })}`, left, doc.y + 4, { width: width - 20, align: 'right' });
        doc.y = y + bandHeight + 18;
        if (data.shortDescription) {
            doc
                .font('Helvetica-Oblique')
                .fontSize(11.5)
                .fillColor(COLORS.text)
                .text(data.shortDescription.trim(), left, doc.y, {
                width,
                align: 'justify',
                lineGap: 3,
            });
        }
        doc.addPage();
        doc.y = PAGE_MARGIN;
        if (data.characteristics.length) {
            heading('Características principales');
            const labelWidth = 170;
            const valueWidth = width - labelWidth - 24;
            data.characteristics.forEach((row, i) => {
                doc.font('Helvetica-Bold').fontSize(10);
                const h = Math.max(doc.heightOfString(row.value, { width: valueWidth }), 12) +
                    12;
                ensureSpace(h);
                const rowY = doc.y;
                if (i % 2 === 0)
                    doc.rect(left, rowY, width, h).fill(COLORS.soft);
                doc
                    .font('Helvetica')
                    .fontSize(10)
                    .fillColor(COLORS.muted)
                    .text(row.label, left + 12, rowY + 6, { width: labelWidth });
                doc
                    .font('Helvetica-Bold')
                    .fontSize(10)
                    .fillColor(COLORS.text)
                    .text(row.value, left + 12 + labelWidth, rowY + 6, {
                    width: valueWidth,
                });
                doc.y = rowY + h;
            });
        }
        if (data.indicators.length) {
            heading('Indicadores de valor');
            const gap = 12;
            const boxWidth = (width - gap * (data.indicators.length - 1)) / data.indicators.length;
            const boxHeight = 58;
            ensureSpace(boxHeight);
            const boxY = doc.y;
            data.indicators.forEach((ind, i) => {
                const x = left + i * (boxWidth + gap);
                doc.rect(x, boxY, boxWidth, boxHeight).fill(COLORS.soft);
                doc.rect(x, boxY, 3, boxHeight).fill(COLORS.accent);
                doc
                    .font('Helvetica')
                    .fontSize(8.5)
                    .fillColor(COLORS.muted)
                    .text(ind.label, x + 14, boxY + 12, { width: boxWidth - 24 });
                doc
                    .font('Helvetica-Bold')
                    .fontSize(14)
                    .fillColor(COLORS.text)
                    .text(ind.value, x + 14, boxY + 30, { width: boxWidth - 24 });
            });
            doc.y = boxY + boxHeight + 4;
        }
        if (data.services.length) {
            heading('Servicios básicos');
            const colWidth = width / 2;
            const rows = Math.ceil(data.services.length / 2);
            for (let r = 0; r < rows; r++) {
                ensureSpace(18);
                const rowY = doc.y;
                [data.services[r * 2], data.services[r * 2 + 1]].forEach((service, c) => {
                    if (!service)
                        return;
                    doc
                        .font('Helvetica')
                        .fontSize(10.5)
                        .fillColor(COLORS.text)
                        .text(`•  ${service}`, left + c * colWidth, rowY, {
                        width: colWidth - 10,
                    });
                });
                doc.y = rowY + 18;
            }
        }
        if (data.description) {
            heading('Descripción');
            paragraph(data.description);
        }
        if (data.galleryImages.length) {
            const gap = 14;
            const cellWidth = (width - gap) / 2;
            const cellHeight = Math.round(cellWidth / 1.5);
            ensureSpace(cellHeight + 70);
            heading('Galería');
            let col = 0;
            data.galleryImages.forEach((img) => {
                if (col === 0 && doc.y + cellHeight > bottom()) {
                    doc.addPage();
                    doc.y = PAGE_MARGIN;
                }
                const rowY = doc.y;
                doc.image(img, left + col * (cellWidth + gap), rowY, {
                    width: cellWidth,
                    height: cellHeight,
                });
                col = (col + 1) % 2;
                doc.y = col === 0 ? rowY + cellHeight + gap : rowY;
            });
            if (col === 1)
                doc.y += cellHeight + gap;
        }
        const companyLines = [
            data.companyName,
            data.companyPhone,
            data.companyEmail,
        ].filter(Boolean);
        if (companyLines.length) {
            ensureSpace(100);
            heading('Contacto');
            companyLines.forEach((line, i) => {
                doc
                    .font(i === 0 ? 'Helvetica-Bold' : 'Helvetica')
                    .fontSize(10.5)
                    .fillColor(COLORS.text)
                    .text(line, left, doc.y + 3, { width });
            });
        }
        ensureSpace(30);
        doc
            .font('Helvetica-Oblique')
            .fontSize(8.5)
            .fillColor(COLORS.muted)
            .text('Precio sujeto a disponibilidad y a cambios sin previo aviso. Información referencial.', left, doc.y + 20, { width });
        const range = doc.bufferedPageRange();
        for (let i = range.start; i < range.start + range.count; i++) {
            doc.switchToPage(i);
            const savedBottom = doc.page.margins.bottom;
            doc.page.margins.bottom = 0;
            const footerY = doc.page.height - PAGE_MARGIN + 10;
            doc
                .moveTo(left, footerY - 8)
                .lineTo(left + width, footerY - 8)
                .lineWidth(0.5)
                .strokeColor(COLORS.rule)
                .stroke();
            const leftText = [data.companyName, `Propuesta ${data.code}`]
                .filter(Boolean)
                .join('  ·  ');
            doc
                .font('Helvetica')
                .fontSize(8)
                .fillColor(COLORS.muted)
                .text(leftText, left, footerY, { width: width / 2, lineBreak: false })
                .text(`Página ${i - range.start + 1} de ${range.count}`, left + width / 2, footerY, {
                width: width / 2,
                align: 'right',
                lineBreak: false,
            });
            doc.page.margins.bottom = savedBottom;
        }
        doc.end();
    });
}
//# sourceMappingURL=property-proposal.service.js.map