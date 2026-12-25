import { useEffect } from 'react';
import { strings } from './strings';

/** Names the browser's tab: what the page shows, from the closest to the widest, then the app. */
export function useDocumentTitle(...parts: (string | undefined)[]) {
	const title = [...parts.filter(Boolean), strings.appName].join(' · ');
	useEffect(() => {
		document.title = title;
		return () => {
			document.title = strings.appName;
		};
	}, [title]);
}
