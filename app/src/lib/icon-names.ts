/** Icons that can be chosen for a service. The components are mapped in ServiceIcon.svelte, the names are in the texts. */
export const iconNames = [
	'box', 'monitor', 'home', 'film', 'music', 'image', 'book', 'file', 'folder', 'cloud',
	'database', 'drive', 'shield', 'key', 'globe', 'network', 'chart', 'activity', 'code', 'utensils',
	'rss', 'mail', 'chat', 'camera', 'printer', 'download', 'game', 'bot', 'flask', 'calendar'
] as const;

export type IconName = (typeof iconNames)[number];

export const isIconName = (value: unknown): value is IconName => (iconNames as readonly unknown[]).includes(value);
