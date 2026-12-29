import {
	siAdguard,
	siActix,
	siAkamai,
	siAlgolia,
	siAlibabacloud,
	siAndroid,
	siAngular,
	siAnthropic,
	siApacheairflow,
	siApachecassandra,
	siApachecouchdb,
	siApachekafka,
	siApachespark,
	siApple,
	siAuth0,
	siBrevo,
	siBun,
	siCaddy,
	siCelery,
	siCeph,
	siClerk,
	siClevercloud,
	siClickhouse,
	siCloudflare,
	siCockroachlabs,
	siDatadog,
	siDigitalocean,
	siDjango,
	siDocker,
	siDotnet,
	siDuckdb,
	siElasticsearch,
	siExpress,
	siFastapi,
	siFastify,
	siFirebase,
	siFlask,
	siFlydotio,
	siGin,
	siGithub,
	siGo,
	siGoogleanalytics,
	siGooglebigquery,
	siGooglecloud,
	siGooglecloudstorage,
	siGooglemaps,
	siHetzner,
	siInfluxdb,
	siIonos,
	siKiwix,
	siKong,
	siKubernetes,
	siLaravel,
	siLaravelhorizon,
	siMailgun,
	siMariadb,
	siMeilisearch,
	siMilvus,
	siMinio,
	siMongodb,
	siMysql,
	siNatsdotio,
	siNeo4j,
	siNestjs,
	siNetlify,
	siNextdotjs,
	siNginx,
	siNodedotjs,
	siNuxt,
	siOkta,
	siOpenjdk,
	siOpensearch,
	siOvh,
	siPaypal,
	siPhp,
	siPostgresql,
	siPython,
	siQdrant,
	siQuarkus,
	siRabbitmq,
	siRailway,
	siReact,
	siRedis,
	siRender,
	siResend,
	siRuby,
	siRubyonrails,
	siRust,
	siScaleway,
	siSentry,
	siSidekiq,
	siSnowflake,
	siSpring,
	siSpringboot,
	siSqlite,
	siStripe,
	siSupabase,
	siSvelte,
	siSymfony,
	siTailscale,
	siTemporal,
	siTimescale,
	siTraefikproxy,
	siVaultwarden,
	siVercel,
	siVuedotjs,
	siVultr,
	type SimpleIcon
} from 'simple-icons';
import type { ComponentType } from './component-types.ts';
import type { AreaColor, Flow, Hosting, JobKind, NoteColor, Provider, Runtime } from './project.ts';
import type { SkinId } from './skins.ts';

/*
 * How the System design catalog looks, shared by the canvas and the SVG
 * renderer: colors and logo paths (Simple Icons, CC0, on a 24×24 box).
 * Product names are brands; UI names (types, Hostings) stay in the app's strings.
 */

/**
 * A Skin's or a Runtime's look: its name, its color, and its logo, or a line
 * glyph for what no brand stands for (initials show without either).
 */
export type SkinLook = { name: string; color: string; logo?: string; glyph?: string };

/** A Component type's generic look: its color and a line glyph. */
export type TypeLook = { color: string; glyph: string };

/** A Hosting's badge: a brand logo (filled) or a line glyph, in white on its color. */
export type HostingMark = { color: string; icon: { kind: 'logo' | 'line'; path: string } };

/** A Provider's badge: its logo, a line glyph or a monogram, on its color. */
export type ProviderMark = {
	color: string;
	mark:
		| { kind: 'logo'; path: string }
		| { kind: 'line'; path: string }
		| { kind: 'monogram'; text: string; ink: string };
};

const fromIcon = (
	icon: SimpleIcon,
	name: string = icon.title,
	color = `#${icon.hex}`
): SkinLook & { logo: string } => ({
	name,
	color,
	logo: icon.path
});

/** The Database type's color, which its kinds share. */
const DATABASE = '#0f766e';

// The look of every Skin the model knows; the type makes a missing one a compile error.
export const SKIN_LOOKS: Record<SkinId, SkinLook> = {
	// Roles have no brand: line glyphs, drawn in white in the Person's avatar.
	customer: { name: 'Customer', color: '#db2777', glyph: 'M6 8h12l-1 12H7zM9 8a3 3 0 0 1 6 0' },
	admin: {
		name: 'Admin',
		color: '#4f46e5',
		glyph: 'M12 3l8 3v6c0 4.5-3.4 8-8 9-4.6-1-8-4.5-8-9V6zM9 12l2 2 4-4'
	},
	partner: {
		name: 'Partner',
		color: '#0d9488',
		glyph:
			'M9 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM3 20a6 6 0 0 1 12 0M16 5a3 3 0 0 1 0 6M18 14.5a6 6 0 0 1 3 5.5'
	},
	support: {
		name: 'Support',
		color: '#ea580c',
		glyph: 'M4 15v-3a8 8 0 0 1 16 0v3M4 14h3v5H4zM17 14h3v5h-3zM20 19a3 3 0 0 1-3 3h-3'
	},
	browser: {
		name: 'Web browser',
		color: '#0284c7',
		glyph:
			'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM3 12h18M12 3c2.5 2.6 3.8 5.6 3.8 9s-1.3 6.4-3.8 9M12 3c-2.5 2.6-3.8 5.6-3.8 9s1.3 6.4 3.8 9'
	},
	android: fromIcon(siAndroid),
	ios: fromIcon(siApple, 'iOS'),
	desktop: { name: 'Desktop', color: '#475569', glyph: 'M5 5h14v10H5zM2 19h20' },
	nextjs: fromIcon(siNextdotjs),
	nuxt: fromIcon(siNuxt),
	sveltekit: fromIcon(siSvelte, 'SvelteKit'),
	svelte: fromIcon(siSvelte),
	react: fromIcon(siReact),
	vue: fromIcon(siVuedotjs),
	angular: fromIcon(siAngular),
	nestjs: fromIcon(siNestjs),
	express: fromIcon(siExpress),
	fastify: fromIcon(siFastify),
	'spring-boot': fromIcon(siSpringboot),
	quarkus: fromIcon(siQuarkus),
	django: fromIcon(siDjango),
	fastapi: fromIcon(siFastapi),
	flask: fromIcon(siFlask),
	laravel: fromIcon(siLaravel),
	symfony: fromIcon(siSymfony),
	rails: fromIcon(siRubyonrails),
	'aspnet-core': fromIcon(siDotnet, 'ASP.NET Core'),
	gin: fromIcon(siGin),
	// Echo and Axum are not in Simple Icons: initials, on Echo's blue and Rust's orange.
	echo: { name: 'Echo', color: '#0288d1' },
	axum: { name: 'Axum', color: '#b7410e' },
	'actix-web': fromIcon(siActix, 'Actix Web'),
	caddy: fromIcon(siCaddy),
	vaultwarden: fromIcon(siVaultwarden),
	kiwix: fromIcon(siKiwix),
	github: fromIcon(siGithub),
	// Slack, Twilio, SendGrid and OpenAI have left Simple Icons: initials, on their last color there
	// (SendGrid's darker blue, on which white reads).
	stripe: fromIcon(siStripe),
	paypal: fromIcon(siPaypal),
	auth0: fromIcon(siAuth0),
	okta: fromIcon(siOkta),
	clerk: fromIcon(siClerk),
	sendgrid: { name: 'SendGrid', color: '#1a82e2' },
	mailgun: fromIcon(siMailgun),
	resend: fromIcon(siResend),
	brevo: fromIcon(siBrevo),
	twilio: { name: 'Twilio', color: '#f22f46' },
	slack: { name: 'Slack', color: '#4a154b' },
	sentry: fromIcon(siSentry),
	datadog: fromIcon(siDatadog),
	'google-analytics': fromIcon(siGoogleanalytics),
	algolia: fromIcon(siAlgolia),
	'google-maps': fromIcon(siGooglemaps),
	openai: { name: 'OpenAI', color: '#412991' },
	anthropic: fromIcon(siAnthropic),
	celery: fromIcon(siCelery),
	sidekiq: fromIcon(siSidekiq),
	bullmq: { name: 'BullMQ', color: '#028a02' },
	'laravel-horizon': fromIcon(siLaravelhorizon),
	hangfire: { name: 'Hangfire', color: '#045cbc' },
	'spring-batch': fromIcon(siSpring, 'Spring Batch'),
	temporal: fromIcon(siTemporal),
	airflow: fromIcon(siApacheairflow, 'Airflow'),
	spark: fromIcon(siApachespark),
	// Kinds have no brand: line glyphs, in the Database type's color.
	sql: { name: 'SQL', color: DATABASE, glyph: 'M4 5h16v14H4zM4 10h16M4 14.5h16M10 10v9' },
	nosql: {
		name: 'NoSQL',
		color: DATABASE,
		glyph:
			'M9 4C7 4 6.5 5 6.5 7v2.5c0 1.5-1 2.5-2.5 2.5 1.5 0 2.5 1 2.5 2.5V17c0 2 .5 3 2.5 3M15 4c2 0 2.5 1 2.5 3v2.5c0 1.5 1 2.5 2.5 2.5-1.5 0-2.5 1-2.5 2.5V17c0 2-.5 3-2.5 3'
	},
	graph: {
		name: 'Graph',
		color: DATABASE,
		glyph:
			'M6 9.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5zM18 11.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5zM10 20.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5zM8.5 7.4l7 1.2M6.9 9.3l2.2 6.4M16.4 10.9l-4.7 5.2'
	},
	vector: { name: 'Vector', color: DATABASE, glyph: 'M4 4v16h16M4 20 14.5 9.5M9.5 9.5h5v5' },
	'time-series': {
		name: 'Time series',
		color: DATABASE,
		glyph: 'M4 4v16h16M7.5 15l3.5-4.5 3.5 2.5L19.5 7'
	},
	postgresql: fromIcon(siPostgresql),
	mysql: fromIcon(siMysql),
	mariadb: fromIcon(siMariadb),
	sqlite: fromIcon(siSqlite),
	// SQL Server, Oracle and DynamoDB have left Simple Icons: their last color there, and initials.
	'sql-server': { name: 'SQL Server', color: '#cc2927' },
	oracle: { name: 'Oracle', color: '#e00000' },
	cockroachdb: fromIcon(siCockroachlabs, 'CockroachDB'),
	// Where a brand's color is too light for text on white, a darker one of the same hue.
	supabase: fromIcon(siSupabase, undefined, '#218358'),
	mongodb: fromIcon(siMongodb),
	dynamodb: { name: 'DynamoDB', color: '#4053d6' },
	cassandra: fromIcon(siApachecassandra, 'Cassandra'),
	firebase: fromIcon(siFirebase),
	couchdb: fromIcon(siApachecouchdb, 'CouchDB'),
	neo4j: fromIcon(siNeo4j),
	elasticsearch: fromIcon(siElasticsearch),
	opensearch: fromIcon(siOpensearch),
	meilisearch: fromIcon(siMeilisearch, undefined, '#d6297a'),
	qdrant: fromIcon(siQdrant),
	milvus: fromIcon(siMilvus, undefined, '#0079b0'),
	influxdb: fromIcon(siInfluxdb, undefined, '#0b7bb8'),
	timescale: fromIcon(siTimescale, undefined, '#a86400'),
	clickhouse: fromIcon(siClickhouse, undefined, '#8f6b00'),
	snowflake: fromIcon(siSnowflake, undefined, '#1180ab'),
	bigquery: fromIcon(siGooglebigquery, 'BigQuery', '#2f6fdb'),
	duckdb: fromIcon(siDuckdb, undefined, '#7a6a00'),
	redis: fromIcon(siRedis),
	valkey: { name: 'Valkey', color: '#4a62d8' },
	memcached: { name: 'Memcached', color: '#2a7a3b' },
	kafka: fromIcon(siApachekafka, 'Kafka'),
	rabbitmq: fromIcon(siRabbitmq),
	nats: fromIcon(siNatsdotio, 'NATS'),
	nginx: fromIcon(siNginx),
	traefik: fromIcon(siTraefikproxy, 'Traefik'),
	kong: fromIcon(siKong),
	tailscale: fromIcon(siTailscale),
	adguard: fromIcon(siAdguard, 'AdGuard'),
	s3: { name: 'Amazon S3', color: '#569a31' },
	minio: fromIcon(siMinio),
	gcs: fromIcon(siGooglecloudstorage, 'Cloud Storage'),
	ceph: fromIcon(siCeph)
};

// A Runtime is a Service's logo when it has no Skin, else a badge; always a badge on a Job.
export const RUNTIME_LOOKS: Record<Runtime, SkinLook & { logo: string }> = {
	nodejs: fromIcon(siNodedotjs),
	bun: fromIcon(siBun),
	// Java has left Simple Icons: OpenJDK's logo, in Java's orange.
	java: { ...fromIcon(siOpenjdk, 'Java'), color: '#e76f00' },
	dotnet: fromIcon(siDotnet),
	python: fromIcon(siPython),
	php: fromIcon(siPhp),
	ruby: fromIcon(siRuby),
	go: fromIcon(siGo),
	rust: fromIcon(siRust)
};

/** A Note's paper and its edge, by color. */
export const NOTE_LOOKS: Record<NoteColor, { paper: string; edge: string }> = {
	yellow: { paper: '#fef3c7', edge: '#f2c94c' },
	pink: { paper: '#fce7f3', edge: '#f0a3c8' },
	green: { paper: '#dcfce7', edge: '#8fd8a8' },
	blue: { paper: '#dbeafe', edge: '#93bbf5' },
	purple: { paper: '#ede9fe', edge: '#bdaef5' }
};

/** A Connection's color by Flow; one without a Flow is drawn in the neutral edge color. */
export const FLOW_COLORS: Record<Flow, string> = {
	read: '#2563eb',
	write: '#ea580c',
	'read-write': '#7c3aed'
};

/** The segment of a Connection's label its Steps are in, white on it. */
export const STEPS_COLOR = '#1e293b';

/** An asynchronous Connection's dashes: longer than a Zone's border (6 4), to tell them apart. */
const DASH = { on: 8, off: 5 };
export const ASYNC_DASH = `${DASH.on} ${DASH.off}`;

/**
 * The `pathLength` to give a dashed line about `length` long: one that ends on a
 * whole dash as it starts. Two Connections going each way on one line then draw
 * the same dashes, instead of filling each other's gaps.
 */
export function asyncDashLength(length: number): number {
	const period = DASH.on + DASH.off;
	return Math.max(1, Math.round((length - DASH.on) / period)) * period + DASH.on;
}

/** Each kind of Job's line glyph: a clock in a turning arrow, an inbox, a stack. */
export const JOB_KIND_GLYPHS: Record<JobKind, string> = {
	cron: 'M20.5 12a8.5 8.5 0 1 1-2.5-6M18.5 2.5V6.5h-4M12 7.5V12l3 2',
	worker: 'M3 13h5l1.5 3h5l1.5-3h5M5.5 5h13L21 13v6H3v-6z',
	batch: 'M12 3l9 4.5-9 4.5-9-4.5zM3 12l9 4.5 9-4.5M3 16.5 12 21l9-4.5'
};

/** Every Component type's generic look, in the palette's order. */
export const TYPE_LOOKS: Record<ComponentType, TypeLook> = {
	person: { color: '#a21caf', glyph: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21a8 8 0 0 1 16 0' },
	client: { color: '#64748b', glyph: 'M3 5h18v11H3zM8 20h8M12 16v4' },
	service: { color: '#2563eb', glyph: 'M4 4h16v6H4zM4 14h16v6H4zM7 7h.01M7 17h.01' },
	// A clock in a turning arrow: on a schedule, again and again.
	job: {
		color: '#4d7c0f',
		glyph: 'M20.5 12a8.5 8.5 0 1 1-2.5-6M18.5 2.5V6.5h-4M12 7.5V12l3 2'
	},
	database: {
		color: '#0f766e',
		glyph:
			'M4 6c0-1.7 3.6-3 8-3s8 1.3 8 3-3.6 3-8 3-8-1.3-8-3zM4 6v12c0 1.7 3.6 3 8 3s8-1.3 8-3V6M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3'
	},
	cache: { color: '#b91c1c', glyph: 'M13 2 4 14h7l-1 8 9-12h-7z' },
	queue: { color: '#9333ea', glyph: 'M3 7h4v10H3zM10 7h4v10h-4zM17 7h4v10h-4z' },
	gateway: { color: '#ea580c', glyph: 'M12 3l9 9-9 9-9-9zM8 12h8M13 9l3 3-3 3' },
	storage: { color: '#ca8a04', glyph: 'M3 7l9-4 9 4-9 4zM3 7v10l9 4 9-4V7M12 11v10' },
	disk: { color: '#57534e', glyph: 'M4 14l2.5-9h11L20 14M4 14h16v5H4zM16 16.5h.01M8 16.5h4' }
};

const line = (path: string) => ({ kind: 'line' as const, path });

export const HOSTING_MARKS: Record<Hosting, HostingMark> = {
	'bare-metal': {
		color: '#475569',
		icon: line('M4 4h16v6H4zM4 14h16v6H4zM8 7h.01M8 17h.01M12 7h4M12 17h4')
	},
	vm: { color: '#7c3aed', icon: line('M3 4h18v12H3zM7 20h10M12 16v4M7 8h10M7 12h6') },
	docker: { color: `#${siDocker.hex}`, icon: { kind: 'logo', path: siDocker.path } },
	kubernetes: { color: `#${siKubernetes.hex}`, icon: { kind: 'logo', path: siKubernetes.path } },
	managed: {
		color: '#0ea5e9',
		icon: line('M7 18h11a4 4 0 0 0 .5-7.97A6 6 0 0 0 6.6 9.1 4.5 4.5 0 0 0 7 18z')
	},
	serverless: { color: '#ea580c', icon: line('M6 4h3l9 16M12 11 6 20') },
	external: {
		color: '#64748b',
		icon: line('M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5')
	}
};

const logo = (icon: SimpleIcon) => ({
	color: `#${icon.hex}`,
	mark: { kind: 'logo' as const, path: icon.path }
});

// AWS and Azure are no longer in Simple Icons: a monogram on their color.
export const PROVIDER_MARKS: Record<Provider, ProviderMark> = {
	// One's own machines: a house, as a line glyph like the Hostings'.
	'self-hosted': {
		color: '#475569',
		mark: { kind: 'line', path: 'M3 11.5 12 4l9 7.5M5.5 9.5V20h13V9.5M10 20v-5h4v5' }
	},
	aws: { color: '#ff9900', mark: { kind: 'monogram', text: 'aws', ink: '#232f3e' } },
	'google-cloud': logo(siGooglecloud),
	azure: { color: '#0078d4', mark: { kind: 'monogram', text: 'Az', ink: '#fff' } },
	ovhcloud: logo(siOvh),
	scaleway: logo(siScaleway),
	hetzner: logo(siHetzner),
	ionos: logo(siIonos),
	'clever-cloud': logo(siClevercloud),
	digitalocean: logo(siDigitalocean),
	vultr: logo(siVultr),
	akamai: logo(siAkamai),
	'alibaba-cloud': logo(siAlibabacloud),
	cloudflare: logo(siCloudflare),
	vercel: logo(siVercel),
	netlify: logo(siNetlify),
	fly: logo(siFlydotio),
	render: logo(siRender),
	railway: logo(siRailway)
};

/** An Area's light fill, its border and its label's color. */
export const AREA_LOOKS: Record<AreaColor, { fill: string; edge: string; text: string }> = {
	blue: { fill: '#e6f0fe', edge: '#a9c9f5', text: '#1e4f9c' },
	teal: { fill: '#dff6f4', edge: '#93d5cf', text: '#12615a' },
	green: { fill: '#e5f7e9', edge: '#a3d9b1', text: '#1f6436' },
	yellow: { fill: '#fdf8d8', edge: '#e3d27a', text: '#6f5a0c' },
	orange: { fill: '#fdeedd', edge: '#efc190', text: '#86480c' },
	red: { fill: '#fde7e6', edge: '#f0b0ac', text: '#982a23' },
	pink: { fill: '#fde8f3', edge: '#efb0d2', text: '#942763' },
	purple: { fill: '#f0eafd', edge: '#c6b3f0', text: '#5a35a6' }
};
