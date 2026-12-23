/**
 * v2's resources and their operations. Each branch that adds an operation adds
 * its value here, so the router and the resource files agree.
 */
export type H2oGpTeMap = {
	chat: never;
	collection: never;
	document: never;
};

export type H2oGpTeResource = keyof H2oGpTeMap;
