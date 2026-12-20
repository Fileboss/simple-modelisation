import { useEffect, useState, type ReactNode } from 'react';
import type { ProjectRegistry } from '../document/registry';
import { openRegistry } from '../storage/persistence';
import { strings } from '../ui/strings';
import { resumeDeletions } from './project-storage';
import { RegistryContext } from './registry-context';

export function RegistryProvider({ children }: { children: ReactNode }) {
	const [registry, setRegistry] = useState<ProjectRegistry | null>(null);

	useEffect(() => {
		let close: (() => void) | undefined;
		let cancelled = false;
		void openRegistry().then((opened) => {
			if (cancelled) return opened.close();
			close = opened.close;
			// Before the list shows: a Project deleted just before the last page closed is not in it.
			void resumeDeletions(opened.registry);
			setRegistry(opened.registry);
		});
		return () => {
			cancelled = true;
			close?.();
		};
	}, []);

	if (!registry) return <p className="status">{strings.loading}</p>;
	return <RegistryContext value={registry}>{children}</RegistryContext>;
}
