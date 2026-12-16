export declare const PROPERTY_DESCRIPTION_SYSTEM_PROMPT: string;
export declare const PROPERTY_DESCRIPTION_SCHEMA: {
    readonly name: "property_public_descriptions";
    readonly strict: true;
    readonly schema: {
        readonly type: "object";
        readonly additionalProperties: false;
        readonly required: readonly ["shortDescription", "longDescription"];
        readonly properties: {
            readonly shortDescription: {
                readonly type: "string";
                readonly description: "Mensaje corto para WhatsApp";
            };
            readonly longDescription: {
                readonly type: "string";
                readonly description: "Descripción larga en párrafos";
            };
        };
    };
};
