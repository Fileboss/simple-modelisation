import type { ComponentType } from './component-types.ts';
import type { DataTypeKind } from './data-types.ts';
import type { DiskKind, Flow, Hosting, JobKind, Provider } from './project.ts';

/**
 * The catalog's names in English: what the MCP server prints in images, and
 * where the app's UI strings start from (a translation replaces them there).
 */
export const ENGLISH_NAMES: {
	types: Record<ComponentType, string>;
	diskKinds: Record<DiskKind, string>;
	jobKinds: Record<JobKind, string>;
	hostings: Record<Hosting, string>;
	providers: Record<Provider, string>;
	flows: Record<Flow, string>;
	/** A Connection whose caller does not wait for an answer. */
	asynchronous: string;
	/** As UML lines print them; `(n)` stands for a length. */
	dataTypes: Record<DataTypeKind, string>;
	/** What badges are named by, before their value ("Hosting: Docker"), and the Legend's headings. */
	titles: {
		flow: string;
		connection: string;
		hosting: string;
		provider: string;
		runtime: string;
	};
} = {
	types: {
		person: 'Person',
		client: 'Client',
		service: 'Service',
		job: 'Job',
		database: 'Database',
		cache: 'Cache',
		queue: 'Message queue',
		gateway: 'Gateway',
		storage: 'Object storage',
		disk: 'Disk'
	},
	diskKinds: { hdd: 'HDD', ssd: 'SSD', nvme: 'NVMe', usb: 'USB' },
	jobKinds: { cron: 'Cron', worker: 'Worker', batch: 'Batch' },
	hostings: {
		'bare-metal': 'Bare metal',
		vm: 'VM',
		docker: 'Docker',
		kubernetes: 'Kubernetes',
		managed: 'Managed (cloud)',
		serverless: 'Serverless',
		external: 'External service'
	},
	providers: {
		'self-hosted': 'Self-hosted',
		aws: 'AWS',
		'google-cloud': 'Google Cloud',
		azure: 'Azure',
		ovhcloud: 'OVHcloud',
		scaleway: 'Scaleway',
		hetzner: 'Hetzner',
		ionos: 'IONOS',
		'clever-cloud': 'Clever Cloud',
		digitalocean: 'DigitalOcean',
		vultr: 'Vultr',
		akamai: 'Akamai (Linode)',
		'alibaba-cloud': 'Alibaba Cloud',
		cloudflare: 'Cloudflare',
		vercel: 'Vercel',
		netlify: 'Netlify',
		fly: 'Fly.io',
		render: 'Render',
		railway: 'Railway'
	},
	flows: { read: 'Read', write: 'Write', 'read-write': 'Read/Write' },
	asynchronous: 'Asynchronous',
	dataTypes: {
		integer: 'Integer',
		bigint: 'Big integer',
		decimal: 'Decimal',
		text: 'Text',
		varchar: 'Text(n)',
		boolean: 'Boolean',
		date: 'Date',
		datetime: 'Date time',
		uuid: 'UUID',
		json: 'JSON',
		blob: 'Blob',
		serial: 'Auto-increment'
	},
	titles: {
		flow: 'Flow',
		connection: 'Connection',
		hosting: 'Hosting',
		provider: 'Provider',
		runtime: 'Runtime'
	}
};
