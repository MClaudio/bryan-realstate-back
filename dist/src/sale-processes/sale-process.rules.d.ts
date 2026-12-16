import { PaymentMethod, RegistryStatus, SaleStage } from '@prisma/client';
export declare const STAGE_ORDER: SaleStage[];
export declare const newSaleProcessCreate: {
    stages: {
        create: {
            stage: import("@prisma/client").$Enums.SaleStage;
        }[];
    };
};
export declare const STAGES_BY_METHOD: Record<PaymentMethod, SaleStage[]>;
export declare const MANUAL_STAGES: SaleStage[];
export declare const STAGE_LABELS: Record<SaleStage, string>;
export declare const STAGE_FIELDS: Record<SaleStage, string[]>;
export interface StageValues {
    observation: string | null;
    totalValue: number | null;
    depositAmount: number | null;
    registryStatus: RegistryStatus | null;
    manualCompleted: boolean;
}
export declare function isStageComplete(stage: SaleStage, v: StageValues): boolean;
export declare function stageHasData(v: StageValues): boolean;
export declare function computeProgress(method: PaymentMethod, stages: Array<{
    stage: SaleStage;
    completed: boolean;
}>): number;
