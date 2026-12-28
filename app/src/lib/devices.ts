/** Names a device by what its browser says about itself, for example "iPhone · Safari". Null if that is of no help. */
export function deviceName(userAgent: string | null): string | null {
	const agent = userAgent ?? '';
	const find = (list: [RegExp, string][]) => list.find(([pattern]) => pattern.test(agent))?.[1];
	// Many claim to be others as well, so the order matters.
	const system = find([[/iPhone/, 'iPhone'], [/iPad/, 'iPad'], [/Android/, 'Android'], [/Windows/, 'Windows'], [/Macintosh/, 'Mac'], [/CrOS/, 'ChromeOS'], [/Linux/, 'Linux']]);
	const browser = find([[/^ProxmoxManagerApp\//, 'App'], [/Edg(A|iOS)?\//, 'Edge'], [/OPR\//, 'Opera'], [/SamsungBrowser\//, 'Samsung Internet'], [/Firefox\/|FxiOS\//, 'Firefox'], [/Chrome\/|CriOS\//, 'Chrome'], [/Version\/.*Safari\//, 'Safari']]);
	return [system, browser].filter(Boolean).join(' · ') || null;
}
