import { PaymentMethod, SaleStage } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { UpdateSaleStageDto } from './dto/update-sale-process.dto';
export declare class SaleProcessesService {
    private prisma;
    constructor(prisma: PrismaService);
    private serialize;
    private getProperty;
    private ensureProcess;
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
    updatePaymentMethod(propertyId: string, paymentMethod: PaymentMethod): Promise<{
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
    updateStage(propertyId: string, stage: SaleStage, dto: UpdateSaleStageDto, userId: string): Promise<{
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
