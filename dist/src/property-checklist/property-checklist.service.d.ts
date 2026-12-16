import { PrismaService } from '../prisma/prisma.service';
import { UpdateChecklistItemDto } from './dto/update-checklist-item.dto';
export declare class PropertyChecklistService {
    private prisma;
    constructor(prisma: PrismaService);
    private ensureProperty;
    findByProperty(propertyId: string): Promise<{
        Comprador: {
            key: string;
            label: string;
            checked: boolean;
            checkedAt: Date | null;
            checkedBy: {
                id: string;
                firstName: string;
                lastName: string;
            } | null;
        }[];
        Vendedor: {
            key: string;
            label: string;
            checked: boolean;
            checkedAt: Date | null;
            checkedBy: {
                id: string;
                firstName: string;
                lastName: string;
            } | null;
        }[];
    }>;
    updateItem(propertyId: string, dto: UpdateChecklistItemDto, userId: string): Promise<{
        side: import("@prisma/client").$Enums.ProcessType;
        key: string;
        checked: boolean;
        checkedAt: Date | null;
        checkedBy: {
            id: string;
            firstName: string;
            lastName: string;
        } | null;
    }>;
}
