import type { IDataObject, INodeProperties } from 'n8n-workflow';

/** n8n's UX guidelines: Simplify returns at most 10 fields. */
export const MAX_SIMPLIFIED_FIELDS = 10;

/** The Simplify parameter, with the copy from n8n's UX guidelines. */
export const simplifyParameter: INodeProperties = {
	displayName: 'Simplify',
	name: 'simplify',
	type: 'boolean',
	default: true,
	description: 'Whether to return a simplified version of the response instead of the raw data',
};

/**
 * Declares the fields an operation's Simplify keeps, most useful first. Dotted
 * paths reach into nested objects. Operations call this when their module loads,
 * so a list longer than 10 fails in the unit tests, not in a workflow.
 */
export function defineSimplifiedFields(paths: string[]): string[] {
	if (paths.length > MAX_SIMPLIFIED_FIELDS) {
		throw new RangeError(
			`Simplify keeps at most ${MAX_SIMPLIFIED_FIELDS} fields; this list has ${paths.length}: ${paths.join(', ')}`,
		);
	}
	return paths;
}

/** Reads a dotted path. `undefined` when any step is missing. */
function readPath(data: IDataObject, path: string): unknown {
	let current: unknown = data;
	for (const key of path.split('.')) {
		if (current === null || typeof current !== 'object' || !(key in current)) return undefined;
		current = (current as IDataObject)[key];
	}
	return current;
}

/**
 * Picks the given paths, in order, as top-level keys: `a.b.c` becomes `a_b_c`.
 * Fields the response doesn't have are left out.
 */
export function simplify(data: IDataObject, paths: string[]): IDataObject {
	const result: IDataObject = {};
	for (const path of paths) {
		const value = readPath(data, path);
		if (value !== undefined) result[path.split('.').join('_')] = value as IDataObject[string];
	}
	return result;
}
