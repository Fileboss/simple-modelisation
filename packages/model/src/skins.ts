import type { ComponentType } from './component-types.ts';

/** The Service Skins that are frameworks, shown apart from the products. */
export const SERVICE_FRAMEWORKS = [
	'nextjs',
	'nuxt',
	'sveltekit',
	'svelte',
	'react',
	'vue',
	'angular',
	'nestjs',
	'express',
	'fastify',
	'spring-boot',
	'quarkus',
	'django',
	'fastapi',
	'laravel',
	'rails'
] as const;

/** The Service Skins that are external services, sold online: payment, sign-in, email, messaging, monitoring, search and maps, AI. */
export const SERVICE_SAAS = [
	'stripe',
	'paypal',
	'auth0',
	'okta',
	'clerk',
	'sendgrid',
	'mailgun',
	'resend',
	'brevo',
	'twilio',
	'slack',
	'sentry',
	'datadog',
	'google-analytics',
	'algolia',
	'google-maps',
	'openai',
	'anthropic'
] as const;

/** The Database Skins that name a kind rather than a product, for one not chosen yet. */
export const DATABASE_KINDS = ['sql', 'nosql', 'graph', 'vector', 'time-series'] as const;

/** The Database products, by what they are mostly used as. */
export const DATABASE_PRODUCTS = {
	sql: [
		'postgresql',
		'mysql',
		'mariadb',
		'sqlite',
		'sql-server',
		'oracle',
		'cockroachdb',
		'supabase'
	],
	nosql: ['mongodb', 'dynamodb', 'cassandra', 'firebase', 'couchdb'],
	graph: ['neo4j'],
	search: ['elasticsearch', 'opensearch', 'meilisearch'],
	vector: ['qdrant', 'milvus'],
	'time-series': ['influxdb', 'timescale'],
	analytics: ['clickhouse', 'snowflake', 'bigquery', 'duckdb']
} as const;

/**
 * The Skins each Component type can wear, by id. The app's catalog gives them
 * names, colors and logos; tools that only validate (the MCP server) use this.
 */
export const SKIN_IDS = {
	// Roles: who a Person is to the system.
	person: ['customer', 'admin', 'partner', 'support'],
	// What the end user runs the system in; a web app is a Service.
	client: ['browser', 'android', 'ios', 'desktop'],
	// Frameworks, then products, then external services; what runs them is the Service's Runtime.
	service: [...SERVICE_FRAMEWORKS, 'caddy', 'vaultwarden', 'kiwix', 'github', ...SERVICE_SAAS],
	// Job libraries, by language, then orchestrators.
	job: [
		'celery',
		'sidekiq',
		'bullmq',
		'laravel-horizon',
		'hangfire',
		'spring-batch',
		'temporal',
		'airflow',
		'spark'
	],
	// Kinds, then products.
	database: [
		...DATABASE_KINDS,
		...DATABASE_PRODUCTS.sql,
		...DATABASE_PRODUCTS.nosql,
		...DATABASE_PRODUCTS.graph,
		...DATABASE_PRODUCTS.search,
		...DATABASE_PRODUCTS.vector,
		...DATABASE_PRODUCTS['time-series'],
		...DATABASE_PRODUCTS.analytics
	],
	cache: ['redis', 'valkey', 'memcached'],
	queue: ['kafka', 'rabbitmq', 'nats'],
	gateway: ['nginx', 'traefik', 'kong', 'caddy', 'tailscale', 'adguard'],
	storage: ['s3', 'minio', 'gcs', 'ceph'],
	// A Disk kind (HDD, SSD…) is not a product: Disks have no Skins.
	disk: []
} as const satisfies Record<ComponentType, readonly string[]>;

export type SkinId = (typeof SKIN_IDS)[ComponentType][number];

/** Whether a Component type offers a Skin; a type from an older file offers none. */
export const skinFits = (type: string, skin: string): boolean =>
	((SKIN_IDS as Record<string, readonly string[]>)[type] ?? []).includes(skin);
