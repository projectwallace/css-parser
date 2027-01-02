// CSS Custom Functions and Mixins: https://drafts.csswg.org/css-mixins-1/
import { describe, test, expect } from 'vitest'
import { parse } from './parse.ts'
import { walk } from './walk.ts'
import { parse_atrule_prelude } from './parse-atrule-prelude.ts'
import { parse_declaration } from './parse-declaration.ts'
import { parse_value } from './parse-value.ts'
import { is_brace_block, is_parameter } from './node-types.ts'
import type { CSSNode } from './css-node.ts'

// Compact `Type text` tree, so a test can assert on the whole structure at once
function tree(node: Pick<CSSNode, 'type_name' | 'text' | 'has_children' | 'children'>): unknown {
	const label = `${node.type_name} ${node.text}`
	return node.has_children ? [label, ...node.children!.map((child) => tree(child))] : label
}

function nodes(name: string, source: string) {
	return parse_atrule_prelude(name, source) as unknown as CSSNode[]
}

function prelude(name: string, source: string) {
	return nodes(name, source).map((node) => tree(node))
}

function types(name: string, source: string) {
	return parse_atrule_prelude(name, source).map((node) => node.type_name)
}

// The type of every node below `css`'s root, in document order
function outline(css: string, options?: Parameters<typeof parse>[1]) {
	const seen: string[] = []
	walk(parse(css, options), (node) => {
		seen.push(`${node.type_name} ${node.text}`)
	})
	return seen.slice(1)
}

function first_atrule(css: string) {
	return parse(css).first_child as unknown as CSSNode
}

// The block children of the first rule, as `Type text`
function body(css: string) {
	const rule = parse(css).first_child as unknown as CSSNode
	const block = rule.children!.find((child) => child.type_name === 'Block')!
	return block.children!.map((child) => `${child.type_name} ${child.text}`)
}

describe('@function prelude', () => {
	test('no parameters', () => {
		expect(prelude('function', '--f()')).toEqual(['Identifier --f'])
	})

	test('every parameter form', () => {
		expect(
			prelude(
				'function',
				'--f(--a, --b <length>, --c: 1px, --d <color>: red) returns <length-percentage>',
			),
		).toEqual([
			'Identifier --f',
			'Parameter --a',
			['Parameter --b <length>', 'Identifier <length>'],
			['Parameter --c: 1px', ['Value 1px', 'Dimension 1px']],
			['Parameter --d <color>: red', 'Identifier <color>', ['Value red', 'Identifier red']],
			'Identifier <length-percentage>',
		])
	})

	test('parameter name', () => {
		const [, a] = nodes('function', '--f(--my-arg <length>: 1px)')
		expect(is_parameter(a as unknown as Parameters<typeof is_parameter>[0]) && a.name).toBe(
			'--my-arg',
		)
	})

	test.each([
		'<length>',
		'<length>+',
		'<color>#',
		'auto',
		'auto+',
		'type(*)',
		'type(<length>)',
		'type(<length> | <percentage>)',
		'type(<length>+ | auto)',
		'type("<length>")',
		'TYPE(<length>)',
	])('accepts %s as parameter and return type', (type) => {
		const parsed = nodes('function', `--f(--a ${type}) returns ${type}`)
		expect(parsed.map((n) => n.type_name)).toEqual([
			'Identifier',
			'Parameter',
			expect.stringMatching(/^(Identifier|Function)$/),
		])
		expect(parsed[1].first_child!.text).toBe(type)
		expect(parsed[2].text).toBe(type)
	})

	test.each([
		'*',
		'length>',
		'<length',
		'< length>',
		'<length >',
		'<length> +',
		'<length>+5',
		'<length>#a',
		'<length> | <number>',
		'<length> <number>',
		'"<length>"',
		'foo(<length>)',
		'type(<length>',
		'10px',
	])('rejects %s as type', (type) => {
		expect(types('function', `--f(--a ${type})`)).toEqual(['Raw'])
		expect(types('function', `--f() returns ${type}`)).toEqual(['Raw'])
	})

	test.each([
		'--f',
		'--f ()',
		'f()',
		'-f()',
		'--f(',
		'--f(--a',
		'--f(--a:',
		'--f(a)',
		'--f(-a)',
		'--f(1px)',
		'--f(--a,,)',
		'--f(,--a)',
		'--f(--a; --b)',
		'--f(--a: 1px; 2px)',
		'--f(--a: 1px !important)',
		'--f(--a: ])',
		'--f() foo',
		'--f() returns',
		'--f() returns <length> foo',
		'--f(), --g()',
	])('keeps %s as Raw', (source) => {
		expect(prelude('function', source)).toEqual([`Raw ${source}`])
	})

	test.each(['--f(--a,)', '--f(,)', '--f( )'])('accepts trailing comma form %s', (source) => {
		expect(types('function', source)).not.toContain('Raw')
	})

	test('duplicate parameter names stay structured', () => {
		expect(types('function', '--f(--a, --a)')).toEqual(['Identifier', 'Parameter', 'Parameter'])
	})

	test('keywords and names are matched case-insensitively', () => {
		expect(types('FUNCTION', '--F() RETURNS <length>')).toEqual(['Identifier', 'Identifier'])
	})

	test('comments between every part', () => {
		expect(
			prelude(
				'function',
				'/*0*/--f(/*1*/--a/*2*/<length>/*3*/:/*4*/1px/*5*/,/*6*/)/*7*/returns/*8*/<length>/*9*/',
			),
		).toEqual([
			'Identifier --f',
			[
				'Parameter --a/*2*/<length>/*3*/:/*4*/1px',
				'Identifier <length>',
				['Value 1px', 'Dimension 1px'],
			],
			'Identifier <length>',
		])
	})

	test('empty default is a zero-length Value', () => {
		const [, a, b] = nodes('function', '--f(--a: , --b)') as CSSNode[]
		expect(a.text).toBe('--a:')
		expect(tree(a.first_child!)).toBe('Value ')
		expect(a.first_child!.end).toBe(a.end)
		expect(b.has_children).toBe(false)
	})

	test('default with nested commas and brackets', () => {
		expect(
			prelude('function', '--f(--a: rgb(0, 0, 0), --b: [x, y], --c: ({x, y}, 1))'),
		).toHaveLength(4)
		expect(prelude('function', '--f(--a: calc((1px + 2px) * 2), --b)')).toHaveLength(3)
	})

	test('{}-wrapped default keeps its commas', () => {
		const [, a, b] = nodes('function', '--f(--a: {1px, 2px}, --b)')
		expect(tree(a)).toEqual([
			'Parameter --a: {1px, 2px}',
			[
				'Value {1px, 2px}',
				['BraceBlock {1px, 2px}', 'Dimension 1px', 'Operator ,', 'Dimension 2px'],
			],
		])
		expect(b.text).toBe('--b')
	})

	test('clone() keeps parameter names, types and defaults', () => {
		const [, a, b] = nodes('function', '--f(--a <length>: 1px, --b)')
		expect(a.clone()).toMatchObject({
			type_name: 'Parameter',
			name: '--a',
			children: [
				{ type_name: 'Identifier', text: '<length>' },
				{ type_name: 'Value', children: [{ type_name: 'Dimension', value: 1, unit: 'px' }] },
			],
		})
		expect(b.clone()).toMatchObject({ name: '--b', children: [], has_children: false })
	})

	test('positions across lines', () => {
		const css = '@function --f(\n\t--a <length>: 1px,\n\t--b\n) returns\n\t<color> {}'
		const nodes = first_atrule(css).first_child!.children!
		expect(nodes.map((n) => [n.text, n.line, n.column])).toEqual([
			['--f', 1, 11],
			['--a <length>: 1px', 2, 2],
			['--b', 3, 2],
			['<color>', 5, 2],
		])
		for (const node of nodes) {
			expect(css.slice(node.start, node.end)).toBe(node.text)
		}
		const [type, value] = nodes[1].children!
		expect([type.line, type.column, value.line, value.column]).toEqual([2, 6, 2, 16])
	})
})

describe('@function body', () => {
	test('result, local variables and conditional rules', () => {
		const css = `@function --f(--a) {
			--x: var(--a);
			@media (width > 600px) { result: 1px }
			@supports (color: red) { result: 2px }
			result: var(--x);
		}`
		const block = first_atrule(css).first_child!.next_sibling!
		expect(block.children!.map((n) => n.type_name)).toEqual([
			'Declaration',
			'Atrule',
			'Atrule',
			'Declaration',
		])
	})

	test('result with a {}-wrapped function argument', () => {
		expect(body('@function --f() { result: --g({1px, 2px}); }')).toEqual([
			'Declaration result: --g({1px, 2px});',
		])
	})
})

describe('@mixin prelude', () => {
	test('name only, with and without parentheses', () => {
		expect(prelude('mixin', '--m')).toEqual(['Identifier --m'])
		expect(prelude('mixin', '--m()')).toEqual(['Identifier --m'])
	})

	test('parameters, as in @function', () => {
		expect(prelude('mixin', '--m(--a <color>: red, --b,)')).toEqual([
			'Identifier --m',
			['Parameter --a <color>: red', 'Identifier <color>', ['Value red', 'Identifier red']],
			'Parameter --b',
		])
	})

	test.each([
		'm',
		'm()',
		'--m ()',
		'--m foo',
		'--m() returns <length>',
		'--m(a)',
		'--m(--a',
		'"--m"',
		// Sass
		'foo($a, $b: 1px)',
	])('keeps %s as Raw', (source) => {
		expect(prelude('mixin', source)).toEqual([`Raw ${source}`])
	})
})

describe('@mixin body', () => {
	test('declarations, nested rules, conditional rules, @apply and @contents', () => {
		const css = `@mixin --m(--c) {
			color: var(--c);
			& + * { color: red }
			@media print { color: black }
			@apply --other(var(--c));
			@contents { color: blue }
			@contents;
		}`
		const block = first_atrule(css).first_child!.next_sibling!
		expect(block.children!.map((n) => n.type_name)).toEqual([
			'Declaration',
			'Rule',
			'Atrule',
			'Atrule',
			'Atrule',
			'Atrule',
		])
	})
})

describe('@apply', () => {
	test('dashed-ident and dashed-function', () => {
		expect(prelude('apply', '--m')).toEqual(['Identifier --m'])
		expect(prelude('apply', '--m()')).toEqual(['Function --m()'])
		expect(prelude('apply', '--m(red, 1px 2px,)')).toEqual([
			[
				'Function --m(red, 1px 2px,)',
				'Identifier red',
				'Operator ,',
				'Dimension 1px',
				'Dimension 2px',
				'Operator ,',
			],
		])
	})

	test('{}-wrapped argument', () => {
		expect(prelude('apply', '--m({1px, 2px}, 3px)')).toEqual([
			[
				'Function --m({1px, 2px}, 3px)',
				['BraceBlock {1px, 2px}', 'Dimension 1px', 'Operator ,', 'Dimension 2px'],
				'Operator ,',
				'Dimension 3px',
			],
		])
	})

	test.each([
		'm',
		'--m foo',
		'--m(1) foo',
		'--m --n',
		'--m, --n',
		// Tailwind
		'font-bold py-2',
		'hover:underline !important',
		'--m !important',
		'(--m)',
	])('keeps %s as Raw', (source) => {
		expect(prelude('apply', source)).toEqual([`Raw ${source}`])
	})

	test('blank prelude has no nodes', () => {
		expect(parse_atrule_prelude('apply', '')).toEqual([])
		expect(parse_atrule_prelude('apply', '  /* x */ ')).toEqual([])
		expect(parse_atrule_prelude('mixin', '')).toEqual([])
		expect(parse_atrule_prelude('function', ' ')).toEqual([])
	})

	test('with a contents block', () => {
		expect(body('a { @apply --m(1px) { color: red; & b { top: 0 } } top: 0 }')).toEqual([
			'Atrule @apply --m(1px) { color: red; & b { top: 0 } }',
			'Declaration top: 0',
		])
	})

	test.each([
		['a { @apply --m }', 'Atrule @apply --m'],
		['a { @apply --m(1px) }', 'Atrule @apply --m(1px)'],
		['a {\n\t@apply --m\n}', 'Atrule @apply --m'],
		['a { @apply --m /* c */ }', 'Atrule @apply --m'],
		['a { @contents }', 'Atrule @contents'],
		['a { @apply --m({a; b}) }', 'Atrule @apply --m({a; b})'],
	])('last in a block without a semicolon: %j', (css, expected) => {
		expect(body(css)).toEqual([expected])
		expect(body(`${css} b { color: red }`)).toEqual([expected])
		expect(parse(`${css} b { color: red }`).children).toHaveLength(2)
	})
})

describe('statement at-rules ended by a closing brace', () => {
	test('nested @apply does not swallow the following rule', () => {
		expect(outline('@mixin --m { @contents } b { top: 0 }', { parse_selectors: false })).toEqual([
			'Atrule @mixin --m { @contents }',
			'AtrulePrelude --m',
			'Identifier --m',
			'Block  @contents ',
			'Atrule @contents',
			'Rule b { top: 0 }',
			'Raw b',
			'Block  top: 0 ',
			'Declaration top: 0',
			'Value 0',
			'Number 0',
		])
	})

	test('also applies to other at-rules', () => {
		expect(parse('@media print { @layer a } b {}').children).toHaveLength(2)
		expect(parse('a { @include foo } b {}').children).toHaveLength(2)
	})

	test("a top-level '}' stays part of the prelude", () => {
		const root = parse('@layer a } b {}')
		expect(root.children).toHaveLength(1)
		expect(root.first_child!.text).toBe('@layer a } b {}')
	})

	test("a '}' inside parentheses does not end the at-rule", () => {
		expect(body('a { @apply --m(}); top: 0 }')).toEqual([
			'Atrule @apply --m(});',
			'Declaration top: 0',
		])
	})
})

describe('{} inside function arguments', () => {
	test.each([
		'width: --f({1px, 2px}, 3px)',
		'width: --f({a})',
		'--x: --f({a}, {b})',
		'width: calc(--f({1px}) + 1px)',
		'width: --f({a: b; c: d})',
		'width: var(--x, {a})',
		'width: --f({1px, 2px}) !important',
		'width: --f({ --g({a, b}) })',
	])('%s is a declaration', (declaration) => {
		for (const css of [
			`a { ${declaration}; top: 0 }`,
			`a { & b { ${declaration}; top: 0 } }`,
			`a { ${declaration} }`,
		]) {
			const found: string[] = []
			walk(parse(css), (node) => {
				if (node.type_name === 'Declaration') {
					found.push(node.text)
				}
				expect(node.type_name).not.toBe('Raw')
			})
			expect(found[0]).toContain(declaration)
		}
	})

	test('value keeps the braces', () => {
		const value = parse_value('--f({1px, 2px}, 3px)') as unknown as CSSNode
		const fn = value.first_child!
		expect(fn.children!.map((n) => n.type_name)).toEqual(['BraceBlock', 'Operator', 'Dimension'])
		const block = fn.first_child!
		expect(is_brace_block(block as unknown as Parameters<typeof is_brace_block>[0])).toBe(true)
		expect(block.clone().children!.map((c) => c.text)).toEqual(['1px', ',', '2px'])
	})

	test('empty and unclosed braces', () => {
		expect(tree(parse_value('--f({})') as unknown as CSSNode)).toEqual([
			'Value --f({})',
			['Function --f({})', 'BraceBlock {}'],
		])
		expect(
			() => tree(parse_value('--f({a') as unknown as CSSNode) as unknown as CSSNode,
		).not.toThrow()
		expect(() => tree(parse_value('{') as unknown as CSSNode) as unknown as CSSNode).not.toThrow()
	})

	test.each([
		['a:not(.b) { top: 0 }'],
		['&:is(a, b) { top: 0 }'],
		['b:nth-child(2n + 1) { top: 0 }'],
		['a[b="({"] { top: 0 }'],
		['a\\( { top: 0 }'],
		['a) { top: 0 }'],
		['a /* ( */ { top: 0 }'],
	])('nested rule %s is still a rule', (rule) => {
		expect(body(`x { color: red; ${rule} }`)).toEqual(['Declaration color: red;', `Rule ${rule}`])
	})

	test("an unclosed '(' consumes the rest, as in browsers", () => {
		expect(body('a { b: c( { d: e } }')).toEqual(['Declaration b: c( { d: e } }'])
	})

	test('parse_declaration', () => {
		expect(parse_declaration('width: --f({a, b})').value!.text).toBe('--f({a, b})')
	})
})

describe('robustness', () => {
	const inputs = [
		'@function --f(--a <length>: {1px, 2px}, --b: calc(1px), ) returns type(<length> | auto) {}',
		'@mixin --m(--a <color>#: red) { @apply --n({a}) { top: 0 } @contents { top: 0 } }',
		'a { @apply --m({1px, 2px}, 3px) { top: 0 } width: --f({a}) }',
	]

	test.each(inputs)('every truncation of %s parses', (input) => {
		for (let end = 0; end <= input.length; end++) {
			const source = input.slice(0, end)
			walk(parse(source), (node) => {
				expect(node.end).toBeLessThanOrEqual(source.length)
				expect(node.start).toBeLessThanOrEqual(node.end)
			})
		}
	})

	test('many parameters', () => {
		const params = Array.from({ length: 5000 }, (_, i) => `--p${i}: ${i}px`)
		expect(parse_atrule_prelude('function', `--f(${params})`)).toHaveLength(5001)
	})

	test('deeply nested defaults', () => {
		const value = '('.repeat(1000) + ')'.repeat(1000)
		expect(types('function', `--f(--a: ${value})`)).toEqual(['Identifier', 'Parameter'])
	})

	test('parse_atrule_preludes: false keeps Raw', () => {
		const css = '@mixin --m(--a) { @apply --n(1); }'
		expect(outline(css, { parse_atrule_preludes: false })).toEqual([
			`Atrule ${css}`,
			'Raw --m(--a)',
			'Block  @apply --n(1); ',
			'Atrule @apply --n(1);',
			'Raw --n(1)',
		])
	})

	test('parse_values: false', () => {
		expect(() =>
			outline('a { @apply --n({1}); b: --f({a}) }', { parse_values: false }),
		).not.toThrow()
	})
})

describe('positions of @mixin and @apply preludes', () => {
	const css = [
		'@mixin --m(',
		'\t--a <length>: 1px,',
		'\t--b: {2px, 3px}',
		') {}',
		'a {',
		'\t@apply --m(',
		'\t\t{1px, 2px},',
		'\t\t--f(3px)',
		'\t);',
		'\t@apply --n;',
		'}',
	].join('\n')

	test('every node has the right line, column and offsets', () => {
		const found: [string, number, number][] = []
		walk(parse(css), (node) => {
			if (node.type_name !== 'Atrule' || !node.has_prelude) {
				return
			}
			walk(node.prelude, (child) => {
				if (child.type_name !== 'AtrulePrelude') {
					found.push([child.text, child.line, child.column])
					// `line` and `column` point at the same place as `start`
					const before = css.slice(0, child.start).split('\n')
					expect([before.length, before.at(-1)!.length + 1]).toEqual([child.line, child.column])
					expect(css.slice(child.start, child.end)).toBe(child.text)
				}
			})
		})
		expect(found).toEqual([
			['--m', 1, 8],
			['--a <length>: 1px', 2, 2],
			['<length>', 2, 6],
			['1px', 2, 16],
			['1px', 2, 16],
			['--b: {2px, 3px}', 3, 2],
			['{2px, 3px}', 3, 7],
			['{2px, 3px}', 3, 7],
			['2px', 3, 8],
			[',', 3, 11],
			['3px', 3, 13],
			['--m(\n\t\t{1px, 2px},\n\t\t--f(3px)\n\t)', 6, 9],
			['{1px, 2px}', 7, 3],
			['1px', 7, 4],
			[',', 7, 7],
			['2px', 7, 9],
			[',', 7, 13],
			['--f(3px)', 8, 3],
			['3px', 8, 7],
			['--n', 10, 9],
		])
	})
})
