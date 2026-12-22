import { defineParams } from '@sveltejs/kit/params';

export const params = defineParams({
	vmid: (param) => (/^[1-9]\d{2,8}$/.test(param) ? param : undefined)
});
