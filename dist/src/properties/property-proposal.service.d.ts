import { PrismaService } from '../prisma/prisma.service';
import { FilesService } from '../files/files.service';
export declare const proposalPropertySelect: {
    code: boolean;
    address: boolean;
    referenceSector: boolean;
    propertyType: boolean;
    constructionArea: boolean;
    landArea: boolean;
    constructionYears: boolean;
    zone: boolean;
    topography: boolean;
    cityTime: boolean;
    basicServices: boolean;
    features: boolean;
    publicShortDescription: boolean;
    publicLongDescription: boolean;
    price: boolean;
    city: {
        select: {
            name: boolean;
        };
    };
    files: {
        where: {
            fileType: "image";
        };
        orderBy: ({
            sortOrder: "asc";
            createdAt?: undefined;
        } | {
            createdAt: "asc";
            sortOrder?: undefined;
        })[];
        select: {
            file: {
                select: {
                    id: boolean;
                    path: boolean;
                };
            };
        };
    };
};
export interface ProposalData {
    companyName: string;
    companyPhone?: string | null;
    companyEmail?: string | null;
    logo?: Buffer | null;
    code: string;
    title: string;
    subtitle?: string | null;
    price: number;
    shortDescription?: string | null;
    description?: string | null;
    characteristics: {
        label: string;
        value: string;
    }[];
    indicators: {
        label: string;
        value: string;
    }[];
    services: string[];
    clientName?: string | null;
    coverImage?: Buffer | null;
    galleryImages: Buffer[];
    issuedAt: Date;
}
export declare class PropertyProposalService {
    private readonly prisma;
    private readonly filesService;
    private readonly logger;
    constructor(prisma: PrismaService, filesService: FilesService);
    generate(id: string, clientId?: string): Promise<{
        buffer: Buffer;
        fileName: string;
    }>;
    private loadPhoto;
    private loadLogo;
}
export declare function buildProposalPdf(data: ProposalData, options?: {
    compress?: boolean;
}): Promise<Buffer>;
