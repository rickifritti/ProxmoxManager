{
	const $ = (id) => document.getElementById(id);
	const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
	const night = matchMedia('(prefers-color-scheme: dark)');

	/* Preview: pictures of the demo, the places to click come from screens.js */
	const names = {
		start: 'Übersicht mit vier Problemen', gestartet: 'Übersicht, Paperless startet', suche: 'Suche mit dem Treffer „Jellyfin neu starten“',
		'dienst-103': 'Seite von Vaultwarden', 'dienst-104': 'Seite von Jellyfin', 'dienst-201': 'Seite von Paperless', 'dienst-202': 'Seite von Immich',
		backups: 'Backups aller Dienste', aufgaben: 'Aufgaben', speicher: 'Speicher mit Prognose', netzwerk: 'Netzwerk mit allen IPs',
		einstellungen: 'Einstellungen', helfer: 'Update-Helfer', push: 'Benachrichtigungen einrichten', zeitplaene: 'Zeitplan mit Verlauf',
		os: 'OS-Updates', luecken: 'OS-Updates mit den Sicherheitslücken von Grafana', updates: 'Updates für fünf Apps',
		'gewaehlt-1': 'Mealie ist angehakt', gewaehlt: 'Mealie und Immich sind angehakt', fertig: 'Zwei Apps sind aktualisiert'
	};
	const runs = Object.keys(SCREENS['mac-hell']).filter((id) => id.startsWith('lauf-')).length;
	const paths = {
		'/': () => (started ? 'gestartet' : 'start'), '/updates': 'updates', '/updates?art=os': 'os', '/zeitplaene': 'zeitplaene', '/backups': 'backups',
		'/aufgaben': 'aufgaben', '/speicher': 'speicher', '/netzwerk': 'netzwerk', '/einstellungen': 'einstellungen',
		'/einstellungen/update-helfer': 'helfer', '/einstellungen/benachrichtigungen': 'push',
		'/dienst/103': 'dienst-103', '/dienst/104': 'dienst-104', '/dienst/201': () => (started ? null : 'dienst-201'), '/dienst/202': 'dienst-202'
	};
	/* Buttons without an address: [on which screen, label, where to] */
	const buttons = [
		[/./, /^Suchen$/, 'suche'],
		[/^suche$/, /^Schließen$/, () => before],
		[/^suche$/, /^Jellyfin neu/, 'dienst-104'],
		[/^start$/, /^Paperless starten$/, 'gestartet'],
		[/^dienst-201$/, /^Starten$/, 'gestartet'],
		[/^(updates|fertig)$/, /^Mealie 203/, 'gewaehlt-1'],
		[/^gewaehlt-1$/, /^Mealie 203/, 'updates'],
		[/^gewaehlt-1$/, /^Immich 202/, 'gewaehlt'],
		[/^gewaehlt$/, /^Immich 202/, 'gewaehlt-1'],
		[/^gewaehlt$/, /^Jetzt aktualisieren$/, 'lauf-1'],
		[/^os$/, /^Grafana: Pakete/, 'luecken'],
		[/^luecken$/, /^Grafana: Pakete/, 'os'],
		[/^einstellungen$/, /^Hell$/, () => (setTheme('hell'), 'einstellungen')],
		[/^einstellungen$/, /^Dunkel, Orange$/, () => (setTheme('dunkel'), 'einstellungen')]
	];
	/* Guided ways: screen, what to click there (orange frame), what screen readers say */
	const tasks = [
		['Apps aktualisieren', [
			['start', /^Updates$/, 'Öffne „Updates“.'],
			['updates', /^Mealie 203/, 'Hake Mealie an.'],
			['gewaehlt-1', /^Immich 202/, 'Jetzt noch Immich. Du siehst, wie vorher gesichert wird.'],
			['gewaehlt', /^Jetzt aktualisieren/, 'Klick auf „Jetzt aktualisieren“.'],
			['lauf', null, 'Das Update läuft: prüfen, sichern, aktualisieren, Funktionscheck.'],
			['fertig', null, 'Fertig, beide Apps sind aktuell. Schau dich gern weiter um.']]],
		['Dienst starten', [
			['start', /^Paperless starten$/, 'Paperless ist ausgefallen. Klick auf „Starten“.'],
			['gestartet', null, 'Paperless startet, ein Problem weniger.']]],
		['Sicherheitslücken ansehen', [
			['updates', /^OS · /, 'Öffne den Reiter „OS“.'],
			['os', /^Grafana: Pakete/, 'Klapp bei Grafana die Lücken auf.'],
			['luecken', null, 'Jede Lücke mit Score. Eine davon wird schon ausgenutzt.']]],
		['Zeitplan mit Verlauf', [
			['start', /^Zeitpläne$/, 'Öffne „Zeitpläne“.'],
			['zeitplaene', null, 'Jeder Punkt ist ein Lauf: Grün hat geklappt, das rote Kreuz ist fehlgeschlagen.']]],
		['Push aufs iPhone', [
			['start', /^Einstellungen$/, 'Öffne oben rechts die Einstellungen.'],
			['einstellungen', /^Benachrichtigungen/, 'Öffne „Benachrichtigungen“.'],
			['push', null, 'Drei Schritte, dann kommen die Nachrichten an.']]]
	];

	const views = [['mac', $('mac').querySelector('.screen')], ['iphone', $('phone').querySelector('.screen')]];
	let screen = 'start', before = 'start', started = false, theme = 'hell', task = 0, timer = 0, turn = 0;

	const file = (device, id) => `bilder/${device}-${theme}/${id}.avif`;
	/* What the address bar of the Mac shows */
	const address = (id) => {
		if (id === 'suche') return address(before);
		if (/^(lauf|gewaehlt|fertig)/.test(id)) return '/updates';
		if (id === 'luecken') return '/updates?art=os';
		if (id === 'dienst-201') return '/dienst/201';
		return Object.keys(paths).find((path) => path !== '/' && paths[path] === id) ?? '';
	};
	const resolve = (value) => (typeof value === 'function' ? value() : value);
	/* Looks up where a place leads, without following it: a function may change something */
	const leads = (id, [label, href]) => (href ? paths[href.split('#')[0]] : buttons.find(([on, text]) => on.test(id) && text.test(label))?.[2]);

	async function show(id) {
		const mine = ++turn;
		clearTimeout(timer);
		if (id === 'gestartet') started = true;
		if (id !== screen && id === 'suche') before = screen;
		screen = id;
		const visible = views.filter(([, box]) => box.offsetParent);
		await Promise.all(visible.map(([device]) => Object.assign(new Image(), { src: file(device, id) }).decode().catch(() => undefined)));
		if (mine !== turn) return;

		const step = tasks[task]?.[1].find(([at]) => at === id || (at === 'lauf' && id.startsWith('lauf-')));
		$('hint').textContent = step ? step[2] : 'Du bist frei unterwegs.';
		$('ausprobieren').dataset.screen = id;
		$('address').textContent = `https://192.168.1.50${address(id)}`;
		visible.forEach(([device, box], index) => {
			const img = box.querySelector('img');
			box.querySelector('.old')?.remove();
			if (!calm && img.getAttribute('src') !== file(device, id)) {
				/* The last picture fades out above the new one */
				const old = img.cloneNode();
				old.className = 'old';
				old.alt = '';
				old.onanimationend = () => old.remove();
				img.after(old);
			}
			img.src = file(device, id);
			img.alt = names[id] ?? 'Das Update läuft';
			const had = box.contains(document.activeElement);
			box.querySelectorAll('.spot').forEach((spot) => spot.remove());
			let marked = false;
			for (const place of SCREENS[`${device}-${theme}`][id]) {
				const target = leads(id, place);
				if (!target || (place[1] === '/dienst/201' && started)) continue;
				const spot = document.createElement('button');
				spot.type = 'button';
				spot.className = 'spot';
				spot.setAttribute('aria-label', place[0]);
				if (index > 0) spot.tabIndex = -1; // The same page a second time
				['left', 'top', 'width', 'height'].forEach((side, i) => (spot.style[side] = `${place[i + 2]}%`));
				if (step?.[1]?.test(place[0]) && !marked) {
					marked = true;
					spot.classList.add('next');
				}
				spot.onclick = (event) => {
					event.stopPropagation();
					const to = resolve(target);
					if (to) show(to);
				};
				box.append(spot);
			}
			if (had) (box.querySelector('.next') ?? box.querySelector('.spot'))?.focus({ preventScroll: true });
		});

		const run = Number(id.match(/^lauf-(\d+)$/)?.[1]);
		if (run) {
			const following = run < runs ? `lauf-${run + 1}` : 'fertig';
			visible.forEach(([device]) => (new Image().src = file(device, following)));
			timer = setTimeout(() => show(following), 850);
		}
	}

	function setTheme(to) {
		theme = to;
		$('ausprobieren').dataset.app = to;
		$('theme').textContent = to === 'hell' ? 'Dunkel' : 'Hell';
		$('theme').setAttribute('aria-label', `App ${to === 'hell' ? 'dunkel' : 'hell'} zeigen`);
	}

	function choose(index) {
		task = index;
		started = false;
		[...$('tasks').children].forEach((button, i) => button.setAttribute('aria-pressed', i === index));
		if (index >= 0) show(tasks[index][1][0][0]);
	}

	tasks.forEach(([title], index) => {
		const button = document.createElement('button');
		button.type = 'button';
		button.textContent = title;
		button.onclick = () => choose(index);
		$('tasks').append(button);
	});
	/* A click beside everything shows what can be clicked */
	views.forEach(([, box]) => box.addEventListener('click', () => {
		box.classList.add('flash');
		setTimeout(() => box.classList.remove('flash'), 700);
	}));
	$('theme').onclick = () => (setTheme(theme === 'hell' ? 'dunkel' : 'hell'), show(screen));
	matchMedia('(max-width: 760px)').addEventListener('change', () => show(screen));
	setTheme(night.matches ? 'dunkel' : 'hell');
	choose(0);

	/* Lines in a drawing */
	const draft = (name, look, text) => {
		const element = document.createElementNS('http://www.w3.org/2000/svg', name);
		if (look) element.setAttribute('class', look);
		if (text) element.textContent = text;
		return element;
	};
	const path = (d, look) => {
		const element = draft('path', look);
		element.setAttribute('d', d);
		return element;
	};
	/** Lets the light run at the same speed on all of them. */
	const light = (runs) => {
		const longest = Math.max(...runs.map((run) => run.getTotalLength())) + 200;
		runs.forEach((run) => {
			run.style.setProperty('--end', -longest);
			run.style.setProperty('--time', `${longest / 380}s`);
		});
		return runs;
	};
	/** Straight pieces with round corners */
	const line = (points) => points.reduce((path, [x, y], i) => {
		if (i === 0) return `M${x} ${y}`;
		const [[px, py], next] = [points[i - 1], points[i + 1]];
		if (!next) return `${path}L${x} ${y}`;
		const r = Math.min(12, Math.hypot(x - px, y - py) / 2, Math.hypot(next[0] - x, next[1] - y) / 2);
		const toward = ([a, b]) => `${x + Math.sign(Math.round(a - x)) * r} ${y + Math.sign(Math.round(b - y)) * r}`;
		return `${path}L${toward([px, py])}Q${x} ${y} ${toward(next)}`;
	}, '');
	/* What happens during an update. Each moment: marks and words of the four steps, state of the service, its colour, way back */
	const marks = {
		done: 'M5 13l4 4L19 7',
		bad: 'M6 6l12 12M18 6L6 18',
		back: 'M9 14L4 9l5-5M4 9h10a6 6 0 0 1 0 12h-3'
	};
	const [checked, saved, updated] = [['done', 'Neue Version gefunden'], ['done', 'Snapshot liegt bereit'], ['done', 'Neue Version installiert']];
	const [green, amber, red] = ['#3fcf7a', '#ffb14a', '#ff6b66'];
	const moments = [
		[[['now', 'Wird geprüft …']], '2.20.1 läuft', green],
		[[checked, ['now', 'Snapshot wird angelegt …']], '2.20.1 läuft', green],
		[[checked, saved, ['now', 'Wird aktualisiert …']], 'wird aktualisiert', amber],
		[[checked, saved, updated, ['now', 'Antwortet der Dienst?']], 'startet', amber]
	];
	const ends = {
		good: {
			text: 'Der Dienst antwortet, das Update ist fertig. Den Snapshot behält ProxmoxManager noch 7 Tage.',
			more: 'Fällt dir später etwas auf, rollst du mit einem Klick zurück.',
			moments: [[[checked, saved, updated, ['done', 'Dienst antwortet']], '2.20.3 läuft', green]]
		},
		bad: {
			text: 'Der Dienst antwortet nicht. ProxmoxManager holt den Snapshot zurück, und du bekommst Bescheid.',
			more: 'Von selbst geht das bei geplanten App-Updates mit Snapshot, wenn du es im Zeitplan einschaltest. Nach einem Update von Hand reicht ein Klick.',
			moments: [
				[[checked, saved, updated, ['bad', 'Keine Antwort']], 'antwortet nicht', red],
				[[checked, ['now', 'Snapshot wird zurückgeholt …'], ['undone', 'Wird rückgängig gemacht …'], ['bad', 'Keine Antwort']], 'wird zurückgeholt', amber, true],
				[[checked, ['back', 'Snapshot zurückgeholt'], ['undone', 'Rückgängig gemacht'], ['bad', 'Keine Antwort']], '2.20.1 läuft wieder', green, true]
			]
		}
	};
	const steps = [...$('steps').children];
	let play = 0, moment;
	/** The lines between the steps, and the way back from the check to the snapshot */
	function drawRun() {
		const zero = $('run').getBoundingClientRect();
		const box = steps.map((step) => {
			const { left, top, width, height } = step.getBoundingClientRect();
			return { x: left - zero.left, y: top - zero.top, w: width, h: height };
		});
		const down = box[1].y > box[0].y + 10;
		const [states, , , returns] = moment;
		const between = box.slice(1).map((to, i) => {
			const from = box[i];
			const middle = down ? from.x + 40 : from.y + 40;
			const points = down ? [[middle, from.y + from.h], [middle, to.y]] : [[from.x + from.w, middle], [to.x, middle]];
			const passed = states[i + 1] && states[i + 1][0] !== 'undone' && !(returns && i > 0);
			return path(line(points), passed ? 'good' : '');
		});
		const [safe, check] = [box[1], box[3]];
		const way = down
			? [[check.x + check.w, check.y + check.h / 2], [check.x + check.w + 24, check.y + check.h / 2], [check.x + check.w + 24, safe.y + safe.h / 2], [safe.x + safe.w + 5, safe.y + safe.h / 2]]
			: [[check.x + check.w / 2, check.y + check.h], [check.x + check.w / 2, check.y + check.h + 40], [safe.x + safe.w / 2, check.y + check.h + 40], [safe.x + safe.w / 2, safe.y + safe.h + 5]];
		const [x, y] = way[3];
		const tip = down ? `M${x + 9} ${y - 8}L${x} ${y}L${x + 9} ${y + 8}` : `M${x - 8} ${y + 9}L${x} ${y}L${x + 8} ${y + 9}`;
		const back = returns ? [path(line(way), 'glow'), path(line(way), 'hot'), path(tip, 'hot')] : [path(line(way), 'link'), path(tip)];
		const word = draft('text', returns ? 'loud' : '', returns ? 'Zurück auf den Snapshot' : 'Falls etwas schiefgeht');
		[['x', (safe.x + check.x + check.w) / 2], ['y', check.y + check.h + 64], ['text-anchor', 'middle']].forEach(([name, value]) => word.setAttribute(name, value));
		$('loop').replaceChildren(...between, ...back, ...(down ? [] : [word]));
		if (returns) $('loop').append(...light([path(line(way), 'run')]));
	}
	function showMoment(next) {
		moment = next;
		const [states, state, dot] = moment;
		steps.forEach((step, i) => {
			const [look = '', word = ''] = states[i] ?? [];
			step.className = look;
			step.querySelector('em').textContent = word;
			const sign = draft('svg');
			sign.setAttribute('viewBox', '0 0 24 24');
			if (look === 'undone') sign.append(path('M6 12h12'));
			else if (marks[look]) sign.append(path(marks[look]));
			step.querySelector('i').replaceChildren(...(sign.firstChild ? [sign] : []));
		});
		$('who').querySelector('span').textContent = state;
		$('who').style.setProperty('--dot', dot);
		drawRun();
	}
	function tell(end) {
		const more = document.createElement('small');
		more.textContent = ends[end].more;
		$('result').replaceChildren(ends[end].text, more);
		document.querySelectorAll('.choice button').forEach((button) => button.setAttribute('aria-pressed', button.dataset.end === end));
	}
	document.querySelectorAll('.choice button').forEach((button) => {
		button.onclick = () => {
			clearInterval(play);
			const end = button.dataset.end;
			tell(end);
			const film = [...moments, ...ends[end].moments];
			if (calm) return showMoment(film.at(-1));
			showMoment(film.shift());
			play = setInterval(() => {
				showMoment(film.shift());
				if (film.length === 0) clearInterval(play);
			}, 1000);
		};
	});
	tell('good');
	showMoment(ends.good.moments[0]);
	new ResizeObserver(drawRun).observe($('run'));

	/* How it works together: [button, text, ways (see "routes"), nodes that light up, state of a service] */
	const cases = [
		['Nachsehen', 'Du öffnest die Adresse im Browser. ProxmoxManager fragt einen Host, und der kennt den ganzen Cluster. Ist er nicht erreichbar, ist der nächste dran.', ['look'], 'browser pm api1 api2'],
		['Starten', 'Du startest Grafana auf dem Smartphone. ProxmoxManager gibt das an die Proxmox-API weiter, und die startet den Container.', ['start'], 'phone pm api1 grafana', ['grafana', 'busy', 'startet']],
		['Aktualisieren', 'Das macht der Update-Helfer auf dem Host, auf dem der Container liegt. Er sichert Immich zuerst, dann läuft das Update im Container.', ['update'], 'browser pm helper2 immich', ['immich', 'busy', 'Update']],
		['Nachricht', 'Jellyfin fällt aus. ProxmoxManager erfährt das von der Proxmox-API und meldet es über ntfy auf dein Smartphone, auch unterwegs. Am Router musst du nichts öffnen.', ['push'], 'jellyfin api1 pm ntfy phone', ['jellyfin', 'down', 'aus']],
		['Neue Versionen', 'Danach schaut ProxmoxManager bei GitHub und einigen Paketquellen. Schaltest du die Profi-Ansicht ein, fragt er OSV.dev nach Sicherheitslücken.', ['github', 'osv'], 'pm github osv']
	];
	const net = $('net');
	const nodes = Object.fromEntries([...net.querySelectorAll('[data-node]')].map((node) => [node.dataset.node, node]));
	let current = 0;

	/** All lines, measured from where the nodes are right now */
	function routes() {
		const zero = net.getBoundingClientRect();
		const box = Object.fromEntries(Object.entries(nodes).map(([name, node]) => {
			const { left, top, width, height } = node.getBoundingClientRect();
			return [name, { x: left - zero.left, y: top - zero.top, w: width, h: height }];
		}));
		const down = box.pm.y > box.browser.y + box.browser.h;
		/* "along" runs from the devices to the hosts, "across" at a right angle to it */
		const at = (along, across) => (down ? [across, along] : [along, across]);
		const [from, size, side, breadth] = down ? ['y', 'h', 'x', 'w'] : ['x', 'w', 'y', 'h'];
		const start = (name) => box[name][from];
		const end = (name) => box[name][from] + box[name][size];
		const mid = (name, part = 0.5) => box[name][side] + box[name][breadth] * part;

		/* Each port has its own line. It is straight if the port lies beside the app, and none of them cross. */
		const free = start('api1') - end('pm');
		const [first, last] = [mid('pm', 0) + 20, mid('pm', 1) - 20];
		const keep = (value, low, high) => Math.min(Math.max(value, low), high);
		const [second, third] = [keep(mid('helper1'), first + 22, last - 44), keep(mid('api2'), first + 44, last - 22)];
		const exits = { api1: keep(mid('api1'), first, second - 22), helper1: second, api2: third, helper2: keep(mid('helper2'), third + 22, last) };
		const port = (name) => {
			const bend = end('pm') + free * (name === 'api1' || name === 'helper2' ? 0.4 : 0.65);
			return [at(end('pm') - 20, exits[name]), at(bend, exits[name]), at(bend, mid(name)), at(start(name) + 8, mid(name))];
		};
		const device = (name) => [at(end(name) - 8, mid(name)), at(start('pm') + 20, mid(name))];
		const between = (end('api1') + start('grafana')) / 2;
		const inside = [at(between, mid('api1')), at(between, mid('api2'))];
		const bus = [at(end('api1') - 8, mid('api1')), ...inside, at(end('api2') - 8, mid('api2'))];

		const roof = nodes.pm.parentElement.getBoundingClientRect().top - zero.top;
		const middle = box.pm.x + box.pm.w / 2;
		const web = (name, part = 0.5) => {
			const low = box[name].y + box[name].h;
			const x = name === 'github' ? middle : box[name].x + box[name].w * part;
			return [[middle, box.pm.y + 20], [middle, (low + roof) / 2], [x, (low + roof) / 2], [x, low - 8]].filter((_, i) => name !== 'github' || i % 3 === 0);
		};
		const falls = box.ntfy.x + box.ntfy.w * 0.25;
		const push = [[falls, box.ntfy.y + box.ntfy.h - 8], [falls, box.phone.y + 8]];
		const back = (points) => [...points].reverse();
		const jellyfin = [at(start('jellyfin') + 8, mid('jellyfin')), at(between, mid('jellyfin')), at(between, mid('api1')), at(end('api1') - 8, mid('api1'))];
		return {
			base: [device('browser'), device('phone'), port('api1'), port('api2'), port('helper1'), port('helper2'), web('ntfy', 0.75), web('github'), web('osv'), push],
			bus,
			cluster: down ? [(box.jellyfin.x + box.jellyfin.w + box.paperless.x) / 2, between - 8, 'middle'] : [between + 11, box.paperless.y - 14, 'start'],
			label: down ? [box.phone.x + box.phone.w / 2 + 10, (end('phone') + start('pm')) / 2 + 5, 'start'] : [(end('browser') + start('pm')) / 2, mid('phone') - 10, 'middle'],
			ways: {
				look: [device('browser'), port('api1'), bus],
				start: [device('phone'), port('api1'), [at(end('api1') - 8, mid('api1')), at(start('grafana') + 8, mid('grafana'))]],
				update: [device('browser'), port('helper2'), [at(end('helper2') - 8, mid('helper2')), at(start('immich') + 8, mid('immich'))]],
				push: [jellyfin, back(port('api1')), web('ntfy', 0.75), push],
				github: [web('github')],
				osv: [web('osv')]
			}
		};
	}

	function draw() {
		const { base, bus, cluster, label, ways } = routes();
		const words = [['HTTPS', label], ['Cluster', cluster]].map(([word, place]) => {
			const text = draft('text', '', word);
			['x', 'y', 'text-anchor'].forEach((name, i) => text.setAttribute(name, place[i]));
			return text;
		});
		const active = cases[current][2].map((name) => ways[name]);
		const hot = active.flat().map(line);
		/* One piece per way, so that the light runs through. Between two parts it is behind a node. */
		const runs = active.map((parts) => path(line(parts.flat()), 'run'));
		$('lines').replaceChildren(...base.map((points) => path(line(points))), path(line(bus), 'link'), ...hot.map((d) => path(d, 'glow')), ...hot.map((d) => path(d, 'hot')), ...light(runs), ...words);
	}
	function follow(index) {
		current = index;
		const [, text, , on, state] = cases[index];
		$('way').textContent = text;
		[...$('cases').children].forEach((button, i) => button.setAttribute('aria-pressed', i === index));
		Object.entries(nodes).forEach(([name, node]) => {
			const [mine, look, word] = state?.[0] === name ? state : [];
			node.classList.toggle('on', on.split(' ').includes(name));
			if (!node.classList.contains('lxc')) return;
			node.classList.toggle('busy', Boolean(mine) && look === 'busy');
			node.classList.toggle('down', Boolean(mine) && look === 'down');
			node.querySelector('span').textContent = word ?? 'läuft';
		});
		draw();
	}
	cases.forEach(([title], i) => {
		const button = document.createElement('button');
		button.type = 'button';
		button.textContent = title;
		button.onclick = () => follow(i);
		$('cases').append(button);
	});
	follow(0);
	/* Also when the font arrives and the nodes change their size */
	new ResizeObserver(draw).observe(net);
	document.fonts.ready.then(draw);

	/* Features: [screen, title, text, colour, pictures, pictures on a phone if others fit better].
	   A picture is 'phone' (the iPhone with this screen) or a part of a screen: [device, left, top, width, height in percent] */
	const features = [
		['zeitplaene', 'Zeitpläne mit Verlauf', 'Täglich, wöchentlich oder monatlich. Die Zeitachse zeigt jeden Lauf und den nächsten Termin.', 'green wide', [['mac', 6.95, 23.75, 86.1, 59.6]], [['iphone', 4.4, 22.3, 91.2, 70]]],
		['backups', 'Backup-Ampel', 'Was fehlgeschlagen oder zu alt ist, steht oben.', 'plain', ['phone']],
		['suche', 'Suche, die auch handelt', '„jelly neu“ eintippen, Enter, Jellyfin startet neu.', 'plain', ['phone']],
		['luecken', 'Sicherheitslücken im Blick', 'Die Profi-Ansicht zeigt, welche Lücken ein OS-Update schließt und welche schon ausgenutzt werden.', 'red wide', [['mac', 7, 39.7, 59, 60.3]], [['iphone', 4.4, 9.9, 91.2, 82.3]]],
		['speicher', 'Speicher mit Prognose', 'Du siehst, wann ein Speicher voll sein wird.', 'amber', [['iphone', 4.4, 18.1, 91.2, 21.7], ['iphone', 4.4, 49.1, 91.2, 31.9]]],
		['netzwerk', 'Alle IPs auf einer Seite', 'Doppelt vergebene fallen sofort auf.', 'plain', [['iphone', 4.4, 30.1, 91.2, 14.9], ['iphone', 4.4, 48, 91.2, 44.3]]],
		['push', 'Nachricht aufs iPhone', 'Wenn ein Dienst ausfällt oder ein Backup fehlschlägt.', 'solid', ['phone']]
	];
	const sizes = { mac: [1280, 800], iphone: [390, 780] };
	const make = (tag, className, ...inside) => {
		const element = document.createElement(tag);
		element.className = className;
		element.append(...inside);
		return element;
	};
	function picture(id, part) {
		const [device, x, y, width, height] = part === 'phone' ? ['iphone', 0, 0, 100, 100] : part;
		const img = make('img', '');
		img.alt = '';
		img.loading = 'lazy';
		[img.width, img.height] = sizes[device];
		img.src = `bilder/${device}-${night.matches ? 'dunkel' : 'hell'}/${id}.avif`;
		if (part === 'phone') {
			const status = make('span', 'status', make('b', '', '9:41'), make('i', ''), make('u', ''));
			return make('span', 'phone', make('span', 'glass', status, make('span', 'screen', img)));
		}
		/* The part keeps the round corners of the card in the app (20 pixels) */
		const [w, h] = [(sizes[device][0] * width) / 100, (sizes[device][1] * height) / 100];
		const box = make('span', 'cut', img);
		box.style.cssText = `aspect-ratio:${w / h};border-radius:${2000 / w}% / ${2000 / h}%`;
		img.style.cssText = `width:${10000 / width}%;left:${(-x / width) * 100}%;top:${(-y / height) * 100}%`;
		return box;
	}
	for (const [id, title, text, look, parts, small] of features) {
		const button = make('button', look, make('span', 'text', make('b', '', title), make('span', '', text)));
		button.type = 'button';
		button.dataset.screen = id;
		button.dataset.app = night.matches ? 'dunkel' : 'hell';
		button.append(make('span', small ? 'show large' : 'show', ...parts.map((part) => picture(id, part))));
		if (small) button.append(make('span', 'show small-only', ...small.map((part) => picture(id, part))));
		button.onclick = () => {
			choose(-1);
			if (id === 'suche') screen = 'start';
			show(id);
			$('ausprobieren').scrollIntoView({ behavior: calm ? 'auto' : 'smooth' });
		};
		$('grid').append(button);
	}

	$('copy').onclick = async () => {
		const text = $('command').textContent;
		try {
			await navigator.clipboard.writeText(text);
			$('copy').textContent = 'Kopiert';
		} catch {
			getSelection().selectAllChildren($('command'));
			$('copy').textContent = 'Markiert';
		}
		setTimeout(() => ($('copy').textContent = 'Kopieren'), 2000);
	};

	/* The menu shows where you are */
	const links = [...document.querySelectorAll('.top nav a')];
	const places = links.map((link) => document.querySelector(link.hash));
	const mark = () => {
		const now = places.findLastIndex((place) => place.getBoundingClientRect().top < innerHeight * 0.4);
		const last = places.at(-1).getBoundingClientRect().bottom < innerHeight * 0.4; // Below the last one there is no link
		links.forEach((link, i) => (i === now && !last ? link.setAttribute('aria-current', 'true') : link.removeAttribute('aria-current')));
		document.querySelector('.top').classList.toggle('away', scrollY > 8);
	};
	addEventListener('scroll', mark, { passive: true });
	mark();

	/* Without an answer the link simply says "Neueste Version" */
	fetch('https://api.github.com/repos/rickifritti/ProxmoxManager/releases/latest')
		.then((answer) => (answer.ok ? answer.json() : null))
		.then((release) => {
			if (/^v\d+\.\d+\.\d+$/.test(release?.tag_name)) document.querySelectorAll('.version').forEach((link) => (link.textContent = `Version ${release.tag_name.slice(1)}`));
		})
		.catch(() => undefined);
}
