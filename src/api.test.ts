import { describe, test, expect } from 'vitest'
import { parse } from './parse.ts'
import { parse_selector } from './parse-selector.ts'
import { walk } from './walk.ts'
import { parse_declaration } from './parse-declaration.ts'
import {
	DECLARATION,
	STYLE_RULE,
	AT_RULE,
	COMMENT,
	RAW,
	NTH_SELECTOR,
	SELECTOR_LIST,
	PSEUDO_CLASS_SELECTOR,
	DIMENSION,
	NUMBER,
	FUNCTION,
	ATTRIBUTE_SELECTOR,
	NTH_OF_SELECTOR,
} from './arena.ts'
import { CSSNode, PlainCSSNode } from './css-node.ts'
import { is_atrule, is_string, type AnyNode, type String } from './node-types.ts'
import {
	Rule,
	Atrule,
	AtrulePrelude,
	Declaration,
	Block,
	NthOfSelector,
	PseudoClassSelector,
	SelectorList,
} from './node-types.ts'

describe('CSSNode', () => {
	describe('String value', () => {
		function first_string(css: string) {
			let found: String | undefined
			walk(parse(css), (node) => {
				if (!found && is_string(node)) {
					found = node
				}
			})
			return found as String
		}

		test.each([
			['a { content: "abc" }', '"abc"', 'abc'],
			["a { content: 'abc' }", "'abc'", 'abc'],
			['a { content: "" }', '""', ''],
			['@charset "utf-8";', '"utf-8"', 'utf-8'],
			['@import "a.css";', '"a.css"', 'a.css'],
			['a { content: "a\\"b" }', '"a\\"b"', 'a\\"b'],
		])('%s', (css, text, value) => {
			const node = first_string(css)
			expect(node.text).toBe(text)
			expect(node.value).toBe(value)
		})
	})

	describe('iteration', () => {
		test('for_each visits children in order', () => {
			const root = parse('a {} b {} c {}')
			const from_for_each: string[] = []
			root.for_each((child) => {
				from_for_each.push(child.text)
			})
			expect(from_for_each).toEqual([...root].map((child) => child.text))
			expect(from_for_each).toHaveLength(3)
		})

		test('for_each stops when callback returns false', () => {
			const root = parse('a {} b {} c {}')
			const seen: string[] = []
			root.for_each((child) => {
				seen.push(child.text)
				return seen.length < 2
			})
			expect(seen).toHaveLength(2)
		})

		test('map, filter, reduce, some, every iterate children', () => {
			const root = parse('a {} b {} c {}')
			expect(root.map((c, i) => `${i}:${c.text}`)).toEqual(['0:a {}', '1:b {}', '2:c {}'])
			expect(root.filter((c, i) => i !== 1).map((c) => c.text)).toEqual(['a {}', 'c {}'])
			expect(root.reduce((n) => n + 1, 0)).toBe(3)
			expect(root.reduce((acc, c) => (c.text > acc.text ? c : acc)).text).toBe('c {}')
			expect(root.some((c) => c.text === 'b {}')).toBe(true)
			expect(root.some((c) => c.text === 'x')).toBe(false)
			expect(root.every((c) => c.text.endsWith('{}'))).toBe(true)
			expect(root.every((c, i) => i < 2)).toBe(false)
		})

		test('reduce without initial value throws on empty node, other methods handle it', () => {
			const empty = parse('')
			expect(() => empty.reduce((a) => a)).toThrow(TypeError)
			expect(empty.reduce((n) => n + 1, 0)).toBe(0)
			expect(empty.map((c) => c)).toEqual([])
			expect(empty.filter(() => true)).toEqual([])
			expect(empty.some(() => true)).toBe(false)
			expect(empty.every(() => false)).toBe(true)
		})

		test('should be iterable with for-of', () => {
			const source = 'body { color: red; margin: 0; padding: 10px; }'
			const root = parse(source, { parse_selectors: false, parse_values: false })

			const rule = root.first_child! as Rule
			const block = rule.block!
			const types: number[] = []

			for (const child of block) {
				types.push(child.type)
			}

			expect(types).toEqual([DECLARATION, DECLARATION, DECLARATION])
		})

		test('should work with spread operator', () => {
			const source = 'body { color: red; } div { margin: 0; }'
			const root = parse(source, { parse_selectors: false, parse_values: false })

			const rules = [...root]
			expect(rules).toHaveLength(2)
			expect(rules[0].type).toBe(STYLE_RULE)
			expect(rules[1].type).toBe(STYLE_RULE)
		})

		test('should work with Array.from', () => {
			const source = '@media print { body { color: black; } }'
			const root = parse(source, {
				parse_selectors: false,
				parse_values: false,
				parse_atrule_preludes: false,
			})

			const media = root.first_child! as Atrule
			const block = media.block!
			const children = Array.from(block)

			expect(children).toHaveLength(1)
			expect(children[0].type).toBe(STYLE_RULE)
		})

		test('should iterate over empty children', () => {
			const source = '@import url("style.css");'
			const root = parse(source, {
				parse_selectors: false,
				parse_values: false,
				parse_atrule_preludes: false,
			})

			const importRule = root.first_child! as Atrule

			// RAW prelude node is created when parse_atrule_preludes is false
			expect(importRule.prelude?.type).toBe(RAW)
		})
	})

	describe('child_count', () => {
		test('should return the number of children', () => {
			const source = 'body { color: red; margin: 0; padding: 10px; }'
			const root = parse(source, { parse_selectors: false, parse_values: false })
			const block = (root.first_child! as Rule).block!
			expect(block.child_count).toBe(3)
		})

		test('should return 0 for a node with no children', () => {
			const root = parse('', { parse_selectors: false, parse_values: false })
			expect(root.child_count).toBe(0)
		})

		test('should match children.length', () => {
			const source = 'body { color: red; } div { margin: 0; }'
			const root = parse(source, { parse_selectors: false, parse_values: false })
			expect(root.child_count).toBe(root.children.length)
		})
	})

	describe('has_prelude', () => {
		test('should return true for @media with prelude', () => {
			const source = '@media (min-width: 768px) { body { color: red; } }'
			const root = parse(source)
			const media = root.first_child! as Atrule

			expect(media.type).toBe(AT_RULE)
			expect(media.has_prelude).toBe(true)
			expect(media.prelude).not.toBeUndefined()
			expect(media.prelude?.text).toBe('(min-width: 768px)')
		})

		test('prelude node can be walked to access structured children', () => {
			const source = '@media screen and (min-width: 768px) { }'
			const root = parse(source)
			const media = root.first_child! as Atrule
			const prelude = media.prelude! as AtrulePrelude

			// Prelude is a wrapper node containing the structured children
			expect(prelude).not.toBeUndefined()
			expect(prelude.has_children).toBe(true)

			// Can iterate over prelude children (media queries)
			const children = [...prelude]
			expect(children.length).toBeGreaterThan(0)

			// Can access structured nodes within prelude
			const mediaQuery = prelude.first_child!
			expect(mediaQuery.type_name).toBe('MediaQuery')
			expect(mediaQuery.text).toBe('screen and (min-width: 768px)')
		})

		test('should return true for @supports with prelude', () => {
			const source = '@supports (display: grid) { .grid { display: grid; } }'
			const root = parse(source)
			const supports = root.first_child! as Atrule

			expect(supports.type).toBe(AT_RULE)
			expect(supports.has_prelude).toBe(true)
			expect(supports.prelude).not.toBeUndefined()
			expect(supports.prelude?.text).toBe('(display: grid)')
		})

		test('should return true for @layer with name', () => {
			const source = '@layer utilities { .btn { padding: 1rem; } }'
			const root = parse(source)
			const layer = root.first_child! as Atrule

			expect(layer.type).toBe(AT_RULE)
			expect(layer.has_prelude).toBe(true)
			expect(layer.prelude).not.toBeUndefined()
			expect(layer.prelude?.text).toBe('utilities')
		})

		test('should return false for @layer without name', () => {
			const source = '@layer { .btn { padding: 1rem; } }'
			const root = parse(source)
			const layer = root.first_child! as Atrule

			expect(layer.type).toBe(AT_RULE)
			expect(layer.has_prelude).toBe(false)
			expect(layer.prelude).toBe(null)
		})

		test('should return true for @keyframes with name', () => {
			const source = '@keyframes fadeIn { from { opacity: 0; } to { opacity: 1; } }'
			const root = parse(source)
			const keyframes = root.first_child! as Atrule

			expect(keyframes.type).toBe(AT_RULE)
			expect(keyframes.has_prelude).toBe(true)
			expect(keyframes.prelude).not.toBeUndefined()
			expect(keyframes.prelude?.text).toBe('fadeIn')
		})

		test('should return false for @font-face without prelude', () => {
			const source = '@font-face { font-family: "Custom"; src: url("font.woff2"); }'
			const root = parse(source)
			const fontFace = root.first_child! as Atrule

			expect(fontFace.type).toBe(AT_RULE)
			expect(fontFace.has_prelude).toBe(false)
			expect(fontFace.prelude).toBe(null)
		})

		test('should return false for @page without prelude', () => {
			const source = '@page { margin: 1in; }'
			const root = parse(source)
			const page = root.first_child! as Atrule

			expect(page.type).toBe(AT_RULE)
			expect(page.has_prelude).toBe(false)
			expect(page.prelude).toBe(null)
		})

		test('should return true for @import with options', () => {
			const source = '@import url("styles.css") layer(base) supports(display: flex);'
			const root = parse(source)
			const importRule = root.first_child! as Atrule

			expect(importRule.type).toBe(AT_RULE)
			expect(importRule.has_prelude).toBe(true)
			expect(importRule.prelude).not.toBeUndefined()
		})

		test('should work efficiently without creating strings', () => {
			const source = '@media (min-width: 768px) { body { color: red; } }'
			const root = parse(source)
			const media = root.first_child! as Atrule

			// has_prelude should be faster than prelude !== null
			// because it doesn't allocate a string
			const hasPrelude = media.has_prelude
			expect(hasPrelude).toBe(true)
		})

		test('should return true for style rules with selectors', () => {
			const source = 'body { color: red; }'
			const root = parse(source)
			const rule = root.first_child! as Rule

			expect(rule.type).toBe(STYLE_RULE)
			expect(rule.has_prelude).toBe(true)
			expect(rule.prelude).not.toBeUndefined()
			expect(rule.prelude?.type_name).toBe('SelectorList')
		})

		test('should return false for style rules without a selector', () => {
			const rule = parse('{ color: red; }').first_child! as Rule

			expect(rule.type).toBe(STYLE_RULE)
			expect(rule.has_prelude).toBe(false)
			expect(rule.prelude).toBe(null)
			expect(rule.has_block).toBe(true)
			expect(rule.block?.text).toBe(' color: red; ')
		})

		test('should work for other node types that use value field', () => {
			const source = 'body { color: red; }'
			const root = parse(source, { parse_values: false })
			const rule = root.first_child! as Rule
			const selector = rule.first_child!
			const block = selector.next_sibling! as Block
			const declaration = block.first_child! as Declaration

			// Rules and selectors don't use value field
			expect(rule.has_prelude).toBe(true) // has selector

			expect((declaration.value as PlainCSSNode).text).toBe('red')
		})
	})

	describe('has_block', () => {
		test('should return true for style rules with blocks', () => {
			const source = 'body { color: red; }'
			const root = parse(source)
			const rule = root.first_child! as Rule

			expect(rule.type).toBe(STYLE_RULE)
			expect(rule.has_block).toBe(true)
		})

		test('should return true for empty style rule blocks', () => {
			const source = 'body { }'
			const root = parse(source)
			const rule = root.first_child! as Rule

			expect(rule.type).toBe(STYLE_RULE)
			expect(rule.has_block).toBe(true)
		})

		test('should return true for @media with block', () => {
			const source = '@media (min-width: 768px) { body { color: red; } }'
			const root = parse(source)
			const media = root.first_child! as Atrule

			expect(media.type).toBe(AT_RULE)
			expect(media.has_block).toBe(true)
		})

		test('should return true for @supports with block', () => {
			const source = '@supports (display: grid) { .grid { display: grid; } }'
			const root = parse(source)
			const supports = root.first_child! as Atrule

			expect(supports.type).toBe(AT_RULE)
			expect(supports.has_block).toBe(true)
		})

		test('should return true for @layer with block', () => {
			const source = '@layer utilities { .btn { padding: 1rem; } }'
			const root = parse(source)
			const layer = root.first_child! as Atrule

			expect(layer.type).toBe(AT_RULE)
			expect(layer.has_block).toBe(true)
		})

		test('should return true for anonymous @layer with block', () => {
			const source = '@layer { .btn { padding: 1rem; } }'
			const root = parse(source)
			const layer = root.first_child! as Atrule

			expect(layer.type).toBe(AT_RULE)
			expect(layer.has_block).toBe(true)
		})

		test('should return true for @font-face with block', () => {
			const source = '@font-face { font-family: "Custom"; src: url("font.woff2"); }'
			const root = parse(source)
			const fontFace = root.first_child! as Atrule

			expect(fontFace.type).toBe(AT_RULE)
			expect(fontFace.has_block).toBe(true)
		})

		test('should return true for @keyframes with block', () => {
			const source = '@keyframes fadeIn { from { opacity: 0; } to { opacity: 1; } }'
			const root = parse(source)
			const keyframes = root.first_child! as Atrule

			expect(keyframes.type).toBe(AT_RULE)
			expect(keyframes.has_block).toBe(true)
		})

		test('should return false for @import without block', () => {
			const source = '@import url("styles.css");'
			const root = parse(source)
			const importRule = root.first_child! as Atrule

			expect(importRule.type).toBe(AT_RULE)
			expect(importRule.has_block).toBe(false)
		})

		test('should return false for @import with preludes but no block', () => {
			const source = '@import url("styles.css") layer(base) supports(display: flex);'
			const root = parse(source)
			const importRule = root.first_child! as Atrule

			expect(importRule.type).toBe(AT_RULE)
			expect(importRule.has_block).toBe(false)
			expect(importRule.has_prelude).toBe(true) // Has prelude
			expect(importRule.has_prelude).toBe(true)
		})

		test('should correctly distinguish @import with preludes from rules with blocks', () => {
			const source = `
				@import url("file.css") layer(base);
				@layer utilities { .btn { padding: 1rem; } }
			`
			const root = parse(source)
			const importRule = root.first_child! as Atrule
			const layerRule = importRule.next_sibling! as Atrule

			// @import has prelude but no block
			expect(importRule.has_block).toBe(false)
			expect(importRule.has_prelude).toBe(true)

			// @layer has both prelude and a block
			expect(layerRule.has_block).toBe(true)
			expect(layerRule.has_prelude).toBe(true)
		})

		test('should return false for non-rule nodes', () => {
			const source = 'body { color: red; }'
			const root = parse(source)
			const rule = root.first_child! as Rule
			const selector = rule.first_child! as SelectorList

			expect((selector as CSSNode).has_prelude).toBe(false)
		})

		test('should be accurate for all at-rule types', () => {
			const css = `
				@media screen { body { color: red; } }
				@import url("file.css");
				@supports (display: grid) { .grid { } }
				@layer { .btn { } }
				@font-face { font-family: "Custom"; }
				@keyframes fadeIn { from { opacity: 0; } }
			`
			const root = parse(css)

			const nodes = [...root]
			const [media, importRule, supports, layer, fontFace, keyframes] = nodes as Atrule[]

			expect(media.has_block).toBe(true)
			expect(importRule.has_block).toBe(false) // NO block, only statement
			expect(supports.has_block).toBe(true)
			expect(layer.has_block).toBe(true)
			expect(fontFace.has_block).toBe(true)
			expect(keyframes.has_block).toBe(true)
		})
	})

	describe('has_declarations', () => {
		test('should return true for style rules with declarations', () => {
			const source = 'body { color: red; margin: 0; }'
			const root = parse(source)
			const rule = root.first_child! as Rule

			expect(rule.type).toBe(STYLE_RULE)
			expect(rule.has_declarations).toBe(true)
		})

		test('should return false for empty style rules', () => {
			const source = 'body { }'
			const root = parse(source)
			const rule = root.first_child! as Rule

			expect(rule.type).toBe(STYLE_RULE)
			expect(rule.has_declarations).toBe(false)
		})

		test('should return false for style rules with only nested rules', () => {
			const source = 'body { .nested { color: red; } }'
			const root = parse(source)
			const rule = root.first_child! as Rule

			expect(rule.type).toBe(STYLE_RULE)
			expect(rule.has_declarations).toBe(false)
		})

		test('should return true for style rules with both declarations and nested rules', () => {
			const source = 'body { color: blue; .nested { margin: 0; } }'
			const root = parse(source)
			const rule = root.first_child! as Rule

			expect(rule.type).toBe(STYLE_RULE)
			expect(rule.has_declarations).toBe(true)
		})

		test('should return false for at-rules with only nested rules', () => {
			const source = '@media screen { body { color: red; } }'
			const root = parse(source)
			const media = root.first_child! as Atrule

			expect(media.type).toBe(AT_RULE)
			expect(media.has_declarations).toBe(false)
		})

		test('should return true for at-rules with direct declarations', () => {
			const source = '@font-face { font-family: "Arial"; src: url(a.woff); }'
			const root = parse(source)
			const fontFace = root.first_child! as Atrule

			expect(fontFace.type).toBe(AT_RULE)
			expect(fontFace.has_declarations).toBe(true)
		})

		test('should return true for nested conditional at-rules with a direct declaration (CSS Nesting)', () => {
			const source = '.foo { color: red; @media (min-width: 800px) { color: blue; } }'
			const root = parse(source)
			const rule = root.first_child! as Rule
			const media = (rule.block!.children.find((c) => c.type === AT_RULE) as Atrule) ?? null

			expect(media).not.toBeNull()
			expect(media!.has_declarations).toBe(true)
		})
	})

	describe('type_name property', () => {
		test('should return stylesheet for root node', () => {
			const source = 'body { color: red; }'
			const root = parse(source)

			expect(root.type_name).toBe('StyleSheet')
		})

		test('should return style_rule for style rules', () => {
			const source = 'body { color: red; }'
			const root = parse(source)
			const rule = root.first_child!

			expect(rule.type_name).toBe('Rule')
		})

		test('should return declaration for declarations', () => {
			const source = 'body { color: red; }'
			const root = parse(source)
			const rule = root.first_child! as Rule
			const block = rule.block!
			const decl = block.first_child!

			expect(decl.type_name).toBe('Declaration')
		})

		test('should return at_rule for at-rules', () => {
			const source = '@media screen { body { color: red; } }'
			const root = parse(source)
			const media = root.first_child!

			expect(media.type_name).toBe('Atrule')
		})

		test('should return selector_list for selector lists', () => {
			const source = 'body { color: red; }'
			const root = parse(source)
			const rule = root.first_child!
			const selectorList = rule.first_child!

			expect(selectorList.type_name).toBe('SelectorList')
		})

		test('should return selector_type for type selectors', () => {
			const source = 'div { color: red; }'
			const root = parse(source)
			const rule = root.first_child!
			const selectorList = rule.first_child!
			const selector = selectorList.first_child!
			const typeSelector = selector.first_child!

			expect(typeSelector.type_name).toBe('TypeSelector')
		})

		test('should return selector_class for class selectors', () => {
			const source = '.foo { color: red; }'
			const root = parse(source)
			const rule = root.first_child!
			const selectorList = rule.first_child!
			const selector = selectorList.first_child!
			const classSelector = selector.first_child!

			expect(classSelector.type_name).toBe('ClassSelector')
		})

		test('should return selector_id for ID selectors', () => {
			const source = '#bar { color: red; }'
			const root = parse(source)
			const rule = root.first_child!
			const selectorList = rule.first_child!
			const selector = selectorList.first_child!
			const idSelector = selector.first_child!

			expect(idSelector.type_name).toBe('IdSelector')
		})

		test('should return selector_universal for universal selectors', () => {
			const source = '* { color: red; }'
			const root = parse(source)
			const rule = root.first_child!
			const selectorList = rule.first_child!
			const selector = selectorList.first_child!
			const universalSelector = selector.first_child!

			expect(universalSelector.type_name).toBe('UniversalSelector')
		})

		test('should return selector_attribute for attribute selectors', () => {
			const source = '[href] { color: red; }'
			const root = parse(source)
			const rule = root.first_child!
			const selectorList = rule.first_child!
			const selector = selectorList.first_child!
			const attrSelector = selector.first_child!

			expect(attrSelector.type_name).toBe('AttributeSelector')
		})

		test('should return selector_pseudo_class for pseudo-class selectors', () => {
			const source = ':hover { color: red; }'
			const root = parse(source)
			const rule = root.first_child!
			const selectorList = rule.first_child!
			const selector = selectorList.first_child!
			const pseudoClass = selector.first_child!

			expect(pseudoClass.type_name).toBe('PseudoClassSelector')
		})

		test('should return selector_pseudo_element for pseudo-element selectors', () => {
			const source = '::before { color: red; }'
			const root = parse(source)
			const rule = root.first_child!
			const selectorList = rule.first_child!
			const selector = selectorList.first_child!
			const pseudoElement = selector.first_child!

			expect(pseudoElement.type_name).toBe('PseudoElementSelector')
		})

		test('should return selector_combinator for combinators', () => {
			const source = 'div > span { color: red; }'
			const root = parse(source)
			const rule = root.first_child!
			const selectorList = rule.first_child!
			const selector = selectorList.first_child!
			const combinator = selector.first_child!.next_sibling!

			expect(combinator.type_name).toBe('Combinator')
		})

		test('should return value_keyword for keyword values', () => {
			const source = 'body { color: red; }'
			const root = parse(source)
			const rule = root.first_child! as Rule
			const block = rule.block!
			const decl = block.first_child!
			const value = decl.first_child!.first_child!

			expect(value.type_name).toBe('Identifier')
		})

		test('should return value_number for numeric values', () => {
			const source = 'body { opacity: 0.5; }'
			const root = parse(source)
			const rule = root.first_child! as Rule
			const block = rule.block!
			const decl = block.first_child!
			const value = decl.first_child!.first_child!

			expect(value.type_name).toBe('Number')
		})

		test('should return value_dimension for dimension values', () => {
			const source = 'body { width: 100px; }'
			const root = parse(source)
			const rule = root.first_child! as Rule
			const block = rule.block!
			const decl = block.first_child!
			const value = decl.first_child!.first_child!

			expect(value.type_name).toBe('Dimension')
		})

		test('should return value_string for string values', () => {
			const source = 'body { content: "hello"; }'
			const root = parse(source)
			const rule = root.first_child! as Rule
			const block = rule.block!
			const decl = block.first_child!
			const value = decl.first_child!.first_child!

			expect(value.type_name).toBe('String')
		})

		test('should return value_color for color values', () => {
			const source = 'body { color: #ff0000; }'
			const root = parse(source)
			const rule = root.first_child! as Rule
			const block = rule.block!
			const decl = block.first_child!
			const value = decl.first_child!.first_child!

			expect(value.type_name).toBe('Hash')
		})

		test('should return value_function for function values', () => {
			const source = 'body { width: calc(100% - 20px); }'
			const root = parse(source)
			const rule = root.first_child! as Rule
			const block = rule.block!
			const decl = block.first_child!
			const value = decl.first_child!.first_child!

			expect(value.type_name).toBe('Function')
		})

		test('should return prelude_media_query for media query preludes', () => {
			const source = '@media screen and (min-width: 768px) { body { color: red; } }'
			const root = parse(source)
			const media = root.first_child! as Atrule
			const preludeWrapper = media.prelude!
			const mediaQuery = preludeWrapper.first_child!

			expect(mediaQuery.type_name).toBe('MediaQuery')
		})
	})

	describe('Pseudo-class convenience properties', () => {
		describe('nth_of helpers (NODE_SELECTOR_NTH_OF)', () => {
			test('nth property returns An+B formula node', () => {
				const selector = parse_selector(':nth-child(2n+1 of .foo)')
				const pseudo = selector.first_child as PseudoClassSelector | null
				const nthOf = pseudo?.first_child as unknown as NthOfSelector | null

				expect(nthOf?.nth).not.toBeUndefined()
				expect(nthOf?.nth?.type).toBe(NTH_SELECTOR)
				expect(nthOf?.nth?.nth_a).toBe('2n')
				expect(nthOf?.nth?.nth_b).toBe('+1')
			})

			test('selector property returns selector list', () => {
				const selector = parse_selector(':nth-child(2n of .foo, #bar)')
				const pseudo = selector.first_child as PseudoClassSelector | null
				const nthOf = pseudo?.first_child as unknown as NthOfSelector | null

				expect(nthOf?.selector).not.toBeUndefined()
				expect(nthOf?.selector?.type).toBe(SELECTOR_LIST)
				expect(nthOf?.selector?.text).toBe('.foo, #bar')
			})

			test('returns null for wrong node types', () => {
				const selector = parse_selector('.foo')
				const classNode = selector.first_child as NthOfSelector | null

				expect(classNode?.nth).toBeUndefined()
				expect(classNode?.selector).toBeUndefined()
			})

			test('works with :nth-last-child', () => {
				const selector = parse_selector(':nth-last-child(odd of .item)')
				const pseudo = selector.first_child as PseudoClassSelector | null
				const nthOf = pseudo?.first_child as unknown as NthOfSelector | null

				expect(nthOf?.nth).not.toBeUndefined()
				expect(nthOf?.nth?.nth_a).toBe('odd')
				expect(nthOf?.selector).not.toBeUndefined()
				expect(nthOf?.selector?.text).toBe('.item')
			})

			test('works with :nth-of-type', () => {
				const selector = parse_selector(':nth-of-type(3n of .special)')
				const pseudo = selector.first_child as PseudoClassSelector | null
				const nthOf = pseudo?.first_child as unknown as NthOfSelector | null

				expect(nthOf?.nth).not.toBeUndefined()
				expect(nthOf?.nth?.nth_a).toBe('3n')
				expect(nthOf?.selector?.text).toBe('.special')
			})

			test('works with :nth-last-of-type', () => {
				const selector = parse_selector(':nth-last-of-type(even of div)')
				const pseudo = selector.first_child as PseudoClassSelector | null
				const nthOf = pseudo?.first_child as unknown as NthOfSelector | null

				expect(nthOf?.nth?.nth_a).toBe('even')
				expect(nthOf?.selector?.text).toBe('div')
			})
		})

		describe('functional pseudo-class children', () => {
			test('first_child is selector list for :is()', () => {
				const selector = parse_selector(':is(.foo, #bar)')
				const pseudo = selector.first_child as PseudoClassSelector | null

				expect(pseudo?.type).toBe(PSEUDO_CLASS_SELECTOR)
				expect(pseudo?.first_child).not.toBeNull()
				expect(pseudo?.first_child?.type).toBe(SELECTOR_LIST)
				expect(pseudo?.first_child?.text).toBe('.foo, #bar')
			})

			test('first_child is NthOfSelector for :nth-child(of)', () => {
				const selector = parse_selector(':nth-child(2n of .foo)')
				const pseudo = selector.first_child as PseudoClassSelector | null
				const nthOf = pseudo?.first_child as unknown as NthOfSelector | null

				expect(nthOf?.selector).not.toBeNull()
				expect(nthOf?.selector?.text).toBe('.foo')
			})

			test('first_child is null for pseudo-classes without selectors', () => {
				const selector = parse_selector(':hover')
				const pseudo = selector.first_child as PseudoClassSelector | null

				expect(pseudo?.first_child).toBeNull()
			})

			test('first_child is NthSelector (no NthOfSelector) for :nth-child without "of"', () => {
				const selector = parse_selector(':nth-child(2n)')
				const pseudo = selector.first_child as PseudoClassSelector | null

				expect(pseudo?.first_child?.type).toBe(NTH_SELECTOR)
			})

			test('works with :not()', () => {
				const selector = parse_selector(':not(.excluded)')
				const pseudo = selector.first_child as PseudoClassSelector | null

				expect(pseudo?.first_child).not.toBeNull()
				expect(pseudo?.first_child?.text).toBe('.excluded')
			})

			test('works with :has()', () => {
				const selector = parse_selector(':has(> .child)')
				const pseudo = selector.first_child as PseudoClassSelector | null

				expect(pseudo?.first_child).not.toBeNull()
				expect(pseudo?.first_child?.text).toBe('> .child')
			})

			test('works with :where()', () => {
				const selector = parse_selector(':where(article, section)')
				const pseudo = selector.first_child as PseudoClassSelector | null

				expect(pseudo?.first_child).not.toBeNull()
				expect(pseudo?.first_child?.text).toBe('article, section')
			})

			test('complex :nth-child with multiple selectors', () => {
				const selector = parse_selector(':nth-child(3n+2 of .item, .element, #special)')
				const pseudo = selector.first_child as PseudoClassSelector
				const nthOf = pseudo?.first_child as unknown as NthOfSelector

				expect(nthOf?.selector).not.toBeNull()
				expect(nthOf?.selector?.text).toBe('.item, .element, #special')
			})
		})
	})

	describe('Node cloning', () => {
		describe('clone() method', () => {
			test('deep clone includes children of Atrule', () => {
				const ast = parse('@media print { a { color: red } }')
				const atrule = ast.clone().children![0]

				expect(atrule.type_name).toBe('Atrule')
				expect(atrule.children?.map((c) => c.type_name)).toEqual(['AtrulePrelude', 'Block'])
			})

			test('deep clone includes children of Rule', () => {
				const ast = parse('a { color: red }')
				const rule = ast.clone().children![0]

				expect(rule.type_name).toBe('Rule')
				expect(rule.children?.map((c) => c.type_name)).toEqual(['SelectorList', 'Block'])
			})

			test('deep clone includes children of Declaration', () => {
				const ast = parse('a { color: red }')
				const decl = (ast.first_child! as Rule).block!.first_child!.clone()

				expect(decl.type_name).toBe('Declaration')
				expect(decl.children?.map((c) => c.type_name)).toEqual(['Value'])
			})

			test('deep clone includes children of NthOf', () => {
				const ast = parse('a:nth-child(2n+1 of .x) {}')
				let nth_of: PlainCSSNode | undefined
				walk(ast, (node) => {
					if (node.type === NTH_OF_SELECTOR) {
						nth_of = node.clone()
					}
				})

				expect(nth_of!.children?.length).toBeGreaterThan(0)
			})

			test('deep clone keeps an empty children array on empty containers', () => {
				const ast = parse('a {}')
				const block = ast.clone().children![0].children![1]

				expect(block.type_name).toBe('Block')
				expect(block.children).toEqual([])
			})

			// Guards against future node types being forgotten
			test('deep clone contains every node that walk() visits', () => {
				const css = `
					@import url(x.css) layer(a) supports(display: grid) screen;
					@layer a, b;
					@font-face { src: url(a.woff) }
					@media (width > 1000px) and (print) { a { color: red } }
					@supports (display: grid) { b { c: d } }
					@container card (min-width: 400px) { e {} }
					@keyframes k { from { opacity: 0 } }
					@scope (.a) to (.b) { c {} }
					@page :first { margin: 1in }
					a:is(.b, #c) > d[e="f" i]::before:nth-child(2n+1 of .x), g + h ~ i {
						color: rgb(0 0 0 / calc(1 + 2));
						width: var(--a, 1px) !important;
					}
				`
				const ast = parse(css)

				let walked = 0
				walk(ast, () => {
					walked++
				})

				function count(node: PlainCSSNode): number {
					return 1 + (node.children ?? []).reduce((sum, child) => sum + count(child), 0)
				}

				expect(count(ast.clone())).toBe(walked)
			})

			test('creates plain object with core properties', () => {
				const ast = parse('div { color: red; }', { parse_values: false, parse_selectors: false })
				const rule = ast.first_child! as Rule
				const block = rule.block!
				const decl = block.first_child!

				const clone = decl.clone({ deep: false })

				expect(clone.type).toBe(DECLARATION)
				expect(clone.type_name).toBe('Declaration')
				expect(clone.text).toBe('color: red;')
				expect(clone.name).toBe(undefined)
				expect(clone.property).toBe('color')
				expect((clone.value as PlainCSSNode).text).toBe('red')
				expect(clone.children).toBeUndefined()
			})

			test('shallow clone has no children array', () => {
				const ast = parse('div { margin: 10px 20px; }')
				const decl = (ast.first_child! as Rule).block!.first_child!

				const shallow = decl.clone({ deep: false })

				expect(shallow.children).toBeUndefined()
				expect(shallow.type).toBe(DECLARATION)
			})

			test('deep clone includes children as array', () => {
				const ast = parse('div { margin: 10px 20px; }')
				const decl = (ast.first_child! as Rule).block!.first_child!

				const deep = decl.clone()
				const value = deep.value as PlainCSSNode

				expect(value.children?.length).toBe(2)
				expect(value.children?.[0].type).toBe(DIMENSION)
				expect(value.children?.[0].value).toBe(10)
				expect(value.children?.[0].unit).toBe('px')
				expect(value.children?.[1].type).toBe(DIMENSION)
				expect(value.children?.[1].value).toBe(20)
				expect(value.children?.[1].unit).toBe('px')
			})

			test('collects multiple children correctly', () => {
				const ast = parse('div { margin: 10px 20px 30px 40px; }')
				const decl = (ast.first_child! as Rule).block!.first_child!

				const clone = decl.clone()
				const value = clone.value as PlainCSSNode

				expect(value.children?.length).toBe(4)
				expect(value.children?.[0].value).toBe(10)
				expect(value.children?.[1].value).toBe(20)
				expect(value.children?.[2].value).toBe(30)
				expect(value.children?.[3].value).toBe(40)
			})

			test('handles nested children', () => {
				const ast = parse('div { margin: calc(10px + 20px); }')
				const decl = (ast.first_child! as Rule).block!.first_child!

				const clone = decl.clone({ deep: true })
				const value = clone.value as PlainCSSNode

				expect(value.children?.length).toBe(1)
				expect(value.children?.[0].type).toBe(FUNCTION)
				expect(value.children?.[0].name).toBe('calc')
				// Function should have nested children
				expect(value.children?.[0].children?.length).toBeGreaterThan(0)
			})

			test('nested node properties (value, left, right, selector) are plain objects, not live CSSNode instances', () => {
				const ast = parse('div { color: red; }')
				const decl = (ast.first_child! as Rule).block!.first_child!

				const clone = decl.clone()
				const value = clone.value as PlainCSSNode

				// Must be JSON-serializable plain data, not a wrapper holding an arena/source/index
				expect(value).not.toBeInstanceOf(CSSNode)
				expect(value.type_name).toBe('Value')
				expect(value.children?.[0].type_name).toBe('Identifier')
				expect(JSON.stringify(clone)).not.toContain('"arena"')
			})
		})

		describe('Type-specific properties', () => {
			test('extracts declaration properties', () => {
				const ast = parse('div { color: red !important; }', { parse_values: false })
				const decl = (ast.first_child! as Rule).block!.first_child!

				const clone = decl.clone({ deep: false })

				expect(clone.type).toBe(DECLARATION)
				expect(clone.type_name).toBe('Declaration')
				expect(clone.property).toBe('color')
				expect(clone.name).toBe(undefined)
				expect((clone.value as CSSNode)?.text).toBe('red')
				expect(clone.is_important).toBe(true)
			})

			test('extracts at-rule properties', () => {
				const ast = parse('@media screen { }')
				const atrule = ast.first_child!

				const clone = atrule.clone({ deep: false })

				expect(clone.type).toBe(AT_RULE)
				expect(clone.type_name).toBe('Atrule')
				expect(clone.name).toBe('media')
				// Prelude is now a child node, not extracted as property
				expect(clone.children).toBeUndefined()
			})

			test('extracts dimension value with unit', () => {
				const ast = parse('div { width: 100px; }')
				const decl = (ast.first_child! as Rule).block!.first_child!
				const dimension = decl.first_child!.first_child!

				const clone = dimension.clone({ deep: false })

				expect(clone.type).toBe(DIMENSION)
				expect(clone.type_name).toBe('Dimension')
				expect(clone.value).toBe(100)
				expect(clone.unit).toBe('px')
			})

			test('extracts number value', () => {
				const ast = parse('div { opacity: 0.5; }')
				const decl = (ast.first_child! as Rule).block!.first_child!
				const number = decl.first_child!.first_child!

				const clone = number.clone({ deep: false })

				expect(clone.type).toBe(NUMBER)
				expect(clone.value).toBe(0.5)
				expect(clone.unit).toBeUndefined()
			})

			test('extracts selector attribute properties', () => {
				const selector = parse_selector('[data-foo="bar"]')
				const attribute = selector.first_child!

				const clone = attribute.clone({ deep: false })

				expect(clone.type).toBe(ATTRIBUTE_SELECTOR)
				expect(clone.type_name).toBe('AttributeSelector')
				expect(clone.attr_operator).toBeDefined()
				expect(clone.attr_flags).toBeDefined()
			})

			test('returns human-readable attribute operator strings', () => {
				const operators = [
					{ selector: '[attr]', expected: null },
					{ selector: '[attr="val"]', expected: '=' },
					{ selector: '[attr~="val"]', expected: '~=' },
					{ selector: '[attr|="val"]', expected: '|=' },
					{ selector: '[attr^="val"]', expected: '^=' },
					{ selector: '[attr$="val"]', expected: '$=' },
					{ selector: '[attr*="val"]', expected: '*=' },
				]

				for (const { selector, expected } of operators) {
					const attribute = parse_selector(selector).first_child!
					const clone = attribute.clone({ deep: false })

					expect(clone.attr_operator).toBe(expected)
				}
			})

			test('returns human-readable attribute flag strings', () => {
				const flags = [
					{ selector: '[attr="val"]', expected: null },
					{ selector: '[attr="val" i]', expected: 'i' },
					{ selector: '[attr="val" s]', expected: 's' },
				]

				for (const { selector, expected } of flags) {
					const attribute = parse_selector(selector).first_child!
					const clone = attribute.clone({ deep: false })

					expect(clone.attr_flags).toBe(expected)
				}
			})

			test('extracts nth selector properties', () => {
				const selector = parse_selector(':nth-child(2n+1)')
				const pseudo = selector.first_child!
				const nth = pseudo.first_child!

				const clone = nth.clone({ deep: false })

				expect(clone.type).toBe(NTH_SELECTOR)
				expect(clone.nth_a).toBe('2n')
				expect(clone.nth_b).toBe('+1')
			})
		})

		describe('Flags', () => {
			test('includes is_important flag when true', () => {
				const ast = parse('div { color: red !important; }', { parse_values: false })
				const decl = (ast.first_child! as Rule).block!.first_child!

				const clone = decl.clone()

				expect(clone.is_important).toBe(true)
				expect(clone.important).toBe('!important')
			})

			test('is_important is false', () => {
				const ast = parse('div { color: red; }')
				const decl = (ast.first_child! as Rule).block!.first_child!

				const clone = decl.clone()

				expect(clone.is_important).toBeUndefined()
			})

			test('omits is_important when not a declaration', () => {
				const ast = parse('div { color: red; }')
				const rule = ast.first_child!

				const clone = rule.clone()

				expect(clone.is_important).toBeUndefined()
			})

			test('includes is_vendor_prefixed flag', () => {
				const ast = parse('div { -webkit-transform: rotate(45deg); }', { parse_values: false })
				const decl = (ast.first_child! as Rule).block!.first_child!

				const clone = decl.clone()

				expect(clone.is_vendor_prefixed).toBe(true)
			})
		})

		describe('Location information', () => {
			test('omits location by default', () => {
				const ast = parse('div { color: red; }', { parse_values: false })
				const decl = (ast.first_child! as Rule).block!.first_child!

				const clone = decl.clone()

				expect(clone.line).toBeUndefined()
				expect(clone.column).toBeUndefined()
				expect(clone.start).toBeUndefined()
				expect(clone.end).toBeUndefined()
				expect(clone.length).toBeUndefined()
			})

			test('includes location when requested', () => {
				const ast = parse('div { color: red; }', { parse_values: false })
				const decl = (ast.first_child! as Rule).block!.first_child!

				const clone = decl.clone({ locations: true })

				expect(clone.line).toBeDefined()
				expect(clone.column).toBeDefined()
				expect(clone.start).toBeDefined()
				expect(clone.end).toBeDefined()
				expect(clone.length).toBeDefined()
			})

			test('includes location in deep cloned children', () => {
				const ast = parse('div { margin: 10px 20px; }')
				const decl = (ast.first_child! as Rule).block!.first_child!

				const clone = decl.clone({ locations: true })
				const value = clone.value as PlainCSSNode

				expect(value.line).toBeDefined() // VALUE node
				expect(value.column).toBeDefined()
				expect(value.children?.[0].line).toBeDefined() // First dimension
				expect(value.children?.[0].column).toBeDefined()
				expect(value.children?.[1].line).toBeDefined() // Second dimension
				expect(value.children?.[1].column).toBeDefined()
			})
		})
	})
})

describe('value property - undefined for nodes without a value concept', () => {
	// Regression: these node types were incorrectly returning null instead of undefined.
	// null means "has a value, but it is absent"; undefined means "value is not a property of this node type".
	//
	// These types intentionally omit `value` from their TypeScript interfaces, so we
	// access the runtime getter via the base CSSNode class to test the JS behavior.
	function get_value(node: unknown) {
		return (node as CSSNode).value
	}

	test('StyleSheet.value is undefined', () => {
		const root = parse('div { color: red; }')
		expect(get_value(root)).toBeUndefined()
	})

	test('Rule.value is undefined', () => {
		const root = parse('div { color: red; }')
		const rule = root.first_child!
		expect(get_value(rule)).toBeUndefined()
	})

	test('SelectorList.value is undefined', () => {
		const root = parse('div { color: red; }')
		const rule = root.first_child!
		const selectorList = rule.first_child!
		expect(selectorList.type_name).toBe('SelectorList')
		expect(get_value(selectorList)).toBeUndefined()
	})

	test('Selector.value is undefined', () => {
		const root = parse('div { color: red; }')
		const selector = root.first_child!.first_child!.first_child!
		expect(selector.type_name).toBe('Selector')
		expect(get_value(selector)).toBeUndefined()
	})

	test('TypeSelector.value is undefined', () => {
		const root = parse('div { color: red; }')
		const typeSelector = root.first_child!.first_child!.first_child!.first_child!
		expect(typeSelector.type_name).toBe('TypeSelector')
		expect(get_value(typeSelector)).toBeUndefined()
	})

	test('ClassSelector.value is undefined', () => {
		const root = parse('.foo { color: red; }')
		const classSelector = root.first_child!.first_child!.first_child!.first_child!
		expect(classSelector.type_name).toBe('ClassSelector')
		expect(get_value(classSelector)).toBeUndefined()
	})

	test('IdSelector.value is undefined', () => {
		const root = parse('#bar { color: red; }')
		const idSelector = root.first_child!.first_child!.first_child!.first_child!
		expect(idSelector.type_name).toBe('IdSelector')
		expect(get_value(idSelector)).toBeUndefined()
	})

	test('PseudoClassSelector.value is undefined', () => {
		const root = parse('a:hover { color: red; }')
		const selector = root.first_child!.first_child!.first_child!
		const pseudo = selector.first_child!.next_sibling!
		expect(pseudo.type_name).toBe('PseudoClassSelector')
		expect(get_value(pseudo)).toBeUndefined()
	})

	test('PseudoElementSelector.value is undefined', () => {
		const root = parse('p::before { content: ""; }')
		const selector = root.first_child!.first_child!.first_child!
		const pseudo = selector.first_child!.next_sibling!
		expect(pseudo.type_name).toBe('PseudoElementSelector')
		expect(get_value(pseudo)).toBeUndefined()
	})

	test('Combinator.value is undefined', () => {
		const root = parse('div > span { color: red; }')
		const selector = root.first_child!.first_child!.first_child!
		const combinator = selector.first_child!.next_sibling!
		expect(combinator.type_name).toBe('Combinator')
		expect(get_value(combinator)).toBeUndefined()
	})

	test('UniversalSelector.value is undefined', () => {
		const root = parse('* { color: red; }')
		const universal = root.first_child!.first_child!.first_child!.first_child!
		expect(universal.type_name).toBe('UniversalSelector')
		expect(get_value(universal)).toBeUndefined()
	})

	test('NthSelector.value is undefined', () => {
		const root = parse('li:nth-child(2n+1) { color: red; }')
		const selector = root.first_child!.first_child!.first_child!
		const pseudo = selector.first_child!.next_sibling!
		const nth = pseudo.first_child!
		expect(nth.type_name).toBe('Nth')
		expect(get_value(nth)).toBeUndefined()
	})

	test('Block.value is undefined', () => {
		const root = parse('div { color: red; }')
		const block = (root.first_child! as Rule).block!
		expect(get_value(block)).toBeUndefined()
	})

	test('Value node.value is undefined', () => {
		const root = parse('div { color: red; }')
		const block = (root.first_child! as Rule).block!
		const decl = block.first_child! as Declaration
		const valueNode = decl.value!
		expect(valueNode.type_name).toBe('Value')
		expect(get_value(valueNode)).toBeUndefined()
	})

	test('Identifier.value is undefined', () => {
		const root = parse('div { color: red; }')
		const block = (root.first_child! as Rule).block!
		const decl = block.first_child! as Declaration
		const identifier = decl.value!.first_child!
		expect(identifier.type_name).toBe('Identifier')
		expect(get_value(identifier)).toBeUndefined()
	})

	test('Hash.value is undefined', () => {
		const root = parse('div { color: #fff; }')
		const block = (root.first_child! as Rule).block!
		const decl = block.first_child! as Declaration
		const hash = decl.value!.first_child!
		expect(hash.type_name).toBe('Hash')
		expect(get_value(hash)).toBeUndefined()
	})

	test('String.value is the unquoted content', () => {
		const root = parse('p::before { content: "hello"; }')
		const block = (root.first_child! as Rule).block!
		const decl = block.first_child! as Declaration
		const str = decl.value!.first_child!
		expect(str.type_name).toBe('String')
		expect(get_value(str)).toBe('hello')
	})

	test('Atrule.value is undefined', () => {
		const root = parse('@media screen { div { color: red; } }', {
			parse_atrule_preludes: false,
		})
		const atrule = root.first_child!
		expect(atrule.type_name).toBe('Atrule')
		expect(get_value(atrule)).toBeUndefined()
	})

	test('MediaQuery.value is undefined', () => {
		const root = parse('@media screen and (min-width: 600px) { div { color: red; } }')
		const prelude = root.first_child!.first_child!
		const mediaQuery = prelude.first_child!
		expect(mediaQuery.type_name).toBe('MediaQuery')
		expect(get_value(mediaQuery)).toBeUndefined()
	})

	test('Raw.value is undefined', () => {
		const root = parse('div { color: red; }', {
			parse_selectors: false,
			parse_values: false,
		})
		const rule = root.first_child!
		const raw = rule.first_child!
		expect(raw.type_name).toBe('Raw')
		expect(get_value(raw)).toBeUndefined()
	})
})

describe('NODE_TYPES namespace', () => {
	test('should work as alternative to individual imports', async () => {
		// Import namespace object
		const { NODE_TYPES } = await import('./constants.ts')

		const ast = parse('body { color: red; }', { parse_values: false })

		// Use namespace for type checks
		expect(ast.type).toBe(NODE_TYPES.STYLESHEET)
		expect(ast.first_child!.type).toBe(NODE_TYPES.STYLE_RULE)
		expect(ast.first_child!.first_child!.type).toBe(NODE_TYPES.SELECTOR_LIST)
		expect((ast.first_child! as Rule).block!.type).toBe(NODE_TYPES.BLOCK)
		expect((ast.first_child! as Rule).block!.first_child!.type).toBe(NODE_TYPES.DECLARATION)
	})

	test('namespace values should match individual constants', async () => {
		const { NODE_TYPES } = await import('./constants.ts')

		// Verify they're the same values
		expect(NODE_TYPES.STYLE_RULE).toBe(STYLE_RULE)
		expect(NODE_TYPES.DECLARATION).toBe(DECLARATION)
		expect(NODE_TYPES.AT_RULE).toBe(AT_RULE)
		expect(NODE_TYPES.SELECTOR_LIST).toBe(SELECTOR_LIST)
	})
})

function idx(node: unknown) {
	return (node as CSSNode).__get_index()
}

describe('parent and closest', () => {
	test('parent links every node back to the node it was reached from', () => {
		const root = parse(
			'a:is(b) { color: red; @media (x) { c { margin: 1px calc(2px + 3px) } } } @font-face { src: url(x) }',
		)
		expect(root.parent).toBeNull()
		let count = 0
		walk(root, (node) => {
			count++
			let child = node.first_child
			while (child) {
				expect(idx(child.parent)).toBe(idx(node))
				child = child.next_sibling
			}
		})
		expect(count).toBeGreaterThan(20)
	})

	test('closest by node type finds the nearest ancestor, excluding the node itself', () => {
		const root = parse('a { color: red } @supports (x: y) { @media (z) { b { top: 0 } } }')
		const found: Record<string, string | null> = {}
		walk(root, (node) => {
			if (node.type === DECLARATION) {
				found[node.property] = node.closest(AT_RULE)?.name ?? null
			}
			if (node.type === AT_RULE) {
				found['@' + node.name] = node.closest(AT_RULE)?.name ?? null
			}
		})
		// `x` is the declaration inside the @supports prelude
		expect(found).toEqual({
			color: null,
			x: 'supports',
			top: 'media',
			'@supports': null,
			'@media': 'supports',
		})
	})

	test('closest with a predicate or type guard', () => {
		const root = parse('@supports (x: y) { @media (z) { b { top: 0 } } }')
		let decl: unknown
		walk(root, (node) => {
			if (node.type === DECLARATION && node.property === 'top') {
				decl = node
			}
		})
		const top = decl as AnyNode
		expect(top.closest((n) => is_atrule(n) && n.name === 'supports')?.text).toMatch(/^@supports/)
		const media = top.closest(is_atrule)
		expect(media?.name).toBe('media')
		expect(top.closest((n) => n.type === STYLE_RULE)?.text).toBe('b { top: 0 }')
		expect(top.closest(() => false)).toBeNull()
		expect(top.closest(COMMENT)).toBeNull()
	})

	test('works for nodes from standalone sub-parsers', () => {
		const decl = parse_declaration('margin: 1px 2px')
		const value = decl.first_child!
		expect(idx(value.parent)).toBe(idx(decl))
		expect(decl.parent).toBeNull()
		expect(decl.closest(AT_RULE)).toBeNull()
	})
})
