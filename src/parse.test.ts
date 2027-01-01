import { describe, test, expect } from 'vitest'
import { parse } from './parse.ts'
import { walk } from './walk.ts'
import {
	STYLESHEET,
	STYLE_RULE,
	AT_RULE,
	DECLARATION,
	BLOCK,
	SELECTOR_LIST,
	SELECTOR,
	PSEUDO_CLASS_SELECTOR,
	TYPE_SELECTOR,
	ATTRIBUTE_SELECTOR,
	NESTING_SELECTOR,
	URL,
	RAW,
	AT_RULE_PRELUDE,
} from './constants.ts'
import type {
	Rule,
	Atrule,
	Declaration,
	Block,
	SelectorList,
	Selector,
	AttributeSelector,
	PseudoClassSelector,
	PseudoElementSelector,
	CSSNode,
	Url,
} from './node-types.ts'

describe('Core Nodes', () => {
	describe('Locations', () => {
		describe('STYLESHEET', () => {
			test('offset and length for empty stylesheet', () => {
				const ast = parse('')
				expect(ast.start).toBe(0)
				expect(ast.length).toBe(0)
				expect(ast.end).toBe(0)
			})

			test('offset and length for stylesheet with rules', () => {
				const css = 'body { color: red; }'
				const ast = parse(css)
				expect(ast.start).toBe(0)
				expect(ast.length).toBe(css.length)
				expect(ast.end).toBe(css.length)
			})

			test('line and column for stylesheet', () => {
				const ast = parse('body { color: red; }')
				expect(ast.line).toBe(1)
				expect(ast.column).toBe(1)
			})
		})

		describe('STYLE_RULE', () => {
			test('offset and length for simple rule', () => {
				const source = 'body { color: red; }'
				const ast = parse(source)
				const rule = ast.first_child!
				expect(rule.start).toBe(0)
				expect(rule.length).toBe(source.length)
				expect(rule.end).toBe(source.length)
			})

			test('offset and length for multiple rules', () => {
				const css = 'body { } div { }'
				const ast = parse(css)
				const [rule1, rule2] = ast.children
				expect(rule1.start).toBe(0)
				expect(rule1.length).toBe(8) // 'body { }'
				expect(rule1.end).toBe(8)

				expect(rule2.start).toBe(9)
				expect(rule2.length).toBe(7) // 'div { }'
				expect(rule2.end).toBe(16)
			})

			test('line and column for rules on single line', () => {
				const css = 'body { color: red; }'
				const ast = parse(css)
				const rule = ast.first_child!
				expect(rule.line).toBe(1)
				expect(rule.column).toBe(1)
			})

			test('line and column for rules on multiple lines', () => {
				const css = 'body { color: red; }\ndiv { margin: 0; }'
				const ast = parse(css)
				const [rule1, rule2] = ast.children
				expect(rule1.line).toBe(1)
				expect(rule1.column).toBe(1)
				expect(rule2.line).toBe(2)
				expect(rule2.column).toBe(1)
			})

			test('column for multiple rules on same line', () => {
				const css = 'a { color: red; } b { color: blue; }'
				const ast = parse(css)
				const [rule1, rule2] = ast.children
				expect(rule1.line).toBe(1)
				expect(rule1.column).toBe(1)
				expect(rule2.line).toBe(1)
				expect(rule2.column).toBe(19)
			})

			test('column with leading whitespace', () => {
				const css = '    body { color: red; }'
				const ast = parse(css)
				const rule = ast.first_child!
				expect(rule.line).toBe(1)
				expect(rule.column).toBe(5)
			})

			test('column for nested rule in at-rule', () => {
				const css = '@media screen { body { color: blue; } }'
				const ast = parse(css)
				const atRule = ast.first_child! as Atrule
				const block = atRule.block!
				const nestedRule = block.first_child!
				expect(nestedRule.line).toBe(1)
				expect(nestedRule.column).toBe(17)
			})

			test('line, column for rule with multiple selectors', () => {
				const css = `
					first#selector,
					#second.selector {}
				`
				const ast = parse(css)
				const rule = ast.first_child! as Rule
				const selectorlist = rule.prelude! as SelectorList
				const [first, second] = selectorlist.children
				expect(first.line).toBe(2)
				expect(first.column).toBe(6)
				expect(first.start).toBe(6)
				expect(second.line).toBe(3)
				expect(second.column).toBe(6)
				expect(second.start).toBe(27)
			})
		})

		describe('AT_RULE', () => {
			test('offset and length for @import', () => {
				const source = '@import url("style.css");'
				const ast = parse(source, { parse_atrule_preludes: false })
				const atRule = ast.first_child!
				expect(atRule.start).toBe(0)
				expect(atRule.length).toBe(25)
				expect(atRule.end).toBe(25)
			})

			test('offset and length for @media', () => {
				const source = '@media (min-width: 768px) { body { color: red; } }'
				const ast = parse(source, { parse_atrule_preludes: false })
				const media = ast.first_child!
				expect(media.start).toBe(0)
				expect(media.length).toBe(50)
				expect(media.end).toBe(50)
			})

			test('line and column for at-rule', () => {
				const css = '@media screen { body { color: blue; } }'
				const ast = parse(css)
				const atRule = ast.first_child!
				expect(atRule.line).toBe(1)
				expect(atRule.column).toBe(1)
			})

			test('line for at-rule after rule', () => {
				const css = 'body { color: red; }\n\n@media screen { }'
				const ast = parse(css)
				const [_rule1, atRule] = ast.children
				expect(atRule.line).toBe(3)
			})
		})

		describe('DECLARATION', () => {
			test('offset and length for simple declaration', () => {
				const css = 'body { color: red; }'
				const ast = parse(css)
				const rule = ast.first_child! as Rule
				const block = rule.block!
				const decl = block.first_child!
				expect(decl.start).toBeGreaterThan(0)
				expect(decl.length).toBeGreaterThan(0)
			})

			test('column for single-line declaration', () => {
				const css = 'body { color: red; }'
				const ast = parse(css)
				const rule = ast.first_child! as Rule
				const block = rule.block!
				const decl = block.first_child!
				expect(decl.line).toBe(1)
				expect(decl.column).toBe(8)
			})

			test('column for multi-line declarations', () => {
				const css = `body {
  color: red;
  font-size: 16px;
}`
				const ast = parse(css)
				const rule = ast.first_child! as Rule
				const block = rule.block!
				const [decl1, decl2] = block.children
				expect(decl1.line).toBe(2)
				expect(decl1.column).toBe(3)
				expect(decl2.line).toBe(3)
				expect(decl2.column).toBe(3)
			})

			test('offset ordering for multiple declarations', () => {
				const css = 'body { color: red; margin: 0; }'
				const ast = parse(css)
				const rule = ast.first_child! as Rule
				const block = rule.block!
				const [decl1, decl2] = block.children
				expect(decl1.start).toBeLessThan(decl2.start)
			})
		})

		describe('BLOCK', () => {
			test('offset and length for block', () => {
				const css = 'body { color: red; }'
				const ast = parse(css)
				const rule = ast.first_child! as Rule
				const block = rule.block!
				expect(block.start).toBeGreaterThan(0)
				expect(block.length).toBeGreaterThan(0)
			})
		})

		describe('Column tracking after comments', () => {
			test('column after comment', () => {
				const css = '/* comment */ body { color: red; }'
				const ast = parse(css)
				const rule = ast.first_child!
				expect(rule.line).toBe(1)
				expect(rule.column).toBe(15)
			})
		})
	})

	describe('Types', () => {
		test('STYLESHEET type constant', () => {
			const ast = parse('body { }')
			expect(ast.type).toBe(STYLESHEET)
		})

		test('STYLE_RULE type constant', () => {
			const ast = parse('body { }')
			const rule = ast.first_child!
			expect(rule.type).toBe(STYLE_RULE)
		})

		test('AT_RULE type constant', () => {
			const ast = parse('@media screen { }')
			const atRule = ast.first_child!
			expect(atRule.type).toBe(AT_RULE)
		})

		test('DECLARATION type constant', () => {
			const ast = parse('body { color: red; }')
			const rule = ast.first_child! as Rule
			const block = rule.block!
			const decl = block.first_child!
			expect(decl.type).toBe(DECLARATION)
		})

		test('BLOCK type constant', () => {
			const ast = parse('body { color: red; }')
			const rule = ast.first_child! as Rule
			const block = rule.block!
			expect(block.type).toBe(BLOCK)
		})
	})

	describe('Type Names', () => {
		test('STYLESHEET type_name', () => {
			const ast = parse('body { }')
			expect(ast.type_name).toBe('StyleSheet')
		})

		test('STYLE_RULE type_name', () => {
			const ast = parse('body { }')
			const rule = ast.first_child!
			expect(rule.type_name).toBe('Rule')
		})

		test('AT_RULE type_name', () => {
			const ast = parse('@media screen { }')
			const atRule = ast.first_child!
			expect(atRule.type_name).toBe('Atrule')
		})

		test('DECLARATION type_name', () => {
			const ast = parse('body { color: red; }')
			const rule = ast.first_child! as Rule
			const block = rule.block!
			const decl = block.first_child!
			expect(decl.type_name).toBe('Declaration')
		})

		test('BLOCK type_name', () => {
			const ast = parse('body { color: red; }')
			const rule = ast.first_child! as Rule
			const block = rule.block!
			expect(block.type_name).toBe('Block')
		})
	})

	describe('Node Properties', () => {
		describe('STYLESHEET', () => {
			test('empty stylesheet has no children', () => {
				const root = parse('')

				expect(root.type).toBe(STYLESHEET)
				expect(root.has_children).toBe(false)
			})

			test('stylesheet with only whitespace has no children', () => {
				const root = parse('   \n\n   ')

				expect(root.type).toBe(STYLESHEET)
				expect(root.has_children).toBe(false)
			})
		})

		describe('STYLE_RULE', () => {
			describe('Basic structure', () => {
				test('should have selector list as first child', () => {
					const ast = parse('body { color: red; margin: 0; }')
					const rule = ast.first_child!
					expect(rule.type).toBe(STYLE_RULE)
					const firstChild = rule.first_child!
					expect(firstChild.type).toBe(SELECTOR_LIST)
				})

				test('should have block as second child', () => {
					const ast = parse('body { color: red; margin: 0; }')
					const rule = ast.first_child!
					const selectorList = rule.first_child!
					const block = selectorList.next_sibling!
					expect(block).not.toBeNull()
					expect(block.type).toBe(BLOCK)
				})

				test('declarations should be inside the block', () => {
					const ast = parse('body { color: red; margin: 0; }')
					const rule = ast.first_child!
					const selectorList = rule.first_child!
					const block = selectorList.next_sibling!
					const firstDecl = block.first_child!
					expect(firstDecl.type).toBe(DECLARATION)
					const secondDecl = firstDecl.next_sibling!
					expect(secondDecl).not.toBeNull()
					expect(secondDecl.type).toBe(DECLARATION)
					expect(secondDecl.next_sibling).toBeNull()
				})

				test('selector list should be first child, never in middle or end', () => {
					const testCases = [
						'body { color: red; }',
						'div { margin: 0; padding: 10px; }',
						'h1 { color: blue; .nested { margin: 0; } }',
						'p { font-size: 16px; @media print { display: none; } }',
					]

					testCases.forEach((source) => {
						const ast = parse(source)
						const rule = ast.first_child!
						expect(rule.first_child!.type).toBe(SELECTOR_LIST)

						// Walk through all children and verify no other selector lists
						let child = rule.first_child!.next_sibling
						while (child) {
							expect(child.type).not.toBe(SELECTOR_LIST)
							child = child.next_sibling
						}
					})
				})

				test('empty rule should still have selector list and block', () => {
					const ast = parse('body { }')
					const rule = ast.first_child!
					expect(rule.type).toBe(STYLE_RULE)
					expect(rule.first_child!.type).toBe(SELECTOR_LIST)
					const block = rule.first_child!.next_sibling as Block | null
					expect(block).not.toBeNull()
					expect(block!.is_empty).toBe(true)
				})
			})

			describe('Selector list structure', () => {
				test('selector list children should have next_sibling links', () => {
					const ast = parse('h1, h2, h3 { color: red; }')
					const rule = ast.first_child!
					const selectorList = rule.first_child!
					expect(selectorList.type).toBe(SELECTOR_LIST)

					const children = []
					let child = selectorList.first_child
					while (child) {
						children.push(child)
						child = child.next_sibling
					}

					expect(children.length).toBe(3)

					for (let i = 0; i < children.length - 1; i++) {
						const nextSibling = children[i].next_sibling
						expect(nextSibling).not.toBeNull()
						expect(nextSibling!.start).toBe(children[i + 1].start)
					}

					expect(children.at(-1)?.next_sibling).toBeNull()
				})

				test('complex selectors should maintain component chains', () => {
					const ast = parse('div.class, span#id { margin: 0; }')
					const rule = ast.first_child!
					const selectorList = rule.first_child!
					expect(selectorList.type).toBe(SELECTOR_LIST)

					const selectors = []
					let selector = selectorList.first_child
					while (selector) {
						selectors.push(selector)
						selector = selector.next_sibling
					}

					expect(selectors.length).toBe(2)

					// First selector (div.class) should have 2 components
					const components1 = []
					let comp = selectors[0].first_child
					while (comp) {
						components1.push(comp)
						comp = comp.next_sibling
					}
					expect(components1.length).toBe(2) // div, .class

					// Second selector (span#id) should have 2 components
					const components2 = []
					comp = selectors[1].first_child
					while (comp) {
						components2.push(comp)
						comp = comp.next_sibling
					}
					expect(components2.length).toBe(2) // span, #id
				})

				test('selector list with combinators should chain all components', () => {
					const ast = parse('div > p, span + a { color: blue; }')
					const rule = ast.first_child!
					const selectorList = rule.first_child!

					const selectors = []
					let selector = selectorList.first_child
					while (selector) {
						selectors.push(selector)
						selector = selector.next_sibling
					}

					expect(selectors.length).toBe(2)

					// First selector (div > p) should have 3 components: div, >, p
					const components1 = []
					let comp = selectors[0].first_child
					while (comp) {
						components1.push(comp)
						comp = comp.next_sibling
					}
					expect(components1.length).toBe(3)

					// Second selector (span + a) should have 3 components: span, +, a
					const components2 = []
					comp = selectors[1].first_child
					while (comp) {
						components2.push(comp)
						comp = comp.next_sibling
					}
					expect(components2.length).toBe(3)
				})
			})

			describe('Block children structure', () => {
				test('block children should be linked via next_sibling with declarations only', () => {
					const ast = parse('body { color: red; margin: 0; padding: 10px; }')
					const rule = ast.first_child!
					const selectorList = rule.first_child!
					const block = selectorList.next_sibling!

					const children = []
					let child = block.first_child
					while (child) {
						children.push(child)
						child = child.next_sibling
					}

					expect(children.length).toBe(3)

					for (let i = 0; i < children.length; i++) {
						expect(children[i].type).toBe(DECLARATION)
					}

					for (let i = 0; i < children.length - 1; i++) {
						expect(children[i].next_sibling).not.toBeNull()
						expect(children[i].next_sibling!.start).toBe(children[i + 1].start)
					}

					expect(children.at(-1)?.next_sibling).toBeNull()
				})

				test('block children should be linked via next_sibling with mixed content', () => {
					const ast = parse(`
						.parent {
							color: red;
							.nested { margin: 0; }
							padding: 10px;
							@media print { display: none; }
							font-size: 16px;
						}
					`)
					const rule = ast.first_child!
					const selectorList = rule.first_child!
					const block = selectorList.next_sibling!

					const children = []
					let child = block.first_child
					while (child) {
						children.push(child)
						child = child.next_sibling
					}

					expect(children.length).toBe(5)

					expect(children[0].type).toBe(DECLARATION) // color: red
					expect(children[1].type).toBe(STYLE_RULE) // .nested { margin: 0; }
					expect(children[2].type).toBe(DECLARATION) // padding: 10px
					expect(children[3].type).toBe(AT_RULE) // @media print { display: none; }
					expect(children[4].type).toBe(DECLARATION) // font-size: 16px

					for (let i = 0; i < children.length - 1; i++) {
						const nextSibling = children[i].next_sibling
						expect(nextSibling).not.toBeNull()
						expect(nextSibling!.start).toBe(children[i + 1].start)
					}

					expect(children.at(-1)?.next_sibling).toBeNull()
				})

				test('block with only nested rules should have correct next_sibling chain', () => {
					const ast = parse(`
						.parent {
							.child1 { color: red; }
							.child2 { margin: 0; }
							.child3 { padding: 10px; }
						}
					`)
					const rule = ast.first_child!
					const selectorList = rule.first_child!
					const block = selectorList.next_sibling!

					const children = []
					let child = block.first_child
					while (child) {
						children.push(child)
						child = child.next_sibling
					}

					expect(children.length).toBe(3)

					for (const child of children) {
						expect(child.type).toBe(STYLE_RULE)
					}

					for (let i = 0; i < children.length - 1; i++) {
						expect(children[i].next_sibling).not.toBeNull()
						expect(children[i].next_sibling!.start).toBe(children[i + 1].start)
					}

					expect(children.at(-1)?.next_sibling).toBeNull()
				})

				test('block with only at-rules should have correct next_sibling chain', () => {
					const ast = parse(`
						.parent {
							@media screen { color: blue; }
							@media print { display: none; }
							@supports (display: flex) { display: flex; }
						}
					`)
					const rule = ast.first_child!
					const selectorList = rule.first_child!
					const block = selectorList.next_sibling!

					const children = []
					let child = block.first_child
					while (child) {
						children.push(child)
						child = child.next_sibling
					}

					expect(children.length).toBe(3)

					for (const child of children) {
						expect(child.type).toBe(AT_RULE)
					}

					for (let i = 0; i < children.length - 1; i++) {
						expect(children[i].next_sibling).not.toBeNull()
						expect(children[i].next_sibling!.start).toBe(children[i + 1].start)
					}

					expect(children.at(-1)?.next_sibling).toBeNull()
				})
			})

			describe('Nested rules', () => {
				test('nested style rules should have selector list as first child', () => {
					const ast = parse('div { .nested { color: red; } }')
					const outerRule = ast.first_child!

					expect(outerRule.type).toBe(STYLE_RULE)
					expect(outerRule.first_child!.type).toBe(SELECTOR_LIST)

					const block = outerRule.first_child!.next_sibling!
					const nestedRule = block.first_child!
					expect(nestedRule.type).toBe(STYLE_RULE)
					expect(nestedRule.first_child!.type).toBe(SELECTOR_LIST)

					const nestedBlock = nestedRule.first_child!.next_sibling!
					expect(nestedBlock.first_child!.type).toBe(DECLARATION)
				})

				test('& span should be parsed as ONE selector with 3 components', () => {
					const ast = parse('.parent { & span { color: red; } }')
					const outerRule = ast.first_child!

					const block = outerRule.first_child!.next_sibling!
					const nestedRule = block.first_child!
					expect(nestedRule.type).toBe(STYLE_RULE)

					const selectorList = nestedRule.first_child!
					expect(selectorList.type).toBe(SELECTOR_LIST)

					const selectors = []
					let selector = selectorList.first_child
					while (selector) {
						selectors.push(selector)
						selector = selector.next_sibling
					}

					expect(selectors.length).toBe(1)

					if (selectors.length === 1) {
						const components = []
						let component = selectors[0].first_child
						while (component) {
							components.push(component)
							component = component.next_sibling
						}
						expect(components.length).toBe(3)
					}
				})
			})

			describe('Selector parsing', () => {
				test('should parse simple selector', () => {
					const source = 'body { }'
					const root = parse(source)

					const rule = root.first_child!
					expect(rule.first_child).not.toBeNull()

					const selector = rule.first_child!
					expect(selector.text).toBe('body')
					expect(selector.line).toBe(1)
					expect(selector.start).toBe(0)
					expect(selector.length).toBe(4)
					expect(selector.end).toBe(4)
				})

				test('should parse complex selector', () => {
					const source = 'div.class > p#id { }'
					const root = parse(source)

					const rule = root.first_child!
					const selectorlist = rule.first_child!

					expect(selectorlist.start).toBe(0)
					expect(selectorlist.length).toBe(16)
					expect(selectorlist.end).toBe(16)
					expect(selectorlist.text).toBe('div.class > p#id')

					const selector = selectorlist.first_child! as Selector
					expect(selector.children[0].text).toBe('div')
					expect(selector.children[1].text).toBe('.class')
					expect(selector.children[2].text).toBe('>')
					expect(selector.children[3].text).toBe('p')
					expect(selector.children[4].text).toBe('#id')
				})

				test('should parse pseudo class selector', () => {
					const source = 'p:has(a) {}'
					const root = parse(source)
					const rule = root.first_child!
					const selectorlist = rule.first_child!
					const selector = selectorlist.first_child! as Selector

					expect(selector.type).toBe(SELECTOR)
					expect(selector.children[0].type).toBe(TYPE_SELECTOR)
					expect(selector.children[1].type).toBe(PSEUDO_CLASS_SELECTOR)
					expect(selector.children[2]).toBeUndefined()
					const pseudo = selector.children[1] as PseudoClassSelector
					expect(pseudo.text).toBe(':has(a)')
					expect(pseudo.children).toHaveLength(1)
				})

				test('attribute selector should have name, value and operator', () => {
					const source = '[root|="test"] {}'
					const root = parse(source)
					const rule = root.first_child!
					const selectorlist = rule.first_child!
					const selector = selectorlist.first_child! as Selector
					expect(selector.type).toBe(SELECTOR)
					const s = selector.children[0] as AttributeSelector
					expect(s.type).toBe(ATTRIBUTE_SELECTOR)
					expect(s.attr_operator).toEqual('|=')
					expect(s.name).toBe('root')
					expect((s as any).value).toBe('"test"')
				})
			})

			describe('Multiple rules', () => {
				test('should parse multiple style rules', () => {
					const root = parse('body { } div { }')

					const [rule1, rule2] = root.children
					expect(rule1.type).toBe(STYLE_RULE)
					expect(rule2.type).toBe(STYLE_RULE)
					expect(rule2.next_sibling).toBe(null)
				})
			})
		})

		describe('AT_RULE', () => {
			describe('Statement at-rules (no block)', () => {
				test('@import', () => {
					const source = '@import url("style.css");'
					const root = parse(source, { parse_atrule_preludes: false })

					const atRule = root.first_child! as Atrule
					expect(atRule.type).toBe(AT_RULE)
					expect(atRule.name).toBe('import')
					expect(atRule.has_prelude || atRule.has_block).toBe(true)
				})

				test('@namespace', () => {
					const source = '@namespace url(http://www.w3.org/1999/xhtml);'
					const root = parse(source)

					const atRule = root.first_child! as Atrule
					expect(atRule.type).toBe(AT_RULE)
					expect(atRule.name).toBe('namespace')
					expect(atRule.length).toBe(45)
				})
			})

			describe('Case-insensitive at-rule names', () => {
				test('should parse @MEDIA (uppercase)', () => {
					const source = '@MEDIA (min-width: 768px) { body { color: red; } }'
					const root = parse(source, { parse_atrule_preludes: false })

					const media = root.first_child! as Atrule
					expect(media.type).toBe(AT_RULE)
					expect(media.name).toBe('MEDIA')
					expect(media.has_prelude || media.has_block).toBe(true)
					const block = media.block!
					const nestedRule = block.first_child!
					expect(nestedRule.type).toBe(STYLE_RULE)
				})

				test('should parse @Font-Face (mixed case)', () => {
					const source = '@Font-Face { font-family: "MyFont"; src: url("font.woff"); }'
					const root = parse(source)

					const fontFace = root.first_child! as Atrule
					expect(fontFace.type).toBe(AT_RULE)
					expect(fontFace.name).toBe('Font-Face')
					expect(fontFace.length).toBe(60)
					expect(fontFace.has_prelude || fontFace.has_block).toBe(true)
					const block = fontFace.block!
					const decl = block.first_child!
					expect(decl.type).toBe(DECLARATION)
				})

				test('should parse @SUPPORTS (uppercase)', () => {
					const source = '@SUPPORTS (display: grid) { .grid { display: grid; } }'
					const root = parse(source, { parse_atrule_preludes: false })

					const supports = root.first_child! as Atrule
					expect(supports.type).toBe(AT_RULE)
					expect(supports.name).toBe('SUPPORTS')
					expect(supports.has_prelude || supports.has_block).toBe(true)
				})
			})

			describe('Block at-rules with nested rules', () => {
				test('@media with nested rule', () => {
					const source = '@media (min-width: 768px) { body { color: red; } }'
					const root = parse(source, { parse_atrule_preludes: false })

					const media = root.first_child! as Atrule
					expect(media.type).toBe(AT_RULE)
					expect(media.name).toBe('media')
					expect(media.has_prelude || media.has_block).toBe(true)
					expect(media.length).toBe(50)

					const block = media.block!
					const nestedRule = block.first_child!
					expect(nestedRule.type).toBe(STYLE_RULE)
					expect(nestedRule.length).toBe(20)
				})

				test('@layer with name', () => {
					const source = '@layer utilities { .text-center { text-align: center; } }'
					const root = parse(source)

					const layer = root.first_child! as Atrule
					expect(layer.type).toBe(AT_RULE)
					expect(layer.name).toBe('layer')
					expect(layer.has_prelude || layer.has_block).toBe(true)
				})

				test('anonymous @layer', () => {
					const source = '@layer { body { margin: 0; } }'
					const root = parse(source)

					const layer = root.first_child! as Atrule
					expect(layer.type).toBe(AT_RULE)
					expect(layer.name).toBe('layer')
					expect(layer.has_prelude || layer.has_block).toBe(true)
				})

				test('@supports', () => {
					const source = '@supports (display: grid) { .grid { display: grid; } }'
					const root = parse(source)

					const supports = root.first_child! as Atrule
					expect(supports.type).toBe(AT_RULE)
					expect(supports.name).toBe('supports')
					expect(supports.has_prelude || supports.has_block).toBe(true)
				})

				test('@container', () => {
					const source = '@container (min-width: 400px) { .card { padding: 2rem; } }'
					const root = parse(source)

					const container = root.first_child! as Atrule
					expect(container.type).toBe(AT_RULE)
					expect(container.name).toBe('container')
					expect(container.has_prelude || container.has_block).toBe(true)
				})
			})

			describe('Descriptor at-rules (with declarations)', () => {
				test('@font-face', () => {
					const source = '@font-face { font-family: "Open Sans"; src: url(font.woff2); }'
					const root = parse(source)

					const fontFace = root.first_child! as Atrule
					expect(fontFace.type).toBe(AT_RULE)
					expect(fontFace.name).toBe('font-face')
					expect(fontFace.has_prelude || fontFace.has_block).toBe(true)

					const block = fontFace.block!
					const [decl1, decl2] = block.children
					expect(decl1.type).toBe(DECLARATION)
					expect(decl2.type).toBe(DECLARATION)
				})

				test('@font-feature-values with nested at-rules', () => {
					const root = parse(
						'@font-feature-values Font One { @styleset { nice-style: 12; } @swash { fancy: 1 } } a {}',
					)
					const rule = root.first_child! as Atrule
					expect(rule.name).toBe('font-feature-values')
					expect(rule.next_sibling!.type).toBe(STYLE_RULE)
					expect(rule.next_sibling!.next_sibling).toBeNull()

					const [styleset, swash] = rule.block!.children as Atrule[]
					expect(styleset.type).toBe(AT_RULE)
					expect(styleset.name).toBe('styleset')
					expect(styleset.block!.first_child!.type).toBe(DECLARATION)
					expect(swash.name).toBe('swash')
					expect(swash.block!.first_child!.type).toBe(DECLARATION)
				})

				test('@page with nested margin at-rules', () => {
					const root = parse(
						'@page :first { margin: 1in; @top-left { content: "a"; } @bottom-right-corner { color: red } } a {}',
					)
					const page = root.first_child! as Atrule
					expect(page.name).toBe('page')
					expect(page.next_sibling!.type).toBe(STYLE_RULE)

					const [margin, top_left, bottom_right] = page.block!.children as Atrule[]
					expect(margin.type).toBe(DECLARATION)
					expect(top_left.name).toBe('top-left')
					expect(top_left.block!.first_child!.type).toBe(DECLARATION)
					expect(bottom_right.name).toBe('bottom-right-corner')
					expect(bottom_right.block!.first_child!.type).toBe(DECLARATION)
				})

				test('@page', () => {
					const source = '@page { margin: 1in; }'
					const root = parse(source)

					const page = root.first_child! as Atrule
					expect(page.type).toBe(AT_RULE)
					expect(page.name).toBe('page')

					const block = page.block!
					const decl = block.first_child!
					expect(decl.type).toBe(DECLARATION)
				})

				test('@counter-style', () => {
					const source = '@counter-style thumbs { system: cyclic; symbols: "👍"; }'
					const root = parse(source)

					const counterStyle = root.first_child! as Atrule
					expect(counterStyle.type).toBe(AT_RULE)
					expect(counterStyle.name).toBe('counter-style')

					const block = counterStyle.block!
					const decl = block.first_child!
					expect(decl.type).toBe(DECLARATION)
				})
			})

			describe('Nested at-rules', () => {
				test('@media inside @supports', () => {
					const source =
						'@supports (display: grid) { @media (min-width: 768px) { body { color: red; } } }'
					const root = parse(source, { parse_atrule_preludes: false })

					const supports = root.first_child! as Atrule
					expect(supports.name).toBe('supports')
					expect(supports.length).toBe(80)

					const supports_block = supports.block!
					const media = supports_block.first_child! as Atrule
					expect(media.type).toBe(AT_RULE)
					expect(media.name).toBe('media')
					expect(media.text).toBe('@media (min-width: 768px) { body { color: red; } }')
					expect(media.length).toBe(50)

					const media_block = media.block!
					const rule = media_block.first_child!
					expect(rule.type).toBe(STYLE_RULE)
					expect(rule.length).toBe(20)
				})
			})

			describe('Multiple at-rules', () => {
				test('multiple at-rules at top level', () => {
					const source =
						'@import url("a.css"); @layer base { body { margin: 0; } } @media print { body { color: black; } }'
					const root = parse(source)

					const [import1, layer, media] = root.children as Atrule[]
					expect(import1.name).toBe('import')
					expect(import1.length).toBe(21)
					expect(layer.name).toBe('layer')
					expect(layer.length).toBe(35)
					expect(media.name).toBe('media')
					expect(media.length).toBe(39)
				})
			})

			describe('Special at-rules', () => {
				test('@charset', () => {
					const source = '@charset "UTF-8"; body { color: red; }'
					const root = parse(source)

					const [charset, _body] = root.children as Atrule[]
					expect(charset.type).toBe(AT_RULE)
					expect(charset.name).toBe('charset')
				})

				test('@import with media query', () => {
					const source = '@import url("print.css") print;'
					const root = parse(source)

					const import_rule = root.first_child! as Atrule
					expect(import_rule.type).toBe(AT_RULE)
					expect(import_rule.name).toBe('import')
				})

				test('@font-face with multiple descriptors', () => {
					const source = `
						@font-face {
							font-family: "Custom";
							src: url("font.woff2") format("woff2"),
							     url("font.woff") format("woff");
							font-weight: 400;
							font-style: normal;
							font-display: swap;
						}
					`
					const root = parse(source)

					const font_face = root.first_child! as Atrule
					expect(font_face.name).toBe('font-face')
					const block = font_face.block!
					expect(block.children.length).toBeGreaterThan(3)
				})

				test('@counter-style', () => {
					const source =
						'@counter-style custom { system: cyclic; symbols: "⚫" "⚪"; suffix: " "; }'
					const root = parse(source)

					const counter = root.first_child! as Atrule
					expect(counter.name).toBe('counter-style')
					const block = counter.block!
					expect(block.children.length).toBeGreaterThan(1)
				})

				test('@property', () => {
					const source =
						'@property --my-color { syntax: "<color>"; inherits: false; initial-value: #c0ffee; }'
					const root = parse(source)

					const property = root.first_child! as Atrule
					expect(property.name).toBe('property')
				})
			})

			describe('At-rule preludes', () => {
				test('media query prelude', () => {
					const source = '@media (min-width: 768px) { }'
					const root = parse(source)

					const atrule = root.first_child! as Atrule
					expect(atrule.type).toBe(AT_RULE)
					expect(atrule.name).toBe('media')
					expect(atrule.prelude?.text).toBe('(min-width: 768px)')
				})

				test('complex media query prelude', () => {
					const source = '@media screen and (min-width: 768px) and (max-width: 1024px) { }'
					const root = parse(source)

					const atrule = root.first_child! as Atrule
					expect(atrule.name).toBe('media')
					expect(atrule.prelude?.text).toBe('screen and (min-width: 768px) and (max-width: 1024px)')
				})

				test('container query prelude', () => {
					const source = '@container (width >= 200px) { }'
					const root = parse(source)

					const atrule = root.first_child! as Atrule
					expect(atrule.name).toBe('container')
					expect(atrule.prelude?.text).toBe('(width >= 200px)')
				})

				test('supports query prelude', () => {
					const source = '@supports (display: grid) { }'
					const root = parse(source)

					const atrule = root.first_child! as Atrule
					expect(atrule.name).toBe('supports')
					expect(atrule.prelude?.text).toBe('(display: grid)')
				})

				test('import prelude', () => {
					const source = '@import url("styles.css");'
					const root = parse(source)

					const atrule = root.first_child! as Atrule
					expect(atrule.name).toBe('import')
					expect(atrule.prelude?.text).toBe('url("styles.css")')
				})

				test('at-rule without prelude', () => {
					const source = '@font-face { font-family: MyFont; }'
					const root = parse(source)

					const atrule = root.first_child! as Atrule
					expect(atrule.name).toBe('font-face')
					expect(atrule.prelude).toBe(null)
				})

				test('layer prelude', () => {
					const source = '@layer utilities { }'
					const root = parse(source)

					const atrule = root.first_child! as Atrule
					expect(atrule.name).toBe('layer')
					expect(atrule.prelude?.text).toBe('utilities')
				})

				test('keyframes prelude', () => {
					const source = '@keyframes slide-in { }'
					const root = parse(source)

					const atrule = root.first_child! as Atrule
					expect(atrule.name).toBe('keyframes')
					expect(atrule.prelude?.text).toBe('slide-in')
				})

				test('prelude with extra whitespace', () => {
					const source = '@media   (min-width: 768px)   { }'
					const root = parse(source)

					const atrule = root.first_child! as Atrule
					expect(atrule.name).toBe('media')
					expect(atrule.prelude?.text).toBe('(min-width: 768px)')
				})

				test('charset prelude', () => {
					const source = '@charset "UTF-8";'
					const root = parse(source)

					const atrule = root.first_child! as Atrule
					expect(atrule.name).toBe('charset')
					expect(atrule.prelude).not.toBeNull()
					expect(atrule.prelude?.text).toBe('"UTF-8"')
				})

				test('namespace prelude', () => {
					const source = '@namespace svg url(http://www.w3.org/2000/svg);'
					const root = parse(source)

					const atrule = root.first_child! as Atrule
					expect(atrule.name).toBe('namespace')
					// @namespace doesn't have structured prelude parsing, but prelude wrapper exists
					expect(atrule.prelude).not.toBeNull()
					expect(atrule.prelude?.text).toBe('svg url(http://www.w3.org/2000/svg)')
				})

				test('unknown at-rule has prelude with accessible text', () => {
					const source = '@imaginary-atrule prelude-stuff;'
					const root = parse(source)

					const atrule = root.first_child! as Atrule
					expect(atrule.name).toBe('imaginary-atrule')
					// Unknown at-rules get a RAW prelude (not AT_RULE_PRELUDE)
					expect(atrule.prelude).not.toBeNull()
					expect(atrule.prelude?.type).toBe(RAW)
					expect(atrule.prelude?.text).toBe('prelude-stuff')
				})

				test('unknown at-rule without block has RAW prelude and no block', () => {
					const source = '@custom prelude;'
					const root = parse(source)

					const atrule = root.first_child! as Atrule
					expect(atrule.name).toBe('custom')
					expect(atrule.prelude?.type).toBe(RAW)
					expect(atrule.prelude?.text).toBe('prelude')
					expect(atrule.block).toBeNull()
				})

				test('unknown at-rule block can contain declarations', () => {
					const source = '@custom { color: red }'
					const root = parse(source)

					const atrule = root.first_child! as Atrule
					expect(atrule.name).toBe('custom')
					const block = atrule.block!
					expect(block).not.toBeNull()
					const declaration = block.first_child! as Declaration
					expect(declaration.type).toBe(DECLARATION)
					expect(declaration.property).toBe('color')
				})

				test('unknown at-rule block can contain style rules', () => {
					const source = '@custom { .a { color: red } }'
					const root = parse(source)

					const atrule = root.first_child! as Atrule
					const block = atrule.block!
					const rule = block.first_child!
					expect(rule.type).toBe(STYLE_RULE)
				})

				test('unknown at-rule with prelude block can contain style rules', () => {
					const source = '@custom test { .a { color: red } }'
					const root = parse(source)

					const atrule = root.first_child! as Atrule
					const block = atrule.block!
					const rule = block.first_child!
					expect(rule.type).toBe(STYLE_RULE)

					expect((atrule as any).value).toBeUndefined()

					const prelude = atrule.prelude!
					expect(prelude.type).toBe(RAW)
				})

				test('unknown at-rule block can contain nested at-rules', () => {
					const source = '@custom { @media (width) { } }'
					const root = parse(source)

					const atrule = root.first_child! as Atrule
					const block = atrule.block!
					const nested = block.first_child! as Atrule
					expect(nested.type).toBe(AT_RULE)
					expect(nested.name).toBe('media')
				})

				test('known at-rule @keyframes still has AT_RULE_PRELUDE and correctly parsed frames', () => {
					const source = '@keyframes foo { from { opacity: 0 } to { opacity: 1 } }'
					const root = parse(source)

					const atrule = root.first_child! as Atrule
					expect(atrule.name).toBe('keyframes')
					expect(atrule.prelude?.type).toBe(AT_RULE_PRELUDE)
					expect(atrule.prelude?.text).toBe('foo')
					const block = atrule.block!
					const from_rule = block.first_child!
					expect(from_rule.type).toBe(STYLE_RULE)
				})

				test('value string matches prelude text for at-rules', () => {
					const source = '@media (min-width: 768px) { }'
					const root = parse(source)

					const atrule = root.first_child! as Atrule
					expect(atrule.prelude?.text).toBe('(min-width: 768px)')
				})

				test('at-rule prelude line tracking', () => {
					const source = 'body { color: red; }\n\n@media screen { }'
					const root = parse(source)

					const [_rule1, atRule] = root.children as Atrule[]
					expect(atRule.line).toBe(3)

					// Check that prelude wrapper inherits the correct line
					const preludeWrapper = atRule.prelude
					expect(preludeWrapper).toBeTruthy()
					expect(preludeWrapper!.line).toBe(3) // Should be line 3, not line 1
				})
			})

			describe('At-rule block children', () => {
				const css = `@layer test { a {} }`
				const sheet = parse(css)
				const atrule = sheet?.first_child as Atrule | undefined
				const rule = atrule?.block?.first_child as Rule | undefined

				test('atrule should have block', () => {
					expect(sheet.type).toBe(STYLESHEET)
					expect(atrule!.type).toBe(AT_RULE)
					expect(atrule?.block?.type).toBe(BLOCK)
				})

				test('block children should be stylerule', () => {
					expect(atrule!.block).not.toBeNull()
					expect(rule!.type).toBe(STYLE_RULE)
					expect(rule!.text).toBe('a {}')
				})

				test('rule should have selectorlist + block', () => {
					expect(rule!.block).not.toBeNull()
					expect(rule?.has_block).toBeTruthy()
					expect(rule?.has_declarations).toBeFalsy()
					expect(rule?.first_child!.type).toBe(SELECTOR_LIST)
				})

				test('has correct nested selectors', () => {
					const list = rule?.first_child as SelectorList | null
					expect(list!.type).toBe(SELECTOR_LIST)
					expect(list!.children).toHaveLength(1)
					expect(list?.first_child?.type).toEqual(SELECTOR)
					expect(list?.first_child?.text).toEqual('a')
				})
			})
		})

		describe('DECLARATION', () => {
			describe('Basic declaration properties', () => {
				test('should parse property name', () => {
					const source = 'body { color: red; }'
					const root = parse(source)

					const rule = root.first_child!
					const block = (rule as Rule).block!
					const declaration = block.first_child! as Declaration

					expect(declaration.property).toBe('color')
				})

				test('simple declaration without !important', () => {
					const source = 'body { color: red; }'
					const root = parse(source)

					const rule = root.first_child!
					const block = (rule as Rule).block!
					const declaration = block.first_child! as Declaration

					expect(declaration.type).toBe(DECLARATION)
					expect(declaration.is_important).toBe(false)
				})

				test('declaration with !important', () => {
					const source = 'body { color: red !important; }'
					const root = parse(source)

					const rule = root.first_child!
					const block = (rule as Rule).block!
					const declaration = block.first_child! as Declaration

					expect(declaration.type).toBe(DECLARATION)
					expect(declaration.is_important).toBe(true)
				})

				test('declaration with !ie (historic !important)', () => {
					const source = 'body { color: red !ie; }'
					const root = parse(source)

					const rule = root.first_child!
					const block = (rule as Rule).block!
					const declaration = block.first_child! as Declaration

					expect(declaration.type).toBe(DECLARATION)
					expect(declaration.is_important).toBe(true)
				})

				test('declaration with ! followed by any identifier', () => {
					const source = 'body { color: red !foo; }'
					const root = parse(source)

					const rule = root.first_child!
					const block = (rule as Rule).block!
					const declaration = block.first_child! as Declaration

					expect(declaration.type).toBe(DECLARATION)
					expect(declaration.is_important).toBe(true)
				})

				test('declaration without semicolon at end of block', () => {
					const source = 'body { color: red }'
					const root = parse(source)

					const rule = root.first_child!
					const block = (rule as Rule).block!
					const declaration = block.first_child! as Declaration

					expect(declaration.type).toBe(DECLARATION)
				})

				test('complex declaration value', () => {
					const source = 'body { background: url(image.png) no-repeat center; }'
					const root = parse(source)

					const rule = root.first_child!
					const block = (rule as Rule).block!
					const declaration = block.first_child! as Declaration

					expect(declaration.type).toBe(DECLARATION)
					expect(declaration.property).toBe('background')
				})
			})

			describe('Multiple declarations', () => {
				test('should parse multiple declarations', () => {
					const source = 'body { color: red; margin: 0; }'
					const root = parse(source)

					const rule = root.first_child!
					const block = (rule as Rule).block!
					const [decl1, decl2] = block.children

					expect(decl1.type).toBe(DECLARATION)
					expect(decl2.type).toBe(DECLARATION)
					expect(decl2.next_sibling).toBe(null)
				})
			})

			describe('Declaration values', () => {
				test('extract simple value', () => {
					const source = 'a { color: blue; }'
					const root = parse(source)

					const rule = root.first_child!
					const block = (rule as Rule).block!
					const decl = block.first_child! as Declaration

					expect(decl.property).toBe('color')
					expect(decl.first_child!.text).toBe('blue')
				})

				test('extract value with spaces', () => {
					const source = 'a { padding: 1rem 2rem 3rem 4rem; }'
					const root = parse(source)

					const rule = root.first_child!
					const block = (rule as Rule).block!
					const decl = block.first_child! as Declaration

					expect(decl.property).toBe('padding')
					expect(decl.first_child!.text).toBe('1rem 2rem 3rem 4rem')
				})

				test('extract function value', () => {
					const source = 'a { background: linear-gradient(to bottom, red, blue); }'
					const root = parse(source)

					const rule = root.first_child!
					const block = (rule as Rule).block!
					const decl = block.first_child! as Declaration

					expect(decl.property).toBe('background')
					expect(decl.first_child!.text).toBe('linear-gradient(to bottom, red, blue)')
				})

				test('extract calc value', () => {
					const source = 'a { width: calc(100% - 2rem); }'
					const root = parse(source)

					const rule = root.first_child!
					const block = (rule as Rule).block!
					const decl = block.first_child! as Declaration

					expect(decl.property).toBe('width')
					expect(decl.first_child!.text).toBe('calc(100% - 2rem)')
				})

				test('exclude !important from value', () => {
					const source = 'a { color: blue !important; }'
					const root = parse(source)

					const rule = root.first_child!
					const block = (rule as Rule).block!
					const decl = block.first_child! as Declaration

					expect(decl.property).toBe('color')
					expect(decl.first_child!.text).toBe('blue')
					expect(decl.is_important).toBe(true)
				})

				test('value with extra whitespace', () => {
					const source = 'a { color:    blue   ; }'
					const root = parse(source)

					const rule = root.first_child!
					const block = (rule as Rule).block!
					const decl = block.first_child! as Declaration

					expect(decl.property).toBe('color')
					expect(decl.first_child!.text).toBe('blue')
				})

				test('CSS custom property value', () => {
					const source = ':root { --brand-color: rgb(0% 10% 50% / 0.5); }'
					const root = parse(source)

					const rule = root.first_child!
					const block = (rule as Rule).block!
					const decl = block.first_child! as Declaration

					expect(decl.property).toBe('--brand-color')
					expect(decl.first_child!.text).toBe('rgb(0% 10% 50% / 0.5)')
				})

				test('var() reference value', () => {
					const source = 'a { color: var(--primary-color); }'
					const root = parse(source)

					const rule = root.first_child!
					const block = (rule as Rule).block!
					const decl = block.first_child! as Declaration

					expect(decl.property).toBe('color')
					expect(decl.first_child!.text).toBe('var(--primary-color)')
				})

				test('nested function value', () => {
					const source = 'a { transform: translate(calc(50% - 1rem), 0); }'
					const root = parse(source)

					const rule = root.first_child!
					const block = (rule as Rule).block!
					const decl = block.first_child! as Declaration

					expect(decl.property).toBe('transform')
					expect(decl.first_child!.text).toBe('translate(calc(50% - 1rem), 0)')
				})

				test('value without semicolon', () => {
					const source = 'a { color: blue }'
					const root = parse(source)

					const rule = root.first_child!
					const block = (rule as Rule).block!
					const decl = block.first_child! as Declaration

					expect(decl.property).toBe('color')
					expect(decl.first_child!.text).toBe('blue')
				})

				test('empty value', () => {
					const source = 'a { color: ; }'
					const root = parse(source)

					const rule = root.first_child!
					const block = (rule as Rule).block!
					const decl = block.first_child! as Declaration

					expect(decl.property).toBe('color')
					expect(decl.first_child!.text).toBe('')
				})

				test('URL value', () => {
					const source = 'a { background: url("image.png"); }'
					const root = parse(source)

					const rule = root.first_child!
					const block = (rule as Rule).block!
					const decl = block.first_child! as Declaration

					expect(decl.property).toBe('background')
					expect(decl.first_child!.text).toBe('url("image.png")')
				})
			})

			describe('Vendor prefix detection', () => {
				test('-webkit- vendor prefix', () => {
					const source = '.box { -webkit-transform: scale(1); }'
					const root = parse(source)

					const rule = root.first_child!
					const block = (rule as Rule).block!
					const decl = block.first_child! as Declaration
					expect(decl.property).toBe('-webkit-transform')
					expect(decl.is_vendor_prefixed).toBe(true)
				})

				test('-moz- vendor prefix', () => {
					const source = '.box { -moz-transform: scale(1); }'
					const root = parse(source)

					const rule = root.first_child!
					const block = (rule as Rule).block!
					const decl = block.first_child! as Declaration
					expect(decl.property).toBe('-moz-transform')
					expect(decl.is_vendor_prefixed).toBe(true)
				})

				test('-ms- vendor prefix', () => {
					const source = '.box { -ms-transform: scale(1); }'
					const root = parse(source)

					const rule = root.first_child!
					const block = (rule as Rule).block!
					const decl = block.first_child! as Declaration
					expect(decl.property).toBe('-ms-transform')
					expect(decl.is_vendor_prefixed).toBe(true)
				})

				test('-o- vendor prefix', () => {
					const source = '.box { -o-transform: scale(1); }'
					const root = parse(source)

					const rule = root.first_child!
					const block = (rule as Rule).block!
					const decl = block.first_child! as Declaration
					expect(decl.property).toBe('-o-transform')
					expect(decl.is_vendor_prefixed).toBe(true)
				})

				test('no vendor prefix for standard properties', () => {
					const source = '.box { transform: scale(1); }'
					const root = parse(source)

					const rule = root.first_child!
					const block = (rule as Rule).block!
					const decl = block.first_child! as Declaration
					expect(decl.property).toBe('transform')
					expect(decl.is_vendor_prefixed).toBe(false)
				})

				test('no vendor prefix for properties with hyphens', () => {
					const source = '.box { background-color: red; }'
					const root = parse(source)

					const rule = root.first_child!
					const block = (rule as Rule).block!
					const decl = block.first_child! as Declaration
					expect(decl.property).toBe('background-color')
					expect(decl.is_vendor_prefixed).toBe(false)
				})

				test('no vendor prefix for custom properties', () => {
					const source = ':root { --primary-color: blue; }'
					const root = parse(source)

					const rule = root.first_child!
					const block = (rule as Rule).block!
					const decl = block.first_child! as Declaration
					expect(decl.property).toBe('--primary-color')
					expect(decl.is_vendor_prefixed).toBe(false)
				})

				test('multiple vendor-prefixed properties', () => {
					const source =
						'.box { -webkit-transform: scale(1); -moz-transform: scale(1); transform: scale(1); }'
					const root = parse(source)

					const rule = root.first_child!
					const block = (rule as Rule).block!
					const [webkit, moz, standard] = block.children as Declaration[]

					expect(webkit.property).toBe('-webkit-transform')
					expect(webkit.is_vendor_prefixed).toBe(true)

					expect(moz.property).toBe('-moz-transform')
					expect(moz.is_vendor_prefixed).toBe(true)

					expect(standard.property).toBe('transform')
					expect(standard.is_vendor_prefixed).toBe(false)
				})

				test('complex property names with vendor prefix', () => {
					const source = '.box { -webkit-border-top-left-radius: 5px; }'
					const root = parse(source)

					const rule = root.first_child!
					const block = (rule as Rule).block!
					const decl = block.first_child! as Declaration
					expect(decl.property).toBe('-webkit-border-top-left-radius')
					expect(decl.is_vendor_prefixed).toBe(true)
				})

				test('no vendor prefix for similar but non-vendor properties', () => {
					const source = '.box { border-radius: 5px; }'
					const root = parse(source)

					const rule = root.first_child!
					const block = (rule as Rule).block!
					const decl = block.first_child! as Declaration
					expect(decl.property).toBe('border-radius')
					expect(decl.is_vendor_prefixed).toBe(false)
				})

				test('false for nodes without names', () => {
					const source = 'body { }'
					const root = parse(source)

					const rule = root.first_child!
					const selector = rule.first_child!
					expect(selector.is_vendor_prefixed).toBe(false)
				})
			})

			describe('Vendor prefix detection for selectors', () => {
				test('-webkit- vendor prefix in pseudo-class', () => {
					const source = 'input:-webkit-autofill { color: black; }'
					const root = parse(source)

					const rule = root.first_child!
					const selectorList = rule.first_child!
					const selector = selectorList.first_child!
					const typeSelector = selector.first_child!
					const pseudoClass = typeSelector.next_sibling! as PseudoClassSelector
					expect(pseudoClass.name).toBe('-webkit-autofill')
					expect(pseudoClass.is_vendor_prefixed).toBe(true)
				})

				test('-moz- vendor prefix in pseudo-class', () => {
					const source = 'button:-moz-focusring { outline: 2px solid blue; }'
					const root = parse(source)

					const rule = root.first_child!
					const selectorList = rule.first_child!
					const selector = selectorList.first_child!
					const typeSelector = selector.first_child!
					const pseudoClass = typeSelector.next_sibling! as PseudoClassSelector
					expect(pseudoClass.name).toBe('-moz-focusring')
					expect(pseudoClass.is_vendor_prefixed).toBe(true)
				})

				test('-ms- vendor prefix in pseudo-class', () => {
					const source = 'input:-ms-input-placeholder { color: gray; }'
					const root = parse(source)

					const rule = root.first_child!
					const selectorList = rule.first_child!
					const selector = selectorList.first_child!
					const typeSelector = selector.first_child!
					const pseudoClass = typeSelector.next_sibling! as PseudoClassSelector
					expect(pseudoClass.name).toBe('-ms-input-placeholder')
					expect(pseudoClass.is_vendor_prefixed).toBe(true)
				})

				test('-webkit- vendor prefix in pseudo-element', () => {
					const source = 'div::-webkit-scrollbar { width: 10px; }'
					const root = parse(source)

					const rule = root.first_child!
					const selectorList = rule.first_child!
					const selector = selectorList.first_child!
					const typeSelector = selector.first_child!
					const pseudoElement = typeSelector.next_sibling! as PseudoElementSelector
					expect(pseudoElement.name).toBe('-webkit-scrollbar')
					expect(pseudoElement.is_vendor_prefixed).toBe(true)
				})

				test('-moz- vendor prefix in pseudo-element', () => {
					const source = 'div::-moz-selection { background: yellow; }'
					const root = parse(source)

					const rule = root.first_child!
					const selectorList = rule.first_child!
					const selector = selectorList.first_child!
					const typeSelector = selector.first_child!
					const pseudoElement = typeSelector.next_sibling! as PseudoElementSelector
					expect(pseudoElement.name).toBe('-moz-selection')
					expect(pseudoElement.is_vendor_prefixed).toBe(true)
				})

				test('-webkit- vendor prefix in pseudo-element with multiple parts', () => {
					const source = 'input::-webkit-input-placeholder { color: gray; }'
					const root = parse(source)

					const rule = root.first_child!
					const selectorList = rule.first_child!
					const selector = selectorList.first_child!
					const typeSelector = selector.first_child!
					const pseudoElement = typeSelector.next_sibling! as PseudoElementSelector
					expect(pseudoElement.name).toBe('-webkit-input-placeholder')
					expect(pseudoElement.is_vendor_prefixed).toBe(true)
				})

				test('-webkit- vendor prefix in pseudo-class function', () => {
					const source = 'input:-webkit-any(input, button) { margin: 0; }'
					const root = parse(source)

					const rule = root.first_child!
					const selectorList = rule.first_child!
					const selector = selectorList.first_child!
					const typeSelector = selector.first_child!
					const pseudoClass = typeSelector.next_sibling! as PseudoClassSelector
					expect(pseudoClass.name).toBe('-webkit-any')
					expect(pseudoClass.is_vendor_prefixed).toBe(true)
				})

				test('no vendor prefix for standard pseudo-classes', () => {
					const source = 'a:hover { color: blue; }'
					const root = parse(source)

					const rule = root.first_child!
					const selectorList = rule.first_child!
					const selector = selectorList.first_child!
					const typeSelector = selector.first_child!
					const pseudoClass = typeSelector.next_sibling! as PseudoClassSelector
					expect(pseudoClass.name).toBe('hover')
					expect(pseudoClass.is_vendor_prefixed).toBe(false)
				})

				test('no vendor prefix for standard pseudo-elements', () => {
					const source = 'div::before { content: ""; }'
					const root = parse(source)

					const rule = root.first_child!
					const selectorList = rule.first_child!
					const selector = selectorList.first_child!
					const typeSelector = selector.first_child!
					const pseudoElement = typeSelector.next_sibling! as PseudoElementSelector
					expect(pseudoElement.name).toBe('before')
					expect(pseudoElement.is_vendor_prefixed).toBe(false)
				})

				test('multiple vendor-prefixed pseudo-elements', () => {
					const source =
						'div::-webkit-scrollbar { } div::-webkit-scrollbar-thumb { } div::after { }'
					const root = parse(source)

					const [rule1, rule2, rule3] = root.children

					const selectorList1 = rule1.first_child!
					const selector1 = selectorList1.first_child!
					const typeSelector1 = selector1.first_child!
					const pseudo1 = typeSelector1.next_sibling! as PseudoElementSelector
					expect(pseudo1.name).toBe('-webkit-scrollbar')
					expect(pseudo1.is_vendor_prefixed).toBe(true)

					const selectorList2 = rule2.first_child!
					const selector2 = selectorList2.first_child!
					const typeSelector2 = selector2.first_child!
					const pseudo2 = typeSelector2.next_sibling! as PseudoElementSelector
					expect(pseudo2.name).toBe('-webkit-scrollbar-thumb')
					expect(pseudo2.is_vendor_prefixed).toBe(true)

					const selectorList3 = rule3.first_child!
					const selector3 = selectorList3.first_child!
					const typeSelector3 = selector3.first_child!
					const pseudo3 = typeSelector3.next_sibling! as PseudoElementSelector
					expect(pseudo3.name).toBe('after')
					expect(pseudo3.is_vendor_prefixed).toBe(false)
				})

				test('vendor prefix in complex selector', () => {
					const source = 'input:-webkit-autofill:focus { color: black; }'
					const root = parse(source)

					const rule = root.first_child!
					const selectorList = rule.first_child!
					const selector = selectorList.first_child!
					const typeSelector = selector.first_child!
					const webkitPseudo = typeSelector.next_sibling! as PseudoClassSelector
					expect(webkitPseudo.name).toBe('-webkit-autofill')
					expect(webkitPseudo.is_vendor_prefixed).toBe(true)

					const focusPseudo = webkitPseudo.next_sibling! as PseudoClassSelector
					expect(focusPseudo.name).toBe('focus')
					expect(focusPseudo.is_vendor_prefixed).toBe(false)
				})
			})
		})

		describe('BLOCK', () => {
			test('block text excludes braces for empty at-rule block', () => {
				const root = parse('@layer test {}')

				const atRule = root.first_child! as Atrule

				expect(atRule.has_block).toBe(true)
				expect(atRule.block!.text).toBe('')
				expect(atRule.text).toBe('@layer test {}')
			})

			test('at-rule block with content excludes braces', () => {
				const root = parse('@layer test { .foo { color: red; } }')

				const atRule = root.first_child! as Atrule

				expect(atRule.has_block).toBe(true)
				expect(atRule.block!.text).toBe(' .foo { color: red; } ')
				expect(atRule.text).toBe('@layer test { .foo { color: red; } }')
			})

			test('empty style rule block has empty text', () => {
				const root = parse('body {}')

				const styleRule = root.first_child! as Rule

				expect(styleRule.has_block).toBe(true)
				expect(styleRule.block!.text).toBe('')
				expect(styleRule.text).toBe('body {}')
			})

			test('style rule block with declaration excludes braces', () => {
				const root = parse('body { color: red; }')

				const styleRule = root.first_child! as Rule

				expect(styleRule.has_block).toBe(true)
				expect(styleRule.block!.text).toBe(' color: red; ')
				expect(styleRule.text).toBe('body { color: red; }')
			})

			test('nested style rule blocks exclude braces', () => {
				const root = parse('.parent { .child { margin: 0; } }')

				const parent = root.first_child! as Rule
				const parentBlock = parent.block!
				const child = parentBlock.first_child! as Rule
				const childBlock = child.block!

				expect(parentBlock.text).toBe(' .child { margin: 0; } ')
				expect(childBlock.text).toBe(' margin: 0; ')
			})

			test('at-rule with multiple declarations excludes braces', () => {
				const root = parse('@font-face { font-family: "Test"; src: url(test.woff); }')

				const atRule = root.first_child! as Atrule

				expect(atRule.block!.text).toBe(' font-family: "Test"; src: url(test.woff); ')
			})

			test('media query with nested rules excludes braces', () => {
				const root = parse('@media screen { body { color: blue; } }')

				const mediaRule = root.first_child! as Atrule

				expect(mediaRule.block!.text).toBe(' body { color: blue; } ')
			})

			test('block with no whitespace is empty', () => {
				const root = parse('div{}')

				const styleRule = root.first_child! as Rule

				expect(styleRule.block!.text).toBe('')
			})

			test('block with only whitespace preserves whitespace', () => {
				const root = parse('div{ \n\t }')

				const styleRule = root.first_child! as Rule

				expect(styleRule.block!.text).toBe(' \n\t ')
			})
		})

		describe('CSS Nesting', () => {
			test('nested rule with & selector', () => {
				const source = '.parent { color: red; & .child { color: blue; } }'
				const root = parse(source)

				const parent = root.first_child!
				expect(parent.type).toBe(STYLE_RULE)

				const block = (parent as Rule).block!
				const [decl, nested_rule] = block.children as [Declaration, CSSNode]
				expect(decl.type).toBe(DECLARATION)
				expect(decl.property).toBe('color')

				expect(nested_rule.type).toBe(STYLE_RULE)
				const nested_selector = nested_rule.first_child!
				expect(nested_selector.text).toBe('& .child')
			})

			test('nested rule without & selector', () => {
				const source = '.parent { color: red; .child { color: blue; } }'
				const root = parse(source)

				const parent = root.first_child! as Rule
				const block = parent.block!
				const [_decl, nested_rule] = block.children

				expect(nested_rule.type).toBe(STYLE_RULE)
				const nested_selector = nested_rule.first_child!
				expect(nested_selector.text).toBe('.child')
			})

			test('multiple nested rules', () => {
				const source = '.parent { .child1 { } .child2 { } }'
				const root = parse(source)

				const parent = root.first_child! as Rule
				const block = parent.block!
				const [nested1, nested2] = block.children

				expect(nested1.type).toBe(STYLE_RULE)
				expect(nested2.type).toBe(STYLE_RULE)
			})

			test('deeply nested rules', () => {
				const source = '.a { .b { .c { color: red; } } }'
				const root = parse(source)

				const a = root.first_child!
				expect(a.length).toBe(32)
				const block_a = (a as Rule).block!
				const b = block_a.first_child!
				expect(b.type).toBe(STYLE_RULE)
				expect(b.length).toBe(25)

				const block_b = (b as Rule).block!
				const c = block_b.first_child!
				expect(c.type).toBe(STYLE_RULE)
				expect(c.length).toBe(18)

				const block_c = (c as Rule).block!
				const decl = block_c.first_child! as Declaration
				expect(decl.type).toBe(DECLARATION)
				expect(decl.property).toBe('color')
			})

			test('nested @media inside rule', () => {
				const source = '.card { color: red; @media (min-width: 768px) { padding: 2rem; } }'
				const root = parse(source, { parse_atrule_preludes: false })

				const card = root.first_child!
				const block = (card as Rule).block!
				const [decl, media] = block.children as [Declaration, Atrule]

				expect(decl.type).toBe(DECLARATION)
				expect(media.type).toBe(AT_RULE)
				expect(media.name).toBe('media')

				const media_block = media.block!
				const nested_decl = media_block.first_child! as Declaration
				expect(nested_decl.type).toBe(DECLARATION)
				expect(nested_decl.property).toBe('padding')
			})

			test(':is() pseudo-class', () => {
				const source = ':is(.a, .b) { color: red; }'
				const root = parse(source)

				const rule = root.first_child!
				const selector = rule.first_child!
				expect(selector.text).toBe(':is(.a, .b)')
			})

			test(':where() pseudo-class', () => {
				const source = ':where(h1, h2, h3) { margin: 0; }'
				const root = parse(source)

				const rule = root.first_child!
				const selector = rule.first_child!
				expect(selector.text).toBe(':where(h1, h2, h3)')
			})

			test(':has() pseudo-class', () => {
				const source = 'div:has(> img) { display: flex; }'
				const root = parse(source)

				const rule = root.first_child!
				const selector = rule.first_child!
				expect(selector.text).toBe('div:has(> img)')
			})

			test('complex nesting with mixed declarations and rules', () => {
				const source = `.card {
					color: red;
					.title { font-size: 2rem; }
					padding: 1rem;
					.body { line-height: 1.5; }
				}`
				const root = parse(source)

				const card = root.first_child!
				const block = (card as Rule).block!
				const [decl1, title, decl2, body] = block.children as [
					Declaration,
					CSSNode,
					Declaration,
					CSSNode,
				]

				expect(decl1.type).toBe(DECLARATION)
				expect(decl1.property).toBe('color')

				expect(title.type).toBe(STYLE_RULE)

				expect(decl2.type).toBe(DECLARATION)
				expect(decl2.property).toBe('padding')

				expect(body.type).toBe(STYLE_RULE)
			})

			describe('Relaxed nesting (CSS Nesting Module Level 1)', () => {
				test('nested rule with leading child combinator', () => {
					const source = '.parent { > a { color: red; } }'
					const root = parse(source)

					const parent = root.first_child!
					expect(parent.type).toBe(STYLE_RULE)

					const block = (parent as Rule).block!
					const nested_rule = block.first_child!
					expect(nested_rule.type).toBe(STYLE_RULE)

					const nested_selector = nested_rule.first_child! as SelectorList
					expect(nested_selector.text).toBe('> a')
					expect(nested_selector.has_children).toBe(true)
				})

				test('nested rule with leading next-sibling combinator', () => {
					const source = '.parent { + span { color: blue; } }'
					const root = parse(source)

					const parent = root.first_child!
					const block = (parent as Rule).block!
					const nested_rule = block.first_child!
					expect(nested_rule.type).toBe(STYLE_RULE)

					const nested_selector = nested_rule.first_child! as SelectorList
					expect(nested_selector.text).toBe('+ span')
					expect(nested_selector.has_children).toBe(true)
				})

				test('nested rule with leading subsequent-sibling combinator', () => {
					const source = '.parent { ~ div { color: green; } }'
					const root = parse(source)

					const parent = root.first_child!
					const block = (parent as Rule).block!
					const nested_rule = block.first_child!
					expect(nested_rule.type).toBe(STYLE_RULE)

					const nested_selector = nested_rule.first_child! as SelectorList
					expect(nested_selector.text).toBe('~ div')
					expect(nested_selector.has_children).toBe(true)
				})

				test('multiple nested rules with different leading combinators', () => {
					const source =
						'.parent { > a { color: red; } ~ span { color: blue; } + div { color: green; } }'
					const root = parse(source)

					const parent = root.first_child!
					const block = (parent as Rule).block!
					const [rule1, rule2, rule3] = block.children

					expect(rule1.type).toBe(STYLE_RULE)
					expect(rule1.first_child!.text).toBe('> a')
					expect((rule1.first_child! as SelectorList).has_children).toBe(true)

					expect(rule2.type).toBe(STYLE_RULE)
					expect(rule2.first_child!.text).toBe('~ span')
					expect((rule2.first_child! as SelectorList).has_children).toBe(true)

					expect(rule3.type).toBe(STYLE_RULE)
					expect(rule3.first_child!.text).toBe('+ div')
					expect((rule3.first_child! as SelectorList).has_children).toBe(true)
				})

				test('complex selector after leading combinator', () => {
					const source = '.parent { > a.link#nav[href]:hover { color: red; } }'
					const root = parse(source)

					const parent = root.first_child!
					const block = (parent as Rule).block!
					const nested_rule = block.first_child!

					const nested_selector = nested_rule.first_child! as SelectorList
					expect(nested_selector.text).toBe('> a.link#nav[href]:hover')
					expect(nested_selector.has_children).toBe(true)
				})

				test('deeply nested rules with leading combinators', () => {
					const source = '.a { > .b { > .c { color: red; } } }'
					const root = parse(source)

					const a = root.first_child!
					const block_a = (a as Rule).block!
					const b = block_a.first_child!
					expect(b.type).toBe(STYLE_RULE)
					expect(b.first_child!.text).toBe('> .b')
					expect((b.first_child! as SelectorList).has_children).toBe(true)

					const block_b = (b as Rule).block!
					const c = block_b.first_child!
					expect(c.type).toBe(STYLE_RULE)
					expect(c.first_child!.text).toBe('> .c')
					expect((c.first_child! as SelectorList).has_children).toBe(true)
				})

				test('mixed nested rules with and without leading combinators', () => {
					const source = '.parent { .normal { } > .combinator { } }'
					const root = parse(source)

					const parent = root.first_child!
					const block = (parent as Rule).block!
					const [normal, combinator] = block.children

					expect(normal.type).toBe(STYLE_RULE)
					expect(normal.first_child!.text).toBe('.normal')

					expect(combinator.type).toBe(STYLE_RULE)
					expect(combinator.first_child!.text).toBe('> .combinator')
					expect((combinator.first_child! as SelectorList).has_children).toBe(true)
				})
			})
		})

		describe('@keyframes parsing', () => {
			test('@keyframes with from/to', () => {
				const source = '@keyframes fade { from { opacity: 0; } to { opacity: 1; } }'
				const root = parse(source, { parse_atrule_preludes: false })

				const keyframes = root.first_child! as Atrule
				expect(keyframes.type).toBe(AT_RULE)
				expect(keyframes.name).toBe('keyframes')

				const block = keyframes.block!
				const [from_rule, to_rule] = block.children
				expect(from_rule.type).toBe(STYLE_RULE)
				expect(to_rule.type).toBe(STYLE_RULE)

				const from_selector = from_rule.first_child!
				expect(from_selector.text).toBe('from')

				const to_selector = to_rule.first_child!
				expect(to_selector.text).toBe('to')
			})

			test('@keyframes with percentages', () => {
				const source =
					'@keyframes slide { 0% { left: 0; } 50% { left: 50%; } 100% { left: 100%; } }'
				const root = parse(source, { parse_atrule_preludes: false })

				const keyframes = root.first_child! as Atrule
				const block = keyframes.block!
				const [rule0, rule50, rule100] = block.children

				expect(rule0.type).toBe(STYLE_RULE)
				expect(rule50.type).toBe(STYLE_RULE)
				expect(rule100.type).toBe(STYLE_RULE)

				const selector0 = rule0.first_child!
				expect(selector0.text).toBe('0%')
			})

			test('@keyframes with multiple selectors', () => {
				const source = '@keyframes pulse { 0%, 100% { opacity: 1; } 50% { opacity: 0.5; } }'
				const root = parse(source, { parse_atrule_preludes: false })

				const keyframes = root.first_child! as Atrule
				const block = keyframes.block!
				const [rule1, _rule2] = block.children

				const selector1 = rule1.first_child!
				expect(selector1.text).toBe('0%, 100%')
			})

			test('@keyframes with mixed percentages and keywords', () => {
				const source =
					'@keyframes slide { from { left: 0; } 25%, 75% { left: 50%; } to { left: 100%; } }'
				const root = parse(source, { parse_atrule_preludes: false })

				const keyframes = root.first_child! as Atrule
				const block = keyframes.block!
				expect(block.children.length).toBe(3)
			})
		})

		describe('@function at-rule', () => {
			test('@function basic', () => {
				const source =
					'@function --transparent(--color, --alpha) { result: oklch(from var(--color) l c h / var(--alpha)); }'
				const root = parse(source, { parse_atrule_preludes: false })

				const fn = root.first_child! as Atrule
				expect(fn.type).toBe(AT_RULE)
				expect(fn.name).toBe('function')
				expect(fn.has_block).toBe(true)

				const block = fn.block!
				expect(block.children.length).toBe(1)

				const result_decl = block.first_child! as Declaration
				expect(result_decl.type).toBe(DECLARATION)
				expect(result_decl.property).toBe('result')
			})

			test('@function with local custom properties', () => {
				const source =
					'@function --anim(--animation, --count) { --duration: 1s; --easing: linear; result: var(--animation) var(--duration) var(--count) var(--easing); }'
				const root = parse(source, { parse_atrule_preludes: false })

				const fn = root.first_child! as Atrule
				const block = fn.block!
				expect(block.children.length).toBe(3)

				const [dur, ease, result_decl] = block.children as Declaration[]
				expect(dur.type).toBe(DECLARATION)
				expect(dur.property).toBe('--duration')
				expect(ease.property).toBe('--easing')
				expect(result_decl.property).toBe('result')
			})

			test('@function with nested @media', () => {
				const source =
					'@function --narrow-wide(--narrow, --wide) { result: var(--wide); @media (width < 700px) { result: var(--narrow); } }'
				const root = parse(source, { parse_atrule_preludes: false })

				const fn = root.first_child! as Atrule
				const block = fn.block!
				expect(block.child_count).toBeGreaterThan(0)

				const [result_decl, media] = block.children as [Declaration, Atrule]
				expect(result_decl.type).toBe(DECLARATION)
				expect(result_decl.property).toBe('result')
				expect(media.type).toBe(AT_RULE)
				expect(media.name).toBe('media')
			})

			test('@function with no parameters', () => {
				const source = '@function --my-func() { result: 42px; }'
				const root = parse(source, { parse_atrule_preludes: false })

				const fn = root.first_child! as Atrule
				expect(fn.type).toBe(AT_RULE)
				expect(fn.name).toBe('function')
				expect(fn.has_block).toBe(true)
			})

			test('multiple @function rules with result: descriptor are all parsed (#187)', () => {
				// Regression test: @function blocks with result: descriptor caused subsequent
				// @function rules to be skipped (every other rule was silently dropped)
				const source =
					'@function --a() { result: red; }\n@function --b() { result: blue; }\n@function --c() { result: green; }'
				const root = parse(source)

				expect(root.children.length).toBe(3)

				const [a, b, c] = root.children as Atrule[]
				expect(a.type).toBe(AT_RULE)
				expect(a.name).toBe('function')
				expect(b.type).toBe(AT_RULE)
				expect(b.name).toBe('function')
				expect(c.type).toBe(AT_RULE)
				expect(c.name).toBe('function')

				// Verify each function's block contains exactly one declaration
				expect(a.block!.children.length).toBe(1)
				expect((a.block!.first_child! as Declaration).property).toBe('result')
				expect(b.block!.children.length).toBe(1)
				expect((b.block!.first_child! as Declaration).property).toBe('result')
				expect(c.block!.children.length).toBe(1)
				expect((c.block!.first_child! as Declaration).property).toBe('result')
			})
		})

		describe('@nest at-rule', () => {
			test('@nest with & selector', () => {
				const source = '.parent { @nest & .child { color: blue; } }'
				const root = parse(source)

				const parent = root.first_child! as Rule
				const block = parent.block!
				const nest = block.first_child! as Atrule

				expect(nest.type).toBe(AT_RULE)
				expect(nest.name).toBe('nest')
				expect(nest.has_prelude || nest.has_block).toBe(true)

				const nest_block = nest.block!
				const decl = nest_block.first_child! as Declaration
				expect(decl.type).toBe(DECLARATION)
				expect(decl.property).toBe('color')
			})

			test('@nest with complex selector', () => {
				const source = '.a { @nest :not(&) { color: red; } }'
				const root = parse(source)

				const a = root.first_child!
				const block = (a as Rule).block!
				const nest = block.first_child! as Atrule

				expect(nest.type).toBe(AT_RULE)
				expect(nest.name).toBe('nest')
			})
		})

		describe('Error recovery and edge cases', () => {
			test('malformed rule without opening brace', () => {
				const source = 'body color: red; } div { margin: 0; }'
				const root = parse(source)

				expect(root.children.length).toBeGreaterThan(0)
			})

			test('rule without closing brace', () => {
				const source = 'body { color: red; div { margin: 0; }'
				const root = parse(source)

				expect(root.has_children).toBe(true)
			})

			test('empty rule block', () => {
				const source = '.empty { }'
				const root = parse(source)

				const rule = root.first_child!
				expect(rule.type).toBe(STYLE_RULE)
				expect((rule as Rule).block).not.toBeNull()
			})

			test('declaration without value', () => {
				const source = 'body { color: }'
				const root = parse(source)

				const rule = root.first_child! as Rule
				const block = rule.block!
				const decl = block.first_child! as Declaration
				expect(decl.type).toBe(DECLARATION)
			})

			test('multiple semicolons', () => {
				const source = 'body { color: red;;; margin: 0;; }'
				const root = parse(source)

				const rule = root.first_child!
				expect((rule as Rule).block).not.toBeNull()
			})

			test('invalid tokens in declaration block', () => {
				const source = 'body { color: red; @@@; margin: 0; }'
				const root = parse(source)

				const rule = root.first_child!
				expect((rule as Rule).block).not.toBeNull()
			})

			test('declaration without colon', () => {
				const source = 'body { color red; margin: 0; }'
				const root = parse(source)

				const rule = root.first_child!
				expect((rule as Rule).block).not.toBeNull()
			})

			test('at-rule without name', () => {
				const source = '@ { color: red; } body { margin: 0; }'
				const root = parse(source)

				expect(root.children.length).toBeGreaterThan(0)
			})

			test('nested empty blocks', () => {
				const source = '.a { .b { .c { } } }'
				const root = parse(source)

				const a = root.first_child!
				expect(a.type).toBe(STYLE_RULE)
			})

			test.each([
				['a { false; color: red } b { c: d }', ['color: red']],
				['a { false } b { c: d }', []],
				['a { color: red; false } b { c: d }', ['color: red;']],
				['a { color: red;; } b { c: d }', ['color: red;']],
				['a { ; color: red } b { c: d }', ['color: red']],
				['a { .x; color: red } b { c: d }', ['color: red']],
			])('discards invalid content in a block: %s', (source, declarations) => {
				const [a, b] = parse(source).children as Rule[]
				expect(a.block!.children.map((child) => child.text)).toStrictEqual(declarations)
				expect(b.prelude!.text).toBe('b')
				expect(b.block!.first_child!.text).toBe('c: d')
			})

			test('invalid content inside an at-rule block does not swallow the closing brace', () => {
				const [media, b] = parse('@media all { a { c: d } false } b {}').children as [Atrule, Rule]
				expect(media.block!.children.map((child) => child.text)).toStrictEqual(['a { c: d }'])
				expect(b.prelude!.text).toBe('b')
			})

			test.each([
				':not(;) {}',
				'.x:is(}) {}',
				'[data-x=";}"] {}',
				'.x\\;y {}',
				'.x /* ; } */ {}',
				'(;) {}',
				') {}',
			])('keeps a nested rule whose prelude has a ";" or "}" that does not end it: %s', (rule) => {
				const [a] = parse(`a { ${rule} }`).children as Rule[]
				expect(a.block!.children.map((child) => child.text)).toStrictEqual([rule])
			})

			test('stray ")" does not hide the ";" that ends invalid content', () => {
				const [a] = parse('a { x); color: red }').children as Rule[]
				expect(a.block!.children.map((child) => child.text)).toStrictEqual(['color: red'])
			})

			test('line and column after discarded content', () => {
				const [a] = parse('a {\n  "x\\\ny";\n  .b {}\n}').children as Rule[]
				const nested = a.block!.first_child!
				expect([nested.line, nested.column]).toStrictEqual([4, 3])
			})

			test('a ";" stays part of a top-level selector', () => {
				const rule = parse('false; a {}').first_child! as Rule
				expect(rule.prelude!.text).toBe('false; a')
			})

			test('trailing comma in selector', () => {
				const source = '.a, .b, { color: red; }'
				const root = parse(source)

				const rule = root.first_child!
				expect(rule.type).toBe(STYLE_RULE)
			})
		})

		describe('Comment handling', () => {
			test('skip comments at top level', () => {
				const source = '/* comment */ body { color: red; } /* another comment */'
				const root = parse(source)

				expect(root.children.length).toBe(1)
				const rule = root.first_child!
				expect(rule.type).toBe(STYLE_RULE)
			})

			test('skip comments in declaration block', () => {
				const source = 'body { color: red; /* comment */ margin: 0; }'
				const root = parse(source)

				const rule = root.first_child!
				expect(rule.type).toBe(STYLE_RULE)
				expect((rule as Rule).block).not.toBeNull()
			})

			test('skip comments in selector', () => {
				const source = 'body /* comment */ , /* comment */ div { color: red; }'
				const root = parse(source)

				const rule = root.first_child!
				expect(rule.type).toBe(STYLE_RULE)
			})

			test('comment between property and colon', () => {
				const source = 'body { color /* comment */ : red; }'
				const root = parse(source)

				expect(root.has_children).toBe(true)
			})

			test('multi-line comments', () => {
				const source = `
					/*
					 * Multi-line
					 * comment
					 */
					body { color: red; }
				`
				const root = parse(source)

				expect(root.children.length).toBe(1)
			})
		})

		describe('Whitespace handling', () => {
			test('excessive whitespace', () => {
				const source = '  body  {  color  :  red  ;  }  '
				const root = parse(source)

				const rule = root.first_child!
				expect(rule.type).toBe(STYLE_RULE)
			})

			test('tabs and newlines', () => {
				const source = 'body\t{\n\tcolor:\tred;\n}\n'
				const root = parse(source)

				const rule = root.first_child!
				expect(rule.type).toBe(STYLE_RULE)
			})

			test('no whitespace', () => {
				const source = 'body{color:red;margin:0}'
				const root = parse(source)

				const rule = root.first_child! as Rule
				const block = rule.block!
				const [decl1, decl2] = block.children as Declaration[]
				expect(decl1.property).toBe('color')
				expect(decl2.property).toBe('margin')
			})
		})

		describe('Complex real-world scenarios', () => {
			test('complex nested structure', () => {
				const source = `
					.card {
						display: flex;
						padding: 1rem;

						.header {
							font-size: 2rem;
							font-weight: bold;

							&:hover {
								color: blue;
							}
						}

						@media (min-width: 768px) {
							padding: 2rem;

							.header {
								font-size: 3rem;
							}
						}

						.footer {
							margin-top: auto;
						}
					}
				`
				const root = parse(source)

				const card = root.first_child!
				expect(card.type).toBe(STYLE_RULE)
				expect((card as Rule).block).not.toBeNull()
			})

			test('multiple at-rules with nesting', () => {
				const source = `
					@layer base {
						body { margin: 0; }
					}

					@layer components {
						.btn {
							padding: 0.5rem;

							@media (hover: hover) {
								&:hover { opacity: 0.8; }
							}
						}
					}
				`
				const root = parse(source)

				const [layer1, layer2] = root.children
				expect(layer1.type).toBe(AT_RULE)
				expect(layer2.type).toBe(AT_RULE)
			})

			test('vendor prefixed properties', () => {
				const source =
					'.box { -webkit-transform: scale(1); -moz-transform: scale(1); transform: scale(1); }'
				const root = parse(source)

				const rule = root.first_child! as Rule
				const block = rule.block!
				const [decl1, decl2, decl3] = block.children as Declaration[]
				expect(decl1.property).toBe('-webkit-transform')
				expect(decl2.property).toBe('-moz-transform')
				expect(decl3.property).toBe('transform')
			})

			test('complex selector list', () => {
				const source =
					'h1, h2, h3, h4, h5, h6, .heading, [role="heading"] { font-family: sans-serif; }'
				const root = parse(source)

				const rule = root.first_child!
				const selector = rule.first_child!
				expect(selector.text).toContain('h1')
				expect(selector.text).toContain('[role="heading"]')
			})

			test('deeply nested at-rules', () => {
				const source = `
					@supports (display: grid) {
						@media (min-width: 768px) {
							@layer utilities {
								.grid { display: grid; }
							}
						}
					}
				`
				const root = parse(source, { parse_atrule_preludes: false })

				const supports = root.first_child! as Atrule
				const supports_block = supports.block!
				const media = supports_block.first_child! as Atrule
				const media_block = media.block!
				const layer = media_block.first_child! as Atrule
				expect(supports.name).toBe('supports')
				expect(media.name).toBe('media')
				expect(layer.name).toBe('layer')
			})

			test('CSS with calc() and other functions', () => {
				const source =
					'.box { width: calc(100% - 2rem); background: linear-gradient(to right, red, blue); }'
				const root = parse(source)

				const rule = root.first_child! as Rule
				const block = rule.block!
				const [width_decl, bg_decl] = block.children as Declaration[]
				expect(width_decl.property).toBe('width')
				expect(bg_decl.property).toBe('background')
			})

			test('custom properties', () => {
				const source =
					':root { --primary-color: #007bff; --spacing: 1rem; } body { color: var(--primary-color); }'
				const root = parse(source)

				expect(root.children.length).toBeGreaterThan(0)
				const first_rule = root.first_child!
				expect(first_rule.type).toBe(STYLE_RULE)
			})

			test('attribute selectors with operators', () => {
				const source = '[href^="https"][href$=".pdf"][class*="doc"] { color: red; }'
				const root = parse(source)

				const rule = root.first_child!
				const selector = rule.first_child!
				expect(selector.text).toContain('^=')
				expect(selector.text).toContain('$=')
				expect(selector.text).toContain('*=')
			})

			test('pseudo-elements', () => {
				const source = '.text::before { content: "→"; } .text::after { content: "←"; }'
				const root = parse(source)

				const [rule1, rule2] = root.children
				expect(rule1.type).toBe(STYLE_RULE)
				expect(rule2.type).toBe(STYLE_RULE)
			})

			test('multiple !important declarations', () => {
				const source = '.override { color: red !important; margin: 0 !important; padding: 0 !ie; }'
				const root = parse(source)

				const rule = root.first_child! as Rule
				const block = rule.block!
				expect(block.children.length).toBeGreaterThan(1)
				const declarations = (block.children as Declaration[]).filter((c) => c.type === DECLARATION)
				expect(declarations.length).toBeGreaterThan(0)
				expect(declarations[0].is_important).toBe(true)
			})
		})

		describe('Deeply nested modern CSS', () => {
			test('@container should parse nested style rules', () => {
				const css = `@container (width > 0) { div { color: red; } }`
				const ast = parse(css)

				const container = ast.first_child! as Atrule
				expect(container.type).toBe(AT_RULE)
				expect(container.name).toBe('container')

				const containerBlock = container.block!
				const rule = containerBlock.first_child!
				expect(rule.type).toBe(STYLE_RULE)
			})

			test('@container should parse rules with :has() selector', () => {
				const css = `@container (width > 0) { ul:has(li) { color: red; } }`
				const ast = parse(css)

				const container = ast.first_child! as Atrule
				const containerBlock = container.block!
				const rule = containerBlock.first_child!
				expect(rule.type).toBe(STYLE_RULE)
			})

			test('modern CSS example by Vadim Makeev', () => {
				const css = `
					@layer what {
						@container (width > 0) {
							ul:has(:nth-child(1 of li)) {
								@media (height > 0) {
									&:hover {
										--is: this;
									}
								}
							}
						}
					}`
				const ast = parse(css)

				expect(ast.type).toBe(STYLESHEET)
				expect(ast.has_children).toBe(true)

				const layer = ast.first_child! as Atrule
				expect(layer.type).toBe(AT_RULE)
				expect(layer.name).toBe('layer')
				expect(layer.prelude?.text).toBe('what')
				expect(layer.has_block).toBe(true)

				const container = layer.block!.first_child! as Atrule
				expect(container.type).toBe(AT_RULE)
				expect(container.name).toBe('container')
				expect(container.prelude?.text).toBe('(width > 0)')
				expect(container.has_block).toBe(true)

				const ulRule = container.block!.first_child! as Rule
				expect(ulRule.type).toBe(STYLE_RULE)
				expect(ulRule.has_block).toBe(true)

				const selectorList = ulRule.first_child! as SelectorList
				expect(selectorList.type).toBe(SELECTOR_LIST)
				const selector = selectorList.first_child! as Selector
				expect(selector.type).toBe(SELECTOR)
				const selectorParts = selector.children
				expect(selectorParts.length).toBeGreaterThan(0)
				expect(selectorParts[0].type).toBe(TYPE_SELECTOR)
				expect(selectorParts[0].text).toBe('ul')

				const media = ulRule.block!.first_child! as Atrule
				expect(media.type).toBe(AT_RULE)
				expect(media.name).toBe('media')
				expect(media.prelude?.text).toBe('(height > 0)')
				expect(media.has_block).toBe(true)

				const nestingRule = media.block!.first_child! as Rule
				expect(nestingRule.type).toBe(STYLE_RULE)
				expect(nestingRule.has_block).toBe(true)

				const nestingSelectorList = nestingRule.first_child! as SelectorList
				expect(nestingSelectorList.type).toBe(SELECTOR_LIST)
				const nestingSelector = nestingSelectorList.first_child! as Selector
				expect(nestingSelector.type).toBe(SELECTOR)
				const nestingParts = nestingSelector.children
				expect(nestingParts.length).toBeGreaterThan(0)
				expect(nestingParts[0].type).toBe(NESTING_SELECTOR)
				expect(nestingParts[0].text).toBe('&')

				const declaration = nestingRule.block!.first_child! as Declaration
				expect(declaration.type).toBe(DECLARATION)
				expect(declaration.property).toBe('--is')
				expect(declaration.first_child!.text).toBe('this')
			})
		})
	})

	describe('Regression tests', () => {
		test('issue #170: pseudo-class selector at start of rule inside at-rule should not be parsed as TypeSelector', () => {
			const source = `@media all {\n\t:focus-visible {}\n}`
			const ast = parse(source)

			const mediaRule = ast.first_child! as Atrule
			expect(mediaRule.type).toBe(AT_RULE)

			const block = mediaRule.block!
			const styleRule = block.first_child!
			expect(styleRule.type).toBe(STYLE_RULE)

			const selectorList = styleRule.first_child!
			expect(selectorList.type).toBe(SELECTOR_LIST)

			const selector = selectorList.first_child!
			expect(selector.type).toBe(SELECTOR)

			const pseudoClass = selector.first_child! as PseudoClassSelector
			expect(pseudoClass.type).toBe(PSEUDO_CLASS_SELECTOR)
			expect(pseudoClass.name).toBe('focus-visible')
		})
	})

	describe('Rules without a selector', () => {
		test.each([
			['{}', 0, 2],
			['{ color: red }', 0, 14],
			['/* c */ {}', 8, 10],
		])('%s has no prelude', (css, start, end) => {
			const rule = parse(css).first_child as Rule

			expect(rule.type).toBe(STYLE_RULE)
			expect(rule.prelude).toBeNull()
			expect(rule.has_prelude).toBe(false)
			expect(rule.has_block).toBe(true)
			expect([rule.start, rule.end]).toEqual([start, end])
			// The block is the only child
			expect(rule.first_child!.next_sibling).toBeNull()
			expect(rule.first_child!.type).toBe(BLOCK)
			expect([rule.block!.start, rule.block!.end]).toEqual([
				rule.first_child!.start,
				rule.first_child!.end,
			])
		})

		test('should keep the block contents', () => {
			const css = '{ color: red }'
			const rule = parse(css).first_child as Rule
			const block = rule.block!

			expect(block.text).toBe(' color: red ')
			expect([block.start, block.end]).toEqual([1, 13])
			expect(block.first_child!.text).toBe('color: red')
			expect(rule.has_declarations).toBe(true)
		})

		test('should have no prelude when selector parsing is disabled', () => {
			const rule = parse('{}', { parse_selectors: false }).first_child as Rule

			expect(rule.prelude).toBeNull()
			expect(rule.has_prelude).toBe(false)
			expect(rule.block!.type).toBe(BLOCK)
		})

		test('should have no prelude for a nested rule', () => {
			const outer = parse('a { { color: red } }').first_child as Rule
			const inner = outer.block!.first_child as Rule

			expect(outer.prelude!.type).toBe(SELECTOR_LIST)
			expect(inner.type).toBe(STYLE_RULE)
			expect(inner.prelude).toBeNull()
			expect(inner.has_prelude).toBe(false)
			expect(inner.text).toBe('{ color: red }')
			expect(inner.block!.text).toBe(' color: red ')
		})

		test('should have no prelude for a nested rule inside an at-rule', () => {
			const media = parse('@media all { {} }').first_child as Atrule
			const rule = media.block!.first_child as Rule

			expect(rule.type).toBe(STYLE_RULE)
			expect(rule.prelude).toBeNull()
			expect(rule.text).toBe('{}')
		})

		test('should still parse the rules around it', () => {
			const root = parse('a {} {} b {}')

			expect(root.children.map((c) => c.text)).toEqual(['a {}', '{}', 'b {}'])
			expect((root.children[0] as Rule).prelude!.text).toBe('a')
			expect((root.children[1] as Rule).prelude).toBeNull()
			expect((root.children[2] as Rule).prelude!.text).toBe('b')
		})

		test('should walk and clone a rule without a prelude', () => {
			const rule = parse('{ color: red }').first_child as Rule
			const types: string[] = []
			walk(rule, (node) => {
				types.push(node.type_name)
			})

			expect(types).toEqual(['Rule', 'Block', 'Declaration', 'Value', 'Identifier'])
			expect(rule.clone().children?.map((c) => c.type_name)).toEqual(['Block'])
		})

		test('should keep a prelude for selectors that are only invalid', () => {
			for (const [css, selector] of [
				[', {}', ','],
				[') {}', ')'],
			]) {
				const rule = parse(css).first_child as Rule

				expect(rule.prelude!.type).toBe(RAW)
				expect(rule.prelude!.text).toBe(selector)
				expect(rule.has_prelude).toBe(true)
			}
		})
	})

	describe('Raw fallback for selectors', () => {
		test.each([
			['a:1 {}', 'a:1'],
			['a:: {}', 'a::'],
			['a:b:1:c {}', 'a:b:1:c'],
			['a, {}', 'a,'],
			['a b: {}', 'a b:'],
			// Nothing parses at all
			['!x {}', '!x'],
			[')a {}', ')a'],
			// Text lost inside a pseudo-class argument
			['a:is(b:1) {}', 'a:is(b:1)'],
			['a:not(b:1) {}', 'a:not(b:1)'],
			[':where(a:1, b) {}', ':where(a:1, b)'],
			['a:has(> b:1) {}', 'a:has(> b:1)'],
			['a:nth-child(2n of b:1) {}', 'a:nth-child(2n of b:1)'],
			['a:is(:) {}', 'a:is(:)'],
			['a:is(b:not(c:1)) {}', 'a:is(b:not(c:1))'],
		])('%s keeps the whole selector as Raw', (css, selector) => {
			const rule = parse(css).first_child as Rule

			expect(rule.type).toBe(STYLE_RULE)
			expect(rule.prelude!.type).toBe(RAW)
			expect(rule.prelude!.text).toBe(selector)
			expect(rule.prelude!.start).toBe(0)
			expect(rule.prelude!.end).toBe(selector.length)
			// The block is still there and still the next sibling
			expect(rule.prelude!.next_sibling?.type).toBe(BLOCK)
			expect(rule.has_block).toBe(true)
		})

		test('Raw covers the selector up to a trailing comment', () => {
			const rule = parse('a:1 /* c */ {}').first_child as Rule

			expect(rule.prelude!.type).toBe(RAW)
			expect(rule.prelude!.text).toBe('a:1')
		})

		test('applies to rules nested in at-rules and rules', () => {
			const media = parse('@media all { a:1 {} }').first_child as Atrule
			expect(media.block!.first_child!.first_child!.type).toBe(RAW)

			const parent = parse('a { b:1 {} }').first_child as Rule
			const nested = parent.block!.first_child as Rule
			expect(nested.type).toBe(STYLE_RULE)
			expect(nested.prelude!.type).toBe(RAW)
			expect(nested.prelude!.text).toBe('b:1')
		})

		test.each([
			'a {}',
			'a:hover, b::before {}',
			'a:not(.b) {}',
			':is(a, b) c {}',
			'a[href] {}',
			'a /* c */ {}',
			'.a.b#c {}',
			'a:nth-child(2n+1 of .b) {}',
			'a > b + c ~ d {}',
			// Valid nested selector lists, including forgiving ones
			'a:is(b:not(c)) {}',
			'a:has(> b) {}',
			'a:nth-child(2n of .b, .c) {}',
			'a:is(b,) {}',
			'a:is(,b) {}',
			'a:is(b, , c) {}',
			':is() {}',
		])('%s stays a SelectorList', (css) => {
			const rule = parse(css).first_child as Rule

			expect(rule.prelude!.type).toBe(SELECTOR_LIST)
		})

		test('keyframe selectors stay a SelectorList', () => {
			const keyframes = parse('@keyframes x { from, to {} 50% {} 0.5% {} }').first_child as Atrule

			for (const rule of keyframes.block!.children) {
				expect((rule as Rule).prelude!.type).toBe(SELECTOR_LIST)
			}
		})

		test('relaxed nesting selectors stay a SelectorList', () => {
			const parent = parse('a { & b {} > c {} &:hover {} }').first_child as Rule

			for (const rule of parent.block!.children) {
				expect((rule as Rule).prelude!.type).toBe(SELECTOR_LIST)
			}
		})
	})

	describe('Large inline SVG', () => {
		test('should correctly parse declaration with huge inline SVG background-image', () => {
			// Generate a very long SVG string (> 65535 chars)
			const svgPart =
				'<svg xmlns="http://www.w3.org/2000/svg"><rect width="100" height="100" fill="red"/></svg>'
			const longSvg = svgPart.repeat(1000) // 89,000 chars
			// Add a second declaration after the huge SVG to test startColumn overflow
			const css = `.test { background-image: url("data:image/svg+xml,${longSvg}"); color: red; }`

			expect(longSvg.length).toBeGreaterThan(65535) // Verify SVG is long enough

			const ast = parse(css)
			const rule = ast.first_child! as Rule
			const block = rule.block!
			const declaration = block.first_child! as Declaration

			// Verify declaration is parsed correctly
			expect(declaration.type).toBe(DECLARATION)
			expect(declaration.property).toBe('background-image')

			// Verify the full length is accessible (not truncated)
			const declText = `background-image: url("data:image/svg+xml,${longSvg}");`
			expect(declaration.length).toBe(declText.length)
			expect(declaration.length).toBeGreaterThan(65535)

			// Verify we can access the full declaration text
			expect(declaration.text).toBe(declText)
			expect(declaration.text).toContain('background-image:')
			expect(declaration.text).toContain(longSvg.substring(0, 100))
			expect(declaration.text).toContain(longSvg.substring(longSvg.length - 100))

			// Verify the value is parsed into nodes
			const urlNode = declaration.first_child!.first_child! as Url
			expect(urlNode.type).toBe(URL)

			// Verify the URL node text (full url(...) including function name and parens)
			const expectedUrlText = `url("data:image/svg+xml,${longSvg}")`
			expect(urlNode.text).toBe(expectedUrlText)
			expect(urlNode.text.length).toBe(expectedUrlText.length)

			// Verify the URL node length matches its text length
			expect(urlNode.length).toBe(urlNode.text.length)
			expect(urlNode.length).toBe(expectedUrlText.length)
			expect(urlNode.length).toBeGreaterThan(65535)

			// Test startColumn overflow: second declaration starts at column > 65535
			const secondDecl = declaration.next_sibling!
			expect(secondDecl).toBeTruthy()
			expect(secondDecl.type).toBe(DECLARATION)
			expect((secondDecl as Declaration).property).toBe('color')
			expect(secondDecl.first_child!.text).toBe('red')

			// Calculate expected column: '.test { ' + declaration.text + ' ' + 1 (columns are 1-indexed)
			const expectedColumn = '.test { '.length + declText.length + ' '.length + 1
			expect(expectedColumn).toBeGreaterThan(65535)

			// Verify column is correctly stored (Uint32, no overflow needed)
			expect(secondDecl.column).toBe(expectedColumn)
		})
	})
})

describe('unquoted url() tokens', () => {
	function url_nodes(css: string) {
		const found: { text: string; value: unknown; start: number; end: number; line: number }[] = []
		walk(parse(css), (node) => {
			if (node.type_name === 'Url') {
				found.push({
					text: node.text,
					value: node.value,
					start: node.start,
					end: node.end,
					line: node.line,
				})
			}
		})
		return found
	}

	test('keeps semicolons and commas inside an unquoted url() in one declaration', () => {
		const root = parse('a { b: url(data:image/png;base64,AAA=); c: red }')
		const block = (root.first_child as Rule).block!
		expect(block.children.map((d) => (d as Declaration).property)).toEqual(['b', 'c'])
		expect(url_nodes('a { b: url(data:image/png;base64,AAA=) }')).toEqual([
			{
				text: 'url(data:image/png;base64,AAA=)',
				value: 'data:image/png;base64,AAA=',
				start: 7,
				end: 38,
				line: 1,
			},
		])
	})

	test('uses the content of an unquoted url() as value', () => {
		expect(url_nodes('a { b: url(  x.png  ) }')[0].value).toBe('x.png')
		expect(url_nodes('a { b: URL(x.png) }')[0].value).toBe('x.png')
		expect(url_nodes('a { b: url() }')[0].value).toBe('')
	})

	test('quoted url() keeps a string child', () => {
		const [url] = url_nodes('a { b: url("x.png") }')
		expect(url.text).toBe('url("x.png")')
		expect(url.value).toBe('"x.png"')
	})

	test('parses @import and @font-face src with unquoted urls', () => {
		const css =
			'@import url(a.css) layer(x);\n@font-face { src: url(a.woff2) format("woff2"), url(b.woff) }'
		expect(url_nodes(css).map((u) => [u.text, u.line])).toEqual([
			['url(a.css)', 1],
			['url(a.woff2)', 2],
			['url(b.woff)', 2],
		])
	})

	test('keeps line numbers of nodes after an unquoted url()', () => {
		const root = parse('a {\n  b: url(x.png);\n  c: red\n}')
		const decls = (root.first_child as Rule).block!.children as Declaration[]
		expect(decls.map((d) => d.line)).toEqual([2, 3])
	})
})
