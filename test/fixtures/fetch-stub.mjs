// Stubs fetch for bin/luhtech-page-claims.mjs: answers the GitHub contents API from STUB_FILES
// ({"<repo>/<path>": <json>}), base64-encoded the way the API returns content.
const files = JSON.parse(process.env.STUB_FILES ?? '{}');
globalThis.fetch = async (url) => {
  const m = String(url).match(/repos\/luh-tech\/([^/]+)\/contents\/(.+)\?ref=main$/);
  const doc = m && files[`${m[1]}/${m[2]}`];
  if (!doc) return { ok: false, status: 404, json: async () => ({}) };
  return { ok: true, status: 200, json: async () => ({ content: Buffer.from(JSON.stringify(doc)).toString('base64') }) };
};
