"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.allowedHosts = void 0;
const allowedHosts = () => {
    const own = [process.env.PUBLIC_URL, process.env.FRONT_URL, process.env.FRONTEND_URL]
        .map((u) => {
        try {
            return u ? new URL(u).hostname : null;
        }
        catch {
            return null;
        }
    })
        .filter((h) => !!h);
    return [
        ...new Set([
            ...own,
            'wa.me',
            'google.com',
            'maps.google.com',
            'goo.gl',
            'maps.app.goo.gl',
            'amazonaws.com',
            'facebook.com',
            'instagram.com',
            'tiktok.com',
            'youtube.com',
        ]),
    ];
};
exports.allowedHosts = allowedHosts;
//# sourceMappingURL=allowed-hosts.js.map