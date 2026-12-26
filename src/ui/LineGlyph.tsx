type Props = {
	path: string;
	color?: string;
	size?: number;
	/** Its name, when no text beside it says it. */
	label?: string;
};

/** A line glyph on a 24×24 box, stroked in `color`, the text's by default. */
export function LineGlyph({ path, color = 'currentColor', size = 28, label }: Props) {
	return (
		<svg
			viewBox="0 0 24 24"
			width={size}
			height={size}
			fill="none"
			stroke={color}
			strokeWidth="1.8"
			strokeLinecap="round"
			strokeLinejoin="round"
			aria-label={label}
			aria-hidden={label ? undefined : true}
		>
			<path d={path} />
		</svg>
	);
}
