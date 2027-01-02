import { describe, test, expect } from 'vitest'
import { parse } from './parse.ts'
import { parse_declaration } from './parse-declaration.ts'
import {
	STYLESHEET,
	STYLE_RULE,
	SELECTOR_LIST,
	DECLARATION,
	AT_RULE,
	BLOCK,
	IDENTIFIER,
	NUMBER,
	DIMENSION,
	VALUE,
	RAW,
	SELECTOR,
	FUNCTION,
	OPERATOR,
} from './constants.ts'
import {
	walk,
	traverse,
	walk_declarations,
	walk_selectors,
	walk_values,
	SKIP,
	BREAK,
} from './walk.ts'

describe('walk', () => {
	test('should visit single node', () => {
		const root = parse('', { parse_selectors: false, parse_values: false })
		const visited: number[] = []

		walk(root, (node) => {
			visited.push(node.type)
		})

		expect(visited).toEqual([STYLESHEET])
	})

	test('should visit all nodes in simple rule', () => {
		const root = parse('body { color: red; }', { parse_selectors: false, parse_values: true })
		const visited: number[] = []

		walk(root, (node) => {
			visited.push(node.type)
		})

		expect(visited).toEqual([
			STYLESHEET,
			STYLE_RULE,
			RAW,
			BLOCK,
			DECLARATION,
			VALUE,
			IDENTIFIER, // red
		])
	})

	test('should visit nodes in depth-first order', () => {
		const root = parse('body { color: red; margin: 0; } div { padding: 1rem; }', {
			parse_selectors: false,
			parse_values: true,
		})
		const visited: number[] = []

		walk(root, (node) => {
			visited.push(node.type)
		})

		expect(visited).toEqual([
			STYLESHEET,
			STYLE_RULE, // body rule
			RAW, // body selector
			BLOCK, // body block
			DECLARATION, // color: red
			VALUE,
			IDENTIFIER, // red
			DECLARATION, // margin: 0
			VALUE,
			NUMBER, // 0
			STYLE_RULE, // div rule
			RAW, // div selector
			BLOCK, // div block
			DECLARATION, // padding: 1rem
			VALUE,
			DIMENSION, // 1rem
		])
	})

	test('should visit nested rules', () => {
		const root = parse('.parent { color: red; .child { color: blue; } }', {
			parse_selectors: false,
			parse_values: false,
		})
		const visited: number[] = []

		walk(root, (node) => {
			visited.push(node.type)
		})

		expect(visited).toEqual([
			STYLESHEET,
			STYLE_RULE, // .parent
			RAW, // .parent selector
			BLOCK, // .parent block
			DECLARATION, // color: red
			RAW, // color: red value
			STYLE_RULE, // .child (nested inside parent's block)
			RAW, // .child selector
			BLOCK, // .child block
			DECLARATION, // color: blue
			RAW, // color: blue value
		])
	})

	test('should visit at-rule nodes', () => {
		const root = parse('@media (min-width: 768px) { body { color: red; } }', {
			parse_selectors: false,
			parse_values: false,
			parse_atrule_preludes: false,
		})
		const visited: number[] = []

		walk(root, (node) => {
			visited.push(node.type)
		})

		expect(visited).toEqual([
			STYLESHEET,
			AT_RULE, // @media
			RAW, // @media prelude "(min-width: 768px)"
			BLOCK, // @media block
			STYLE_RULE, // body
			RAW, // body selector
			BLOCK, // body block
			DECLARATION, // color: red
			RAW, // color: red value
		])
	})

	test('should allow collecting node data', () => {
		const root = parse('body { color: red; } .btn { margin: 0; }', { parse_values: false })
		const selectors: string[] = []

		walk(root, (node) => {
			if (node.type === SELECTOR) {
				selectors.push(node.text)
			}
		})

		expect(selectors).toEqual(['body', '.btn'])
	})

	test('should allow collecting property names', () => {
		const root = parse('body { color: red; margin: 0; padding: 1rem; }', {
			parse_selectors: false,
			parse_values: false,
		})
		const properties: string[] = []

		walk(root, (node) => {
			if (node.type === DECLARATION) {
				const name = node.property
				if (name) {
					properties.push(name)
				}
			}
		})

		expect(properties).toEqual(['color', 'margin', 'padding'])
	})

	test('should allow counting nodes by type', () => {
		const root = parse(
			`
			body { color: red; }
			.card { padding: 1rem; }
			@media screen { div { margin: 0; } }
		`,
		)
		const counts: Record<number, number> = {}

		walk(root, (node) => {
			counts[node.type] = (counts[node.type] || 0) + 1
		})

		expect.soft(counts[STYLESHEET]).toBe(1)
		expect.soft(counts[STYLE_RULE]).toBe(3)
		expect.soft(counts[SELECTOR_LIST]).toBe(3)
		expect.soft(counts[DECLARATION]).toBe(3)
		expect.soft(counts[AT_RULE]).toBe(1)
	})

	test('should work with deeply nested structures', () => {
		const root = parse('.a { .b { .c { color: red; } } }')
		const rules: number[] = []

		walk(root, (node) => {
			if (node.type === STYLE_RULE) {
				rules.push(node.type)
			}
		})

		expect(rules.length).toBe(3) // .a, .b, .c
	})

	test('should track depth correctly', () => {
		const root = parse('body { color: red; }', { parse_selectors: false, parse_values: true })
		const depths: number[] = []

		walk(root, (_node, depth) => {
			depths.push(depth)
		})

		// STYLESHEET (0), STYLE_RULE (0 - top-level), children of STYLE_RULE (1): SELECTOR_LIST, BLOCK, DECLARATION, VALUE, IDENTIFIER
		// Depth increments for children of STYLE_RULE and AT_RULE nodes
		expect(depths).toEqual([0, 0, 1, 1, 1, 1, 1])
	})

	test('should track depth in nested structures', () => {
		const root = parse('.a { .b { .c { color: red; } } }', {
			parse_selectors: false,
			parse_values: true,
		})
		const ruleDepths: number[] = []

		walk(root, (node, depth) => {
			if (node.type === STYLE_RULE) {
				ruleDepths.push(depth)
			}
		})

		expect(ruleDepths).toEqual([0, 1, 2]) // .a at depth 0 (top-level), .b at depth 1 (nested in .a), .c at depth 2 (nested in .b)
	})

	test('should track depth with at-rules', () => {
		const root = parse('@media screen { body { color: red; } }', {
			parse_selectors: false,
			parse_values: false,
			parse_atrule_preludes: false,
		})
		const typeAndDepth: Array<{ type: number; depth: number }> = []

		walk(root, (node, depth) => {
			typeAndDepth.push({ type: node.type, depth })
		})

		expect(typeAndDepth).toEqual([
			{ type: STYLESHEET, depth: 0 },
			{ type: AT_RULE, depth: 0 }, // @media (top-level, nesting depth 0)
			{ type: RAW, depth: 1 }, // @media prelude "screen" (child of at-rule, depth 1)
			{ type: BLOCK, depth: 1 }, // @media block (child of at-rule, depth 1)
			{ type: STYLE_RULE, depth: 1 }, // body (child of @media, nesting depth 1)
			{ type: RAW, depth: 2 }, // body selector (child of body rule, depth 2)
			{ type: BLOCK, depth: 2 }, // body block (child of body rule, depth 2)
			{ type: DECLARATION, depth: 2 }, // color: red (child of body rule, depth 2)
			{ type: RAW, depth: 2 }, // color: red value
		])
	})

	test('should track depth with consecutive at-rules', () => {
		const root = parse(
			`
			@media screen {
				body {
					color: red;
				}
			}

			@layer {
				a {
					color: red;
				}
			}`,
			{
				parse_selectors: false,
				parse_values: false,
				parse_atrule_preludes: false,
			},
		)
		const typeAndDepth: Array<{ type: number; depth: number }> = []

		walk(root, (node, depth) => {
			typeAndDepth.push({ type: node.type, depth })
		})

		expect(typeAndDepth).toEqual([
			{ type: STYLESHEET, depth: 0 },
			{ type: AT_RULE, depth: 0 }, // @media (top-level)
			{ type: RAW, depth: 1 }, // @media prelude "screen"
			{ type: BLOCK, depth: 1 }, // @media block
			{ type: STYLE_RULE, depth: 1 }, // body (child of @media)
			{ type: RAW, depth: 2 }, // body selector
			{ type: BLOCK, depth: 2 }, // body block
			{ type: DECLARATION, depth: 2 }, // color: red
			{ type: RAW, depth: 2 }, // color: red value
			{ type: AT_RULE, depth: 0 }, // @layer (top-level, anonymous - no prelude)
			{ type: BLOCK, depth: 1 }, // @layer block
			{ type: STYLE_RULE, depth: 1 }, // a (child of @layer)
			{ type: RAW, depth: 2 }, // a selector
			{ type: BLOCK, depth: 2 }, // a block
			{ type: DECLARATION, depth: 2 }, // color: red
			{ type: RAW, depth: 2 }, // color: red value
		])
	})

	test('export types', () => {
		const ast = parse('a{}')
		walk(ast, (node, _depth) => {
			expectTypeOf(node.type).toBeNumber()
			if (node.type === SELECTOR_LIST) {
				expect(node.text).toEqual('a')
			}
		})
	})
})

describe('walk with SKIP and BREAK', () => {
	test('should skip children when SKIP is returned', () => {
		const root = parse('body { color: red; margin: 0; } div { padding: 1rem; }', {
			parse_selectors: false,
			parse_values: true,
		})
		const visited: number[] = []

		walk(root, (node) => {
			visited.push(node.type)
			// Skip STYLE_RULE children
			if (node.type === STYLE_RULE) {
				return SKIP
			}
		})

		// Should visit STYLESHEET and both STYLE_RULE nodes, but not their children
		expect(visited).toEqual([STYLESHEET, STYLE_RULE, STYLE_RULE])
	})

	test('should skip AT_RULE children when SKIP is returned', () => {
		const root = parse('@media screen { body { color: red; } }', {
			parse_selectors: false,
			parse_values: false,
			parse_atrule_preludes: false,
		})
		const visited: number[] = []

		walk(root, (node) => {
			visited.push(node.type)
			if (node.type === AT_RULE) {
				return SKIP
			}
		})

		// Should visit STYLESHEET and AT_RULE, but not the BLOCK or anything inside
		expect(visited).toEqual([STYLESHEET, AT_RULE])
	})

	test('should allow SKIP on leaf node (no effect)', () => {
		const root = parse('body { color: red; }', { parse_selectors: false, parse_values: true })
		const visited: number[] = []

		walk(root, (node) => {
			visited.push(node.type)
			// Skip IDENTIFIER (leaf node)
			if (node.type === IDENTIFIER) {
				return SKIP
			}
		})

		// All nodes should be visited (SKIP on leaf has no effect)
		expect(visited).toEqual([STYLESHEET, STYLE_RULE, RAW, BLOCK, DECLARATION, VALUE, IDENTIFIER])
	})

	test('should stop traversal when BREAK is returned', () => {
		const root = parse('body { color: red; } div { padding: 1rem; }', {
			parse_selectors: false,
			parse_values: false,
		})
		const visited: number[] = []

		walk(root, (node) => {
			visited.push(node.type)
			// Break on first STYLE_RULE
			if (node.type === STYLE_RULE) {
				return BREAK
			}
		})

		// Should visit STYLESHEET and first STYLE_RULE, then stop
		expect(visited).toEqual([STYLESHEET, STYLE_RULE])
	})

	test('should stop traversal on DECLARATION', () => {
		const root = parse('body { color: red; margin: 0; } div { padding: 1rem; }', {
			parse_selectors: false,
			parse_values: false,
		})
		const visited: number[] = []

		walk(root, (node) => {
			visited.push(node.type)
			// Break on first DECLARATION
			if (node.type === DECLARATION) {
				return BREAK
			}
		})

		// Should visit down to first DECLARATION then stop
		expect(visited).toEqual([STYLESHEET, STYLE_RULE, RAW, BLOCK, DECLARATION])
	})

	test('should propagate BREAK from deep in tree', () => {
		const root = parse('.a { .b { .c { color: red; } } } .d { margin: 0; }', {
			parse_selectors: false,
			parse_values: false,
		})
		const visited: number[] = []

		walk(root, (node) => {
			visited.push(node.type)
			// Break on DECLARATION (deep in tree)
			if (node.type === DECLARATION) {
				return BREAK
			}
		})

		// Should stop at first DECLARATION and not visit .d
		expect(visited).toEqual([
			STYLESHEET,
			STYLE_RULE, // .a
			RAW,
			BLOCK,
			STYLE_RULE, // .b
			RAW,
			BLOCK,
			STYLE_RULE, // .c
			RAW,
			BLOCK,
			DECLARATION, // color: red - BREAK here
		])
	})

	test('should maintain backward compatibility (no return value)', () => {
		const root = parse('body { color: red; }', { parse_selectors: false, parse_values: true })
		const visited: number[] = []

		walk(root, (node) => {
			visited.push(node.type)
			// No return value - should continue normally
		})

		expect(visited).toEqual([STYLESHEET, STYLE_RULE, RAW, BLOCK, DECLARATION, VALUE, IDENTIFIER])
	})

	test('should find first declaration with specific property using BREAK', () => {
		const root = parse('body { color: red; margin: 0; } div { margin: 1rem; }', {
			parse_selectors: false,
			parse_values: false,
		})
		let found: string | null = null

		walk(root, (node) => {
			if (node.type === DECLARATION && node.property === 'margin') {
				found = node.property
				return BREAK
			}
		})

		expect(found).toBe('margin')
	})

	test('should skip media query contents using SKIP', () => {
		const root = parse('@media screen { body { color: red; } } div { margin: 0; }', {
			parse_selectors: false,
			parse_values: false,
			parse_atrule_preludes: false,
		})
		const ruleCount = { media: 0, style: 0 }

		walk(root, (node) => {
			if (node.type === AT_RULE) {
				ruleCount.media++
				return SKIP // Skip media query contents
			}
			if (node.type === STYLE_RULE) {
				ruleCount.style++
			}
		})

		// Should count 1 media query and only 1 style rule (div, not body)
		expect(ruleCount.media).toBe(1)
		expect(ruleCount.style).toBe(1)
	})

	test('should track depth correctly with SKIP', () => {
		const root = parse('body { color: red; } div { margin: 0; }', {
			parse_selectors: false,
			parse_values: true,
		})
		const depths: number[] = []

		walk(root, (node, depth) => {
			depths.push(depth)
			if (node.type === STYLE_RULE) {
				return SKIP
			}
		})

		// STYLESHEET (0), STYLE_RULE (0 - top-level), STYLE_RULE (0 - top-level)
		expect(depths).toEqual([0, 0, 0])
	})
})

describe('walk enter/leave', () => {
	const root = parse('@media screen { body { color: red; } }', {
		parse_selectors: false,
		parse_values: false,
		parse_atrule_preludes: false,
	})

	test('both enter + leave', () => {
		const enter: number[] = []
		const leave: number[] = []

		traverse(root, {
			enter(node) {
				enter.push(node.type)
			},
			leave(node) {
				leave.push(node.type)
			},
		})

		expect(enter).toEqual([
			STYLESHEET,
			AT_RULE,
			RAW,
			BLOCK,
			STYLE_RULE,
			RAW,
			BLOCK,
			DECLARATION,
			RAW,
		])
		expect(leave).toEqual([
			RAW,
			RAW,
			RAW,
			DECLARATION,
			BLOCK,
			STYLE_RULE,
			BLOCK,
			AT_RULE,
			STYLESHEET,
		])
	})

	test('only enter', () => {
		const enter: number[] = []

		traverse(root, {
			enter(node) {
				enter.push(node.type)
			},
		})

		expect(enter).toEqual([
			STYLESHEET,
			AT_RULE,
			RAW,
			BLOCK,
			STYLE_RULE,
			RAW,
			BLOCK,
			DECLARATION,
			RAW,
		])
	})

	test('only leave', () => {
		const leave: number[] = []

		traverse(root, {
			leave(node) {
				leave.push(node.type)
			},
		})

		expect(leave).toEqual([
			RAW,
			RAW,
			RAW,
			DECLARATION,
			BLOCK,
			STYLE_RULE,
			BLOCK,
			AT_RULE,
			STYLESHEET,
		])
	})

	test('neither', () => {
		expect(() => traverse(root)).not.toThrow()
	})
})

describe('traverse with SKIP and BREAK', () => {
	test('should skip children but call leave when SKIP is returned from enter', () => {
		const root = parse('@media screen { body { color: red; } }', {
			parse_selectors: false,
			parse_values: false,
			parse_atrule_preludes: false,
		})
		const enter: number[] = []
		const leave: number[] = []

		traverse(root, {
			enter(node) {
				enter.push(node.type)
				if (node.type === AT_RULE) {
					return SKIP // Skip children but leave should still be called
				}
			},
			leave(node) {
				leave.push(node.type)
			},
		})

		// Enter: STYLESHEET, AT_RULE (then skip children)
		expect(enter).toEqual([STYLESHEET, AT_RULE])
		// Leave: AT_RULE, STYLESHEET (leave called for AT_RULE despite SKIP)
		expect(leave).toEqual([AT_RULE, STYLESHEET])
	})

	test('should allow SKIP in leave (no effect)', () => {
		const root = parse('body { color: red; }', {
			parse_selectors: false,
			parse_values: false,
		})
		const enter: number[] = []
		const leave: number[] = []

		traverse(root, {
			enter(node) {
				enter.push(node.type)
			},
			leave(node) {
				leave.push(node.type)
				if (node.type === DECLARATION) {
					return SKIP // No effect in leave
				}
			},
		})

		// All nodes should be visited normally
		expect(enter).toEqual([STYLESHEET, STYLE_RULE, RAW, BLOCK, DECLARATION, RAW])
		expect(leave).toEqual([RAW, RAW, DECLARATION, BLOCK, STYLE_RULE, STYLESHEET])
	})

	test('should stop traversal and not call leave when BREAK is returned from enter', () => {
		const root = parse('@media screen { body { color: red; } }', {
			parse_selectors: false,
			parse_values: false,
			parse_atrule_preludes: false,
		})
		const enter: number[] = []
		const leave: number[] = []

		traverse(root, {
			enter(node) {
				enter.push(node.type)
				if (node.type === AT_RULE) {
					return BREAK // Stop immediately
				}
			},
			leave(node) {
				leave.push(node.type)
			},
		})

		// Enter: STYLESHEET, AT_RULE (then break)
		expect(enter).toEqual([STYLESHEET, AT_RULE])
		// Leave: NOT called for AT_RULE or STYLESHEET
		expect(leave).toEqual([])
	})

	test('should stop traversal when BREAK is returned from leave', () => {
		const root = parse('body { color: red; } div { margin: 0; }', {
			parse_selectors: false,
			parse_values: false,
		})
		const enter: number[] = []
		const leave: number[] = []

		traverse(root, {
			enter(node) {
				enter.push(node.type)
			},
			leave(node) {
				leave.push(node.type)
				if (node.type === DECLARATION) {
					return BREAK // Stop after leaving first declaration
				}
			},
		})

		// Enter all nodes of first rule down to DECLARATION and its RAW value child
		expect(enter).toEqual([STYLESHEET, STYLE_RULE, RAW, BLOCK, DECLARATION, RAW])
		// Leave selector RAW, value RAW (then BREAK at DECLARATION leave)
		expect(leave).toEqual([RAW, RAW, DECLARATION])
	})

	test('should handle SKIP in enter with normal leave', () => {
		const root = parse('.a { .b { color: red; } }', {
			parse_selectors: false,
			parse_values: false,
		})
		const enter: number[] = []
		const leave: number[] = []

		traverse(root, {
			enter(node) {
				enter.push(node.type)
				if (node.type === STYLE_RULE && enter.filter((t) => t === STYLE_RULE).length === 2) {
					return SKIP // Skip .b's children
				}
			},
			leave(node) {
				leave.push(node.type)
			},
		})

		// Enter: STYLESHEET, .a (STYLE_RULE), RAW (selector), BLOCK, .b (STYLE_RULE then SKIP)
		expect(enter).toEqual([STYLESHEET, STYLE_RULE, RAW, BLOCK, STYLE_RULE])
		// Leave: RAW (selector), .b (STYLE_RULE), BLOCK, .a (STYLE_RULE), STYLESHEET
		expect(leave).toEqual([RAW, STYLE_RULE, BLOCK, STYLE_RULE, STYLESHEET])
	})

	test('should verify enter/leave call counts match when using SKIP', () => {
		const root = parse('@media screen { body { color: red; } } div { margin: 0; }', {
			parse_selectors: false,
			parse_values: false,
			parse_atrule_preludes: false,
		})
		const enterCount: Record<number, number> = {}
		const leaveCount: Record<number, number> = {}

		traverse(root, {
			enter(node) {
				enterCount[node.type] = (enterCount[node.type] || 0) + 1
				if (node.type === AT_RULE) {
					return SKIP
				}
			},
			leave(node) {
				leaveCount[node.type] = (leaveCount[node.type] || 0) + 1
			},
		})

		// Every node that was entered should also be left
		expect(enterCount[STYLESHEET]).toBe(1)
		expect(leaveCount[STYLESHEET]).toBe(1)
		expect(enterCount[AT_RULE]).toBe(1)
		expect(leaveCount[AT_RULE]).toBe(1)
		expect(enterCount[STYLE_RULE]).toBe(1)
		expect(leaveCount[STYLE_RULE]).toBe(1)
	})

	test('should stop when BREAK is returned from nested enter', () => {
		const root = parse('.a { .b { .c { color: red; } } }', {
			parse_selectors: false,
			parse_values: false,
		})
		const enter: number[] = []
		const leave: number[] = []

		traverse(root, {
			enter(node) {
				enter.push(node.type)
				if (node.type === DECLARATION) {
					return BREAK
				}
			},
			leave(node) {
				leave.push(node.type)
			},
		})

		// Should enter down to DECLARATION and break
		expect(enter).toEqual([
			STYLESHEET,
			STYLE_RULE, // .a
			RAW,
			BLOCK,
			STYLE_RULE, // .b
			RAW,
			BLOCK,
			STYLE_RULE, // .c
			RAW,
			BLOCK,
			DECLARATION,
		])
		// RAW selector nodes have no children, so they're left before siblings are processed
		expect(leave).toEqual([RAW, RAW, RAW])
	})

	test('should maintain backward compatibility with traverse', () => {
		const root = parse('body { color: red; }', {
			parse_selectors: false,
			parse_values: false,
		})
		const enter: number[] = []
		const leave: number[] = []

		traverse(root, {
			enter(node) {
				enter.push(node.type)
				// No return value
			},
			leave(node) {
				leave.push(node.type)
				// No return value
			},
		})

		expect(enter).toEqual([STYLESHEET, STYLE_RULE, RAW, BLOCK, DECLARATION, RAW])
		expect(leave).toEqual([RAW, RAW, DECLARATION, BLOCK, STYLE_RULE, STYLESHEET])
	})
})

describe('walk_declarations', () => {
	test('visits declarations in source order, including nested rules and at-rules', () => {
		const root = parse(
			'a { color: red; &:hover { margin: 0 } @media (x) { b { top: 0 } } } @font-face { src: x }',
		)
		const props: string[] = []
		walk_declarations(root, (d) => {
			props.push(d.property)
		})
		expect(props).toEqual(['color', 'margin', 'top', 'src'])
	})

	test('skip_atrules skips declarations in whole at-rules, including prefixed and uppercase', () => {
		const root = parse(
			'a { color: red } @font-face { src: x } @-webkit-keyframes k { from { top: 0 } } @MEDIA (x) { b { margin: 0 } } @page { size: a4 }',
		)
		const props: string[] = []
		walk_declarations(root, (d) => void props.push(d.property), {
			skip_atrules: new Set(['font-face', 'keyframes', 'media']),
		})
		expect(props).toEqual(['color', 'size'])
	})

	test('BREAK stops the walk', () => {
		const root = parse('a { color: red; margin: 0 } b { top: 0 }')
		const props: string[] = []
		const result = walk_declarations(root, (d) => {
			props.push(d.property)
			return BREAK
		})
		expect(props).toEqual(['color'])
		expect(result).toBe(false)
	})

	test('accepts a rule as root and never visits value nodes', () => {
		const root = parse('a { color: red } b { top: 0 }')
		const types: number[] = []
		walk_declarations(root.first_child!, (d) => {
			types.push(d.type)
		})
		expect(types).toEqual([DECLARATION])
	})
})

describe('walk_selectors', () => {
	test('visits complex selectors of style rules, nested rules and @scope preludes', () => {
		const root = parse('a, b > c { &:hover {} } @scope (.x) to (.y) { d {} } @media (x) { e {} }')
		const texts: string[] = []
		walk_selectors(root, (s) => {
			texts.push(s.text)
		})
		expect(texts).toEqual(['a', 'b > c', '&:hover', '.x', '.y', 'd', 'e'])
	})

	test('skip_atrule_preludes skips @scope and selector() preludes', () => {
		const root = parse('@scope (.x) to (.y) { d {} } @supports selector(a) { e {} } f {}')
		const texts: string[] = []
		walk_selectors(root, (s) => void texts.push(s.text), { skip_atrule_preludes: true })
		expect(texts).toEqual(['d', 'e', 'f'])
	})

	test('skip_atrule_preludes skips selector() in @import supports()', () => {
		const root = parse('@import url(a.css) supports(selector(a > b)); c {}')
		const all: string[] = []
		walk_selectors(root, (s) => void all.push(s.text))
		expect(all).toEqual(['a > b', 'c'])
		const texts: string[] = []
		walk_selectors(root, (s) => void texts.push(s.text), { skip_atrule_preludes: true })
		expect(texts).toEqual(['c'])
	})

	test('skip_atrules skips whole at-rules by name, including prefixed and uppercase', () => {
		const css =
			'@keyframes a { from {} 50% {} } @-webkit-keyframes b { to {} } @KEYFRAMES c { from {} } d {} @media (x) { e {} }'
		const root = parse(css)
		const all: string[] = []
		walk_selectors(root, (s) => void all.push(s.text))
		expect(all).toEqual(['from', '50%', 'to', 'from', 'd', 'e'])
		const texts: string[] = []
		walk_selectors(root, (s) => void texts.push(s.text), { skip_atrules: new Set(['keyframes']) })
		expect(texts).toEqual(['d', 'e'])
	})

	test('skip_atrules skips nested rules of other at-rules too', () => {
		const root = parse('@media (x) { a {} } @scope (.s) { b {} } c {}')
		const texts: string[] = []
		walk_selectors(root, (s) => void texts.push(s.text), {
			skip_atrules: new Set(['media', 'scope']),
		})
		expect(texts).toEqual(['c'])
	})

	test('does not enter nested selectors by default', () => {
		const root = parse('a:is(b, c > d):not(.e) {}')
		const texts: string[] = []
		walk_selectors(root, (s) => {
			texts.push(s.text)
		})
		expect(texts).toEqual(['a:is(b, c > d):not(.e)'])
	})

	test('recursive visits nested selectors after their container', () => {
		const root = parse('a:is(b, c > d):not(.e):nth-child(2n of .f) {}')
		const texts: string[] = []
		walk_selectors(
			root,
			(s) => {
				texts.push(s.text)
			},
			{ recursive: true },
		)
		expect(texts).toEqual(['a:is(b, c > d):not(.e):nth-child(2n of .f)', 'b', 'c > d', '.e', '.f'])
	})

	test('SKIP skips nested selectors when recursive', () => {
		const root = parse('a:is(b) {} c:is(d) {}')
		const texts: string[] = []
		walk_selectors(
			root,
			(s) => {
				texts.push(s.text)
				return s.text.startsWith('a') ? SKIP : undefined
			},
			{ recursive: true },
		)
		expect(texts).toEqual(['a:is(b)', 'c:is(d)', 'd'])
	})

	test('BREAK stops the walk', () => {
		const root = parse('a {} b {}')
		const texts: string[] = []
		walk_selectors(root, (s) => {
			texts.push(s.text)
			return BREAK
		})
		expect(texts).toEqual(['a'])
	})

	test('visits selector() in @supports', () => {
		const root = parse('@supports selector(a > b) {}')
		const texts: string[] = []
		walk_selectors(root, (s) => {
			texts.push(s.text)
		})
		expect(texts).toEqual(['a > b'])
	})
})

describe('walk_values', () => {
	test('visits value nodes depth-first, excluding the Value wrapper', () => {
		const decl = parse_declaration('margin: 1px calc(2px + 3px)')
		const types: number[] = []
		walk_values(decl, (n) => {
			types.push(n.type)
		})
		expect(types).toEqual([DIMENSION, FUNCTION, DIMENSION, OPERATOR, DIMENSION])
	})

	test('SKIP skips function arguments, BREAK stops', () => {
		const decl = parse_declaration('margin: 1px calc(2px + 3px) 4px')
		const texts: string[] = []
		walk_values(decl, (n) => {
			texts.push(n.text)
			return n.type === FUNCTION ? SKIP : undefined
		})
		expect(texts).toEqual(['1px', 'calc(2px + 3px)', '4px'])

		const first: string[] = []
		walk_values(decl, (n) => {
			first.push(n.text)
			return BREAK
		})
		expect(first).toEqual(['1px'])
	})

	test('visits nothing for unparsed values', () => {
		const root = parse('a { margin: 1px }', { parse_values: false })
		let count = 0
		walk_declarations(root, (decl) => {
			walk_values(decl, () => {
				count++
			})
		})
		expect(count).toBe(0)
	})
})

describe('traverse depth', () => {
	test('enter and leave receive the same depth as walk (rule and at-rule nesting)', () => {
		const root = parse('a { color: red; @media (x) { b { top: 0 } } } c { margin: 0 }')

		const walked: [number, number][] = []
		walk(root, (node, depth) => {
			walked.push([node.type, depth])
		})

		const entered: [number, number][] = []
		const left: [number, number][] = []
		traverse(root, {
			enter(node, depth) {
				entered.push([node.type, depth])
			},
			leave(node, depth) {
				left.push([node.type, depth])
			},
		})

		expect(entered).toEqual(walked)
		expect(left).toHaveLength(entered.length)
		expect(left.toSorted()).toEqual(entered.toSorted())
		expect(entered.find(([type]) => type === DECLARATION)).toEqual([DECLARATION, 1])
		expect(Math.max(...entered.map(([, depth]) => depth))).toBe(3)
	})

	test('depth is still reported to leave after SKIP', () => {
		const root = parse('a { b { color: red } }')
		const left: [number, number][] = []
		traverse(root, {
			enter(node) {
				if (node.type === STYLE_RULE) {
					return SKIP
				}
			},
			leave(node, depth) {
				left.push([node.type, depth])
			},
		})
		expect(left).toEqual([
			[STYLE_RULE, 0],
			[STYLESHEET, 0],
		])
	})
})

describe('walk: CSS mixins', () => {
	test('visits parameters, their types/defaults and @apply arguments', () => {
		const root = parse(`@mixin --m(--a <length>: 1px) { color: red }
			.x { @apply --m(2px) { color: blue } }`)
		const seen: string[] = []
		walk(root, (node) => {
			if (node.type_name === 'Parameter' || node.type_name === 'Function') {
				seen.push(`${node.type_name}:${node.text}`)
			}
		})
		expect(seen).toEqual(['Parameter:--a <length>: 1px', 'Function:--m(2px)'])
		const dims: string[] = []
		walk(root, (node) => {
			if (node.type === DIMENSION) {
				dims.push(node.text)
			}
		})
		expect(dims).toEqual(['1px', '2px'])
	})
})
