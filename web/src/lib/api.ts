// The US shift runs on US Central time (Houston); the demo clock uses it for "today".
export const nowCentral = () => new Date(Date.now() - 6 * 36e5).toISOString().slice(0, 16);
export const json = (o: unknown, status = 200) => Response.json(o, { status });
