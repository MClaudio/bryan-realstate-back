"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.propertyInclude = void 0;
exports.propertyInclude = {
    city: {
        select: {
            id: true,
            name: true,
        },
    },
    advisor: {
        select: {
            id: true,
            firstName: true,
            lastName: true,
        },
    },
    negotiationClient: {
        select: {
            id: true,
            firstName: true,
            lastName: true,
            phone: true,
        },
    },
    files: {
        orderBy: [
            { sortOrder: 'asc' },
            { createdAt: 'asc' },
        ],
        include: {
            file: true,
        },
    },
};
//# sourceMappingURL=property-include.js.map