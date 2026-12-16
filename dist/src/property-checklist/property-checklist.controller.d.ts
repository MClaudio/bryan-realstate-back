import { PropertyChecklistService } from './property-checklist.service';
import { UpdateChecklistItemDto } from './dto/update-checklist-item.dto';
interface AuthenticatedRequest {
    user: {
        userId: string;
    };
}
export declare class PropertyChecklistController {
    private readonly checklistService;
    constructor(checklistService: PropertyChecklistService);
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
    updateItem(propertyId: string, dto: UpdateChecklistItemDto, req: AuthenticatedRequest): Promise<{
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
export {};
