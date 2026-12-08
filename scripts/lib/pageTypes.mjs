// The JSON Schema (Draft 7) to TypeScript emitter behind scripts/page-types.mjs: the subset content/page uses, and a
// refusal for anything else. Named types are the page-record shapes the components take; every other node is inlined.

/** JSON pointer (in content/page unless a full URL) -> exported type name. */
export const NAMES = {
	'#/definitions/block': 'PageBlock',
	'#/definitions/block/properties/items/items': 'PageListItem',
	'#/definitions/block/properties/items/items/properties/steps': 'PageItemSteps',
	'#/definitions/block/properties/links/items': 'PageBoardLink',
	'#/definitions/block/properties/steps/items': 'PageTimelineStep',
	'#/definitions/statusTag': 'PageStatusTag',
	'#/definitions/boardWord': 'PageBoardWord',
	'#/definitions/cta': 'PageCta',
	'#/definitions/section/properties/crossLinks/items': 'PageCrossLink',
	'https://schemas.luh.tech/_enums/venture.enum.json#': 'VentureRef',
};

// Keywords that carry no type: annotations (and any x- extension annotation) and value constraints. Anything else
// unrecognised fails.
const IGNORED = new Set([
	'description', 'examples', '$comment', 'title', 'default', '$id', '$schema', 'version',
	'minLength', 'maxLength', 'pattern', 'format', 'minimum', 'maximum', 'exclusiveMinimum', 'exclusiveMaximum',
	'multipleOf', 'minItems', 'maxItems', 'uniqueItems', 'minProperties', 'maxProperties', 'contentEncoding',
]);
const HANDLED = new Set(['type', 'enum', 'const', 'properties', 'required', 'additionalProperties', 'items', 'oneOf', 'anyOf', 'allOf', '$ref', 'definitions']);

const decode = (s) => s.replace(/~1/g, '/').replace(/~0/g, '~');
export function at(doc, frag) {
	let node = doc;
	for (const p of frag.replace(/^#\/?/, '').split('/').filter(Boolean)) {
		node = node?.[decode(p)];
		if (node === undefined) throw new Error(`unresolved pointer ${frag}`);
	}
	return node;
}

/** A oneOf/anyOf whose branches only state which properties are present (required / not), as items[].steps does. */
const constraintOnly = (b) => Object.keys(b).every((k) => k === 'required' || k === 'not' || k === 'description');
// allOf entries that only add conditional requirements (if/then[/else] with required), as statusTag's do.
const conditionalOnly = (b) => Object.keys(b).every((k) => ['if', 'then', 'else', 'description'].includes(k));

const lit = (v) => (typeof v === 'string' ? `'${v.replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'` : JSON.stringify(v));
const key = (k) => (/^[A-Za-z_$][A-Za-z0-9_$]*$/.test(k) ? k : lit(k));

/**
 * @param {object} root the content/page schema
 * @param {string} rootId its $id
 * @param {Map<string, object>} docs external documents by URL (no fragment)
 * @returns {string} the generated declarations
 */
export function emitTypes(root, rootId, docs) {
	const out = [];
	const ctx = (base) => ({ base, doc: base === rootId ? root : docs.get(base) });

	function nameFor(base, ptr) {
		const full = base === rootId ? ptr : `${base}${ptr}`;
		return NAMES[full];
	}

	function emit(node, base, ptr, indent, top = false) {
		if (!top) {
			const n = nameFor(base, ptr);
			if (n) return n;
		}
		for (const k of Object.keys(node)) {
			if (!IGNORED.has(k) && !HANDLED.has(k) && !k.startsWith('x-')) throw new Error(`${base}${ptr}: keyword ${k} is not expressed by the emitter`);
		}
		if (node.$ref) {
			const [url, frag = ''] = node.$ref.split('#');
			const tBase = url === '' ? base : url;
			const { doc } = ctx(tBase);
			if (!doc) throw new Error(`${node.$ref}: document not loaded`);
			const tPtr = `#${frag}`;
			return emit(at(doc, tPtr), tBase, tPtr, indent);
		}
		if ('const' in node) return lit(node.const);
		if (node.enum) return node.enum.map(lit).join(' | ');
		const alts = node.oneOf ?? node.anyOf;
		if (alts && alts.every(constraintOnly) && node.properties) {
			// One object shape per branch: the properties that branch requires, and only those.
			return alts.map((b) => objectType(node, base, ptr, indent, b.required ?? [], true)).join(' | ');
		}
		if (alts) {
			const key = node.oneOf ? 'oneOf' : 'anyOf';
			if (node.type || node.properties) throw new Error(`${base}${ptr}: ${key} beside its own shape is not expressed`);
			return alts.map((b, i) => emit(b, base, `${ptr}/${key}/${i}`, indent)).join(' | ');
		}
		if (node.allOf && !node.allOf.every(conditionalOnly)) throw new Error(`${base}${ptr}: allOf other than if/then is not expressed`);
		const types = Array.isArray(node.type) ? node.type : node.type ? [node.type] : [];
		if (!types.length && node.properties) types.push('object');
		if (!types.length) throw new Error(`${base}${ptr}: no type`);
		return types.map((t) => {
			switch (t) {
				case 'string': return 'string';
				case 'integer': case 'number': return 'number';
				case 'boolean': return 'boolean';
				case 'null': return 'null';
				case 'array': {
					if (!node.items || Array.isArray(node.items)) throw new Error(`${base}${ptr}: array without one items schema`);
					const inner = emit(node.items, base, `${ptr}/items`, indent);
					return /[|&]/.test(inner) && !/^\{[\s\S]*\}$/.test(inner) ? `(${inner})[]` : `${inner}[]`;
				}
				case 'object': return objectType(node, base, ptr, indent, node.required ?? [], false);
				default: throw new Error(`${base}${ptr}: type ${t}`);
			}
		}).join(' | ');
	}

	function objectType(node, base, ptr, indent, required, only) {
		const props = node.properties ?? {};
		const names = only ? required : Object.keys(props);
		if (!names.length) {
			if (node.additionalProperties === false) return 'Record<string, never>';
			return 'Record<string, unknown>';
		}
		const pad = '\t'.repeat(indent + 1);
		const lines = names.map((k) => {
			if (!props[k]) throw new Error(`${base}${ptr}: required ${k} has no property schema`);
			return `${pad}${key(k)}${required.includes(k) ? '' : '?'}: ${emit(props[k], base, `${ptr}/properties/${k}`, indent + 1)};`;
		});
		if (node.additionalProperties && node.additionalProperties !== false) {
			lines.push(`${pad}[key: string]: unknown;`);
		}
		return `{\n${lines.join('\n')}\n${'\t'.repeat(indent)}}`;
	}

	for (const [full, name] of Object.entries(NAMES)) {
		const isLocal = full.startsWith('#');
		const base = isLocal ? rootId : full.split('#')[0];
		const ptr = isLocal ? full : `#${full.split('#')[1] ?? ''}`;
		const { doc } = ctx(base);
		if (!doc) throw new Error(`${full}: document not loaded`);
		const t = emit(at(doc, ptr), base, ptr, 0, true);
		const single = t.startsWith('{') && !t.includes('\n} | {');
		out.push(single ? `export interface ${name} ${t}` : `export type ${name} = ${t};`);
	}
	return `${out.join('\n\n')}\n`;
}
