"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.STAGE_FIELDS = exports.STAGE_LABELS = exports.MANUAL_STAGES = exports.STAGES_BY_METHOD = exports.newSaleProcessCreate = exports.STAGE_ORDER = void 0;
exports.isStageComplete = isStageComplete;
exports.stageHasData = stageHasData;
exports.computeProgress = computeProgress;
const client_1 = require("@prisma/client");
exports.STAGE_ORDER = [
    client_1.SaleStage.Sena,
    client_1.SaleStage.Cooperativa,
    client_1.SaleStage.Municipio,
    client_1.SaleStage.Notaria,
    client_1.SaleStage.Registro,
];
exports.newSaleProcessCreate = {
    stages: { create: exports.STAGE_ORDER.map((stage) => ({ stage })) },
};
exports.STAGES_BY_METHOD = {
    Credito: exports.STAGE_ORDER,
    Efectivo: exports.STAGE_ORDER.filter((s) => s !== client_1.SaleStage.Cooperativa),
};
exports.MANUAL_STAGES = [client_1.SaleStage.Cooperativa, client_1.SaleStage.Municipio];
exports.STAGE_LABELS = {
    Sena: 'Seña',
    Cooperativa: 'Cooperativa',
    Municipio: 'Municipio',
    Notaria: 'Notaría',
    Registro: 'Registro de la Propiedad',
};
exports.STAGE_FIELDS = {
    Sena: ['observation', 'totalValue', 'depositAmount'],
    Cooperativa: ['observation', 'completed'],
    Municipio: ['observation', 'completed'],
    Notaria: ['observation'],
    Registro: ['observation', 'registryStatus'],
};
function isStageComplete(stage, v) {
    switch (stage) {
        case client_1.SaleStage.Sena:
            return (v.depositAmount ?? 0) > 0;
        case client_1.SaleStage.Notaria:
            return !!v.observation?.trim();
        case client_1.SaleStage.Cooperativa:
        case client_1.SaleStage.Municipio:
            return v.manualCompleted;
        case client_1.SaleStage.Registro:
            return v.registryStatus === client_1.RegistryStatus.Inscrita;
    }
}
function stageHasData(v) {
    return (!!v.observation?.trim() ||
        (v.depositAmount ?? 0) > 0 ||
        v.registryStatus !== null ||
        v.manualCompleted);
}
function computeProgress(method, stages) {
    const applicable = exports.STAGES_BY_METHOD[method];
    const done = stages.filter((s) => s.completed && applicable.includes(s.stage)).length;
    return Math.round((done / applicable.length) * 100);
}
//# sourceMappingURL=sale-process.rules.js.map