export declare const CLIENT_CRITERIA_SYSTEM_PROMPT: string;
export declare const CLIENT_CRITERIA_SCHEMA: {
    readonly name: "client_criteria";
    readonly strict: true;
    readonly schema: {
        readonly type: "object";
        readonly additionalProperties: false;
        readonly required: readonly ["c"];
        readonly properties: {
            readonly c: {
                readonly type: "array";
                readonly items: {
                    readonly type: "object";
                    readonly additionalProperties: false;
                    readonly required: readonly ["id", "intent", "accepted_types", "generic_type", "accepted_cities", "excluded_cities", "accepted_sectors", "max_minutes_center", "near_center", "min_land_m2", "max_land_m2", "min_construction_m2", "min_budget_usd", "max_budget_usd", "topographies", "zones", "required_services", "uses", "wanted_features", "notes"];
                    readonly properties: {
                        readonly id: {
                            readonly type: "string";
                        };
                        readonly intent: {
                            readonly type: "string";
                            readonly enum: readonly ["COMPRA", "VENDE", "OTRO"];
                        };
                        readonly accepted_types: {
                            readonly type: "array";
                            readonly items: {
                                readonly type: "string";
                                readonly enum: string[];
                            };
                        };
                        readonly generic_type: {
                            readonly type: "boolean";
                        };
                        readonly accepted_cities: {
                            readonly type: "array";
                            readonly items: {
                                readonly type: "string";
                            };
                        };
                        readonly excluded_cities: {
                            readonly type: "array";
                            readonly items: {
                                readonly type: "string";
                            };
                        };
                        readonly accepted_sectors: {
                            readonly type: "array";
                            readonly items: {
                                readonly type: "string";
                            };
                        };
                        readonly max_minutes_center: {
                            readonly type: readonly ["integer", "null"];
                        };
                        readonly near_center: {
                            readonly type: "boolean";
                        };
                        readonly min_land_m2: {
                            readonly type: readonly ["number", "null"];
                        };
                        readonly max_land_m2: {
                            readonly type: readonly ["number", "null"];
                        };
                        readonly min_construction_m2: {
                            readonly type: readonly ["number", "null"];
                        };
                        readonly min_budget_usd: {
                            readonly type: readonly ["number", "null"];
                        };
                        readonly max_budget_usd: {
                            readonly type: readonly ["number", "null"];
                        };
                        readonly topographies: {
                            readonly type: "array";
                            readonly items: {
                                readonly type: "string";
                                readonly enum: string[];
                            };
                        };
                        readonly zones: {
                            readonly type: "array";
                            readonly items: {
                                readonly type: "string";
                                readonly enum: string[];
                            };
                        };
                        readonly required_services: {
                            readonly type: "array";
                            readonly items: {
                                readonly type: "string";
                                readonly enum: string[];
                            };
                        };
                        readonly uses: {
                            readonly type: "array";
                            readonly items: {
                                readonly type: "string";
                                readonly enum: string[];
                            };
                        };
                        readonly wanted_features: {
                            readonly type: "array";
                            readonly items: {
                                readonly type: "string";
                                readonly enum: string[];
                            };
                        };
                        readonly notes: {
                            readonly type: "string";
                        };
                    };
                };
            };
        };
    };
};
