import guardian from '@guardian/eslint-config';

export default [
	{
		ignores: [
			'**/dist/**',
			'**/cdk.out/**',
			'**/audit-output/**',
			'**/playwright-report/**',
			'**/test-results/**',
			'projects/page-runner/prisma/client/**',
		],
	},
	...guardian.configs.recommended,
];
