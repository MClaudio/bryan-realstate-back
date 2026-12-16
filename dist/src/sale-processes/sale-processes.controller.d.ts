import { SaleStage } from '@prisma/client';
import { SaleProcessesService } from './sale-processes.service';
import { UpdatePaymentMethodDto, UpdateSaleStageDto } from './dto/update-sale-process.dto';
interface AuthenticatedRequest {
    user: {
        userId: string;
    };
}
export declare class SaleProcessesController {
    private readonly saleProcessesService;
    constructor(saleProcessesService: SaleProcessesService);
    findAll(): Promise<{
        propertyId: string;
        code: string;
        address: string;
        cityName: string | null;
        suggestedTotalValue: number;
        paymentMethod: import("@prisma/client").$Enums.PaymentMethod;
        progress: number;
        stages: {
            stage: import("@prisma/client").$Enums.SaleStage;
            label: string;
            applies: boolean;
            completed: boolean;
            completedAt: Date | null;
            completedBy: {
                id: string;
                firstName: string;
                lastName: string;
            } | null;
            hasData: boolean;
            observation: string | null;
            totalValue: number | null;
            depositAmount: number | null;
            balance: number | null;
            registryStatus: import("@prisma/client").$Enums.RegistryStatus | null;
        }[];
    }[]>;
    findOne(propertyId: string): Promise<{
        propertyId: string;
        code: string;
        address: string;
        cityName: string | null;
        suggestedTotalValue: number;
        paymentMethod: import("@prisma/client").$Enums.PaymentMethod;
        progress: number;
        stages: {
            stage: import("@prisma/client").$Enums.SaleStage;
            label: string;
            applies: boolean;
            completed: boolean;
            completedAt: Date | null;
            completedBy: {
                id: string;
                firstName: string;
                lastName: string;
            } | null;
            hasData: boolean;
            observation: string | null;
            totalValue: number | null;
            depositAmount: number | null;
            balance: number | null;
            registryStatus: import("@prisma/client").$Enums.RegistryStatus | null;
        }[];
    }>;
    updatePaymentMethod(propertyId: string, dto: UpdatePaymentMethodDto): Promise<{
        propertyId: string;
        code: string;
        address: string;
        cityName: string | null;
        suggestedTotalValue: number;
        paymentMethod: import("@prisma/client").$Enums.PaymentMethod;
        progress: number;
        stages: {
            stage: import("@prisma/client").$Enums.SaleStage;
            label: string;
            applies: boolean;
            completed: boolean;
            completedAt: Date | null;
            completedBy: {
                id: string;
                firstName: string;
                lastName: string;
            } | null;
            hasData: boolean;
            observation: string | null;
            totalValue: number | null;
            depositAmount: number | null;
            balance: number | null;
            registryStatus: import("@prisma/client").$Enums.RegistryStatus | null;
        }[];
    }>;
    updateStage(propertyId: string, stage: SaleStage, dto: UpdateSaleStageDto, req: AuthenticatedRequest): Promise<{
        propertyId: string;
        code: string;
        address: string;
        cityName: string | null;
        suggestedTotalValue: number;
        paymentMethod: import("@prisma/client").$Enums.PaymentMethod;
        progress: number;
        stages: {
            stage: import("@prisma/client").$Enums.SaleStage;
            label: string;
            applies: boolean;
            completed: boolean;
            completedAt: Date | null;
            completedBy: {
                id: string;
                firstName: string;
                lastName: string;
            } | null;
            hasData: boolean;
            observation: string | null;
            totalValue: number | null;
            depositAmount: number | null;
            balance: number | null;
            registryStatus: import("@prisma/client").$Enums.RegistryStatus | null;
        }[];
    }>;
}
export {};
