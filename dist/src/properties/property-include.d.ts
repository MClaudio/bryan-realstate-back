export declare const propertyInclude: {
    city: {
        select: {
            id: boolean;
            name: boolean;
        };
    };
    advisor: {
        select: {
            id: boolean;
            firstName: boolean;
            lastName: boolean;
        };
    };
    negotiationClient: {
        select: {
            id: boolean;
            firstName: boolean;
            lastName: boolean;
            phone: boolean;
        };
    };
    files: {
        orderBy: ({
            sortOrder: "asc";
            createdAt?: undefined;
        } | {
            createdAt: "asc";
            sortOrder?: undefined;
        })[];
        include: {
            file: boolean;
        };
    };
};
