export declare const buildContactParserSystemPrompt: (defaultCountry: string) => string;
export declare const CONTACT_PARSER_SCHEMA: {
    readonly name: "normalized_contact";
    readonly strict: true;
    readonly schema: {
        readonly type: "object";
        readonly additionalProperties: false;
        readonly required: readonly ["firstName", "lastName", "phone", "phoneCountry", "email", "birthDate", "address", "notes", "interestDescription"];
        readonly properties: {
            readonly firstName: {
                readonly type: "string";
                readonly description: "Nombre(s) de la persona";
            };
            readonly lastName: {
                readonly type: "string";
                readonly description: "Apellido(s); cadena vacía si no existe";
            };
            readonly phone: {
                readonly type: readonly ["string", "null"];
                readonly description: "Teléfono en formato E.164";
            };
            readonly phoneCountry: {
                readonly type: readonly ["string", "null"];
                readonly description: "Código ISO 3166-1 alfa-2 del teléfono";
            };
            readonly email: {
                readonly type: readonly ["string", "null"];
            };
            readonly birthDate: {
                readonly type: readonly ["string", "null"];
                readonly description: "YYYY-MM-DD";
            };
            readonly address: {
                readonly type: readonly ["string", "null"];
            };
            readonly notes: {
                readonly type: readonly ["string", "null"];
            };
            readonly interestDescription: {
                readonly type: readonly ["string", "null"];
            };
        };
    };
};
