import path from 'node:path';
import { startSyncServer } from './sync-server.ts';

const {
	PORT = '3000',
	// sqlite keeps Shared Projects on disk; none relays them, in memory, while someone has them open.
	STORAGE = 'sqlite',
	DATA_DIR = path.resolve('data'),
	// The MCP endpoint: on by default with storage, off without (it works on stored documents).
	MCP,
	// Documents held in memory at once.
	MAX_DOCUMENTS = '500',
	// Documents one address may have open at once.
	MAX_DOCUMENTS_PER_IP = '20',
	// The stored documents' total size, in MB, past which a new share is refused.
	MAX_STORAGE_MB = '1024',
	// Days after which a stored document nobody opened is deleted; never when unset.
	EXPIRY_DAYS,
	// Give each browser its own copy of the Example project: off by default.
	EXAMPLE_PROJECT,
	STATIC_DIR,
	// Set to true only behind a reverse proxy that sets X-Forwarded-For.
	TRUST_PROXY
} = process.env;

if (STORAGE !== 'sqlite' && STORAGE !== 'none') {
	throw new Error(`STORAGE must be sqlite or none, not ${STORAGE}`);
}
if (MCP !== undefined && MCP !== 'on' && MCP !== 'off') {
	throw new Error(`MCP must be on or off, not ${MCP}`);
}
// An empty value (`EXAMPLE_PROJECT=` in a compose file) is unset.
if (EXAMPLE_PROJECT && EXAMPLE_PROJECT !== 'on' && EXAMPLE_PROJECT !== 'off') {
	throw new Error(`EXAMPLE_PROJECT must be on or off, not ${EXAMPLE_PROJECT}`);
}
const positive = (name: string, value: string) => {
	const number = Number(value);
	if (!Number.isInteger(number) || number < 1) {
		throw new Error(`${name} must be a positive integer, not ${value}`);
	}
	return number;
};
const maxDocuments = positive('MAX_DOCUMENTS', MAX_DOCUMENTS);
const maxDocumentsPerIp = positive('MAX_DOCUMENTS_PER_IP', MAX_DOCUMENTS_PER_IP);
// An empty value (`EXPIRY_DAYS=` in a compose file) is unset.
const maxStorageBytes = positive('MAX_STORAGE_MB', MAX_STORAGE_MB || '1024') * 1024 * 1024;
const expiryDays = EXPIRY_DAYS ? positive('EXPIRY_DAYS', EXPIRY_DAYS) : undefined;

const server = await startSyncServer({
	port: Number(PORT),
	storage: STORAGE,
	dataDir: STORAGE === 'sqlite' ? DATA_DIR : undefined,
	mcp: MCP === undefined ? undefined : MCP === 'on',
	maxDocuments,
	maxDocumentsPerIp,
	maxStorageBytes,
	expiryDays,
	exampleProject: EXAMPLE_PROJECT === 'on',
	staticDir: STATIC_DIR,
	trustProxy: TRUST_PROXY === 'true'
});
const where = STORAGE === 'sqlite' ? `data in ${DATA_DIR}` : 'relay: nothing stored';
console.log(`simple-modelisation listening on :${server.port} (${where})`);

for (const signal of ['SIGINT', 'SIGTERM']) {
	process.once(signal, () => void server.stop().then(() => process.exit(0)));
}
