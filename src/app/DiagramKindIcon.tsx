import type { DiagramKind } from '@simple-modelisation/model/project.ts';
import { strings } from '../ui/strings';

type Props = { kind: DiagramKind; decorative?: boolean };

/**
 * A Diagram's kind as a small picture of what it holds, in the canvas's colors: two
 * Components and their Connection, or an Entity and its Association. `decorative` beside
 * text that names the kind: not read out twice.
 */
export function DiagramKindIcon({ kind, decorative = false }: Props) {
	return (
		<svg
			className="diagram-kind"
			width="18"
			height="18"
			viewBox="0 0 18 18"
			{...(decorative
				? { 'aria-hidden': true }
				: { role: 'img', 'aria-label': strings.project.kinds[kind] })}
		>
			{kind === 'system' ? (
				<g stroke="#2563eb" strokeWidth="1.5">
					<path d="M7.25 5H13v5.25" fill="none" />
					<rect x="1.75" y="2.25" width="5.5" height="5.5" rx="1.5" fill="#dbeafe" />
					<rect x="10.25" y="10.25" width="5.5" height="5.5" rx="1.5" fill="#dbeafe" />
				</g>
			) : (
				<g stroke="#1d1b22" strokeWidth="1.2">
					<path d="M8.4 9h2.2" />
					<rect x="1.6" y="3.1" width="6.8" height="11.8" fill="#ffff99" />
					<path d="M1.6 3.1h6.8v3.8H1.6z" fill="#fdd77d" />
					<rect x="10.6" y="6.4" width="6" height="5.2" rx="2.6" fill="#22e5f0" />
				</g>
			)}
		</svg>
	);
}
