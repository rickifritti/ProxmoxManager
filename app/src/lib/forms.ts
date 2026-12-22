import type { enhance } from '$app/forms';

export type FormSubmit = NonNullable<Parameters<typeof enhance>[1]>;

/** SvelteKit empties a form after success. Settings should stay visible instead. */
export const keepValues: FormSubmit =
	() =>
	({ update }) =>
		update({ reset: false });
