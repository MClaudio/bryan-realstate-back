import { PaymentMethod, RegistryStatus } from '@prisma/client';
export declare class UpdatePaymentMethodDto {
    paymentMethod: PaymentMethod;
}
export declare class UpdateSaleStageDto {
    observation?: string | null;
    totalValue?: number | null;
    depositAmount?: number | null;
    registryStatus?: RegistryStatus | null;
    completed?: boolean;
}
