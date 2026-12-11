import { describe, expect, test } from 'vitest'
import { SelectorParser, parse_selector_list } from './parse-selector.ts'
import { CSSDataArena } from './arena.ts'
import type { CSSNode } from './css-node.ts'
import type {
	AttributeSelector,
	ClassSelector,
	IdSelector,
	LangSelector,
	NthSelector,
	PseudoClassSelector,
	PseudoElementSelector,
	Selector,
	SelectorList,
	TypeSelector,
	UniversalSelector,
	WithChildren,
} from './node-types.ts'
import {
	SELECTOR,
	SELECTOR_LIST,
	TYPE_SELECTOR,
	CLASS_SELECTOR,
	ID_SELECTOR,
	ATTRIBUTE_SELECTOR,
	PSEUDO_CLASS_SELECTOR,
	PSEUDO_ELEMENT_SELECTOR,
	COMBINATOR,
	UNIVERSAL_SELECTOR,
	NESTING_SELECTOR,
	NTH_SELECTOR,
	NTH_OF_SELECTOR,
	LANG_SELECTOR,
	IDENTIFIER,
	OPERATOR,
} from './arena.ts'

// Helper for low-level testing
function parseSelectorInternal(selector: string) {
	const arena = new CSSDataArena(256)
	const parser = new SelectorParser(arena, selector)
	const rootNode = parser.parse_selector(0, selector.length)
	return { arena, rootNode, source: selector }
}

// Helper to get node text
function getNodeText(arena: CSSDataArena, source: string, nodeIndex: number): string {
	const start = arena.get_start_offset(nodeIndex)
	const length = arena.get_length(nodeIndex)
	return source.substring(start, start + length)
}

// Helper to get node content (name)
function getNodeContent(arena: CSSDataArena, source: string, nodeIndex: number): string {
	const start = arena.get_content_start(nodeIndex)
	const length = arena.get_content_length(nodeIndex)
	return source.substring(start, start + length)
}

// Helper to get all children
function getChildren(arena: CSSDataArena, source: string, nodeIndex: number | null) {
	if (nodeIndex === null) {
		return []
	}
	const children: number[] = []
	let child = arena.get_first_child(nodeIndex)
	while (child !== 0) {
		children.push(child)
		child = arena.get_next_sibling(child)
	}
	return children
}

describe('Selector Nodes', () => {
	describe('Locations', () => {
		describe('SELECTOR_LIST', () => {
			test('start and length for simple selector', () => {
				const node = parse_selector_list('div')
				expect(node.start).toBe(0)
				expect(node.length).toBe(3)
				expect(node.end).toBe(3)
			})

			test('start and length for selector list', () => {
				const node = parse_selector_list('h1, h2, h3')
				expect(node.start).toBe(0)
				expect(node.length).toBe(10)
				expect(node.end).toBe(10)
			})
		})

		describe('TYPE_SELECTOR', () => {
			test('start and length', () => {
				const node = parse_selector_list('div')
				const selector = node.first_child!
				const typeSelector = selector.first_child!
				expect(typeSelector.start).toBe(0)
				expect(typeSelector.length).toBe(3)
				expect(typeSelector.end).toBe(3)
			})
		})

		describe('CLASS_SELECTOR', () => {
			test('start and length', () => {
				const node = parse_selector_list('.my-class')
				const selector = node.first_child!
				const classSelector = selector.first_child!
				expect(classSelector.start).toBe(0)
				expect(classSelector.length).toBe(9)
				expect(classSelector.end).toBe(9)
			})
		})

		describe('ID_SELECTOR', () => {
			test('start and length', () => {
				const node = parse_selector_list('#my-id')
				const selector = node.first_child!
				const idSelector = selector.first_child!
				expect(idSelector.start).toBe(0)
				expect(idSelector.length).toBe(6)
				expect(idSelector.end).toBe(6)
			})
		})

		describe('ATTRIBUTE_SELECTOR', () => {
			test('start and length', () => {
				const node = parse_selector_list('[disabled]')
				const selector = node.first_child!
				const attrSelector = selector.first_child!
				expect(attrSelector.start).toBe(0)
				expect(attrSelector.length).toBe(10)
				expect(attrSelector.end).toBe(10)
			})

			test('start and length with value', () => {
				const node = parse_selector_list('[type="text"]')
				const selector = node.first_child!
				const attrSelector = selector.first_child!
				expect(attrSelector.start).toBe(0)
				expect(attrSelector.length).toBe(13)
				expect(attrSelector.end).toBe(13)
			})
		})

		describe('PSEUDO_CLASS_SELECTOR', () => {
			test('start and length for simple pseudo-class', () => {
				const node = parse_selector_list('a:hover')
				const selector = node.first_child!
				const [_type, pseudoClass] = selector.children
				expect(pseudoClass.start).toBe(1)
				expect(pseudoClass.length).toBe(6)
				expect(pseudoClass.end).toBe(7)
			})

			test('start and length for pseudo-class with function', () => {
				const node = parse_selector_list('li:nth-child(2n+1)')
				const selector = node.first_child!
				const [_type, pseudoClass] = selector.children
				expect(pseudoClass.start).toBe(2)
				expect(pseudoClass.length).toBe(16)
				expect(pseudoClass.end).toBe(18)
			})
		})

		describe('PSEUDO_ELEMENT_SELECTOR', () => {
			test('start and length', () => {
				const node = parse_selector_list('p::before')
				const selector = node.first_child!
				const [_type, pseudoElement] = selector.children
				expect(pseudoElement.start).toBe(1)
				expect(pseudoElement.length).toBe(8)
				expect(pseudoElement.end).toBe(9)
			})
		})

		describe('COMBINATOR', () => {
			test('start and length for child combinator', () => {
				const node = parse_selector_list('div > p')
				const selector = node.first_child!
				const [_div, combinator, _p] = selector.children
				expect(combinator.start).toBeGreaterThan(2)
				expect(combinator.length).toBeGreaterThan(0)
				expect(combinator.end).toBeGreaterThan(0)
			})

			test('line and column for child combinator', () => {
				const node = parse_selector_list('div > p')
				const selector = node.first_child!
				const [_div, combinator, _p] = selector.children
				expect(combinator.line).toBe(1)
				expect(combinator.column).toBe(5) // '>' is at position 4 (0-indexed), column 5 (1-indexed)
			})

			test('line and column for descendant combinator', () => {
				const node = parse_selector_list('div p')
				const selector = node.first_child!
				const [_div, combinator, _p] = selector.children
				expect(combinator.line).toBe(1)
				expect(combinator.column).toBe(4) // space starts at position 3 (0-indexed), column 4 (1-indexed)
				expect(combinator.start).toBe(3)
				expect(combinator.length).toBe(1)
			})

			test('line and column for multiline descendant combinator', () => {
				const node = parse_selector_list('div\n  p')
				const selector = node.first_child!
				const [_div, combinator, _p] = selector.children
				expect(combinator.line).toBe(1)
				expect(combinator.column).toBe(4) // newline starts at position 3 (0-indexed), column 4 (1-indexed)
				expect(combinator.start).toBe(3)
				expect(combinator.length).toBe(3) // '\n  ' is 3 characters
			})

			test('line and column for adjacent sibling combinator', () => {
				const node = parse_selector_list('h1 + p')
				const selector = node.first_child!
				const [_h1, combinator, _p] = selector.children
				expect(combinator.line).toBe(1)
				expect(combinator.column).toBe(4) // '+' is at position 3 (0-indexed), column 4 (1-indexed)
				expect(combinator.start).toBe(3)
			})

			test('line and column for general sibling combinator', () => {
				const node = parse_selector_list('h1 ~ p')
				const selector = node.first_child!
				const [_h1, combinator, _p] = selector.children
				expect(combinator.line).toBe(1)
				expect(combinator.column).toBe(4) // '~' is at position 3 (0-indexed), column 4 (1-indexed)
				expect(combinator.start).toBe(3)
			})

			test('line and column for combinator with leading whitespace', () => {
				const node = parse_selector_list('div  >  p')
				const selector = node.first_child!
				const [_div, combinator, _p] = selector.children
				expect(combinator.line).toBe(1)
				expect(combinator.column).toBe(6) // '>' is at position 5 (0-indexed), column 6 (1-indexed)
				expect(combinator.start).toBe(5)
				expect(combinator.text).toBe('>')
			})

			test('line and column for multiline combinator with newline before >', () => {
				const node = parse_selector_list('div\n>\np')
				const selector = node.first_child!
				const [_div, combinator, _p] = selector.children
				expect(combinator.line).toBe(2)
				expect(combinator.column).toBe(1) // '>' is at start of line 2
				expect(combinator.start).toBe(4)
				expect(combinator.text).toBe('>')
			})
		})

		describe('UNIVERSAL_SELECTOR', () => {
			test('start and length', () => {
				const node = parse_selector_list('*')
				const selector = node.first_child!
				const universalSelector = selector.first_child!
				expect(universalSelector.start).toBe(0)
				expect(universalSelector.length).toBe(1)
				expect(universalSelector.end).toBe(1)
			})
		})

		describe('NESTING_SELECTOR', () => {
			test('start and length', () => {
				const node = parse_selector_list('&')
				const selector = node.first_child!
				const nestingSelector = selector.first_child!
				expect(nestingSelector.start).toBe(0)
				expect(nestingSelector.length).toBe(1)
				expect(nestingSelector.end).toBe(1)
			})
		})

		describe('NTH_SELECTOR', () => {
			test('start and length in :nth-child()', () => {
				const node = parse_selector_list(':nth-child(2n+1)')
				const selector = node.first_child! as Selector
				const pseudoClass = selector.first_child!
				const nthNode = pseudoClass.first_child!
				expect(nthNode.type).toBe(NTH_SELECTOR)
				expect(nthNode.start).toBe(11)
				expect(nthNode.length).toBe(4)
				expect(nthNode.end).toBe(15)
			})
		})

		describe('NTH_OF_SELECTOR', () => {
			test('start and length in :nth-child() with "of" syntax', () => {
				const node = parse_selector_list(':nth-child(2n of .selector)')
				const selector = node.first_child! as Selector
				const pseudoClass = selector.first_child!
				const nthOfNode = pseudoClass.first_child!
				expect(nthOfNode.type).toBe(NTH_OF_SELECTOR)
				expect(nthOfNode.start).toBe(11)
				expect(nthOfNode.length).toBe(15)
				expect(nthOfNode.end).toBe(26)
			})
		})

		describe('LANG_SELECTOR', () => {
			test('start and length in :lang()', () => {
				const node = parse_selector_list(':lang(en)')
				const selector = node.first_child! as Selector
				const pseudoClass = selector.first_child!
				const langNode = pseudoClass.first_child! as LangSelector
				expect(langNode.type).toBe(LANG_SELECTOR)
				expect(langNode.length).toBeGreaterThan(0)
				expect(langNode.name).toBe('en')
			})
		})
	})

	describe('Types', () => {
		test('SELECTOR_LIST type constant', () => {
			const node = parse_selector_list('div')
			expect(node.type).toBe(SELECTOR_LIST)
		})

		test('SELECTOR type constant', () => {
			const node = parse_selector_list('div')
			const selector = node.first_child! as Selector
			expect(selector.type).toBe(SELECTOR)
		})

		test('TYPE_SELECTOR type constant', () => {
			const node = parse_selector_list('div')
			const selector = node.first_child! as Selector
			const typeSelector = selector.first_child!
			expect(typeSelector.type).toBe(TYPE_SELECTOR)
		})

		test('CLASS_SELECTOR type constant', () => {
			const node = parse_selector_list('.my-class')
			const selector = node.first_child! as Selector
			const classSelector = selector.first_child!
			expect(classSelector.type).toBe(CLASS_SELECTOR)
		})

		test('ID_SELECTOR type constant', () => {
			const node = parse_selector_list('#my-id')
			const selector = node.first_child! as Selector
			const idSelector = selector.first_child!
			expect(idSelector.type).toBe(ID_SELECTOR)
		})

		test('ATTRIBUTE_SELECTOR type constant', () => {
			const node = parse_selector_list('[disabled]')
			const selector = node.first_child! as Selector
			const attrSelector = selector.first_child!
			expect(attrSelector.type).toBe(ATTRIBUTE_SELECTOR)
		})

		test('PSEUDO_CLASS_SELECTOR type constant', () => {
			const node = parse_selector_list('a:hover')
			const selector = node.first_child! as Selector
			const pseudoClass = selector.children[1]
			expect(pseudoClass.type).toBe(PSEUDO_CLASS_SELECTOR)
		})

		test('PSEUDO_ELEMENT_SELECTOR type constant', () => {
			const node = parse_selector_list('p::before')
			const selector = node.first_child! as Selector
			const pseudoElement = selector.children[1]
			expect(pseudoElement.type).toBe(PSEUDO_ELEMENT_SELECTOR)
		})

		test('COMBINATOR type constant', () => {
			const node = parse_selector_list('div > p')
			const selector = node.first_child! as Selector
			const combinator = selector.children[1]
			expect(combinator.type).toBe(COMBINATOR)
		})

		test('UNIVERSAL_SELECTOR type constant', () => {
			const node = parse_selector_list('*')
			const selector = node.first_child! as Selector
			const universalSelector = selector.first_child!
			expect(universalSelector.type).toBe(UNIVERSAL_SELECTOR)
		})

		test('NESTING_SELECTOR type constant', () => {
			const node = parse_selector_list('&')
			const selector = node.first_child! as Selector
			const nestingSelector = selector.first_child!
			expect(nestingSelector.type).toBe(NESTING_SELECTOR)
		})

		test('NTH_SELECTOR type constant', () => {
			const node = parse_selector_list(':nth-child(2n+1)')
			const selector = node.first_child! as Selector
			const pseudoClass = selector.first_child!
			const nthNode = pseudoClass.first_child!
			expect(nthNode.type).toBe(NTH_SELECTOR)
		})

		test('NTH_OF_SELECTOR type constant', () => {
			const node = parse_selector_list(':nth-child(2n of .selector)')
			const selector = node.first_child! as Selector
			const pseudoClass = selector.first_child!
			const nthOfNode = pseudoClass.first_child!
			expect(nthOfNode.type).toBe(NTH_OF_SELECTOR)
		})

		test('LANG_SELECTOR type constant', () => {
			const node = parse_selector_list(':lang(en)')
			const selector = node.first_child! as Selector
			const pseudoClass = selector.first_child!
			const langNode = pseudoClass.first_child!
			expect(langNode.type).toBe(LANG_SELECTOR)
		})
	})

	describe('Type Names', () => {
		test('SELECTOR_LIST type_name', () => {
			const node = parse_selector_list('div')
			expect(node.type_name).toBe('SelectorList')
		})

		test('SELECTOR type_name', () => {
			const node = parse_selector_list('div')
			const selector = node.first_child! as Selector
			expect(selector.type_name).toBe('Selector')
		})

		test('TYPE_SELECTOR type_name', () => {
			const node = parse_selector_list('div')
			const selector = node.first_child! as Selector
			const typeSelector = selector.first_child!
			expect(typeSelector.type_name).toBe('TypeSelector')
		})

		test('CLASS_SELECTOR type_name', () => {
			const node = parse_selector_list('.my-class')
			const selector = node.first_child! as Selector
			const classSelector = selector.first_child!
			expect(classSelector.type_name).toBe('ClassSelector')
		})

		test('ID_SELECTOR type_name', () => {
			const node = parse_selector_list('#my-id')
			const selector = node.first_child! as Selector
			const idSelector = selector.first_child!
			expect(idSelector.type_name).toBe('IdSelector')
		})

		test('ATTRIBUTE_SELECTOR type_name', () => {
			const node = parse_selector_list('[disabled]')
			const selector = node.first_child! as Selector
			const attrSelector = selector.first_child!
			expect(attrSelector.type_name).toBe('AttributeSelector')
		})

		test('PSEUDO_CLASS_SELECTOR type_name', () => {
			const node = parse_selector_list('a:hover')
			const selector = node.first_child! as Selector
			const pseudoClass = selector.children[1]
			expect(pseudoClass.type_name).toBe('PseudoClassSelector')
		})

		test('PSEUDO_ELEMENT_SELECTOR type_name', () => {
			const node = parse_selector_list('p::before')
			const selector = node.first_child! as Selector
			const pseudoElement = selector.children[1]
			expect(pseudoElement.type_name).toBe('PseudoElementSelector')
		})

		test('COMBINATOR type_name', () => {
			const node = parse_selector_list('div > p')
			const selector = node.first_child! as Selector
			const combinator = selector.children[1]
			expect(combinator.type_name).toBe('Combinator')
		})

		test('UNIVERSAL_SELECTOR type_name', () => {
			const node = parse_selector_list('*')
			const selector = node.first_child! as Selector
			const universalSelector = selector.first_child! as UniversalSelector
			expect(universalSelector.type_name).toBe('UniversalSelector')
			expect(universalSelector.name).toBeNull()
			expect(universalSelector.namespace).toBeNull()
		})

		test('NESTING_SELECTOR type_name', () => {
			const node = parse_selector_list('&')
			const selector = node.first_child! as Selector
			const nestingSelector = selector.first_child!
			expect(nestingSelector.type_name).toBe('NestingSelector')
		})

		test('NTH_SELECTOR type_name', () => {
			const node = parse_selector_list(':nth-child(2n+1)')
			const selector = node.first_child! as Selector
			const pseudoClass = selector.first_child!
			const nthNode = pseudoClass.first_child!
			expect(nthNode.type_name).toBe('Nth')
		})

		test('NTH_OF_SELECTOR type_name', () => {
			const node = parse_selector_list(':nth-child(2n of .selector)')
			const selector = node.first_child! as Selector
			const pseudoClass = selector.first_child!
			const nthOfNode = pseudoClass.first_child!
			expect(nthOfNode.type_name).toBe('NthOf')
		})

		test('LANG_SELECTOR type_name', () => {
			const node = parse_selector_list(':lang(en)')
			const selector = node.first_child! as Selector
			const pseudoClass = selector.first_child!
			const langNode = pseudoClass.first_child!
			expect(langNode.type_name).toBe('Lang')
		})
	})

	describe('Selector Properties', () => {
		describe('parse_selector_list() function', () => {
			test('should parse and return a CSSNode', () => {
				const node = parse_selector_list('div.container')
				expect(node).toBeDefined()
				expect(node.type).toBe(SELECTOR_LIST)
				expect(node.text).toBe('div.container')
			})

			test('should parse type selector', () => {
				const node = parse_selector_list('div')
				expect(node.type).toBe(SELECTOR_LIST)

				const firstSelector = node.first_child as Selector | null
				expect(firstSelector?.type).toBe(SELECTOR)

				const typeNode = firstSelector?.first_child as TypeSelector | null
				expect(typeNode?.type).toBe(TYPE_SELECTOR)
				expect(typeNode?.text).toBe('div')
				expect(typeNode?.name).toBe('div')
				expect(typeNode?.namespace).toBeNull()
			})

			test('should parse class selector', () => {
				const node = parse_selector_list('.my-class')
				const firstSelector = node.first_child as Selector | null
				const classNode = firstSelector?.first_child as ClassSelector | null | undefined

				expect(classNode?.type).toBe(CLASS_SELECTOR)
				expect(classNode?.name).toBe('.my-class')
			})

			test('should parse ID selector', () => {
				const node = parse_selector_list('#my-id')
				const firstSelector = node.first_child as Selector | null
				const idNode = firstSelector?.first_child as IdSelector | null | undefined

				expect(idNode?.type).toBe(ID_SELECTOR)
				expect(idNode?.name).toBe('#my-id')
			})

			test('should parse compound selector', () => {
				const node = parse_selector_list('div.container#app')
				const firstSelector = node.first_child as Selector | null
				const children = firstSelector?.children || []

				expect(children.length).toBe(3)
				expect(children[0].type).toBe(TYPE_SELECTOR)
				expect(children[1].type).toBe(CLASS_SELECTOR)
				expect(children[2].type).toBe(ID_SELECTOR)
			})

			test('should parse complex selector with descendant combinator', () => {
				const node = parse_selector_list('div .container')
				const firstSelector = node.first_child as Selector | null
				const children = firstSelector?.children || []

				expect(children.length).toBe(3) // div, combinator, .container
				expect(children[0].type).toBe(TYPE_SELECTOR)
				expect(children[1].type).toBe(COMBINATOR)
				expect(children[2].type).toBe(CLASS_SELECTOR)
			})

			test('should parse selector list', () => {
				const node = parse_selector_list('div, span, p')
				const selectors = node.children

				expect(selectors.length).toBe(3)
				expect(selectors[0].first_child?.type).toBe(TYPE_SELECTOR)
				expect(selectors[1].first_child?.type).toBe(TYPE_SELECTOR)
				expect(selectors[2].first_child?.type).toBe(TYPE_SELECTOR)
			})
		})

		describe('Simple selectors', () => {
			test('should parse type selector', () => {
				const { arena, rootNode, source } = parseSelectorInternal('div')

				expect(rootNode).not.toBeNull()
				if (!rootNode) {
					return
				}

				// Root is NODE_SELECTOR_LIST
				expect(arena.get_type(rootNode)).toBe(SELECTOR_LIST)
				expect(getNodeText(arena, source, rootNode)).toBe('div')

				// First child is NODE_SELECTOR wrapper
				const selectorWrapper = arena.get_first_child(rootNode)
				expect(arena.get_type(selectorWrapper)).toBe(SELECTOR)

				// First child of wrapper is the actual type
				const child = arena.get_first_child(selectorWrapper)
				expect(arena.get_type(child)).toBe(TYPE_SELECTOR)
				expect(getNodeText(arena, source, child)).toBe('div')
			})

			test('should parse class selector', () => {
				const { arena, rootNode, source } = parseSelectorInternal('.my-class')

				expect(rootNode).not.toBeNull()
				if (!rootNode) {
					return
				}

				// Root is NODE_SELECTOR_LIST
				expect(arena.get_type(rootNode)).toBe(SELECTOR_LIST)

				const selectorWrapper = arena.get_first_child(rootNode)
				expect(arena.get_type(selectorWrapper)).toBe(SELECTOR)

				const child = arena.get_first_child(selectorWrapper)
				expect(arena.get_type(child)).toBe(CLASS_SELECTOR)
				expect(getNodeText(arena, source, child)).toBe('.my-class')
				expect(getNodeContent(arena, source, child)).toBe('.my-class')
			})

			test('should parse ID selector', () => {
				const { arena, rootNode, source } = parseSelectorInternal('#my-id')

				expect(rootNode).not.toBeNull()
				if (!rootNode) {
					return
				}

				// Root is NODE_SELECTOR_LIST
				expect(arena.get_type(rootNode)).toBe(SELECTOR_LIST)

				const selectorWrapper = arena.get_first_child(rootNode)
				expect(arena.get_type(selectorWrapper)).toBe(SELECTOR)

				const child = arena.get_first_child(selectorWrapper)
				expect(arena.get_type(child)).toBe(ID_SELECTOR)
				expect(getNodeText(arena, source, child)).toBe('#my-id')
				expect(getNodeContent(arena, source, child)).toBe('#my-id')
			})

			test('should parse universal selector', () => {
				const { arena, rootNode, source } = parseSelectorInternal('*')

				expect(rootNode).not.toBeNull()
				if (!rootNode) {
					return
				}

				// Root is NODE_SELECTOR_LIST
				expect(arena.get_type(rootNode)).toBe(SELECTOR_LIST)

				const selectorWrapper = arena.get_first_child(rootNode)
				expect(arena.get_type(selectorWrapper)).toBe(SELECTOR)

				const child = arena.get_first_child(selectorWrapper)
				expect(arena.get_type(child)).toBe(UNIVERSAL_SELECTOR)
				expect(getNodeText(arena, source, child)).toBe('*')
			})

			test('should parse nesting selector', () => {
				const { arena, rootNode, source } = parseSelectorInternal('&')

				expect(rootNode).not.toBeNull()
				if (!rootNode) {
					return
				}

				// Root is NODE_SELECTOR_LIST
				expect(arena.get_type(rootNode)).toBe(SELECTOR_LIST)

				const selectorWrapper = arena.get_first_child(rootNode)
				expect(arena.get_type(selectorWrapper)).toBe(SELECTOR)

				const child = arena.get_first_child(selectorWrapper)
				expect(arena.get_type(child)).toBe(NESTING_SELECTOR)
				expect(getNodeText(arena, source, child)).toBe('&')
			})
		})

		describe('Compound selectors', () => {
			test('should parse element with class', () => {
				const { arena, rootNode, source } = parseSelectorInternal('div.container')

				expect(rootNode).not.toBeNull()
				if (!rootNode) {
					return
				}

				// Root is NODE_SELECTOR_LIST
				expect(arena.get_type(rootNode)).toBe(SELECTOR_LIST)

				// Get the NODE_SELECTOR wrapper
				const selectorWrapper = arena.get_first_child(rootNode)
				expect(arena.get_type(selectorWrapper)).toBe(SELECTOR)

				// Compound selector has multiple children
				const children = getChildren(arena, source, selectorWrapper)
				expect(children).toHaveLength(2)
				expect(arena.get_type(children[0])).toBe(TYPE_SELECTOR)
				expect(getNodeText(arena, source, children[0])).toBe('div')
				expect(arena.get_type(children[1])).toBe(CLASS_SELECTOR)
				expect(getNodeContent(arena, source, children[1])).toBe('.container')
			})

			test('should parse element with ID', () => {
				const { arena, rootNode, source } = parseSelectorInternal('div#app')

				expect(rootNode).not.toBeNull()
				if (!rootNode) {
					return
				}

				// Root is NODE_SELECTOR_LIST
				expect(arena.get_type(rootNode)).toBe(SELECTOR_LIST)

				const selectorWrapper = arena.get_first_child(rootNode)
				const children = getChildren(arena, source, selectorWrapper)
				expect(children).toHaveLength(2)
				expect(arena.get_type(children[0])).toBe(TYPE_SELECTOR)
				expect(arena.get_type(children[1])).toBe(ID_SELECTOR)
				expect(getNodeContent(arena, source, children[1])).toBe('#app')
			})

			test('should parse element with multiple classes', () => {
				const { arena, rootNode, source } = parseSelectorInternal('div.foo.bar.baz')

				expect(rootNode).not.toBeNull()
				if (!rootNode) {
					return
				}

				const selectorWrapper = arena.get_first_child(rootNode)
				const children = getChildren(arena, source, selectorWrapper)
				expect(children).toHaveLength(4)
				expect(arena.get_type(children[0])).toBe(TYPE_SELECTOR)
				expect(arena.get_type(children[1])).toBe(CLASS_SELECTOR)
				expect(getNodeContent(arena, source, children[1])).toBe('.foo')
				expect(arena.get_type(children[2])).toBe(CLASS_SELECTOR)
				expect(getNodeContent(arena, source, children[2])).toBe('.bar')
				expect(arena.get_type(children[3])).toBe(CLASS_SELECTOR)
				expect(getNodeContent(arena, source, children[3])).toBe('.baz')
			})

			test('should parse complex compound selector', () => {
				const { arena, rootNode, source } = parseSelectorInternal('div.container#app')

				expect(rootNode).not.toBeNull()
				if (!rootNode) {
					return
				}

				const selectorWrapper = arena.get_first_child(rootNode)
				const children = getChildren(arena, source, selectorWrapper)
				expect(children).toHaveLength(3)
				expect(arena.get_type(children[0])).toBe(TYPE_SELECTOR)
				expect(getNodeText(arena, source, children[0])).toBe('div')
				expect(arena.get_type(children[1])).toBe(CLASS_SELECTOR)
				expect(getNodeContent(arena, source, children[1])).toBe('.container')
				expect(arena.get_type(children[2])).toBe(ID_SELECTOR)
				expect(getNodeContent(arena, source, children[2])).toBe('#app')
			})
		})

		describe('Pseudo-classes', () => {
			test('should parse simple pseudo-class', () => {
				const { arena, rootNode, source } = parseSelectorInternal('a:hover')

				expect(rootNode).not.toBeNull()
				if (!rootNode) {
					return
				}

				const selectorWrapper = arena.get_first_child(rootNode)
				const children = getChildren(arena, source, selectorWrapper)
				expect(children).toHaveLength(2)
				expect(arena.get_type(children[0])).toBe(TYPE_SELECTOR)
				expect(arena.get_type(children[1])).toBe(PSEUDO_CLASS_SELECTOR)
				expect(getNodeContent(arena, source, children[1])).toBe('hover')
			})

			test('should parse pseudo-class with function', () => {
				const { arena, rootNode, source } = parseSelectorInternal('li:nth-child(2n+1)')

				expect(rootNode).not.toBeNull()
				if (!rootNode) {
					return
				}

				const selectorWrapper = arena.get_first_child(rootNode)
				const children = getChildren(arena, source, selectorWrapper)
				expect(children).toHaveLength(2)
				expect(arena.get_type(children[0])).toBe(TYPE_SELECTOR)
				expect(arena.get_type(children[1])).toBe(PSEUDO_CLASS_SELECTOR)
				expect(getNodeContent(arena, source, children[1])).toBe('nth-child')
				expect(getNodeText(arena, source, children[1])).toBe(':nth-child(2n+1)')
			})

			test('should parse multiple pseudo-classes', () => {
				const { arena, rootNode, source } = parseSelectorInternal('input:focus:valid')

				expect(rootNode).not.toBeNull()
				if (!rootNode) {
					return
				}

				const selectorWrapper = arena.get_first_child(rootNode)
				const children = getChildren(arena, source, selectorWrapper)
				expect(children).toHaveLength(3)
				expect(arena.get_type(children[0])).toBe(TYPE_SELECTOR)
				expect(arena.get_type(children[1])).toBe(PSEUDO_CLASS_SELECTOR)
				expect(getNodeContent(arena, source, children[1])).toBe('focus')
				expect(arena.get_type(children[2])).toBe(PSEUDO_CLASS_SELECTOR)
				expect(getNodeContent(arena, source, children[2])).toBe('valid')
			})

			test('should parse :is() pseudo-class', () => {
				const { arena, rootNode, source } = parseSelectorInternal('a:is(.active)')

				expect(rootNode).not.toBeNull()
				if (!rootNode) {
					return
				}

				const selectorWrapper = arena.get_first_child(rootNode)
				const children = getChildren(arena, source, selectorWrapper)
				expect(children).toHaveLength(2)
				expect(arena.get_type(children[1])).toBe(PSEUDO_CLASS_SELECTOR)
				expect(getNodeContent(arena, source, children[1])).toBe('is')
			})

			test('should parse trailing space in :is() pseudo-class', () => {
				const root = parse_selector_list(':is(a )')
				const selector = root.first_child
				const pseudo = selector?.first_child
				const [list] = (pseudo! as PseudoClassSelector).children
				const a = list.first_child!
				expect(a.text).toBe('a')
			})

			test('should parse trailing tab in :is() pseudo-class', () => {
				const root = parse_selector_list(':is(a	)')
				const selector = root.first_child! as Selector
				const pseudo = selector.first_child!
				const [list] = (pseudo as PseudoClassSelector).children
				const a = list.first_child!
				expect(a.text).toBe('a')
			})

			test('should parse :not() pseudo-class', () => {
				const { arena, rootNode, source } = parseSelectorInternal('div:not(.disabled)')

				expect(rootNode).not.toBeNull()
				if (!rootNode) {
					return
				}

				const selectorWrapper = arena.get_first_child(rootNode)
				const children = getChildren(arena, source, selectorWrapper)
				expect(children).toHaveLength(2)
				expect(arena.get_type(children[1])).toBe(PSEUDO_CLASS_SELECTOR)
				expect(getNodeContent(arena, source, children[1])).toBe('not')
			})
		})

		describe('Pseudo-elements', () => {
			test('should parse pseudo-element with double colon', () => {
				const { arena, rootNode, source } = parseSelectorInternal('p::before')

				expect(rootNode).not.toBeNull()
				if (!rootNode) {
					return
				}

				const selectorWrapper = arena.get_first_child(rootNode)
				const children = getChildren(arena, source, selectorWrapper)
				expect(children).toHaveLength(2)
				expect(arena.get_type(children[0])).toBe(TYPE_SELECTOR)
				expect(arena.get_type(children[1])).toBe(PSEUDO_ELEMENT_SELECTOR)
				expect(getNodeContent(arena, source, children[1])).toBe('before')
			})

			test('should parse pseudo-element with single colon (legacy)', () => {
				const { arena, rootNode, source } = parseSelectorInternal('p:after')

				expect(rootNode).not.toBeNull()
				if (!rootNode) {
					return
				}

				const selectorWrapper = arena.get_first_child(rootNode)
				const children = getChildren(arena, source, selectorWrapper)
				expect(children).toHaveLength(2)
				expect(arena.get_type(children[0])).toBe(TYPE_SELECTOR)
				expect(arena.get_type(children[1])).toBe(PSEUDO_CLASS_SELECTOR)
				expect(getNodeContent(arena, source, children[1])).toBe('after')
			})

			test('should parse ::first-line pseudo-element', () => {
				const { arena, rootNode, source } = parseSelectorInternal('p::first-line')

				expect(rootNode).not.toBeNull()
				if (!rootNode) {
					return
				}

				const selectorWrapper = arena.get_first_child(rootNode)
				const children = getChildren(arena, source, selectorWrapper)
				expect(children).toHaveLength(2)
				expect(arena.get_type(children[1])).toBe(PSEUDO_ELEMENT_SELECTOR)
				expect(getNodeContent(arena, source, children[1])).toBe('first-line')
			})
		})

		describe('Pseudo-class function syntax detection (has_children)', () => {
			test('should indicate :lang() has function syntax even when empty', () => {
				const root = parse_selector_list(':lang()')
				const pseudoClass = root.first_child!.first_child! as PseudoClassSelector
				expect(pseudoClass.type).toBe(PSEUDO_CLASS_SELECTOR)
				expect(pseudoClass.name).toBe('lang')
				expect(pseudoClass.has_children).toBe(true) // Function syntax, even if empty
			})

			test('should indicate :lang(en) has function syntax with children', () => {
				const root = parse_selector_list(':lang(en)')
				const pseudoClass = root.first_child!.first_child! as PseudoClassSelector
				expect(pseudoClass.type).toBe(PSEUDO_CLASS_SELECTOR)
				expect(pseudoClass.name).toBe('lang')
				expect(pseudoClass.has_children).toBe(true) // Function syntax with content
			})

			test('should indicate :hover has no function syntax', () => {
				const root = parse_selector_list(':hover')
				const pseudoClass = root.first_child!.first_child! as PseudoClassSelector
				expect(pseudoClass.type).toBe(PSEUDO_CLASS_SELECTOR)
				expect(pseudoClass.name).toBe('hover')
				expect(pseudoClass.has_children).toBe(false) // Not a function
			})

			test('should indicate :is() has function syntax even when empty', () => {
				const root = parse_selector_list(':is()')
				const pseudoClass = root.first_child!.first_child! as PseudoClassSelector
				expect(pseudoClass.type).toBe(PSEUDO_CLASS_SELECTOR)
				expect(pseudoClass.name).toBe('is')
				expect(pseudoClass.has_children).toBe(true) // Function syntax, even if empty
			})

			test('should indicate :has() has function syntax even when empty', () => {
				const root = parse_selector_list(':has()')
				const pseudoClass = root.first_child!.first_child! as PseudoClassSelector
				expect(pseudoClass.type).toBe(PSEUDO_CLASS_SELECTOR)
				expect(pseudoClass.name).toBe('has')
				expect(pseudoClass.has_children).toBe(true) // Function syntax, even if empty
			})

			test('should indicate :nth-child() has function syntax even when empty', () => {
				const root = parse_selector_list(':nth-child()')
				const pseudoClass = root.first_child!.first_child! as PseudoClassSelector
				expect(pseudoClass.type).toBe(PSEUDO_CLASS_SELECTOR)
				expect(pseudoClass.name).toBe('nth-child')
				expect(pseudoClass.has_children).toBe(true) // Function syntax, even if empty
			})

			test('should indicate ::before has no function syntax', () => {
				const root = parse_selector_list('::before')
				const pseudoElement = root.first_child!.first_child! as PseudoElementSelector
				expect(pseudoElement.type).toBe(PSEUDO_ELEMENT_SELECTOR)
				expect(pseudoElement.name).toBe('before')
				expect(pseudoElement.first_child).toBeNull() // Not a function
			})

			test('should indicate ::slotted() has function syntax even when empty', () => {
				const root = parse_selector_list('::slotted()')
				const pseudoElement = root.first_child!.first_child! as PseudoElementSelector
				expect(pseudoElement.type).toBe(PSEUDO_ELEMENT_SELECTOR)
				expect(pseudoElement.name).toBe('slotted')
				expect(pseudoElement.has_children).toBe(true) // Function syntax, even if empty
			})
		})

		describe('Attribute selectors', () => {
			test('should parse simple attribute selector', () => {
				const { arena, rootNode, source } = parseSelectorInternal('[disabled]')

				expect(rootNode).not.toBeNull()
				if (!rootNode) {
					return
				}

				// Root is NODE_SELECTOR_LIST
				expect(arena.get_type(rootNode)).toBe(SELECTOR_LIST)

				const selectorWrapper = arena.get_first_child(rootNode)
				expect(arena.get_type(selectorWrapper)).toBe(SELECTOR)

				const child = arena.get_first_child(selectorWrapper)
				expect(arena.get_type(child)).toBe(ATTRIBUTE_SELECTOR)
				expect(getNodeText(arena, source, child)).toBe('[disabled]')
				expect(getNodeContent(arena, source, child)).toBe('disabled')
			})

			test('should parse attribute with value', () => {
				const { arena, rootNode, source } = parseSelectorInternal('[type="text"]')

				expect(rootNode).not.toBeNull()
				if (!rootNode) {
					return
				}

				// Root is NODE_SELECTOR_LIST
				expect(arena.get_type(rootNode)).toBe(SELECTOR_LIST)

				const selectorWrapper = arena.get_first_child(rootNode)
				expect(arena.get_type(selectorWrapper)).toBe(SELECTOR)

				const child = arena.get_first_child(selectorWrapper)
				expect(arena.get_type(child)).toBe(ATTRIBUTE_SELECTOR)
				expect(getNodeText(arena, source, child)).toBe('[type="text"]')
				// Content now stores just the attribute name
				expect(getNodeContent(arena, source, child)).toBe('type')
			})

			test('should parse attribute with operator', () => {
				const { arena, rootNode, source } = parseSelectorInternal('[class^="btn-"]')

				expect(rootNode).not.toBeNull()
				if (!rootNode) {
					return
				}

				// Root is NODE_SELECTOR_LIST
				expect(arena.get_type(rootNode)).toBe(SELECTOR_LIST)

				const selectorWrapper = arena.get_first_child(rootNode)
				expect(arena.get_type(selectorWrapper)).toBe(SELECTOR)

				const child = arena.get_first_child(selectorWrapper)
				expect(arena.get_type(child)).toBe(ATTRIBUTE_SELECTOR)
				expect(getNodeText(arena, source, child)).toBe('[class^="btn-"]')
			})

			test('should parse element with attribute', () => {
				const { arena, rootNode, source } = parseSelectorInternal('input[type="checkbox"]')

				expect(rootNode).not.toBeNull()
				if (!rootNode) {
					return
				}

				const selectorWrapper = arena.get_first_child(rootNode)
				const children = getChildren(arena, source, selectorWrapper)
				expect(children).toHaveLength(2)
				expect(arena.get_type(children[0])).toBe(TYPE_SELECTOR)
				expect(arena.get_type(children[1])).toBe(ATTRIBUTE_SELECTOR)
			})

			test('should trim whitespace from attribute selectors', () => {
				const { arena, rootNode, source } = parseSelectorInternal('[   data-test="value"   ]')

				expect(rootNode).not.toBeNull()
				if (!rootNode) {
					return
				}

				const selectorWrapper = arena.get_first_child(rootNode)
				const child = arena.get_first_child(selectorWrapper)
				expect(arena.get_type(child)).toBe(ATTRIBUTE_SELECTOR)
				// Content now stores just the attribute name
				expect(getNodeContent(arena, source, child)).toBe('data-test')
				// Full text still includes brackets
				expect(getNodeText(arena, source, child)).toBe('[   data-test="value"   ]')
			})

			test('should trim comments from attribute selectors', () => {
				const root = parse_selector_list('[/* comment */data-test="value"/* test */]')
				expect(root.first_child?.type_name).toBe('Selector')
				const attr_selector = root.first_child?.first_child as AttributeSelector | null | undefined
				expect(attr_selector?.type_name).toBe('AttributeSelector')
				expect((attr_selector as any)?.value).toBe('"value"')
				expect(attr_selector?.name).toBe('data-test')
				expect(attr_selector?.attr_operator).toBe('=')
				expect(attr_selector?.attr_flags).toBe(null)
			})

			test('should trim whitespace and comments from attribute selectors', () => {
				const input = '[/* comment */   data-test="value"   /* test */]'
				const root = parse_selector_list(input)
				expect(root.first_child?.type_name).toBe('Selector')
				const attr_selector = root.first_child?.first_child as AttributeSelector | null | undefined
				expect(attr_selector?.type_name).toBe('AttributeSelector')
				expect((attr_selector as any)?.value).toBe('"value"')
				expect(attr_selector?.name).toBe('data-test')
				expect(attr_selector?.attr_operator).toBe('=')
				expect(attr_selector?.attr_flags).toBe(null)
				expect(attr_selector?.text).toBe(input)
			})

			test('should parse attribute with case-insensitive flag', () => {
				const root = parse_selector_list('[type="text" i]')
				expect(root).not.toBeNull()
				if (!root) {
					return
				}
				const attr = root.first_child!.first_child! as AttributeSelector
				expect(attr.type).toBe(ATTRIBUTE_SELECTOR)
				expect(attr.text).toBe('[type="text" i]')
				expect(attr.name).toBe('type')
				expect(attr.attr_flags).toBe('i')
			})

			test('should parse attribute with case-insensitive flag using CSSNode API', () => {
				const root = parse_selector_list('[type="text" i]')

				expect(root).not.toBeNull()
				if (!root) {
					return
				}

				expect(root.type).toBe(SELECTOR_LIST)
				const selector = root.first_child! as Selector
				expect(selector.type).toBe(SELECTOR)
				const attr = selector.first_child! as AttributeSelector
				expect(attr.type).toBe(ATTRIBUTE_SELECTOR)
				expect(attr.attr_flags).toBe('i')
				expect(attr.attr_operator).toBe('=')
			})

			test('should parse attribute with case-sensitive flag', () => {
				const root = parse_selector_list('[type="text" s]')
				expect(root).not.toBeNull()
				if (!root) {
					return
				}
				const attr = root.first_child!.first_child! as AttributeSelector
				expect(attr.type).toBe(ATTRIBUTE_SELECTOR)
				expect(attr.text).toBe('[type="text" s]')
				expect(attr.name).toBe('type')
				expect(attr.attr_flags).toBe('s')
			})

			test('should parse attribute with uppercase case-insensitive flag', () => {
				const root = parse_selector_list('[type="text" I]')
				expect(root).not.toBeNull()
				if (!root) {
					return
				}
				const attr = root.first_child!.first_child! as AttributeSelector
				expect(attr.type).toBe(ATTRIBUTE_SELECTOR)
				expect(attr.attr_flags).toBe('I')
			})

			test('should parse attribute with whitespace before flag', () => {
				const root = parse_selector_list('[type="text"   i]')
				expect(root).not.toBeNull()
				if (!root) {
					return
				}
				const attr = root.first_child!.first_child! as AttributeSelector
				expect(attr.type).toBe(ATTRIBUTE_SELECTOR)
				expect(attr.attr_flags).toBe('i')
			})

			test('should parse attribute without flag', () => {
				const root = parse_selector_list('[type="text"]')
				expect(root).not.toBeNull()
				if (!root) {
					return
				}
				const attr = root.first_child!.first_child! as AttributeSelector
				expect(attr.type).toBe(ATTRIBUTE_SELECTOR)
				expect(attr.attr_flags).toBe(null)
			})

			test('should handle flag with various operators', () => {
				// Test with ^= operator
				const root1 = parse_selector_list('[class^="btn" i]')
				if (!root1) {
					throw new Error('Expected root1')
				}
				expect((root1.first_child!.first_child! as AttributeSelector).attr_flags).toBe('i')

				// Test with $= operator
				const root2 = parse_selector_list('[class$="btn" s]')
				if (!root2) {
					throw new Error('Expected root2')
				}
				expect((root2.first_child!.first_child! as AttributeSelector).attr_flags).toBe('s')

				// Test with ~= operator
				const root3 = parse_selector_list('[class~="active" i]')
				if (!root3) {
					throw new Error('Expected root3')
				}
				expect((root3.first_child!.first_child! as AttributeSelector).attr_flags).toBe('i')
			})
		})

		describe('Combinators', () => {
			test('should parse descendant combinator (space)', () => {
				const { arena, rootNode, source } = parseSelectorInternal('div p')

				expect(rootNode).not.toBeNull()
				if (!rootNode) {
					return
				}

				// Root is NODE_SELECTOR_LIST
				expect(arena.get_type(rootNode)).toBe(SELECTOR_LIST)

				const selectorWrapper = arena.get_first_child(rootNode)
				const children = getChildren(arena, source, selectorWrapper)
				expect(children.length).toBeGreaterThanOrEqual(2)

				// Should have: compound(div), combinator(space), compound(p)
				const hasDescendantCombinator = children.some((child) => {
					const type = arena.get_type(child)
					return type === COMBINATOR
				})
				expect(hasDescendantCombinator).toBe(true)
			})

			test('should parse child combinator (>)', () => {
				const { arena, rootNode, source } = parseSelectorInternal('div > p')

				expect(rootNode).not.toBeNull()
				if (!rootNode) {
					return
				}

				const selectorWrapper = arena.get_first_child(rootNode)
				const children = getChildren(arena, source, selectorWrapper)

				const hasCombinator = children.some((child) => {
					const type = arena.get_type(child)
					if (type === COMBINATOR) {
						return getNodeText(arena, source, child).includes('>')
					}
					return false
				})
				expect(hasCombinator).toBe(true)
			})

			test('should parse adjacent sibling combinator (+)', () => {
				const { arena, rootNode, source } = parseSelectorInternal('h1 + p')

				expect(rootNode).not.toBeNull()
				if (!rootNode) {
					return
				}

				const selectorWrapper = arena.get_first_child(rootNode)
				const children = getChildren(arena, source, selectorWrapper)

				const hasCombinator = children.some((child) => {
					const type = arena.get_type(child)
					if (type === COMBINATOR) {
						return getNodeText(arena, source, child).includes('+')
					}
					return false
				})
				expect(hasCombinator).toBe(true)
			})

			test('should parse general sibling combinator (~)', () => {
				const { arena, rootNode, source } = parseSelectorInternal('h1 ~ p')

				expect(rootNode).not.toBeNull()
				if (!rootNode) {
					return
				}

				const selectorWrapper = arena.get_first_child(rootNode)
				const children = getChildren(arena, source, selectorWrapper)

				const hasCombinator = children.some((child) => {
					const type = arena.get_type(child)
					if (type === COMBINATOR) {
						return getNodeText(arena, source, child).includes('~')
					}
					return false
				})
				expect(hasCombinator).toBe(true)
			})
		})

		describe('Where a complex selector ends (trailing whitespace, comments, commas)', () => {
			// Each entry: input -> text of every SELECTOR in the list and of its components, in order
			type Expected = Array<{ selector: string; components: string[] }>
			const cases: Array<[string, Expected]> = [
				['a ', [{ selector: 'a', components: ['a'] }]],
				['a  ', [{ selector: 'a', components: ['a'] }]],
				['a /* c */', [{ selector: 'a', components: ['a'] }]],
				[
					'a,b',
					[
						{ selector: 'a', components: ['a'] },
						{ selector: 'b', components: ['b'] },
					],
				],
				['a, ', [{ selector: 'a', components: ['a'] }]],
				// Whitespace/comments before a comma separate selectors; they are not a descendant combinator
				[
					'a , b',
					[
						{ selector: 'a', components: ['a'] },
						{ selector: 'b', components: ['b'] },
					],
				],
				[
					'a /* c */ , b',
					[
						{ selector: 'a', components: ['a'] },
						{ selector: 'b', components: ['b'] },
					],
				],
				[
					'a\n,\n  b',
					[
						{ selector: 'a', components: ['a'] },
						{ selector: 'b', components: ['b'] },
					],
				],
				['a ,', [{ selector: 'a', components: ['a'] }]],
				[
					'.a.b , #c:hover ',
					[
						{ selector: '.a.b', components: ['.a', '.b'] },
						{ selector: '#c:hover', components: ['#c', ':hover'] },
					],
				],
				[
					'a b , c > d',
					[
						{ selector: 'a b', components: ['a', ' ', 'b'] },
						{ selector: 'c > d', components: ['c', '>', 'd'] },
					],
				],
				['a b ', [{ selector: 'a b', components: ['a', ' ', 'b'] }]],
				['a  >  b ', [{ selector: 'a  >  b', components: ['a', '>', 'b'] }]],
				['a > b /* x */', [{ selector: 'a > b', components: ['a', '>', 'b'] }]],
				[
					'a:is(b , c) d',
					[{ selector: 'a:is(b , c) d', components: ['a', ':is(b , c)', ' ', 'd'] }],
				],
			]

			test.each(cases)('%j', (input, expected) => {
				const { arena, rootNode, source } = parseSelectorInternal(input)
				expect(rootNode).not.toBeNull()
				const actual = getChildren(arena, source, rootNode).map((selector) => ({
					selector: getNodeText(arena, source, selector),
					components: getChildren(arena, source, selector).map((c) =>
						getNodeText(arena, source, c),
					),
				}))
				expect(actual).toEqual(expected)
			})

			test('whitespace before a comma inside :is() is not a combinator either', () => {
				const { arena, rootNode, source } = parseSelectorInternal('a:is(b , c) d')
				const [selector] = getChildren(arena, source, rootNode)
				const pseudo = getChildren(arena, source, selector)[1]
				const [list] = getChildren(arena, source, pseudo)
				const inner = getChildren(arena, source, list).map((sel) =>
					getChildren(arena, source, sel).map((c) => getNodeText(arena, source, c)),
				)
				expect(inner).toEqual([['b'], ['c']])
			})

			test.each(['a , b', 'a/* c */, b', 'a\t\n, b'])(
				'a selector before a comma never ends with a COMBINATOR node: %j',
				(input) => {
					const { arena, rootNode, source } = parseSelectorInternal(input)
					const [first] = getChildren(arena, source, rootNode)
					const types = getChildren(arena, source, first).map((c) => arena.get_type(c))
					expect(types).not.toContain(COMBINATOR)
				},
			)

			test('a selector after a comma keeps its line and column across newlines', () => {
				const { arena, rootNode, source } = parseSelectorInternal('a\n,\n  b')
				const selectors = getChildren(arena, source, rootNode)
				expect(selectors).toHaveLength(2)
				const second = selectors[1]
				expect(getNodeText(arena, source, second)).toBe('b')
				expect(arena.get_start_line(second)).toBe(3)
				expect(arena.get_start_column(second)).toBe(3)
			})

			test('the list node spans the whole input including trailing whitespace', () => {
				const { arena, rootNode, source } = parseSelectorInternal('a ')
				expect(getNodeText(arena, source, rootNode!)).toBe(source)
			})
		})

		describe('Selector lists (comma-separated)', () => {
			test('should parse selector list with two selectors', () => {
				const { arena, rootNode, source } = parseSelectorInternal('div, p')

				expect(rootNode).not.toBeNull()
				if (!rootNode) {
					return
				}

				// Root is NODE_SELECTOR_LIST
				expect(arena.get_type(rootNode)).toBe(SELECTOR_LIST)

				// List contains the two selectors
				const children = getChildren(arena, source, rootNode)
				expect(children).toHaveLength(2)
			})

			test('should parse selector list with three selectors', () => {
				const { arena, rootNode, source } = parseSelectorInternal('h1, h2, h3')

				expect(rootNode).not.toBeNull()
				if (!rootNode) {
					return
				}

				// Root is NODE_SELECTOR_LIST
				expect(arena.get_type(rootNode)).toBe(SELECTOR_LIST)

				// List contains the three selectors
				const children = getChildren(arena, source, rootNode)
				expect(children).toHaveLength(3)
			})

			test('should parse complex selector list', () => {
				const { arena, rootNode, source } = parseSelectorInternal(
					'div.container, .wrapper > p, #app',
				)

				expect(rootNode).not.toBeNull()
				if (!rootNode) {
					return
				}

				// Root is NODE_SELECTOR_LIST
				expect(arena.get_type(rootNode)).toBe(SELECTOR_LIST)

				// List contains 3 NODE_SELECTOR wrappers: div.container, .wrapper > p, #app
				const children = getChildren(arena, source, rootNode)
				expect(children).toHaveLength(3)
			})

			test('should parse selector list with comments between selectors', () => {
				const selector_list = parse_selector_list('a, b, /* comment */ c, d')
				expect(selector_list.children).toHaveLength(4)
				expect(selector_list.children[0].type).toBe(SELECTOR)
				expect(selector_list.children[1].type).toBe(SELECTOR)
				expect(selector_list.children[2].type).toBe(SELECTOR)
				expect(selector_list.children[3].type).toBe(SELECTOR)
			})

			test('should parse selector list with comments after commas', () => {
				const selector_list = parse_selector_list('a,/* comment */b,/* another */c')
				expect(selector_list.children).toHaveLength(3)
				expect(selector_list.children[0].type).toBe(SELECTOR)
				expect(selector_list.children[1].type).toBe(SELECTOR)
				expect(selector_list.children[2].type).toBe(SELECTOR)
			})

			test('should parse selector with comments around descending combinator', () => {
				const selector_list = parse_selector_list('a /* comment */ /*comment */ b')
				expect(selector_list.children).toHaveLength(1)
				const selector = selector_list.children[0] as Selector
				expect(selector.type).toBe(SELECTOR)
				expect(selector.text).toBe('a /* comment */ /*comment */ b')
				expect(selector.children.map((child) => child.type)).toEqual([
					TYPE_SELECTOR,
					COMBINATOR,
					TYPE_SELECTOR,
				])
			})

			test('should parse selector with comments around child combinator', () => {
				const selector_list = parse_selector_list('a /* comment */ > /*comment */ b')
				expect(selector_list.children).toHaveLength(1)
				const selector = selector_list.children[0] as Selector
				expect(selector.type).toBe(SELECTOR)
				expect(selector.text).toBe('a /* comment */ > /*comment */ b')
				expect(selector.children.map((child) => child.type)).toEqual([
					TYPE_SELECTOR,
					COMBINATOR,
					TYPE_SELECTOR,
				])
			})

			test('should parse selector with comments around sibling combinator', () => {
				const selector_list = parse_selector_list('a /* comment */ + /*comment */ b')
				expect(selector_list.children).toHaveLength(1)
				const selector = selector_list.children[0] as Selector
				expect(selector.type).toBe(SELECTOR)
				expect(selector.text).toBe('a /* comment */ + /*comment */ b')
				expect(selector.children.map((child) => child.type)).toEqual([
					TYPE_SELECTOR,
					COMBINATOR,
					TYPE_SELECTOR,
				])
			})

			test('should parse selector with comments around adjecent sibling combinator', () => {
				const selector_list = parse_selector_list('a /* comment */ ~ /*comment */ b')
				expect(selector_list.children).toHaveLength(1)
				const selector = selector_list.children[0] as Selector
				expect(selector.type).toBe(SELECTOR)
				expect(selector.text).toBe('a /* comment */ ~ /*comment */ b')
				expect(selector.children.map((child) => child.type)).toEqual([
					TYPE_SELECTOR,
					COMBINATOR,
					TYPE_SELECTOR,
				])
			})
		})

		describe('Complex selectors', () => {
			test('should parse navigation selector', () => {
				const { arena, rootNode } = parseSelectorInternal('nav > ul > li > a')

				expect(rootNode).not.toBeNull()
				if (!rootNode) {
					return
				}

				// Root is NODE_SELECTOR_LIST
				expect(arena.get_type(rootNode)).toBe(SELECTOR_LIST)
			})

			test('should parse form selector', () => {
				const { arena, rootNode } = parseSelectorInternal('form input[type="text"]:focus')

				expect(rootNode).not.toBeNull()
				if (!rootNode) {
					return
				}

				// Should parse without errors
				expect(arena.get_type(rootNode)).toBeDefined()
			})

			test('should parse complex nesting selector', () => {
				const { arena, rootNode } = parseSelectorInternal('.parent .child:hover::before')

				expect(rootNode).not.toBeNull()
				if (!rootNode) {
					return
				}

				expect(arena.get_type(rootNode)).toBeDefined()
			})

			test('should parse multiple combinators', () => {
				const { arena, rootNode, source } = parseSelectorInternal('div > .container + p ~ span')

				expect(rootNode).not.toBeNull()
				if (!rootNode) {
					return
				}

				const selectorWrapper = arena.get_first_child(rootNode)
				const children = getChildren(arena, source, selectorWrapper)

				const combinators = children.filter((child) => {
					return arena.get_type(child) === COMBINATOR
				})

				expect(combinators.length).toBeGreaterThan(0)
			})
		})

		describe('Modern CSS selectors', () => {
			test('should parse :where() pseudo-class', () => {
				const { arena, rootNode, source } = parseSelectorInternal(':where(article, section)')

				expect(rootNode).not.toBeNull()
				if (!rootNode) {
					return
				}

				// Root is NODE_SELECTOR_LIST
				expect(arena.get_type(rootNode)).toBe(SELECTOR_LIST)

				const selectorWrapper = arena.get_first_child(rootNode)
				expect(arena.get_type(selectorWrapper)).toBe(SELECTOR)

				const child = arena.get_first_child(selectorWrapper)
				expect(arena.get_type(child)).toBe(PSEUDO_CLASS_SELECTOR)
				expect(getNodeContent(arena, source, child)).toBe('where')
			})

			test('should parse :has(a) pseudo-class', () => {
				const root = parse_selector_list('div:has(a)')

				expect(root.first_child?.type).toBe(SELECTOR)
				expect((root.first_child! as Selector).children).toHaveLength(2)
				const [_, has] = (root.first_child! as Selector).children

				expect(has.type).toBe(PSEUDO_CLASS_SELECTOR)
				expect(has.text).toBe(':has(a)')

				// Check children of :has() - should contain selector list with > combinator and p type selector
				expect((has as PseudoClassSelector).has_children).toBe(true)
				const selectorList = has.first_child!
				expect(selectorList.type).toBe(SELECTOR_LIST)

				// Selector list contains one selector
				const selector = selectorList.first_child! as Selector
				expect(selector.type).toBe(SELECTOR)

				const selectorParts = selector.children
				expect(selectorParts).toHaveLength(1)
				expect(selectorParts[0].type).toBe(TYPE_SELECTOR)
				expect(selectorParts[0].text).toBe('a')
			})

			test('should parse :has(> p) pseudo-class', () => {
				const root = parse_selector_list('div:has(> p)')

				expect(root.first_child?.type).toBe(SELECTOR)
				expect((root.first_child! as Selector).children).toHaveLength(2)
				const [div, has] = (root.first_child! as Selector).children
				expect(div.type).toBe(TYPE_SELECTOR)
				expect(div.text).toBe('div')

				expect(has.type).toBe(PSEUDO_CLASS_SELECTOR)
				expect(has.text).toBe(':has(> p)')

				// Check children of :has() - should contain selector list with > combinator and p type selector
				expect((has as PseudoClassSelector).has_children).toBe(true)
				const selectorList = has.first_child!
				expect(selectorList.type).toBe(SELECTOR_LIST)

				// Selector list contains one selector
				const selector = selectorList.first_child! as Selector
				expect(selector.type).toBe(SELECTOR)

				const selectorParts = selector.children
				expect(selectorParts).toHaveLength(2)
				expect(selectorParts[0].type).toBe(COMBINATOR)
				expect(selectorParts[0].text).toBe('>')
				expect(selectorParts[1].type).toBe(TYPE_SELECTOR)
				expect(selectorParts[1].text).toBe('p')
			})

			test('should parse :has() with adjacent sibling combinator (+)', () => {
				const root = parse_selector_list('div:has(+ p)')
				const has = (root.first_child! as Selector).children[1]
				const selectorList = has.first_child!
				const selector = selectorList.first_child! as Selector
				const parts = selector.children

				expect(parts).toHaveLength(2)
				expect(parts[0].type).toBe(COMBINATOR)
				expect(parts[0].text).toBe('+')
				expect(parts[1].type).toBe(TYPE_SELECTOR)
				expect(parts[1].text).toBe('p')
			})

			test('should parse :has() with general sibling combinator (~)', () => {
				const root = parse_selector_list('div:has(~ p)')
				const has = (root.first_child! as Selector).children[1]
				const selectorList = has.first_child!
				const selector = selectorList.first_child! as Selector
				const parts = selector.children

				expect(parts).toHaveLength(2)
				expect(parts[0].type).toBe(COMBINATOR)
				expect(parts[0].text).toBe('~')
				expect(parts[1].type).toBe(TYPE_SELECTOR)
				expect(parts[1].text).toBe('p')
			})

			test('should parse :has() with descendant selector (no combinator)', () => {
				const root = parse_selector_list('div:has(p)')
				const has = (root.first_child! as Selector).children[1]
				const selectorList = has.first_child!
				const selector = selectorList.first_child! as Selector

				expect(selector.children).toHaveLength(1)
				expect(selector.children[0].type).toBe(TYPE_SELECTOR)
				expect(selector.children[0].text).toBe('p')
			})

			test('should parse :has() with multiple selectors', () => {
				const root = parse_selector_list('div:has(> p, + span)')
				const has = (root.first_child! as Selector).children[1]

				// Should have 2 selector children (selector list with 2 items)
				expect((has as PseudoClassSelector).children).toHaveLength(1) // Selector list
				const selectorList = has.first_child!
				expect((selectorList as SelectorList).children).toHaveLength(2) // Two selectors in the list

				// First selector: > p
				const firstSelector = (selectorList as SelectorList).children[0]
				expect((firstSelector as Selector).children).toHaveLength(2)
				expect((firstSelector as Selector).children[0].text).toBe('>')
				expect((firstSelector as Selector).children[1].text).toBe('p')

				// Second selector: + span
				const secondSelector = (selectorList as SelectorList).children[1]
				expect((secondSelector as Selector).children).toHaveLength(2)
				expect((secondSelector as Selector).children[0].text).toBe('+')
				expect((secondSelector as Selector).children[1].text).toBe('span')
			})

			test('should handle empty :has()', () => {
				const root = parse_selector_list('div:has()')
				const has = (root.first_child! as Selector).children[1]

				expect(has.type).toBe(PSEUDO_CLASS_SELECTOR)
				expect(has.text).toBe(':has()')
				expect((has as PseudoClassSelector).has_children).toBe(true) // Has function syntax (parentheses)
			})

			test('should parse nesting with ampersand', () => {
				const { arena, rootNode, source } = parseSelectorInternal('&.active')

				expect(rootNode).not.toBeNull()
				if (!rootNode) {
					return
				}

				const selectorWrapper = arena.get_first_child(rootNode)
				const children = getChildren(arena, source, selectorWrapper)
				expect(children).toHaveLength(2)
				expect(arena.get_type(children[0])).toBe(NESTING_SELECTOR)
				expect(arena.get_type(children[1])).toBe(CLASS_SELECTOR)
			})

			test('should parse nesting selector with descendant combinator as single selector', () => {
				const { arena, rootNode, source } = parseSelectorInternal('& span')

				expect(rootNode).not.toBeNull()
				if (!rootNode) {
					return
				}

				// Root is NODE_SELECTOR_LIST
				expect(arena.get_type(rootNode)).toBe(SELECTOR_LIST)

				// Should have only ONE selector, not two
				const selectorWrappers = getChildren(arena, source, rootNode)
				expect(selectorWrappers).toHaveLength(1)

				// The single selector should have 3 children: &, combinator (space), span
				const selectorWrapper = selectorWrappers[0]
				const children = getChildren(arena, source, selectorWrapper)
				expect(children).toHaveLength(3)
				expect(arena.get_type(children[0])).toBe(NESTING_SELECTOR)
				expect(arena.get_type(children[1])).toBe(COMBINATOR)
				expect(arena.get_type(children[2])).toBe(TYPE_SELECTOR)
				expect(getNodeText(arena, source, children[2])).toBe('span')
			})

			test('should parse nesting selector with child combinator as single selector', () => {
				const { arena, rootNode, source } = parseSelectorInternal('& > div')

				expect(rootNode).not.toBeNull()
				if (!rootNode) {
					return
				}

				// Should have only ONE selector, not two
				const selectorWrappers = getChildren(arena, source, rootNode)
				expect(selectorWrappers).toHaveLength(1)

				// The single selector should have 3 children: &, combinator (>), div
				const selectorWrapper = selectorWrappers[0]
				const children = getChildren(arena, source, selectorWrapper)
				expect(children).toHaveLength(3)
				expect(arena.get_type(children[0])).toBe(NESTING_SELECTOR)
				expect(arena.get_type(children[1])).toBe(COMBINATOR)
				expect(getNodeText(arena, source, children[1]).trim()).toBe('>')
				expect(arena.get_type(children[2])).toBe(TYPE_SELECTOR)
				expect(getNodeText(arena, source, children[2])).toBe('div')
			})
		})

		describe('Relaxed nesting (CSS Nesting Module Level 1)', () => {
			test('should parse selector starting with child combinator', () => {
				const { arena, rootNode, source } = parseSelectorInternal('> a')

				expect(rootNode).not.toBeNull()
				if (!rootNode) {
					return
				}

				// Should have one selector
				const selectorWrappers = getChildren(arena, source, rootNode)
				expect(selectorWrappers).toHaveLength(1)

				// The selector should have 2 children: combinator (>) and type selector (a)
				const selectorWrapper = selectorWrappers[0]
				const children = getChildren(arena, source, selectorWrapper)
				expect(children).toHaveLength(2)
				expect(arena.get_type(children[0])).toBe(COMBINATOR)
				expect(getNodeText(arena, source, children[0]).trim()).toBe('>')
				expect(arena.get_type(children[1])).toBe(TYPE_SELECTOR)
				expect(getNodeText(arena, source, children[1])).toBe('a')
			})

			test('should parse selector starting with next-sibling combinator', () => {
				const { arena, rootNode, source } = parseSelectorInternal('+ div')

				expect(rootNode).not.toBeNull()
				if (!rootNode) {
					return
				}

				const selectorWrappers = getChildren(arena, source, rootNode)
				expect(selectorWrappers).toHaveLength(1)

				const selectorWrapper = selectorWrappers[0]
				const children = getChildren(arena, source, selectorWrapper)
				expect(children).toHaveLength(2)
				expect(arena.get_type(children[0])).toBe(COMBINATOR)
				expect(getNodeText(arena, source, children[0]).trim()).toBe('+')
				expect(arena.get_type(children[1])).toBe(TYPE_SELECTOR)
				expect(getNodeText(arena, source, children[1])).toBe('div')
			})

			test('should parse selector starting with subsequent-sibling combinator', () => {
				const { arena, rootNode, source } = parseSelectorInternal('~ span')

				expect(rootNode).not.toBeNull()
				if (!rootNode) {
					return
				}

				const selectorWrappers = getChildren(arena, source, rootNode)
				expect(selectorWrappers).toHaveLength(1)

				const selectorWrapper = selectorWrappers[0]
				const children = getChildren(arena, source, selectorWrapper)
				expect(children).toHaveLength(2)
				expect(arena.get_type(children[0])).toBe(COMBINATOR)
				expect(getNodeText(arena, source, children[0]).trim()).toBe('~')
				expect(arena.get_type(children[1])).toBe(TYPE_SELECTOR)
				expect(getNodeText(arena, source, children[1])).toBe('span')
			})

			test('should parse complex selector after leading combinator', () => {
				const { arena, rootNode, source } = parseSelectorInternal('> a.link#nav[href]:hover')

				expect(rootNode).not.toBeNull()
				if (!rootNode) {
					return
				}

				const selectorWrappers = getChildren(arena, source, rootNode)
				expect(selectorWrappers).toHaveLength(1)

				const selectorWrapper = selectorWrappers[0]
				const children = getChildren(arena, source, selectorWrapper)

				// Should have: combinator (>), type (a), class (.link), id (#nav), attribute ([href]), pseudo-class (:hover)
				expect(children.length).toBeGreaterThanOrEqual(6)
				expect(arena.get_type(children[0])).toBe(COMBINATOR)
				expect(getNodeText(arena, source, children[0]).trim()).toBe('>')
				expect(arena.get_type(children[1])).toBe(TYPE_SELECTOR)
				expect(getNodeText(arena, source, children[1])).toBe('a')
				expect(arena.get_type(children[2])).toBe(CLASS_SELECTOR)
				expect(getNodeText(arena, source, children[2])).toBe('.link')
				expect(arena.get_type(children[3])).toBe(ID_SELECTOR)
				expect(getNodeText(arena, source, children[3])).toBe('#nav')
				expect(arena.get_type(children[4])).toBe(ATTRIBUTE_SELECTOR)
				expect(arena.get_type(children[5])).toBe(PSEUDO_CLASS_SELECTOR)
			})

			test('should parse multiple selectors with leading combinators', () => {
				const { arena, rootNode, source } = parseSelectorInternal('> a, ~ span, + div')

				expect(rootNode).not.toBeNull()
				if (!rootNode) {
					return
				}

				// Should have three selectors
				const selectorWrappers = getChildren(arena, source, rootNode)
				expect(selectorWrappers).toHaveLength(3)

				// First selector: > a
				let children = getChildren(arena, source, selectorWrappers[0])
				expect(children).toHaveLength(2)
				expect(arena.get_type(children[0])).toBe(COMBINATOR)
				expect(getNodeText(arena, source, children[0]).trim()).toBe('>')
				expect(arena.get_type(children[1])).toBe(TYPE_SELECTOR)
				expect(getNodeText(arena, source, children[1])).toBe('a')

				// Second selector: ~ span
				children = getChildren(arena, source, selectorWrappers[1])
				expect(children).toHaveLength(2)
				expect(arena.get_type(children[0])).toBe(COMBINATOR)
				expect(getNodeText(arena, source, children[0]).trim()).toBe('~')
				expect(arena.get_type(children[1])).toBe(TYPE_SELECTOR)
				expect(getNodeText(arena, source, children[1])).toBe('span')

				// Third selector: + div
				children = getChildren(arena, source, selectorWrappers[2])
				expect(children).toHaveLength(2)
				expect(arena.get_type(children[0])).toBe(COMBINATOR)
				expect(getNodeText(arena, source, children[0]).trim()).toBe('+')
				expect(arena.get_type(children[1])).toBe(TYPE_SELECTOR)
				expect(getNodeText(arena, source, children[1])).toBe('div')
			})

			test('should parse leading combinator with whitespace', () => {
				const { arena, rootNode, source } = parseSelectorInternal('>   a')

				expect(rootNode).not.toBeNull()
				if (!rootNode) {
					return
				}

				const selectorWrappers = getChildren(arena, source, rootNode)
				expect(selectorWrappers).toHaveLength(1)

				const selectorWrapper = selectorWrappers[0]
				const children = getChildren(arena, source, selectorWrapper)
				expect(children).toHaveLength(2)
				expect(arena.get_type(children[0])).toBe(COMBINATOR)
				expect(getNodeText(arena, source, children[0]).trim()).toBe('>')
				expect(arena.get_type(children[1])).toBe(TYPE_SELECTOR)
				expect(getNodeText(arena, source, children[1])).toBe('a')
			})

			test('should parse selector with both leading and middle combinators', () => {
				const { arena, rootNode, source } = parseSelectorInternal('> div span')

				expect(rootNode).not.toBeNull()
				if (!rootNode) {
					return
				}

				const selectorWrappers = getChildren(arena, source, rootNode)
				expect(selectorWrappers).toHaveLength(1)

				const selectorWrapper = selectorWrappers[0]
				const children = getChildren(arena, source, selectorWrapper)

				// Should have: combinator (>), type (div), combinator (descendant), type (span)
				expect(children).toHaveLength(4)
				expect(arena.get_type(children[0])).toBe(COMBINATOR)
				expect(getNodeText(arena, source, children[0]).trim()).toBe('>')
				expect(arena.get_type(children[1])).toBe(TYPE_SELECTOR)
				expect(getNodeText(arena, source, children[1])).toBe('div')
				expect(arena.get_type(children[2])).toBe(COMBINATOR)
				expect(arena.get_type(children[3])).toBe(TYPE_SELECTOR)
				expect(getNodeText(arena, source, children[3])).toBe('span')
			})
		})

		describe('An+B Expressions (from :nth-child, :nth-of-type, etc.)', () => {
			describe('Simple integers (b only)', () => {
				test(':nth-child(3)', () => {
					const root = parse_selector_list(':nth-child(3)')
					const pseudoClass = root.first_child!.first_child!
					const nthNode = pseudoClass.first_child! as NthSelector
					expect(nthNode.type).toBe(NTH_SELECTOR)
					expect(nthNode.nth_a).toBeNull()
					expect(nthNode.nth_b).toBe('3')
				})

				test(':nth-child(-5)', () => {
					const root = parse_selector_list(':nth-child(-5)')
					const pseudoClass = root.first_child!.first_child!
					const nthNode = pseudoClass.first_child! as NthSelector
					expect(nthNode.nth_a).toBeNull()
					expect(nthNode.nth_b).toBe('-5')
				})

				test(':nth-child(0)', () => {
					const root = parse_selector_list(':nth-child(0)')
					const pseudoClass = root.first_child!.first_child!
					const nthNode = pseudoClass.first_child! as NthSelector
					expect(nthNode.nth_a).toBeNull()
					expect(nthNode.nth_b).toBe('0')
				})
			})

			describe('Keywords', () => {
				test('odd keyword', () => {
					const root = parse_selector_list(':nth-child(odd)')
					const pseudoClass = root.first_child!.first_child!
					const nthNode = pseudoClass.first_child! as NthSelector
					expect(nthNode.nth_a).toBe('odd')
					expect(nthNode.nth_b).toBeNull()
				})

				test('even keyword', () => {
					const root = parse_selector_list(':nth-child(even)')
					const pseudoClass = root.first_child!.first_child!
					const nthNode = pseudoClass.first_child! as NthSelector
					expect(nthNode.nth_a).toBe('even')
					expect(nthNode.nth_b).toBeNull()
				})
			})

			describe('Just n (a only)', () => {
				test('n', () => {
					const root = parse_selector_list(':nth-child(n)')
					const pseudoClass = root.first_child!.first_child!
					const nthNode = pseudoClass.first_child! as NthSelector
					expect(nthNode.nth_a).toBe('n')
					expect(nthNode.nth_b).toBeNull()
				})

				test('+n', () => {
					const root = parse_selector_list(':nth-child(+n)')
					const pseudoClass = root.first_child!.first_child!
					const nthNode = pseudoClass.first_child! as NthSelector
					expect(nthNode.nth_a).toBe('+n')
					expect(nthNode.nth_b).toBeNull()
				})

				test('-n', () => {
					const root = parse_selector_list(':nth-child(-n)')
					const pseudoClass = root.first_child!.first_child!
					const nthNode = pseudoClass.first_child! as NthSelector
					expect(nthNode.nth_a).toBe('-n')
					expect(nthNode.nth_b).toBeNull()
				})
			})

			describe('Dimension tokens (An)', () => {
				test('2n', () => {
					const root = parse_selector_list(':nth-child(2n)')
					const pseudoClass = root.first_child!.first_child!
					const nthNode = pseudoClass.first_child! as NthSelector
					expect(nthNode.nth_a).toBe('2n')
					expect(nthNode.nth_b).toBeNull()
				})

				test('-3n', () => {
					const root = parse_selector_list(':nth-child(-3n)')
					const pseudoClass = root.first_child!.first_child!
					const nthNode = pseudoClass.first_child! as NthSelector
					expect(nthNode.nth_a).toBe('-3n')
					expect(nthNode.nth_b).toBeNull()
				})

				test('+5n', () => {
					const root = parse_selector_list(':nth-child(+5n)')
					const pseudoClass = root.first_child!.first_child!
					const nthNode = pseudoClass.first_child! as NthSelector
					expect(nthNode.nth_a).toBe('+5n')
					expect(nthNode.nth_b).toBeNull()
				})
			})

			describe('An+B expressions', () => {
				test('2n+1', () => {
					const root = parse_selector_list(':nth-child(2n+1)')
					const pseudoClass = root.first_child!.first_child!
					const nthNode = pseudoClass.first_child! as NthSelector
					expect(nthNode.nth_a).toBe('2n')
					expect(nthNode.nth_b).toBe('+1')
				})

				test('3n+5', () => {
					const root = parse_selector_list(':nth-child(3n+5)')
					const pseudoClass = root.first_child!.first_child!
					const nthNode = pseudoClass.first_child! as NthSelector
					expect(nthNode.nth_a).toBe('3n')
					expect(nthNode.nth_b).toBe('+5')
				})

				test('n+0', () => {
					const root = parse_selector_list(':nth-child(n+0)')
					const pseudoClass = root.first_child!.first_child!
					const nthNode = pseudoClass.first_child! as NthSelector
					expect(nthNode.nth_a).toBe('n')
					expect(nthNode.nth_b).toBe('+0')
				})
			})

			describe('An-B expressions', () => {
				test('2n-1', () => {
					const root = parse_selector_list(':nth-child(2n-1)')
					const pseudoClass = root.first_child!.first_child!
					const nthNode = pseudoClass.first_child! as NthSelector
					expect(nthNode.nth_a).toBe('2n')
					expect(nthNode.nth_b).toBe('-1')
				})

				test('3n-5', () => {
					const root = parse_selector_list(':nth-child(3n-5)')
					const pseudoClass = root.first_child!.first_child!
					const nthNode = pseudoClass.first_child! as NthSelector
					expect(nthNode.nth_a).toBe('3n')
					expect(nthNode.nth_b).toBe('-5')
				})

				test('-n-1', () => {
					const root = parse_selector_list(':nth-child(-n-1)')
					const pseudoClass = root.first_child!.first_child!
					const nthNode = pseudoClass.first_child! as NthSelector
					expect(nthNode.nth_a).toBe('-n')
					expect(nthNode.nth_b).toBe('-1')
				})
			})

			describe('Whitespace handling', () => {
				test('2n + 1 with spaces', () => {
					const root = parse_selector_list(':nth-child(2n + 1)')
					const pseudoClass = root.first_child!.first_child!
					const nthNode = pseudoClass.first_child! as NthSelector
					expect(nthNode.nth_a).toBe('2n')
					expect(nthNode.nth_b).toBe('+1')
				})

				test('2n - 1 with spaces', () => {
					const root = parse_selector_list(':nth-child(2n - 1)')
					const pseudoClass = root.first_child!.first_child!
					const nthNode = pseudoClass.first_child! as NthSelector
					expect(nthNode.nth_a).toBe('2n')
					expect(nthNode.nth_b).toBe('-1')
				})
			})

			describe(':nth-of-type() with "of" syntax', () => {
				test(':nth-child(2n of .selector)', () => {
					const root = parse_selector_list(':nth-child(2n of .selector)')
					const pseudoClass = root.first_child!.first_child!
					const nthOfNode = pseudoClass.first_child!
					expect(nthOfNode.type).toBe(NTH_OF_SELECTOR)
					expect(nthOfNode.text).toBe('2n of .selector')

					// NTH_OF has two children: An+B and selector list
					expect((nthOfNode as unknown as WithChildren).children).toHaveLength(2)
					const anplusb = nthOfNode.first_child! as NthSelector
					expect(anplusb.type).toBe(NTH_SELECTOR)
					expect(anplusb.nth_a).toBe('2n')
					expect(anplusb.nth_b).toBeNull()

					// Second child is the selector list
					const selectorList = (nthOfNode as unknown as WithChildren).children[1]
					expect(selectorList.type).toBe(SELECTOR_LIST)
					const selector = selectorList.first_child! as Selector
					expect(selector.type).toBe(SELECTOR)
					expect(selector.first_child!.text).toBe('.selector')
				})

				test(':nth-child(1 of li)', () => {
					const root = parse_selector_list('ul:has(:nth-child(1 of li))')
					const nth = (root.first_child! as Selector).children[1]
					expect(nth.type).toBe(PSEUDO_CLASS_SELECTOR)
					expect(nth.text).toBe(':has(:nth-child(1 of li))')
				})

				test(':nth-child(1 /* test */ of /* test */ li)', () => {
					const input = ':nth-child(1 /* test */ of /* test */ li)'
					const root = parse_selector_list(input)
					const nth = root.first_child!.first_child
					expect(nth?.type).toBe(PSEUDO_CLASS_SELECTOR)
					expect(nth?.text).toBe(input)
					expect(nth?.first_child?.type).toBe(NTH_OF_SELECTOR)
					const nth_of = nth?.first_child
					expect(nth_of?.text).toBe('1 /* test */ of /* test */ li')
					expect((nth_of as unknown as WithChildren | null | undefined)?.children).toHaveLength(2)
					expect(
						(nth_of as unknown as WithChildren | null | undefined)?.children[0].type_name,
					).toBe('Nth')
					expect(
						(nth_of as unknown as WithChildren | null | undefined)?.children[1].type_name,
					).toBe('SelectorList')
				})

				test(':nth-child(3n OF .test)', () => {
					const input = ':nth-child(3n OF .test)'
					const root = parse_selector_list(input)
					const nth = root.first_child!.first_child
					expect(nth?.type).toBe(PSEUDO_CLASS_SELECTOR)
					expect(nth?.text).toBe(input)
					expect(nth?.first_child?.type).toBe(NTH_OF_SELECTOR)
					const nth_of = nth?.first_child
					expect(nth_of?.text).toBe('3n OF .test')
					expect((nth_of as unknown as WithChildren | null | undefined)?.children).toHaveLength(2)
				})
			})
		})

		describe(':lang() pseudo-class', () => {
			test(':lang("nl", "de")', () => {
				const root = parse_selector_list(':lang("nl", "de")')

				// Root is selector list
				expect(root.type).toBe(SELECTOR_LIST)

				// First selector in the list
				const selector = root.first_child! as Selector
				expect(selector.type).toBe(SELECTOR)

				// Selector has :lang() pseudo-class
				const langPseudoClass = selector.first_child! as PseudoClassSelector
				expect(langPseudoClass.type).toBe(PSEUDO_CLASS_SELECTOR)
				expect(langPseudoClass.text).toBe(':lang("nl", "de")')

				// :lang() has 3 children - 2 language identifiers and the comma between them
				expect(langPseudoClass.has_children).toBe(true)
				expect(langPseudoClass.children).toHaveLength(3)
				expect(langPseudoClass.children[1].type).toBe(OPERATOR)
				expect(langPseudoClass.children[1].text).toBe(',')

				// First language identifier: "nl"
				const lang1 = langPseudoClass.children[0]
				expect(lang1.type).toBe(LANG_SELECTOR)
				expect(lang1.text).toBe('"nl"')

				// Second language identifier: "de"
				const lang2 = langPseudoClass.children[2]
				expect(lang2.type).toBe(LANG_SELECTOR)
				expect(lang2.text).toBe('"de"')
			})

			test(':lang(en, fr) with unquoted identifiers', () => {
				const root = parse_selector_list(':lang(en, fr)')

				const selector = root.first_child! as Selector
				const langPseudoClass = selector.first_child! as PseudoClassSelector

				expect(langPseudoClass.type).toBe(PSEUDO_CLASS_SELECTOR)
				expect(langPseudoClass.text).toBe(':lang(en, fr)')

				// :lang() has 3 children - 2 language identifiers and the comma between them
				expect(langPseudoClass.children).toHaveLength(3)
				expect(langPseudoClass.children[1].type).toBe(OPERATOR)

				// First language identifier: en
				const lang1 = langPseudoClass.children[0]
				expect(lang1.type).toBe(LANG_SELECTOR)
				expect(lang1.text).toBe('en')

				// Second language identifier: fr
				const lang2 = langPseudoClass.children[2]
				expect(lang2.type).toBe(LANG_SELECTOR)
				expect(lang2.text).toBe('fr')
			})

			test(':lang(en-US) single language with hyphen', () => {
				const root = parse_selector_list(':lang(en-US)')

				const selector = root.first_child! as Selector
				const langPseudoClass = selector.first_child! as PseudoClassSelector

				expect(langPseudoClass.type).toBe(PSEUDO_CLASS_SELECTOR)
				expect(langPseudoClass.text).toBe(':lang(en-US)')

				// :lang() has 1 child - single language identifier
				expect(langPseudoClass.children).toHaveLength(1)

				const lang1 = langPseudoClass.children[0]
				expect(lang1.type).toBe(LANG_SELECTOR)
				expect(lang1.text).toBe('en-US')
			})

			test(':lang("*-Latn") wildcard pattern', () => {
				const root = parse_selector_list(':lang("*-Latn")')

				const selector = root.first_child! as Selector
				const langPseudoClass = selector.first_child! as PseudoClassSelector

				expect(langPseudoClass.type).toBe(PSEUDO_CLASS_SELECTOR)
				expect(langPseudoClass.text).toBe(':lang("*-Latn")')

				// :lang() has 1 child - wildcard language identifier
				expect(langPseudoClass.children).toHaveLength(1)

				const lang1 = langPseudoClass.children[0]
				expect(lang1.type).toBe(LANG_SELECTOR)
				expect(lang1.text).toBe('"*-Latn"')
			})

			test(':lang(\\*-Latn) with escaped wildcard', () => {
				const root = parse_selector_list(':lang(\\*-Latn)')

				const selector = root.first_child! as Selector
				const langPseudoClass = selector.first_child! as PseudoClassSelector
				expect(langPseudoClass.type).toBe(PSEUDO_CLASS_SELECTOR)
				expect(langPseudoClass.text).toBe(':lang(\\*-Latn)')
				expect(langPseudoClass.child_count).toBe(1)

				const lang1 = langPseudoClass.first_child!
				expect(lang1.type).toBe(LANG_SELECTOR)
				expect(lang1.text).toBe('\\*-Latn')
			})
		})

		describe(':is() and :where() pseudo-classes', () => {
			test(':is(a, b)', () => {
				const root = parse_selector_list(':is(a, b)')

				// Root is selector list
				expect(root.type).toBe(SELECTOR_LIST)

				// First selector in the list
				const selector = root.first_child!
				expect(selector.type).toBe(SELECTOR)

				// Selector has :is() pseudo-class
				const isPseudoClass = selector.first_child! as PseudoClassSelector
				expect(isPseudoClass.type).toBe(PSEUDO_CLASS_SELECTOR)
				expect(isPseudoClass.text).toBe(':is(a, b)')

				// :is() has 1 child: a selector list
				expect(isPseudoClass.child_count).toBe(1)
				const innerSelectorList = isPseudoClass.first_child! as unknown as SelectorList
				expect(innerSelectorList.type).toBe(SELECTOR_LIST)

				// The selector list has 2 children: selector for 'a' and selector for 'b'
				expect(innerSelectorList.children.length).toBe(2)

				// First selector: 'a'
				const selectorA = innerSelectorList.first_child
				expect(selectorA.type).toBe(SELECTOR)
				expect(selectorA.children).toHaveLength(1)
				expect(selectorA.children[0].type).toBe(TYPE_SELECTOR)
				expect(selectorA.children[0].text).toBe('a')

				// Second selector: 'b'
				const selectorB = selectorA.next_sibling as Selector
				expect(selectorB.type).toBe(SELECTOR)
				expect(selectorB.children).toHaveLength(1)
				expect(selectorB.children[0].type).toBe(TYPE_SELECTOR)
				expect(selectorB.children[0].text).toBe('b')
			})
		})

		describe('keyframes selectors', () => {
			test('simple percentage', () => {
				const root = parse_selector_list('50%')
				expect(root.type_name).toBe('SelectorList')
				expect(root.first_child?.type_name).toBe('Selector')
				expect(root.first_child?.text).toBe('50%')
				expect(root.first_child?.first_child?.type_name).toBe('Dimension')
			})
			test('fraction percentage', () => {
				const root = parse_selector_list('50.1%')
				expect(root.type_name).toBe('SelectorList')
				expect(root.first_child?.type_name).toBe('Selector')
				expect(root.first_child?.text).toBe('50.1%')
				expect(root.first_child?.first_child?.type_name).toBe('Dimension')
			})
			test('scientific percentage', () => {
				const root = parse_selector_list('50e1%')
				expect(root.type_name).toBe('SelectorList')
				expect(root.first_child?.type_name).toBe('Selector')
				expect(root.first_child?.text).toBe('50e1%')
				expect(root.first_child?.first_child?.type_name).toBe('Dimension')
			})
			test('from keyword', () => {
				const root = parse_selector_list('from')
				expect(root.type_name).toBe('SelectorList')
				expect(root.first_child?.type_name).toBe('Selector')
				expect(root.first_child?.text).toBe('from')
				expect(root.first_child?.first_child?.type_name).toBe('TypeSelector')
			})
			test('90%, to', () => {
				const root = parse_selector_list('90%, to')
				expect(root.type_name).toBe('SelectorList')
				expect(root.text).toBe('90%, to')

				const [percentage, to] = root.children
				expect(percentage.type_name).toBe('Selector')
				expect(percentage.text).toBe('90%')
				expect(percentage.first_child?.type_name).toBe('Dimension')

				expect(to.type_name).toBe('Selector')
				expect(to.text).toBe('to')
				expect(to.first_child?.type_name).toBe('TypeSelector')
			})
		})

		describe('Edge cases', () => {
			test('should parse selector with multiple spaces', () => {
				const { arena, rootNode, source } = parseSelectorInternal('div    p')

				expect(rootNode).not.toBeNull()
				if (!rootNode) {
					return
				}

				// Should collapse multiple spaces into single combinator
				const selectorWrapper = arena.get_first_child(rootNode)
				const children = getChildren(arena, source, selectorWrapper)
				expect(children.length).toBeGreaterThan(0)
			})

			test('should parse selector with tabs and newlines', () => {
				const { arena, rootNode, source } = parseSelectorInternal('div\t\n\tp')

				expect(rootNode).not.toBeNull()
				if (!rootNode) {
					return
				}

				const children = getChildren(arena, source, rootNode)
				expect(children.length).toBeGreaterThan(0)
			})

			test('should handle empty selector gracefully', () => {
				const { rootNode } = parseSelectorInternal('')

				// Empty selector returns null
				expect(rootNode).toBeNull()
			})

			test('should parse class with dashes and numbers', () => {
				const { arena, rootNode, source } = parseSelectorInternal('.my-class-123')

				expect(rootNode).not.toBeNull()
				if (!rootNode) {
					return
				}

				// Root is NODE_SELECTOR_LIST
				expect(arena.get_type(rootNode)).toBe(SELECTOR_LIST)

				const selectorWrapper = arena.get_first_child(rootNode)
				expect(arena.get_type(selectorWrapper)).toBe(SELECTOR)

				const child = arena.get_first_child(selectorWrapper)
				expect(arena.get_type(child)).toBe(CLASS_SELECTOR)
				expect(getNodeContent(arena, source, child)).toBe('.my-class-123')
			})

			test('should parse hyphenated element names', () => {
				const { arena, rootNode, source } = parseSelectorInternal('custom-element')

				expect(rootNode).not.toBeNull()
				if (!rootNode) {
					return
				}

				// Root is NODE_SELECTOR_LIST
				expect(arena.get_type(rootNode)).toBe(SELECTOR_LIST)

				const selectorWrapper = arena.get_first_child(rootNode)
				expect(arena.get_type(selectorWrapper)).toBe(SELECTOR)

				const child = arena.get_first_child(selectorWrapper)
				expect(arena.get_type(child)).toBe(TYPE_SELECTOR)
				expect(getNodeText(arena, source, child)).toBe('custom-element')
			})
		})

		describe('Real-world selectors', () => {
			test('should parse BEM selector', () => {
				const { arena, rootNode, source } = parseSelectorInternal('.block__element--modifier')

				expect(rootNode).not.toBeNull()
				if (!rootNode) {
					return
				}

				// Root is NODE_SELECTOR_LIST
				expect(arena.get_type(rootNode)).toBe(SELECTOR_LIST)

				const selectorWrapper = arena.get_first_child(rootNode)
				expect(arena.get_type(selectorWrapper)).toBe(SELECTOR)

				const child = arena.get_first_child(selectorWrapper)
				expect(arena.get_type(child)).toBe(CLASS_SELECTOR)
				expect(getNodeContent(arena, source, child)).toBe('.block__element--modifier')
			})

			test('should parse Bootstrap-style selector', () => {
				const { arena, rootNode, source } = parseSelectorInternal('.btn.btn-primary.btn-lg')

				expect(rootNode).not.toBeNull()
				if (!rootNode) {
					return
				}

				const selectorWrapper = arena.get_first_child(rootNode)
				const children = getChildren(arena, source, selectorWrapper)
				expect(children).toHaveLength(3)
				expect(arena.get_type(children[0])).toBe(CLASS_SELECTOR)
				expect(arena.get_type(children[1])).toBe(CLASS_SELECTOR)
				expect(arena.get_type(children[2])).toBe(CLASS_SELECTOR)
			})

			test('should parse table selector', () => {
				const { arena, rootNode } = parseSelectorInternal('table tbody tr:nth-child(odd) td')

				expect(rootNode).not.toBeNull()
				if (!rootNode) {
					return
				}

				// Should parse without errors
				expect(arena.get_type(rootNode)).toBeDefined()
			})

			test('should parse nth-of-type selector', () => {
				const { arena, rootNode, source } = parseSelectorInternal('p:nth-of-type(3)')

				expect(rootNode).not.toBeNull()
				if (!rootNode) {
					return
				}

				const selectorWrapper = arena.get_first_child(rootNode)
				const children = getChildren(arena, source, selectorWrapper)
				expect(children).toHaveLength(2)
				expect(arena.get_type(children[1])).toBe(PSEUDO_CLASS_SELECTOR)
				expect(getNodeContent(arena, source, children[1])).toBe('nth-of-type')
			})
		})

		describe('Namespace selectors', () => {
			test('should parse ns|* (namespace with universal selector)', () => {
				const result = parse_selector_list('ns|*')

				expect(result.type).toBe(SELECTOR_LIST)
				expect(result.text).toBe('ns|*')

				const selector = result.first_child
				expect(selector?.type).toBe(SELECTOR)
				expect(selector?.text).toBe('ns|*')

				const universal = selector?.first_child as UniversalSelector | null | undefined
				expect(universal?.type).toBe(UNIVERSAL_SELECTOR)
				expect(universal?.text).toBe('ns|*')
				expect(universal?.name).toBeNull()
				expect(universal?.namespace).toBe('ns')
			})

			test('should parse ns|div (namespace with type selector)', () => {
				const result = parse_selector_list('ns|div')

				expect(result.type).toBe(SELECTOR_LIST)
				expect(result.text).toBe('ns|div')

				const selector = result.first_child
				expect(selector?.type).toBe(SELECTOR)

				const typeSelector = selector?.first_child as TypeSelector | null | undefined
				expect(typeSelector?.type).toBe(TYPE_SELECTOR)
				expect(typeSelector?.text).toBe('ns|div')
				expect(typeSelector?.name).toBe('div')
				expect(typeSelector?.namespace).toBe('ns')
			})

			test('should parse *|* (any namespace with universal selector)', () => {
				const result = parse_selector_list('*|*')

				expect(result.type).toBe(SELECTOR_LIST)
				expect(result.text).toBe('*|*')

				const selector = result.first_child
				const universal = selector?.first_child as UniversalSelector | null | undefined
				expect(universal?.type).toBe(UNIVERSAL_SELECTOR)
				expect(universal?.text).toBe('*|*')
				expect(universal?.name).toBeNull()
				expect(universal?.namespace).toBe('*')
			})

			test('should parse *|div (any namespace with type selector)', () => {
				const result = parse_selector_list('*|div')

				expect(result.type).toBe(SELECTOR_LIST)
				expect(result.text).toBe('*|div')

				const selector = result.first_child
				const typeSelector = selector?.first_child as TypeSelector | null | undefined
				expect(typeSelector?.type).toBe(TYPE_SELECTOR)
				expect(typeSelector?.text).toBe('*|div')
				expect(typeSelector?.name).toBe('div')
				expect(typeSelector?.namespace).toBe('*')
			})

			test('should parse |* (empty namespace with universal selector)', () => {
				const result = parse_selector_list('|*')

				expect(result.type).toBe(SELECTOR_LIST)
				expect(result.text).toBe('|*')

				const selector = result.first_child
				const universal = selector?.first_child as UniversalSelector | null | undefined
				expect(universal?.type).toBe(UNIVERSAL_SELECTOR)
				expect(universal?.text).toBe('|*')
				expect(universal?.name).toBeNull()
				expect(universal?.namespace).toBe('')
			})

			test('should parse |div (empty namespace with type selector)', () => {
				const result = parse_selector_list('|div')

				expect(result.type).toBe(SELECTOR_LIST)
				expect(result.text).toBe('|div')

				const selector = result.first_child
				const typeSelector = selector?.first_child as TypeSelector | null | undefined
				expect(typeSelector?.type).toBe(TYPE_SELECTOR)
				expect(typeSelector?.text).toBe('|div')
				expect(typeSelector?.name).toBe('div')
				expect(typeSelector?.namespace).toBe('')
			})

			test('should parse namespace selector with class', () => {
				const result = parse_selector_list('ns|div.class')

				expect(result.type).toBe(SELECTOR_LIST)
				expect(result.text).toBe('ns|div.class')

				const selector = result.first_child
				const children = (selector as Selector | null)?.children || []
				expect(children.length).toBe(2)
				expect(children[0].type).toBe(TYPE_SELECTOR)
				expect(children[0].text).toBe('ns|div')
				expect((children[0] as TypeSelector).name).toBe('div')
				expect((children[0] as TypeSelector).namespace).toBe('ns')
				expect(children[1].type).toBe(CLASS_SELECTOR)
			})

			test('should parse namespace selector with ID', () => {
				const result = parse_selector_list('ns|*#id')

				expect(result.type).toBe(SELECTOR_LIST)
				expect(result.text).toBe('ns|*#id')

				const selector = result.first_child
				const children = (selector as Selector | null)?.children || []
				expect(children.length).toBe(2)
				expect(children[0].type).toBe(UNIVERSAL_SELECTOR)
				expect(children[0].text).toBe('ns|*')
				expect(children[1].type).toBe(ID_SELECTOR)
			})

			test('should parse namespace selector in complex selector', () => {
				const result = parse_selector_list('ns|div > *|span')

				expect(result.type).toBe(SELECTOR_LIST)
				expect(result.text).toBe('ns|div > *|span')

				const selector = result.first_child
				const children = (selector as Selector | null)?.children || []
				expect(children.length).toBe(3) // div, >, span
				expect(children[0].type).toBe(TYPE_SELECTOR)
				expect(children[0].text).toBe('ns|div')
				expect(children[1].type).toBe(COMBINATOR)
				expect(children[2].type).toBe(TYPE_SELECTOR)
				expect(children[2].text).toBe('*|span')
			})

			test('should parse namespace selector in selector list', () => {
				const result = parse_selector_list('ns|div, |span, *|p')

				expect(result.type).toBe(SELECTOR_LIST)
				expect(result.text).toBe('ns|div, |span, *|p')

				const selectors = result.children
				expect(selectors.length).toBe(3)

				const firstType = selectors[0].first_child as TypeSelector | null
				expect(firstType?.type).toBe(TYPE_SELECTOR)
				expect(firstType?.text).toBe('ns|div')
				expect(firstType?.name).toBe('div')
				expect(firstType?.namespace).toBe('ns')

				const secondType = selectors[1].first_child as TypeSelector | null
				expect(secondType?.type).toBe(TYPE_SELECTOR)
				expect(secondType?.text).toBe('|span')
				expect(secondType?.name).toBe('span')
				expect(secondType?.namespace).toBe('')

				const thirdType = selectors[2].first_child as TypeSelector | null
				expect(thirdType?.type).toBe(TYPE_SELECTOR)
				expect(thirdType?.text).toBe('*|p')
				expect(thirdType?.name).toBe('p')
				expect(thirdType?.namespace).toBe('*')
			})

			test('should parse namespace selector with attribute', () => {
				const result = parse_selector_list('ns|div[attr="value"]')

				expect(result.type).toBe(SELECTOR_LIST)
				expect(result.text).toBe('ns|div[attr="value"]')

				const selector = result.first_child
				const children = (selector as Selector | null)?.children || []
				expect(children.length).toBe(2)
				expect(children[0].type).toBe(TYPE_SELECTOR)
				expect((children[0] as TypeSelector).name).toBe('div')
				expect((children[0] as TypeSelector).namespace).toBe('ns')
				expect(children[1].type).toBe(ATTRIBUTE_SELECTOR)
			})

			test('should parse namespace selector with pseudo-class', () => {
				const result = parse_selector_list('ns|a:hover')

				expect(result.type).toBe(SELECTOR_LIST)
				expect(result.text).toBe('ns|a:hover')

				const selector = result.first_child
				const children = (selector as Selector | null)?.children || []
				expect(children.length).toBe(2)
				expect(children[0].type).toBe(TYPE_SELECTOR)
				expect((children[0] as TypeSelector).name).toBe('a')
				expect((children[0] as TypeSelector).namespace).toBe('ns')
				expect(children[1].type).toBe(PSEUDO_CLASS_SELECTOR)
			})

			test('should parse namespace with various identifiers', () => {
				const result = parse_selector_list('svg|rect')

				expect(result.type).toBe(SELECTOR_LIST)
				expect(result.text).toBe('svg|rect')

				const selector = result.first_child
				const typeSelector = selector?.first_child as TypeSelector | null | undefined
				expect(typeSelector?.type).toBe(TYPE_SELECTOR)
				expect(typeSelector?.text).toBe('svg|rect')
				expect(typeSelector?.name).toBe('rect')
				expect(typeSelector?.namespace).toBe('svg')
			})

			test('should parse long namespace identifier', () => {
				const result = parse_selector_list('myNamespace|element')

				expect(result.type).toBe(SELECTOR_LIST)
				expect(result.text).toBe('myNamespace|element')

				const selector = result.first_child
				const typeSelector = selector?.first_child as TypeSelector | null | undefined
				expect(typeSelector?.type).toBe(TYPE_SELECTOR)
				expect(typeSelector?.name).toBe('element')
				expect(typeSelector?.namespace).toBe('myNamespace')
			})

			test('should handle namespace in nested pseudo-class', () => {
				const result = parse_selector_list(':is(ns|div, *|span)')

				expect(result.type).toBe(SELECTOR_LIST)
				expect(result.text).toBe(':is(ns|div, *|span)')

				const selector = result.first_child
				const pseudo = selector?.first_child as PseudoClassSelector | null | undefined
				expect(pseudo?.type).toBe(PSEUDO_CLASS_SELECTOR)
				expect(pseudo?.name).toBe('is')

				// The content should contain namespace selectors
				const nestedList = pseudo?.first_child
				expect(nestedList?.type).toBe(SELECTOR_LIST)

				const nestedSelectors = (nestedList as SelectorList | null | undefined)?.children || []
				expect(nestedSelectors.length).toBe(2)

				const firstNestedType = nestedSelectors[0].first_child
				expect(firstNestedType?.type).toBe(TYPE_SELECTOR)
				expect(firstNestedType?.text).toBe('ns|div')

				const secondNestedType = nestedSelectors[1].first_child
				expect(secondNestedType?.type).toBe(TYPE_SELECTOR)
				expect(secondNestedType?.text).toBe('*|span')
			})
		})

		describe('API methods', () => {
			test('should parse simple type selector', () => {
				const result = parse_selector_list('div')

				expect(result.type).toBe(SELECTOR_LIST)
				expect(result.text).toBe('div')
				expect(result.has_children).toBe(true)
			})

			test('should parse class selector', () => {
				const result = parse_selector_list('.classname')

				expect(result.type).toBe(SELECTOR_LIST)
				expect(result.text).toBe('.classname')
				expect(result.has_children).toBe(true)
			})

			test('should parse ID selector', () => {
				const result = parse_selector_list('#identifier')

				expect(result.type).toBe(SELECTOR_LIST)
				expect(result.text).toBe('#identifier')
				expect(result.has_children).toBe(true)
			})

			test('should parse compound selector', () => {
				const result = parse_selector_list('div.class#id')

				expect(result.type).toBe(SELECTOR_LIST)
				expect(result.text).toBe('div.class#id')
				expect(result.has_children).toBe(true)
			})

			test('should parse complex selector with combinator', () => {
				const result = parse_selector_list('div.class > p#id')

				expect(result.type).toBe(SELECTOR_LIST)
				expect(result.text).toBe('div.class > p#id')
				expect(result.has_children).toBe(true)
			})

			test('should parse selector list', () => {
				const result = parse_selector_list('h1, h2, h3')

				expect(result.type).toBe(SELECTOR_LIST)
				expect(result.text).toBe('h1, h2, h3')
				expect(result.has_children).toBe(true)
			})

			test('should parse pseudo-class selector', () => {
				const result = parse_selector_list('a:hover')

				expect(result.type).toBe(SELECTOR_LIST)
				expect(result.text).toBe('a:hover')
				expect(result.has_children).toBe(true)
			})

			test('should parse pseudo-class with function', () => {
				const result = parse_selector_list(':nth-child(2n+1)')

				expect(result.type).toBe(SELECTOR_LIST)
				expect(result.text).toBe(':nth-child(2n+1)')
				expect(result.has_children).toBe(true)
			})

			test('should parse unknown pseudo-class without parens', () => {
				const root = parse_selector_list(':hello')
				const pseudo = root.first_child?.first_child
				expect(pseudo?.type).toBe(PSEUDO_CLASS_SELECTOR)
				expect((pseudo as PseudoClassSelector | null | undefined)?.has_children).toBe(false)
			})

			test('should parse unknown pseudo-class with empty parens', () => {
				const root = parse_selector_list(':hello()')
				const pseudo = root.first_child?.first_child
				expect(pseudo?.type).toBe(PSEUDO_CLASS_SELECTOR)
				expect((pseudo as PseudoClassSelector | null | undefined)?.has_children).toBe(true)
				expect((pseudo as PseudoClassSelector | null | undefined)?.children.length).toBe(0)
			})

			test('should parse attribute selector', () => {
				const result = parse_selector_list('[href^="https"]')

				expect(result.type).toBe(SELECTOR_LIST)
				expect(result.text).toBe('[href^="https"]')
				expect(result.has_children).toBe(true)
			})

			test('should parse universal selector', () => {
				const result = parse_selector_list('*')

				expect(result.type).toBe(SELECTOR_LIST)
				expect(result.text).toBe('*')
				expect(result.has_children).toBe(true)
			})

			test('should parse nesting selector', () => {
				const result = parse_selector_list('& .child')

				expect(result.type).toBe(SELECTOR_LIST)
				expect(result.text).toBe('& .child')
				expect(result.has_children).toBe(true)
			})

			test('should parse descendant combinator', () => {
				const result = parse_selector_list('div span')

				expect(result.type).toBe(SELECTOR_LIST)
				expect(result.text).toBe('div span')
				expect(result.has_children).toBe(true)
			})

			test('should parse child combinator', () => {
				const result = parse_selector_list('ul > li')

				expect(result.type).toBe(SELECTOR_LIST)
				expect(result.text).toBe('ul > li')
				expect(result.has_children).toBe(true)
			})

			test('should parse adjacent sibling combinator', () => {
				const result = parse_selector_list('h1 + p')

				expect(result.type).toBe(SELECTOR_LIST)
				expect(result.text).toBe('h1 + p')
				expect(result.has_children).toBe(true)
			})

			test('should parse general sibling combinator', () => {
				const result = parse_selector_list('h1 ~ p')

				expect(result.type).toBe(SELECTOR_LIST)
				expect(result.text).toBe('h1 ~ p')
				expect(result.has_children).toBe(true)
			})

			test('should parse modern pseudo-classes', () => {
				const result = parse_selector_list(':is(h1, h2, h3)')

				expect(result.type).toBe(SELECTOR_LIST)
				expect(result.text).toBe(':is(h1, h2, h3)')
				expect(result.has_children).toBe(true)
			})

			test('should parse :where() pseudo-class', () => {
				const result = parse_selector_list(':where(.a, .b)')

				expect(result.type).toBe(SELECTOR_LIST)
				expect(result.text).toBe(':where(.a, .b)')
				expect(result.has_children).toBe(true)
			})

			test('should parse :has() pseudo-class', () => {
				const result = parse_selector_list('div:has(> img)')

				expect(result.type).toBe(SELECTOR_LIST)
				expect(result.text).toBe('div:has(> img)')
				expect(result.has_children).toBe(true)
			})

			test('should parse empty selector', () => {
				const result = parse_selector_list('')

				expect(result.type).toBe(SELECTOR_LIST)
				expect(result.text).toBe('')
			})

			test('should be iterable', () => {
				const result = parse_selector_list('div.class')

				let childCount = 0
				for (const _child of result) {
					childCount++
				}

				expect(childCount).toBeGreaterThan(0)
			})

			test('should have working children property', () => {
				const result = parse_selector_list('div, span')

				expect(result.has_children).toBe(true)
				expect(result.children.length).toBeGreaterThan(0)
			})
		})
	})

	describe('Comment Handling in Selectors', () => {
		describe('Namespace selectors with comments', () => {
			test('should parse namespace selector with comment before pipe', () => {
				const root = parse_selector_list('ns /* comment */ |E')
				const selector = root.first_child
				const typeSelector = selector?.first_child
				expect(typeSelector?.type).toBe(TYPE_SELECTOR)
				expect(typeSelector?.text).toBe('ns /* comment */ |E')
			})

			test('should parse universal namespace selector with comment before pipe', () => {
				const root = parse_selector_list('* /* comment */ |E')
				const selector = root.first_child
				const typeSelector = selector?.first_child
				expect(typeSelector?.type).toBe(TYPE_SELECTOR)
				expect(typeSelector?.text).toBe('* /* comment */ |E')
			})

			test('should handle comment after namespace prefix where no pipe exists', () => {
				const root = parse_selector_list('div /* comment */ .class')
				const selector = root.first_child as Selector | null
				// Comment acts as whitespace, creating a descendant combinator
				expect(selector?.children.length).toBe(3)
				const [type, combinator, classSelector] = selector?.children || []
				expect(type?.type).toBe(TYPE_SELECTOR)
				expect(combinator?.type).toBe(COMBINATOR)
				expect(classSelector?.type).toBe(CLASS_SELECTOR)
			})
		})

		describe('Pseudo-element with comments', () => {
			test('should parse pseudo-element with comment before second colon', () => {
				const root = parse_selector_list('div: /* comment */ :before')
				const selector = root.first_child as Selector | null
				const pseudoElement = selector?.children[1] as PseudoElementSelector | undefined
				expect(pseudoElement?.type).toBe(PSEUDO_ELEMENT_SELECTOR)
				expect(pseudoElement?.name).toBe('before')
			})

			test('should parse pseudo-class when comment after first colon', () => {
				const root = parse_selector_list('div:/* comment */hover')
				const selector = root.first_child as Selector | null
				expect(selector?.children.length).toBe(2)
				const [type, pseudoClass] = selector?.children || []
				expect(type?.type).toBe(TYPE_SELECTOR)
				expect(pseudoClass?.type).toBe(PSEUDO_CLASS_SELECTOR)
				expect((pseudoClass as PseudoClassSelector | undefined)?.name).toBe('hover')
			})
		})

		describe('nth-child with comments', () => {
			test('should parse nth-child with comments in An+B expression', () => {
				const root = parse_selector_list(':nth-child(2n /* comment */ + /* comment */ 1)')
				const selector = root.first_child
				const nthChild = selector?.first_child as PseudoClassSelector | null | undefined
				expect(nthChild?.type).toBe(PSEUDO_CLASS_SELECTOR)
				expect(nthChild?.name).toBe('nth-child')
			})

			test('should parse nth-child with comment before "of" keyword', () => {
				const root = parse_selector_list(':nth-child(2n+1 /* comment */ of .class)')
				const selector = root.first_child
				const nthChild = selector?.first_child
				expect(nthChild?.type).toBe(PSEUDO_CLASS_SELECTOR)
				const nthOfSelector = nthChild?.first_child
				expect(nthOfSelector?.type).toBe(NTH_OF_SELECTOR)
			})

			test('should parse nth-child with comment after "of" keyword', () => {
				const root = parse_selector_list(':nth-child(2n+1 of /* comment */ .class)')
				const selector = root.first_child
				const nthChild = selector?.first_child
				expect(nthChild?.type).toBe(PSEUDO_CLASS_SELECTOR)
				const nthOfSelector = nthChild?.first_child
				expect(nthOfSelector?.type).toBe(NTH_OF_SELECTOR)
			})

			test('should not match "of" inside comments', () => {
				const root = parse_selector_list(':nth-child(2n /* of */ + 1)')
				const selector = root.first_child
				const nthChild = selector?.first_child
				expect(nthChild?.type).toBe(PSEUDO_CLASS_SELECTOR)
				const nthSelector = nthChild?.first_child
				// Should be NTH_SELECTOR, not NTH_OF_SELECTOR
				expect(nthSelector?.type).toBe(NTH_SELECTOR)
			})

			test('should parse nth-last-child with comments', () => {
				const root = parse_selector_list(':nth-last-child( /* comment */ 2n /* comment */ )')
				const selector = root.first_child
				const nthChild = selector?.first_child as PseudoClassSelector | null | undefined
				expect(nthChild?.type).toBe(PSEUDO_CLASS_SELECTOR)
				expect(nthChild?.name).toBe('nth-last-child')
			})

			test('should parse nth-of-type with comments', () => {
				const root = parse_selector_list(':nth-of-type(/* comment */odd/* comment */)')
				const selector = root.first_child
				const nth = selector?.first_child as PseudoClassSelector | null | undefined
				expect(nth?.type).toBe(PSEUDO_CLASS_SELECTOR)
				expect(nth?.name).toBe('nth-of-type')
			})

			test('should match "of" keyword case-insensitively - "Of"', () => {
				const root = parse_selector_list(':nth-child(2n Of .class)')
				const selector = root.first_child
				const nthChild = selector?.first_child
				const nthOfSelector = nthChild?.first_child
				expect(nthOfSelector?.type).toBe(NTH_OF_SELECTOR)
			})

			test('should match "of" keyword case-insensitively - "OF"', () => {
				const root = parse_selector_list(':nth-child(2n OF .class)')
				const selector = root.first_child
				const nthChild = selector?.first_child
				const nthOfSelector = nthChild?.first_child
				expect(nthOfSelector?.type).toBe(NTH_OF_SELECTOR)
			})

			test('should match "of" keyword case-insensitively - "oF"', () => {
				const root = parse_selector_list(':nth-child(2n oF .class)')
				const selector = root.first_child
				const nthChild = selector?.first_child
				const nthOfSelector = nthChild?.first_child
				expect(nthOfSelector?.type).toBe(NTH_OF_SELECTOR)
			})
		})

		describe('Comments in compound selectors', () => {
			test('should parse comments already tested in combinator tests', () => {
				// These are already tested in the "should parse selector with comments around..." tests
				const root = parse_selector_list('a /* comment */ > /* comment */ b')
				expect(root.children.length).toBe(1)
			})
		})

		describe('Comments in attribute selectors', () => {
			test('should parse comments already tested in attribute tests', () => {
				// These are already tested in "should trim comments from attribute selectors"
				const root = parse_selector_list('[/* comment */data-test="value"/* test */]')
				const selector = root.first_child
				const attr = selector?.first_child
				expect(attr?.type).toBe(ATTRIBUTE_SELECTOR)
			})
		})

		describe('Comments in selector lists', () => {
			test('should parse comments already tested in selector list tests', () => {
				// These are already tested in "should parse selector list with comments..."
				const root = parse_selector_list('a, /* comment */ b, c')
				expect(root.children.length).toBe(3)
			})
		})

		describe('Non-selector pseudo arguments', () => {
			function args(css: string) {
				const pseudo = parse_selector_list(css).first_child?.first_child
				return kids(pseudo).map((c) => [c.type, c.name])
			}
			function ident(name: string) {
				return [IDENTIFIER, name]
			}
			const comma = [OPERATOR, undefined]
			function kids(n: unknown) {
				return [...((n as CSSNode | undefined)?.children ?? [])]
			}

			test.each([
				['::highlight(x)', ['x']],
				[':state(checked)', ['checked']],
				[':dir(rtl)', ['rtl']],
				['::part(a b)', ['a', 'b']],
				['::view-transition-old(*)', ['*']],
				['::view-transition-group(.a.b)', ['.a.b']],
				[':foo(bar)', ['bar']],
			])('%s has identifier children only', (css, names) => {
				expect(args(css)).toEqual(names.map((n) => ident(n)))
			})

			test('html:active-view-transition-type(forwards, backwards)', () => {
				const selector = parse_selector_list(
					'html:active-view-transition-type(forwards, backwards)',
				).first_child
				const [type, pseudo] = kids(selector)
				expect(type.type).toBe(TYPE_SELECTOR)
				expect(kids(pseudo).map((c) => [c.type, c.name])).toEqual([
					ident('forwards'),
					comma,
					ident('backwards'),
				])
			})

			test('tabbed-custom-element::part(tab), ::part(tab active)', () => {
				const root = parse_selector_list(
					'tabbed-custom-element::part(tab),\ntabbed-custom-element::part(tab active)',
				)
				const [a, b] = root.children
				const [a_type, a_pe] = kids(a)
				const [, b_pe] = kids(b)
				expect([a_type.type, a_pe.type]).toEqual([TYPE_SELECTOR, PSEUDO_ELEMENT_SELECTOR])
				expect(kids(a_pe).map((c) => c.name)).toEqual(['tab'])
				expect(kids(b_pe).map((c) => [c.type, c.name])).toEqual([ident('tab'), ident('active')])
			})

			test('comments and newlines separate arguments', () => {
				expect(args('::part(a/* x */b)')).toEqual([ident('a'), ident('b')])
				// Commas are kept as Operator children (not dropped) so the CSS can be printed back
				expect(args('::part(a\n  b,\n/* c */ d)')).toEqual([
					ident('a'),
					ident('b'),
					comma,
					ident('d'),
				])
				expect(args('::part(/* x */ a)')).toEqual([ident('a')])
			})

			test('positions of arguments across lines', () => {
				const pe = kids(parse_selector_list('a::part(x\n  y)').first_child)[1]
				expect(kids(pe).map((c) => [c.text, c.line, c.column])).toEqual([
					['x', 1, 9],
					['y', 2, 3],
				])
			})

			test(':lang() positions across lines', () => {
				const pe = kids(parse_selector_list('a:lang(en,\n  fr)').first_child)[1]
				expect(kids(pe).map((c) => [c.text, c.line, c.column])).toEqual([
					['en', 1, 8],
					[',', 1, 10],
					['fr', 2, 3],
				])
			})

			test.each([':is(a)', ':where(a)', ':not(a)', ':has(a)', ':host(a)', '::slotted(a)'])(
				'%s still parses a selector list',
				(css) => {
					const pseudo = parse_selector_list(css).first_child?.first_child
					expect(pseudo?.first_child?.type).toBe(SELECTOR_LIST)
				},
			)
		})

		describe('Dashed idents in pseudo-element functions', () => {
			test('should not parse dashed ident as type selector in ::view-transition-new()', () => {
				const root = parse_selector_list('::view-transition-new(--light-box-img)')
				const selector = root.first_child
				const pseudoElement = selector?.first_child as PseudoElementSelector | null | undefined
				expect(pseudoElement?.type).toBe(PSEUDO_ELEMENT_SELECTOR)
				expect(pseudoElement?.name).toBe('view-transition-new')
				// The dashed ident should NOT produce a TYPE_SELECTOR child
				const child = pseudoElement?.first_child
				expect(child?.type).not.toBe(TYPE_SELECTOR)
			})

			test('should not parse dashed ident as type selector in ::view-transition-old()', () => {
				const root = parse_selector_list('::view-transition-old(--light-box-img)')
				const selector = root.first_child
				const pseudoElement = selector?.first_child as PseudoElementSelector | null | undefined
				expect(pseudoElement?.type).toBe(PSEUDO_ELEMENT_SELECTOR)
				expect(pseudoElement?.name).toBe('view-transition-old')
				const child = pseudoElement?.first_child
				expect(child?.type).not.toBe(TYPE_SELECTOR)
			})

			test('should parse selector list with multiple view-transition pseudo-elements with dashed idents', () => {
				const root = parse_selector_list(
					'::view-transition-new(--light-box-img), ::view-transition-old(--light-box-img)',
				)
				expect(root.children.length).toBe(2)
				const [sel1, sel2] = root.children
				const pe1 = sel1?.first_child as PseudoElementSelector | null | undefined
				const pe2 = sel2?.first_child as PseudoElementSelector | null | undefined
				expect(pe1?.type).toBe(PSEUDO_ELEMENT_SELECTOR)
				expect(pe1?.name).toBe('view-transition-new')
				expect(pe1?.first_child?.type).not.toBe(TYPE_SELECTOR)
				expect(pe2?.type).toBe(PSEUDO_ELEMENT_SELECTOR)
				expect(pe2?.name).toBe('view-transition-old')
				expect(pe2?.first_child?.type).not.toBe(TYPE_SELECTOR)
			})

			test('should still parse normal idents as type selectors inside pseudo-class functions', () => {
				const root = parse_selector_list(':is(div, span)')
				const selector = root.first_child
				const pseudoClass = selector?.first_child as PseudoClassSelector | null | undefined
				expect(pseudoClass?.type).toBe(PSEUDO_CLASS_SELECTOR)
				expect(pseudoClass?.name).toBe('is')
				// Normal idents inside :is() should still produce TYPE_SELECTOR nodes
				const selectorList = pseudoClass?.first_child
				const firstSel = selectorList?.first_child
				expect(firstSel?.first_child?.type).toBe(TYPE_SELECTOR)
			})

			test('should not parse dashed ident as type selector in ::slotted()', () => {
				// ::slotted() normally takes a compound selector, but if a dashed ident
				// is used it should not be classified as a type selector
				const root = parse_selector_list('::slotted(--custom)')
				const selector = root.first_child
				const pseudoElement = selector?.first_child as PseudoElementSelector | null | undefined
				expect(pseudoElement?.type).toBe(PSEUDO_ELEMENT_SELECTOR)
				expect(pseudoElement?.name).toBe('slotted')
				const child = pseudoElement?.first_child
				expect(child?.type).not.toBe(TYPE_SELECTOR)
			})
		})

		describe('Multiline comments', () => {
			test('should handle multiline comments in selectors', () => {
				const root = parse_selector_list(`div
/* comment
with
newlines */
> p`)
				const selector = root.first_child as Selector | null
				expect(selector?.children.length).toBe(3)
				const [div, combinator, p] = selector?.children || []
				expect(div?.type).toBe(TYPE_SELECTOR)
				expect(combinator?.type).toBe(COMBINATOR)
				expect(p?.type).toBe(TYPE_SELECTOR)
			})

			test('should handle multiline comments in nth-child', () => {
				const root = parse_selector_list(`:nth-child(2n
/* comment
with
newlines */
+ 1)`)
				const selector = root.first_child
				const nthChild = selector?.first_child as PseudoClassSelector | null | undefined
				expect(nthChild?.type).toBe(PSEUDO_CLASS_SELECTOR)
				expect(nthChild?.name).toBe('nth-child')
			})
		})
	})
})

describe('Pseudo function parentheses', () => {
	test.each([
		['a:not([x=")"], .b):hover', ':not([x=")"], .b)'],
		['a:not(.b /* ) */, .c):hover', ':not(.b /* ) */, .c)'],
		['a:not(.b\\), .c):hover', ':not(.b\\), .c)'],
		['a:is(:not(.b), (.c)):hover', ':is(:not(.b), (.c))'],
	])('finds the matching ) in %s', (source, expected) => {
		const pseudo = parse_selector_list(source).first_child!.children[1]
		expect(pseudo.text).toBe(expected)
		expect(pseudo.next_sibling?.text).toBe(':hover')
	})

	test('unbalanced pseudo function ends at the end of the selector', () => {
		const pseudo = parse_selector_list('a:not(.b, .c').first_child!.children[1]
		expect(pseudo.text).toBe(':not(')
	})
})

describe('SelectorParser completeness', () => {
	// `complete` is false when text of the range was left unparsed, at any depth
	function is_complete(selector: string): boolean {
		const parser = new SelectorParser(new CSSDataArena(256), selector)
		parser.parse_selector(0, selector.length)
		return parser.complete
	}

	test.each([
		'',
		'   ',
		'a',
		' a ',
		'a /* c */',
		'a, b',
		'a:hover',
		'a::before',
		'a > b + c ~ d',
		'a:not(.b) > c',
		'a:is(b, c)',
		':is()',
		':is( )',
		'a:has(> b)',
		'a:nth-child(2n of .b, .c)',
		'a:is(b:not(c))',
		// Forgiving selector lists
		'a:is(b,)',
		'a:is(,b)',
		'a:is(b, , c)',
	])('%j is complete', (selector) => {
		expect(is_complete(selector)).toBe(true)
	})

	test.each([
		'a:1',
		'a:',
		'a::',
		'a,',
		'!x',
		// Nested lists
		'a:is(b:1)',
		'a:not(b:1)',
		':where(a:1, b)',
		'a:has(> b:1)',
		'a:nth-child(2n of b:1)',
		'a:is(:)',
		'a:is(b:not(c:1))',
		'a:is(b:is(c:is(d:1)))',
	])('%j is incomplete', (selector) => {
		expect(is_complete(selector)).toBe(false)
	})

	test('should be true again on the next complete parse', () => {
		const parser = new SelectorParser(new CSSDataArena(256), 'a:is(b:1), c')

		parser.parse_selector(0, 12)
		expect(parser.complete).toBe(false)

		parser.parse_selector(11, 12)
		expect(parser.complete).toBe(true)
	})

	test('should keep the partial list for a caller that ignores the flag', () => {
		const list = parse_selector_list('a:is(b:1)')

		expect(list.text).toBe('a:is(b:1)')
		expect(list.first_child!.first_child!.text).toBe('a')
	})
})
