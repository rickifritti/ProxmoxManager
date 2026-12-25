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
	/* Guided ways: screen, what to click there, what the hint says */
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

		const way = tasks[task]?.[1] ?? [];
		const at = way.findIndex(([name]) => name === id || (name === 'lauf' && id.startsWith('lauf-')));
		const step = way[at];
		$('hint').textContent = step ? step[2] : 'Du bist frei unterwegs. Klick neben einen Knopf, dann leuchtet auf, was geht.';
		$('count').replaceChildren(...(step ? way : []).map((_, i) => Object.assign(document.createElement('i'), { className: i <= at ? 'on' : '' })));
		$('next').disabled = step?.[0] === 'lauf';
		$('next').textContent = !step ? 'Zurück zur Führung' : at === way.length - 1 ? 'Nächstes Beispiel' : 'Weiter';
		$('next').onclick = () => {
			if (!step) return choose(Math.max(task, 0));
			if (at === way.length - 1) return choose((task + 1) % tasks.length);
			visible[0][1].querySelector('.next')?.click();
		};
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

	/* What happens during an update */
	const ends = {
		good: ['Fertig', 'Den Snapshot behält ProxmoxManager noch 7 Tage. Fällt dir später etwas auf, rollst du mit einem Klick zurück.'],
		bad: ['Zurück auf den Snapshot', 'Der Dienst läuft wieder wie vor dem Update, und du bekommst Bescheid. Das gilt für geplante App-Updates mit Snapshot, wenn du es im Zeitplan einschaltest. Nach einem Update von Hand rollst du den Snapshot mit einem Klick selbst zurück.']
	};
	const steps = [...$('steps').children];
	let play = 0;
	function finish(end) {
		steps.forEach((step, i) => (step.className = end === 'bad' && i > 0 ? 'back' : 'done'));
		const title = document.createElement('b');
		title.textContent = ends[end][0];
		$('result').replaceChildren(title, ends[end][1]);
	}
	document.querySelectorAll('.choice button').forEach((button) => {
		button.onclick = () => {
			clearInterval(play);
			document.querySelectorAll('.choice button').forEach((other) => other.setAttribute('aria-pressed', other === button));
			const end = button.dataset.end;
			if (calm) return finish(end);
			steps.forEach((step) => (step.className = ''));
			$('result').textContent = 'Das Update läuft …';
			/* Forward through all steps, and back to the snapshot if the service does not answer */
			const way = [0, 1, 2, 3, ...(end === 'bad' ? [-3, -2, -1] : [])];
			play = setInterval(() => {
				const at = way.shift();
				if (at === undefined) return clearInterval(play), finish(end);
				steps[Math.abs(at)].className = at < 0 || (at === 3 && end === 'bad') ? 'back' : 'done';
			}, 480);
		};
	});
	finish('good');

	/* Features: [screen, title, text, colour, pictures, pictures on a phone if others fit better].
	   A picture is 'phone' (the iPhone with this screen) or a part of a screen: [device, left, top, width, height in percent] */
	const features = [
		['zeitplaene', 'Zeitpläne mit Verlauf', 'Täglich, wöchentlich oder monatlich. Die Zeitachse zeigt jeden Lauf und den nächsten Termin.', 'green wide', [['mac', 6.95, 23.75, 86.1, 59.6]], [['iphone', 4.4, 22.3, 91.2, 70]]],
		['backups', 'Backup-Ampel', 'Was fehlgeschlagen oder zu alt ist, steht oben.', 'plain', ['phone']],
		['suche', 'Suche, die auch handelt', '„jelly neu“ eintippen, Enter, Jellyfin startet neu.', 'plain', ['phone']],
		['luecken', 'Sicherheitslücken im Blick', 'Die Profi-Ansicht zeigt, welche Lücken ein OS-Update schließt und welche schon ausgenutzt werden.', 'red wide', [['mac', 7, 35.9, 59, 64.1]], [['iphone', 4.4, 9.9, 91.2, 82.3]]],
		['speicher', 'Speicher mit Prognose', 'Du siehst, wann ein Speicher voll sein wird.', 'amber', [['iphone', 4.4, 61.8, 91.2, 29], ['iphone', 4.4, 28.6, 91.2, 31.3]]],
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
