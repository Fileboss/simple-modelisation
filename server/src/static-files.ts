import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import type { IncomingMessage, ServerResponse } from 'node:http';
import path from 'node:path';

const TYPES: Record<string, string> = {
	'.html': 'text/html; charset=utf-8',
	'.js': 'text/javascript; charset=utf-8',
	'.css': 'text/css; charset=utf-8',
	'.svg': 'image/svg+xml',
	'.png': 'image/png',
	'.json': 'application/json',
	'.ico': 'image/x-icon',
	'.woff2': 'font/woff2'
};

/**
 * Sent with the app and its assets: a strict Content Security Policy (inline
 * styles only, which React Flow positions nodes with) and the usual security
 * headers. No referrer: Share links are secrets in the URL. HSTS belongs to the
 * proxy that terminates TLS.
 */
export const SECURITY_HEADERS: Record<string, string> = {
	'Content-Security-Policy': [
		"default-src 'self'",
		"script-src 'self'",
		"style-src 'self' 'unsafe-inline'",
		"img-src 'self' data: blob:",
		"font-src 'self'",
		"connect-src 'self'",
		"worker-src 'self' blob:",
		"object-src 'none'",
		"base-uri 'none'",
		"form-action 'none'",
		"frame-ancestors 'none'"
	].join('; '),
	'X-Content-Type-Options': 'nosniff',
	'Referrer-Policy': 'no-referrer',
	'X-Frame-Options': 'DENY',
	'Cross-Origin-Opener-Policy': 'same-origin',
	'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=(), usb=()'
};

/**
 * Serves the built app: existing files as they are (hashed assets cached for
 * good), any other path as index.html so client routes like /p/<id> load the app.
 * A bundle that is gone (asked for by a tab opened before a deployment) is a 404,
 * not a page the browser would take for a script.
 */
export async function serveStatic(
	root: string,
	request: IncomingMessage,
	response: ServerResponse
) {
	const urlPath = decodeURIComponent(new URL(request.url ?? '/', 'http://local').pathname);
	const requested = path.resolve(root, `.${urlPath}`);
	const inside = requested.startsWith(path.resolve(root) + path.sep);
	// Hashed bundles, under the served directory's own assets/: whatever the directory's path holds.
	const isAsset = requested.startsWith(path.join(path.resolve(root), 'assets') + path.sep);
	const exists = inside && (await isFile(requested));
	if (isAsset && !exists) {
		response.writeHead(404, { 'Cache-Control': 'no-cache' }).end();
		return;
	}
	const file = exists ? requested : path.join(root, 'index.html');

	const stream = createReadStream(file);
	stream.once('open', () => {
		// The security headers are already set (onRequest), for every response.
		response.writeHead(200, {
			'Content-Type': TYPES[path.extname(file)] ?? 'application/octet-stream',
			'Cache-Control': isAsset ? 'public, max-age=31536000, immutable' : 'no-cache'
		});
		stream.pipe(response);
	});
	stream.once('error', () => {
		if (!response.headersSent) response.writeHead(404);
		response.end();
	});
}

async function isFile(file: string): Promise<boolean> {
	try {
		return (await stat(file)).isFile();
	} catch {
		return false;
	}
}
