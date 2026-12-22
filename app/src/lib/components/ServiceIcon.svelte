<script lang="ts">
	import Activity from '@lucide/svelte/icons/activity';
	import Book from '@lucide/svelte/icons/book-open';
	import Bot from '@lucide/svelte/icons/bot';
	import Box from '@lucide/svelte/icons/box';
	import Calendar from '@lucide/svelte/icons/calendar';
	import Camera from '@lucide/svelte/icons/camera';
	import Chart from '@lucide/svelte/icons/chart-line';
	import Chat from '@lucide/svelte/icons/message-circle';
	import Cloud from '@lucide/svelte/icons/cloud';
	import Code from '@lucide/svelte/icons/code-xml';
	import Database from '@lucide/svelte/icons/database';
	import Download from '@lucide/svelte/icons/download';
	import Drive from '@lucide/svelte/icons/hard-drive';
	import File from '@lucide/svelte/icons/file-text';
	import Film from '@lucide/svelte/icons/film';
	import Flask from '@lucide/svelte/icons/flask-conical';
	import Folder from '@lucide/svelte/icons/folder';
	import Game from '@lucide/svelte/icons/gamepad-2';
	import Globe from '@lucide/svelte/icons/globe';
	import Home from '@lucide/svelte/icons/house';
	import Image from '@lucide/svelte/icons/image';
	import Key from '@lucide/svelte/icons/key-round';
	import Mail from '@lucide/svelte/icons/mail';
	import Monitor from '@lucide/svelte/icons/monitor';
	import Music from '@lucide/svelte/icons/music';
	import Network from '@lucide/svelte/icons/network';
	import Printer from '@lucide/svelte/icons/printer';
	import Rss from '@lucide/svelte/icons/rss';
	import Shield from '@lucide/svelte/icons/shield';
	import Utensils from '@lucide/svelte/icons/utensils';
	import { isIconName, type IconName } from '#lib/icon-names.ts';

	let { name, size = 24 }: { name: string; size?: number } = $props();

	const icons: Record<IconName, typeof Box> = {
		box: Box, monitor: Monitor, home: Home, film: Film, music: Music, image: Image, book: Book,
		file: File, folder: Folder, cloud: Cloud, database: Database, drive: Drive, shield: Shield,
		key: Key, globe: Globe, network: Network, chart: Chart, activity: Activity, code: Code,
		utensils: Utensils, rss: Rss, mail: Mail, chat: Chat, camera: Camera, printer: Printer,
		download: Download, game: Game, bot: Bot, flask: Flask, calendar: Calendar
	};
	const Icon = $derived(isIconName(name) ? icons[name] : Box);
</script>

<Icon {size} strokeWidth={1.75} aria-hidden="true" />
