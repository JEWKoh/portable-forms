// Fixed ports that are rarely used. Set PF_E2E_SERVER_PORT and PF_E2E_DEVICE_PORT when they are taken.
export const SERVER_PORT = Number(process.env['PF_E2E_SERVER_PORT'] ?? 4391);
export const DEVICE_PORT = Number(process.env['PF_E2E_DEVICE_PORT'] ?? 4392);
export const SERVER_URL = `http://127.0.0.1:${SERVER_PORT}`;
export const DEVICE_URL = `http://127.0.0.1:${DEVICE_PORT}`;
