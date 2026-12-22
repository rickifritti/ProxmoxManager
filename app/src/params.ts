import { defineParams } from '@sveltejs/kit/params';

export const params = defineParams({
	vmid: (param) => (/^[1-9]\d{2,8}$/.test(param) ? param : undefined),
	node: (param) => (/^[A-Za-z0-9-]{1,63}$/.test(param) ? param : undefined),
	job: (param) => (/^[0-9a-f]{16}$/.test(param) ? param : undefined)
});
