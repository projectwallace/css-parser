import { describe, test, expect } from 'vitest'
import { parse } from './parse.ts'
import { parse_atrule_prelude } from './parse-atrule-prelude.ts'
import { walk } from './walk.ts'
import { parse_selector_list } from './parse-selector.ts'
import { CSSNode, type PlainCSSNode } from './css-node.ts'
import type {
	Atrule,
	AtrulePrelude,
	String as StringNode,
	Block,
	ContainerQuery,
	Declaration,
	MediaQuery,
	MediaType,
	MediaFeature,
	FeatureRange,
	PreludeOperator,
	Function,
	LayerName,
	SupportsQuery,
	SelectorList,
	SupportsDeclaration,
	Url,
	PreludeSelectorList,
	Ratio,
	Number as NumberNode,
	Parameter,
} from './node-types.ts'
import {
	AT_RULE,
	BLOCK,
	DECLARATION,
	MEDIA_QUERY,
	MEDIA_FEATURE,
	MEDIA_TYPE,
	CONTAINER_QUERY,
	SUPPORTS_QUERY,
	SUPPORTS_DECLARATION,
	LAYER_NAME,
	IDENTIFIER,
	PRELUDE_OPERATOR,
	PRELUDE_SELECTORLIST,
	URL,
	STRING,
	DIMENSION,
	FEATURE_RANGE,
	FUNCTION,
	OPERATOR,
	NUMBER,
	SELECTOR_LIST,
	VALUE,
	RATIO,
	RAW,
	AT_RULE_PRELUDE,
	PARAMETER,
} from './arena.ts'

describe('At-Rule Prelude Nodes', () => {
	describe('Locations', () => {
		describe('MEDIA_QUERY', () => {
			test('offset and length for simple media type', () => {
				const css = '@media screen { }'
				const ast = parse(css)
				const atRule = ast.first_child! as Atrule
				const prelude = atRule.prelude!
				const mediaQuery = prelude.first_child!

				expect(mediaQuery.type).toBe(MEDIA_QUERY)
				expect(mediaQuery.start).toBe(7)
				expect(mediaQuery.length).toBe(6)
				expect(mediaQuery.end).toBe(13)
			})

			test('offset and length for media feature', () => {
				const css = '@media (min-width: 768px) { }'
				const ast = parse(css)
				const atRule = ast.first_child! as Atrule
				const mediaQuery = atRule.prelude!.first_child!

				expect(mediaQuery.type).toBe(MEDIA_QUERY)
				expect(mediaQuery.start).toBe(7)
				expect(mediaQuery.length).toBe(18)
				expect(mediaQuery.end).toBe(25)
			})

			test('offset and length for complex query', () => {
				const css = '@media screen and (min-width: 768px) { }'
				const ast = parse(css)
				const atRule = ast.first_child! as Atrule
				const mediaQuery = atRule.prelude!.first_child!

				expect(mediaQuery.type).toBe(MEDIA_QUERY)
				expect(mediaQuery.start).toBe(7)
				expect(mediaQuery.length).toBe(29)
				expect(mediaQuery.end).toBe(36)
			})
		})

		describe('MEDIA_TYPE', () => {
			test('offset and length', () => {
				const css = '@media screen { }'
				const ast = parse(css)
				const atRule = ast.first_child! as Atrule
				const mediaQuery = atRule.prelude!.first_child!
				const mediaType = mediaQuery.first_child!

				expect(mediaType.type).toBe(MEDIA_TYPE)
				expect(mediaType.start).toBe(7)
				expect(mediaType.length).toBe(6)
				expect(mediaType.end).toBe(13)
			})
		})

		describe('MEDIA_FEATURE', () => {
			test('offset and length', () => {
				const css = '@media (min-width: 768px) { }'
				const ast = parse(css)
				const atRule = ast.first_child! as Atrule
				const mediaQuery = atRule.prelude!.first_child!
				const mediaFeature = mediaQuery.first_child!

				expect(mediaFeature.type).toBe(MEDIA_FEATURE)
				expect(mediaFeature.start).toBe(7)
				expect(mediaFeature.length).toBe(18)
				expect(mediaFeature.end).toBe(25)
			})
		})

		describe('CONTAINER_QUERY', () => {
			test('offset and length for unnamed query', () => {
				const css = '@container (min-width: 400px) { }'
				const ast = parse(css)
				const atRule = ast.first_child! as Atrule
				const containerQuery = atRule.prelude!.first_child!

				expect(containerQuery.type).toBe(CONTAINER_QUERY)
				expect(containerQuery.start).toBe(11)
				expect(containerQuery.length).toBe(18)
				expect(containerQuery.end).toBe(29)
			})

			test('offset and length for named query', () => {
				const css = '@container sidebar (min-width: 400px) { }'
				const ast = parse(css)
				const atRule = ast.first_child! as Atrule
				const containerQuery = atRule.prelude!.first_child!

				expect(containerQuery.type).toBe(CONTAINER_QUERY)
				expect(containerQuery.start).toBe(11)
				expect(containerQuery.length).toBe(26)
				expect(containerQuery.end).toBe(37)
			})
		})

		describe('SUPPORTS_QUERY', () => {
			test('offset and length', () => {
				const css = '@supports (display: flex) { }'
				const ast = parse(css)
				const atRule = ast.first_child! as Atrule
				const supportsQuery = atRule.prelude!.first_child!

				expect(supportsQuery.type).toBe(SUPPORTS_QUERY)
				expect(supportsQuery.start).toBe(10)
				expect(supportsQuery.length).toBe(15)
				expect(supportsQuery.end).toBe(25)
			})
		})

		describe('LAYER_NAME', () => {
			test('offset and length', () => {
				const css = '@layer utilities { }'
				const ast = parse(css)
				const atRule = ast.first_child! as Atrule
				const layerName = atRule.prelude!.first_child!

				expect(layerName.type).toBe(LAYER_NAME)
				expect(layerName.start).toBe(7)
				expect(layerName.length).toBe(9)
				expect(layerName.end).toBe(16)
			})
		})

		describe('IDENTIFIER', () => {
			test('offset and length in @keyframes', () => {
				const css = '@keyframes slidein { }'
				const ast = parse(css)
				const atRule = ast.first_child! as Atrule
				const identifier = atRule.prelude!.first_child!

				expect(identifier.type).toBe(IDENTIFIER)
				expect(identifier.start).toBe(11)
				expect(identifier.length).toBe(7)
				expect(identifier.end).toBe(18)
			})

			test('@property with multiple names', () => {
				const ast = parse('@property --width, --height, --depth { syntax: "<length>"; }')
				const names = [...((ast.first_child as Atrule).prelude as unknown as CSSNode)].map(
					(c) => c.text,
				)
				expect(names).toEqual(['--width', '--height', '--depth'])
			})

			test('@property shorthand with type and initial value', () => {
				const atRule = parse('@property --foo <integer>: 0;').first_child as Atrule
				const [name, type, initial] = [...(atRule.prelude as unknown as CSSNode)]
				expect(atRule.has_block).toBe(false)
				expect(name.text).toBe('--foo')
				expect(type.type).toBe(IDENTIFIER)
				expect(type.text).toBe('<integer>')
				expect(initial.type_name).toBe('Value')
				expect(initial.text).toBe('0')
				expect(initial.first_child!.type_name).toBe('Number')
			})

			test('@property shorthand with type() function', () => {
				const atRule = parse('@property --a, --b type(narrow | normal | wide): auto;')
					.first_child as Atrule
				const nodes = [...(atRule.prelude as unknown as CSSNode)]
				expect(nodes.map((n) => n.type_name)).toEqual([
					'Identifier',
					'Identifier',
					'Function',
					'Value',
				])
				expect(nodes[2].text).toBe('type(narrow | normal | wide)')
				expect(nodes[3].text).toBe('auto')
			})

			test('@property shorthand with only a type or only an initial value', () => {
				const type_only = parse('@property --a <length>;').first_child as Atrule
				expect([...(type_only.prelude as unknown as CSSNode)].map((n) => n.text)).toEqual([
					'--a',
					'<length>',
				])
				const value_only = parse('@property --a: 5;').first_child as Atrule
				expect([...(value_only.prelude as unknown as CSSNode)].map((n) => n.type_name)).toEqual([
					'Identifier',
					'Value',
				])
			})

			test('@property shorthand ignores comments', () => {
				const atRule = parse('@property --a /* x */ <length> /* y */ : /* z */ 5;')
					.first_child as Atrule
				expect([...(atRule.prelude as unknown as CSSNode)].map((n) => n.text)).toEqual([
					'--a',
					'<length>',
					'5',
				])
			})

			test('offset and length in @property', () => {
				const css = '@property --my-color { }'
				const ast = parse(css)
				const atRule = ast.first_child! as Atrule
				const identifier = atRule.prelude!.first_child!

				expect(identifier.type).toBe(IDENTIFIER)
				expect(identifier.start).toBe(10)
				expect(identifier.length).toBe(10)
				expect(identifier.end).toBe(20)
			})
		})

		describe('PRELUDE_OPERATOR', () => {
			test('offset and length in @media', () => {
				const css = '@media screen and (min-width: 768px) { }'
				const ast = parse(css)
				const atRule = ast.first_child! as Atrule
				const mediaQuery = atRule.prelude!.first_child! as MediaQuery
				const operator = mediaQuery.children[1]

				expect(operator.type).toBe(PRELUDE_OPERATOR)
				expect(operator.start).toBe(14)
				expect(operator.length).toBe(3)
				expect(operator.end).toBe(17)
			})
		})

		describe('URL', () => {
			test('offset and length with url() function', () => {
				const css = '@import url("styles.css");'
				const ast = parse(css)
				const atRule = ast.first_child! as Atrule
				const url = atRule.prelude!.first_child!

				expect(url.type).toBe(URL)
				expect(url.start).toBe(8)
				expect(url.length).toBe(17)
				expect(url.end).toBe(25)
			})

			test('offset and length with string', () => {
				const css = '@import "styles.css";'
				const ast = parse(css)
				const atRule = ast.first_child! as Atrule
				const url = atRule.prelude!.first_child!

				expect(url.type).toBe(STRING)
				expect(url.start).toBe(8)
				expect(url.length).toBe(12)
				expect(url.end).toBe(20)
			})
		})
	})

	describe('Types', () => {
		test('MEDIA_QUERY type constant', () => {
			const css = '@media screen { }'
			const ast = parse(css)
			const atRule = ast.first_child! as Atrule
			const mediaQuery = atRule.prelude!.first_child!

			expect(mediaQuery.type).toBe(MEDIA_QUERY)
		})

		test('MEDIA_TYPE type constant', () => {
			const css = '@media screen { }'
			const ast = parse(css)
			const atRule = ast.first_child! as Atrule
			const mediaQuery = atRule.prelude!.first_child!
			const mediaType = mediaQuery.first_child!

			expect(mediaType.type).toBe(MEDIA_TYPE)
		})

		test('MEDIA_FEATURE type constant', () => {
			const css = '@media (min-width: 768px) { }'
			const ast = parse(css)
			const atRule = ast.first_child! as Atrule
			const mediaQuery = atRule.prelude!.first_child!
			const mediaFeature = mediaQuery.first_child!

			expect(mediaFeature.type).toBe(MEDIA_FEATURE)
		})

		test('CONTAINER_QUERY type constant', () => {
			const css = '@container (min-width: 400px) { }'
			const ast = parse(css)
			const atRule = ast.first_child! as Atrule
			const containerQuery = atRule.prelude!.first_child!

			expect(containerQuery.type).toBe(CONTAINER_QUERY)
		})

		test('SUPPORTS_QUERY type constant', () => {
			const css = '@supports (display: flex) { }'
			const ast = parse(css)
			const atRule = ast.first_child! as Atrule
			const supportsQuery = atRule.prelude!.first_child!

			expect(supportsQuery.type).toBe(SUPPORTS_QUERY)
		})

		test('LAYER_NAME type constant', () => {
			const css = '@layer utilities { }'
			const ast = parse(css)
			const atRule = ast.first_child! as Atrule
			const layerName = atRule.prelude!.first_child!

			expect(layerName.type).toBe(LAYER_NAME)
		})

		test('IDENTIFIER type constant in @keyframes', () => {
			const css = '@keyframes slidein { }'
			const ast = parse(css)
			const atRule = ast.first_child! as Atrule
			const identifier = atRule.prelude!.first_child!

			expect(identifier.type).toBe(IDENTIFIER)
		})

		test('IDENTIFIER type constant in @property', () => {
			const css = '@property --my-color { }'
			const ast = parse(css)
			const atRule = ast.first_child! as Atrule
			const identifier = atRule.prelude!.first_child!

			expect(identifier.type).toBe(IDENTIFIER)
		})

		test('PRELUDE_OPERATOR type constant', () => {
			const css = '@media screen and (min-width: 768px) { }'
			const ast = parse(css)
			const atRule = ast.first_child! as Atrule
			const mediaQuery = atRule.prelude!.first_child! as MediaQuery
			const operator = mediaQuery.children[1]

			expect(operator.type).toBe(PRELUDE_OPERATOR)
		})

		test('URL type constant', () => {
			const css = '@import url("styles.css");'
			const ast = parse(css)
			const atRule = ast.first_child! as Atrule
			const url = atRule.prelude!.first_child!

			expect(url.type).toBe(URL)
		})
	})

	describe('Type Names', () => {
		test('MEDIA_QUERY type_name', () => {
			const css = '@media screen { }'
			const ast = parse(css)
			const atRule = ast.first_child! as Atrule
			const mediaQuery = atRule.prelude!.first_child!

			expect(mediaQuery.type_name).toBe('MediaQuery')
		})

		test('MEDIA_TYPE type_name', () => {
			const css = '@media screen { }'
			const ast = parse(css)
			const atRule = ast.first_child! as Atrule
			const mediaQuery = atRule.prelude!.first_child!
			const mediaType = mediaQuery.first_child!

			expect(mediaType.type_name).toBe('MediaType')
		})

		test('MEDIA_FEATURE type_name', () => {
			const css = '@media (min-width: 768px) { }'
			const ast = parse(css)
			const atRule = ast.first_child! as Atrule
			const mediaQuery = atRule.prelude!.first_child!
			const mediaFeature = mediaQuery.first_child!

			expect(mediaFeature.type_name).toBe('Feature')
		})

		test('CONTAINER_QUERY type_name', () => {
			const css = '@container (min-width: 400px) { }'
			const ast = parse(css)
			const atRule = ast.first_child! as Atrule
			const containerQuery = atRule.prelude!.first_child!

			expect(containerQuery.type_name).toBe('ContainerQuery')
		})

		test('SUPPORTS_QUERY type_name', () => {
			const css = '@supports (display: flex) { }'
			const ast = parse(css)
			const atRule = ast.first_child! as Atrule
			const supportsQuery = atRule.prelude!.first_child!

			expect(supportsQuery.type_name).toBe('SupportsQuery')
		})

		test('LAYER_NAME type_name', () => {
			const css = '@layer utilities { }'
			const ast = parse(css)
			const atRule = ast.first_child! as Atrule
			const layerName = atRule.prelude!.first_child!

			expect(layerName.type_name).toBe('Layer')
		})

		test('IDENTIFIER type_name', () => {
			const css = '@keyframes slidein { }'
			const ast = parse(css)
			const atRule = ast.first_child! as Atrule
			const identifier = atRule.prelude!.first_child!

			expect(identifier.type_name).toBe('Identifier')
		})

		test('PRELUDE_OPERATOR type_name', () => {
			const css = '@media screen and (min-width: 768px) { }'
			const ast = parse(css)
			const atRule = ast.first_child! as Atrule
			const mediaQuery = atRule.prelude!.first_child! as MediaQuery
			const operator = mediaQuery.children[1]

			expect(operator.type_name).toBe('Operator')
		})

		test('URL type_name', () => {
			const css = '@import url("styles.css");'
			const ast = parse(css)
			const atRule = ast.first_child! as Atrule
			const url = atRule.prelude!.first_child!

			expect(url.type_name).toBe('Url')
		})
	})

	describe('Prelude Properties', () => {
		describe('@media', () => {
			test('should parse media type', () => {
				const css = '@media screen { }'
				const ast = parse(css)
				const atRule = ast.first_child! as Atrule

				expect(atRule?.type).toBe(AT_RULE)
				expect(atRule?.name).toBe('media')

				// Should have prelude children
				const prelude = atRule.prelude as AtrulePrelude
				expect(prelude).not.toBeNull()
				expect(prelude.child_count).toBeGreaterThan(0)

				// First child should be a media query
				const query = prelude.first_child as MediaQuery
				expect(query.type).toBe(MEDIA_QUERY)

				const mediaType = query.first_child as MediaType
				expect(mediaType.type).toBe(MEDIA_TYPE)
				expect(mediaType.value).toBe('screen')
			})

			test('should parse media feature (min-width: 768px)', () => {
				const css = '@media (min-width: 768px) { }'
				const ast = parse(css)
				const atRule = ast.first_child! as Atrule
				const prelude = atRule.prelude!
				const query = prelude.first_child!

				expect(query.type).toBe(MEDIA_QUERY)

				// Feature should have content
				const feature = query.first_child as MediaFeature | null
				expect(feature?.property).toBe('min-width')
				expect(feature?.value?.type_name).toBe('Dimension')
			})

			test('should parse media feature (hover)', () => {
				const css = '@media (hover) { }'
				const ast = parse(css)
				const atRule = ast.first_child! as Atrule
				const prelude = atRule.prelude!
				const query = prelude.first_child!

				expect(query.type).toBe(MEDIA_QUERY)

				// Feature should have content
				const feature = query.first_child as MediaFeature | null
				expect(feature?.property).toBe('hover')
			})

			test('should trim whitespace and comments from media features', () => {
				const css = '@media (/* comment */   min-width: 768px   /* test */) { }'
				const ast = parse(css)
				const atRule = ast.first_child! as Atrule
				const children = (atRule.prelude as AtrulePrelude | null)?.children || []
				const queryChildren = (children[0] as MediaQuery).children
				const feature = queryChildren.find((c) => c.type === MEDIA_FEATURE) as
					| MediaFeature
					| undefined

				expect(feature?.property).toBe('min-width')
			})

			test('should parse complex media query with and operator', () => {
				const css = '@media screen and (min-width: 768px) { }'
				const ast = parse(css)
				const atRule = ast.first_child! as Atrule
				const children = (atRule.prelude as AtrulePrelude | null)?.children || []

				expect(children[0].type).toBe(MEDIA_QUERY)

				const queryChildren = (children[0] as MediaQuery).children
				// Should have: media type, operator, media feature
				expect(queryChildren.some((c) => c.type === MEDIA_TYPE)).toBe(true)
				expect(queryChildren.some((c) => c.type === PRELUDE_OPERATOR)).toBe(true)
				expect(queryChildren.some((c) => c.type === MEDIA_FEATURE)).toBe(true)
			})

			test.each([
				['@media only screen { }', 'only'],
				['@media not screen { }', 'not'],
			])(
				'should emit a leading "only"/"not" modifier as a PreludeOperator child (%s)',
				(css, modifier) => {
					const ast = parse(css)
					const atRule = ast.first_child! as Atrule
					const children = (atRule.prelude as AtrulePrelude | null)?.children || []
					const query = children[0] as MediaQuery

					expect(query.text).toBe(`${modifier} screen`)
					expect(query.children.map((c) => c.type)).toEqual([PRELUDE_OPERATOR, MEDIA_TYPE])
					expect(query.children[0].text).toBe(modifier)
					expect(query.children[1].text).toBe('screen')
				},
			)

			test('should parse "only" combined with a feature query', () => {
				const css = '@media only screen and (min-width: 768px) { }'
				const ast = parse(css)
				const atRule = ast.first_child! as Atrule
				const children = (atRule.prelude as AtrulePrelude | null)?.children || []
				const query = children[0] as MediaQuery

				expect(query.children.map((c) => c.type)).toEqual([
					PRELUDE_OPERATOR,
					MEDIA_TYPE,
					PRELUDE_OPERATOR,
					MEDIA_FEATURE,
				])
				expect(query.children[0].text).toBe('only')
			})

			test('should parse multiple media features', () => {
				const css = '@media (min-width: 768px) and (max-width: 1024px) { }'
				const ast = parse(css)
				const atRule = ast.first_child! as Atrule
				const children = (atRule.prelude as AtrulePrelude | null)?.children || []

				const queryChildren = (children[0] as MediaQuery).children
				const features = queryChildren.filter((c) => c.type === MEDIA_FEATURE)
				expect(features.length).toBe(2)
			})

			test('should extract feature name from standard feature', () => {
				const css = '@media (orientation: portrait) { }'
				const ast = parse(css)
				const atRule = ast.first_child! as Atrule
				const queryChildren =
					((atRule.prelude as AtrulePrelude | null)?.children[0] as MediaQuery | undefined)
						?.children || []
				const feature = queryChildren.find((c) => c.type === MEDIA_FEATURE) as
					| MediaFeature
					| undefined

				expect(feature?.property).toBe('orientation')
				expect(feature?.value?.type).toBe(IDENTIFIER)
			})

			test('should extract feature name from boolean feature', () => {
				const css = '@media (hover) { }'
				const ast = parse(css)
				const atRule = ast.first_child! as Atrule
				const queryChildren =
					((atRule.prelude as AtrulePrelude | null)?.children[0] as MediaQuery | undefined)
						?.children || []
				const feature = queryChildren.find((c) => c.type === MEDIA_FEATURE) as
					| MediaFeature
					| undefined

				expect(feature?.property).toBe('hover')
			})

			test('should parse feature value as typed node', () => {
				const css = '@media (min-width: 768px) { }'
				const ast = parse(css)
				const atRule = ast.first_child! as Atrule
				const queryChildren =
					((atRule.prelude as AtrulePrelude | null)?.children[0] as MediaQuery | undefined)
						?.children || []
				const feature = queryChildren.find((c) => c.type === MEDIA_FEATURE) as
					| MediaFeature
					| undefined

				expect(feature?.property).toBe('min-width')
				expect(feature?.value?.type).toBe(DIMENSION)
			})

			test('should parse identifier value', () => {
				const css = '@media (orientation: portrait) { }'
				const ast = parse(css)
				const atRule = ast.first_child! as Atrule
				const queryChildren =
					((atRule.prelude as AtrulePrelude | null)?.children[0] as MediaQuery | undefined)
						?.children || []
				const feature = queryChildren.find((c) => c.type === MEDIA_FEATURE) as
					| MediaFeature
					| undefined

				expect(feature?.value?.type).toBe(IDENTIFIER)
				expect(feature?.value?.text).toBe('portrait')
			})

			test('should parse calc() function value', () => {
				const css = '@media (min-width: calc(1px * 1)) { }'
				const ast = parse(css)
				const atRule = ast.first_child! as Atrule
				const queryChildren =
					((atRule.prelude as AtrulePrelude | null)?.children[0] as MediaQuery | undefined)
						?.children || []
				const feature = queryChildren.find((c) => c.type === MEDIA_FEATURE) as
					| MediaFeature
					| undefined

				expect(feature?.value?.type).toBe(FUNCTION)
				expect(feature?.value?.text).toBe('calc(1px * 1)')

				// calc()'s arguments should be parsed into structured children, not dropped
				const args = (feature?.value as Function | undefined)?.children || []
				expect(args.map((n) => n.type)).toEqual([DIMENSION, OPERATOR, NUMBER])
				expect(args.map((n) => n.text)).toEqual(['1px', '*', '1'])
			})

			test('should parse env() function value', () => {
				const css = '@media (min-width: env(safe-area-inset-top)) { }'
				const ast = parse(css)
				const atRule = ast.first_child! as Atrule
				const queryChildren =
					((atRule.prelude as AtrulePrelude | null)?.children[0] as MediaQuery | undefined)
						?.children || []
				const feature = queryChildren.find((c) => c.type === MEDIA_FEATURE) as
					| MediaFeature
					| undefined

				expect(feature?.value?.type).toBe(FUNCTION)
				expect(feature?.value?.text).toBe('env(safe-area-inset-top)')
			})

			test('should parse ratio value (aspect-ratio: 16/9)', () => {
				const css = '@media (aspect-ratio: 16/9) { }'
				const ast = parse(css)
				const atRule = ast.first_child! as Atrule
				const queryChildren =
					((atRule.prelude as AtrulePrelude | null)?.children[0] as MediaQuery | undefined)
						?.children || []
				const feature = queryChildren.find((c) => c.type === MEDIA_FEATURE) as
					| MediaFeature
					| undefined

				expect(feature?.property).toBe('aspect-ratio')
				expect(feature?.value?.type).toBe(RATIO)
				expect(feature?.value?.text).toBe('16/9')

				const ratio = feature?.value as Ratio | undefined
				expect(ratio?.left.type).toBe(NUMBER)
				expect(ratio?.left.text).toBe('16')
				expect(ratio?.left.value).toBe(16)
				expect(ratio?.right.type).toBe(NUMBER)
				expect(ratio?.right.text).toBe('9')
				expect(ratio?.right.value).toBe(9)
			})

			test('clone() serializes Ratio.left/right as plain objects, not live CSSNode instances', () => {
				const css = '@media (aspect-ratio: 16/9) { }'
				const ast = parse(css)
				const atRule = ast.first_child! as Atrule
				const queryChildren =
					((atRule.prelude as AtrulePrelude | null)?.children[0] as MediaQuery | undefined)
						?.children || []
				const feature = queryChildren.find((c) => c.type === MEDIA_FEATURE) as
					| MediaFeature
					| undefined

				const clone = feature!.clone()
				const ratio = clone.value as PlainCSSNode

				expect(ratio.type_name).toBe('Ratio')
				expect(ratio.left).not.toBeInstanceOf(CSSNode)
				expect((ratio.left as PlainCSSNode).value).toBe(16)
				expect((ratio.right as PlainCSSNode).value).toBe(9)
				expect(JSON.stringify(clone)).not.toContain('"arena"')
			})

			test('should parse ratio value with whitespace around the slash', () => {
				const css = '@media (aspect-ratio: 16 / 9) { }'
				const ast = parse(css)
				const atRule = ast.first_child! as Atrule
				const queryChildren =
					((atRule.prelude as AtrulePrelude | null)?.children[0] as MediaQuery | undefined)
						?.children || []
				const feature = queryChildren.find((c) => c.type === MEDIA_FEATURE) as
					| MediaFeature
					| undefined

				const ratio = feature?.value as Ratio | undefined
				expect(ratio?.type).toBe(RATIO)
				expect(ratio?.left.text).toBe('16')
				expect(ratio?.right.text).toBe('9')
			})

			test('should parse bare number value (aspect-ratio: 1), not a Ratio', () => {
				const css = '@media (aspect-ratio: 1) { }'
				const ast = parse(css)
				const atRule = ast.first_child! as Atrule
				const queryChildren =
					((atRule.prelude as AtrulePrelude | null)?.children[0] as MediaQuery | undefined)
						?.children || []
				const feature = queryChildren.find((c) => c.type === MEDIA_FEATURE) as
					| MediaFeature
					| undefined

				expect(feature?.value?.type).toBe(NUMBER)
				expect((feature?.value as NumberNode | undefined)?.value).toBe(1)
			})

			test('should have null value for boolean features', () => {
				const css = '@media (hover) { }'
				const ast = parse(css)
				const atRule = ast.first_child! as Atrule
				const queryChildren =
					((atRule.prelude as AtrulePrelude | null)?.children[0] as MediaQuery | undefined)
						?.children || []
				const feature = queryChildren.find((c) => c.type === MEDIA_FEATURE) as
					| MediaFeature
					| undefined

				expect(feature?.value).toBeNull()
				expect(feature?.first_child).toBeNull()
			})

			test('should parse vendor-prefixed media feature (-ms-high-contrast: active)', () => {
				const css = '@media (-ms-high-contrast: active) {}'
				const ast = parse(css)
				const atRule = ast.first_child! as Atrule
				const queryChildren =
					((atRule.prelude as AtrulePrelude | null)?.children[0] as MediaQuery | undefined)
						?.children || []
				const feature = queryChildren.find((c) => c.type === MEDIA_FEATURE) as
					| MediaFeature
					| undefined

				expect(feature?.property).toBe('-ms-high-contrast')
				expect(feature?.is_vendor_prefixed).toBe(true)
				expect(feature?.value?.type).toBe(IDENTIFIER)
				expect(feature?.value?.text).toBe('active')
			})

			test('should parse range syntax with single comparison', () => {
				const css = '@media (width >= 400px) { }'
				const ast = parse(css)
				const atRule = ast.first_child! as Atrule
				const queryChildren =
					((atRule.prelude as AtrulePrelude | null)?.children[0] as MediaQuery | undefined)
						?.children || []
				const range = queryChildren.find((c) => c.type === FEATURE_RANGE) as
					| FeatureRange
					| undefined

				expect(range?.type).toBe(FEATURE_RANGE)
				expect(range?.name).toBe('width')
				expect(range?.children.length).toBe(3) // name + operator + dimension

				// Verify child types
				expect(range?.children[0].type).toBe(IDENTIFIER) // width
				expect(range?.children[1].type).toBe(PRELUDE_OPERATOR) // >=
				expect(range?.children[2].type).toBe(DIMENSION) // 400px
			})

			test('should keep a function value whole in range syntax', () => {
				const [query] = parse_atrule_prelude('media', '(width >= calc(1px + 2px)) and (color)')
				const range = (query as MediaQuery).children[0] as FeatureRange

				expect(range.text).toBe('(width >= calc(1px + 2px))')
				expect(range.children.map((c) => c.text)).toEqual(['width', '>=', 'calc(1px + 2px)'])
				const fn = range.children[2] as Function
				expect(fn.name).toBe('calc')
				expect(fn.value).toBe('1px + 2px')
			})

			test('should keep a leading function value whole in range syntax', () => {
				const [query] = parse_atrule_prelude('media', '(calc(1px) < width < 5px)')
				const range = (query as MediaQuery).children[0] as FeatureRange

				expect(range.children.map((c) => c.text)).toEqual(['calc(1px)', '<', 'width', '<', '5px'])
			})

			test('should tokenize a bare = as its own comparator', () => {
				const [query] = parse_atrule_prelude('media', '(width=>1000px)')
				const range = (query as MediaQuery).children[0] as FeatureRange

				expect(range.children.map((c) => c.text)).toEqual(['width', '=', '>', '1000px'])
			})

			test('should tokenize >= and <= as a single comparator', () => {
				const [query] = parse_atrule_prelude('media', '(100px<=width>=1000px)')
				const range = (query as MediaQuery).children[0] as FeatureRange

				expect(range.children.map((c) => c.text)).toEqual(['100px', '<=', 'width', '>=', '1000px'])
			})

			test('should add the feature name as a child', () => {
				const [query] = parse_atrule_prelude('media', '(500px > width > 1000px)')
				const range = (query as MediaQuery).children[0] as FeatureRange

				expect(range.name).toBe('width')
				expect(range.children.map((c) => c.text)).toEqual(['500px', '>', 'width', '>', '1000px'])
				expect(range.children[2].type).toBe(IDENTIFIER)
			})

			test('should add the feature name as a child via parse()', () => {
				const ast = parse('@media (width >= 400px) {}')
				const range = (ast.first_child as Atrule).prelude!.first_child!.first_child as FeatureRange

				expect(range.children.map((c) => c.type_name)).toEqual([
					'Identifier',
					'Operator',
					'Dimension',
				])
			})

			test('should parse range syntax with double comparison', () => {
				const css = '@media (50px <= width <= 100px) { }'
				const ast = parse(css)
				const atRule = ast.first_child! as Atrule
				const queryChildren =
					((atRule.prelude as AtrulePrelude | null)?.children[0] as MediaQuery | undefined)
						?.children || []
				const range = queryChildren.find((c) => c.type === FEATURE_RANGE) as
					| FeatureRange
					| undefined

				expect(range?.type).toBe(FEATURE_RANGE)
				expect(range?.name).toBe('width')
				expect(range?.children.length).toBe(5) // dim, op, name, op, dim

				// Verify child types
				expect(range?.children[0].type).toBe(DIMENSION) // 50px
				expect(range?.children[1].type).toBe(PRELUDE_OPERATOR) // <=
				expect(range?.children[2].type).toBe(IDENTIFIER) // width
				expect(range?.children[3].type).toBe(PRELUDE_OPERATOR) // <=
				expect((range!.children[1] as PreludeOperator).value).toBe('<=')
				expect((range!.children[3] as PreludeOperator).value).toBe('<=')
				expect(range?.children[4].type).toBe(DIMENSION) // 100px
			})

			test('should parse range syntax with less-than', () => {
				const css = '@media (400px < width) { }'
				const ast = parse(css)
				const atRule = ast.first_child! as Atrule
				const queryChildren =
					((atRule.prelude as AtrulePrelude | null)?.children[0] as MediaQuery | undefined)
						?.children || []
				const range = queryChildren.find((c) => c.type === FEATURE_RANGE) as
					| FeatureRange
					| undefined

				expect(range?.type).toBe(FEATURE_RANGE)
				expect(range?.name).toBe('width')
				expect(range?.children.length).toBe(3)

				// Verify child types
				expect(range?.children[0].type).toBe(DIMENSION) // 400px
				expect(range?.children[1].type).toBe(PRELUDE_OPERATOR) // <
				expect(range?.children[2].type).toBe(IDENTIFIER) // width
				expect((range!.children[1] as PreludeOperator).value).toBe('<')
			})

			test('should parse range syntax with equals', () => {
				const css = '@media (width = 500px) { }'
				const ast = parse(css)
				const atRule = ast.first_child! as Atrule
				const queryChildren =
					((atRule.prelude as AtrulePrelude | null)?.children[0] as MediaQuery | undefined)
						?.children || []
				const range = queryChildren.find((c) => c.type === FEATURE_RANGE) as
					| FeatureRange
					| undefined

				expect(range?.type).toBe(FEATURE_RANGE)
				expect(range?.name).toBe('width')
				expect(range?.children.length).toBe(3)

				// Verify child types
				expect(range?.children[0].type).toBe(IDENTIFIER) // width
				expect(range?.children[1].type).toBe(PRELUDE_OPERATOR) // =
				expect(range?.children[2].type).toBe(DIMENSION) // 500px
			})

			test('should parse comma-separated media queries', () => {
				const css = '@media screen, print { }'
				const ast = parse(css)
				const atRule = ast.first_child! as Atrule
				const children = (atRule.prelude as AtrulePrelude | null)?.children || []

				// Should have 2 media query nodes
				const queries = children.filter((c) => c.type === MEDIA_QUERY)
				expect(queries.length).toBe(2)
				const [screen, print] = queries
				expect(screen.type_name).toBe('MediaQuery')
				expect(screen.text).toBe('screen')
				expect(print.type_name).toBe('MediaQuery')
				expect(print.text).toBe('print')
			})
		})

		describe('@media function tokens', () => {
			// `name(` without whitespace is a function token, which Media Queries 4 calls <general-enclosed>.
			// It is not the `not` operator: `not (color)` with whitespace is.
			function media_query(css: string): MediaQuery {
				const prelude = (parse(css).first_child as Atrule).prelude as AtrulePrelude
				expect(prelude.children.length).toBe(1)
				return prelude.children[0] as MediaQuery
			}

			test('should keep not(color) in a single MediaQuery', () => {
				const query = media_query('@media screen and not(color) {}')

				expect(query.type).toBe(MEDIA_QUERY)
				expect(query.text).toBe('screen and not(color)')
				expect(query.children.map((c) => [c.type, c.text])).toEqual([
					[MEDIA_TYPE, 'screen'],
					[PRELUDE_OPERATOR, 'and'],
					[FUNCTION, 'not(color)'],
				])
			})

			test('should keep LAYER(default) in a single MediaQuery', () => {
				const query = media_query('@media LAYER(default) {}')

				expect(query.text).toBe('LAYER(default)')
				expect(query.children.map((c) => [c.type, c.text])).toEqual([[FUNCTION, 'LAYER(default)']])
				expect((query.first_child as Function).name).toBe('LAYER')
				expect((query.first_child as Function).value).toBe('default')
			})

			test('should keep a function before a feature in a single MediaQuery', () => {
				const query = media_query('@media foo(bar) and (a:1) {}')

				expect(query.children.map((c) => [c.type, c.text])).toEqual([
					[FUNCTION, 'foo(bar)'],
					[PRELUDE_OPERATOR, 'and'],
					[MEDIA_FEATURE, '(a:1)'],
				])
			})

			test('should parse functions glued to features without whitespace', () => {
				const query = media_query('@media (min-width:768px)and(max-width:1024px) {}')

				expect(query.text).toBe('(min-width:768px)and(max-width:1024px)')
				expect(query.children.map((c) => [c.type, c.text])).toEqual([
					[MEDIA_FEATURE, '(min-width:768px)'],
					[FUNCTION, 'and(max-width:1024px)'],
				])
			})

			test('should cover the whole query with the function node span', () => {
				const query = media_query('@media screen and not(color) {}')
				const fn = query.children[2]

				expect(fn.start).toBe(18)
				expect(fn.end).toBe(28)
				expect(query.start).toBe(7)
				expect(query.end).toBe(28)
			})

			test('should handle nested parentheses inside the function', () => {
				const query = media_query('@media foo((a) and (b)) {}')

				expect(query.children.map((c) => [c.type, c.text])).toEqual([
					[FUNCTION, 'foo((a) and (b))'],
				])
			})

			test('should still split queries on commas around functions', () => {
				const prelude = (parse('@media foo(a), print {}').first_child as Atrule)
					.prelude as AtrulePrelude

				expect(prelude.children.map((c) => c.text)).toEqual(['foo(a)', 'print'])
				expect((prelude.children[0] as MediaQuery).first_child!.type).toBe(FUNCTION)
			})

			test('should keep the query that matches after one that cannot (not(print), all)', () => {
				// not(print) is <general-enclosed> and evaluates to unknown, but `all` still matches
				const prelude = (parse('@media not(print), all {}').first_child as Atrule)
					.prelude as AtrulePrelude
				const [first, second] = prelude.children as MediaQuery[]

				expect(prelude.children.length).toBe(2)
				expect(first.children.map((c) => [c.type, c.text])).toEqual([[FUNCTION, 'not(print)']])
				expect(second.children.map((c) => [c.type, c.text])).toEqual([[MEDIA_TYPE, 'all']])
			})

			test('should work through parse_atrule_prelude()', () => {
				const result = parse_atrule_prelude('media', 'screen and not(color)')

				expect(result.length).toBe(1)
				expect(result[0].text).toBe('screen and not(color)')
				expect((result[0] as MediaQuery).children.map((c) => c.type)).toEqual([
					MEDIA_TYPE,
					PRELUDE_OPERATOR,
					FUNCTION,
				])
			})

			test('should still read `not (color)` with whitespace as operator and feature', () => {
				const query = media_query('@media screen and not (color) {}')

				expect(query.children.map((c) => [c.type, c.text])).toEqual([
					[MEDIA_TYPE, 'screen'],
					[PRELUDE_OPERATOR, 'and'],
					[PRELUDE_OPERATOR, 'not'],
					[MEDIA_FEATURE, '(color)'],
				])
			})
		})

		describe('nested conditions', () => {
			// `( <condition> )` is a group of features/functions joined by and/or/not, like the nested
			// SupportsQuery of @supports: a MediaQuery/ContainerQuery that owns its parentheses
			function prelude_of(css: string): AtrulePrelude {
				return (parse(css).first_child as Atrule).prelude as AtrulePrelude
			}
			function shape(node: {
				children: readonly { type_name: string; text: string }[]
			}): [string, string][] {
				return node.children.map((c) => [c.type_name, c.text])
			}

			test('should nest a group of features in @media', () => {
				const prelude = prelude_of('@media ((a:1) and (b:2)) {}')
				const query = prelude.first_child as MediaQuery
				const group = query.first_child as MediaQuery

				expect(prelude.children.length).toBe(1)
				expect(query.type).toBe(MEDIA_QUERY)
				expect(query.text).toBe('((a:1) and (b:2))')
				expect(query.children.length).toBe(1)
				expect(group.type).toBe(MEDIA_QUERY)
				expect(group.text).toBe('((a:1) and (b:2))')
				expect(shape(group)).toEqual([
					['Feature', '(a:1)'],
					['Operator', 'and'],
					['Feature', '(b:2)'],
				])
				expect((group.children[0] as MediaFeature).property).toBe('a')
				expect((group.children[2] as MediaFeature).property).toBe('b')
				expect((group.children[2] as MediaFeature).value!.text).toBe('2')
			})

			test('should nest a group after not', () => {
				const query = prelude_of('@media not ((a:1) or (b:2)) {}').first_child as MediaQuery

				expect(shape(query)).toEqual([
					['Operator', 'not'],
					['MediaQuery', '((a:1) or (b:2))'],
				])
				expect(shape(query.children[1] as MediaQuery)).toEqual([
					['Feature', '(a:1)'],
					['Operator', 'or'],
					['Feature', '(b:2)'],
				])
			})

			test('should nest a group as a later operand', () => {
				const query = prelude_of('@media (a:1) and ((b:2) or (c:3)) {}').first_child as MediaQuery

				expect(shape(query)).toEqual([
					['Feature', '(a:1)'],
					['Operator', 'and'],
					['MediaQuery', '((b:2) or (c:3))'],
				])
				expect((query.children[0] as MediaFeature).property).toBe('a')
				expect(shape(query.children[2] as MediaQuery)).toEqual([
					['Feature', '(b:2)'],
					['Operator', 'or'],
					['Feature', '(c:3)'],
				])
			})

			test('should nest a group after a media type', () => {
				const query = prelude_of('@media screen and ((a:1) or (b:2)) {}').first_child as MediaQuery

				expect(shape(query)).toEqual([
					['MediaType', 'screen'],
					['Operator', 'and'],
					['MediaQuery', '((a:1) or (b:2))'],
				])
			})

			test('should nest groups inside groups', () => {
				const query = prelude_of('@media (((a:1) or (b:2)) and (c:3)) {}').first_child as MediaQuery
				const outer = query.first_child as MediaQuery

				expect(shape(outer)).toEqual([
					['MediaQuery', '((a:1) or (b:2))'],
					['Operator', 'and'],
					['Feature', '(c:3)'],
				])
				expect(shape(outer.first_child as MediaQuery)).toEqual([
					['Feature', '(a:1)'],
					['Operator', 'or'],
					['Feature', '(b:2)'],
				])
			})

			test('should nest a negated feature', () => {
				const query = prelude_of('@media (not (a:1)) {}').first_child as MediaQuery

				expect(shape(query.first_child as MediaQuery)).toEqual([
					['Operator', 'not'],
					['Feature', '(a:1)'],
				])
			})

			test('should nest a group of functions and features', () => {
				const query = prelude_of('@media (not(print) and (a:1)) {}').first_child as MediaQuery

				expect(shape(query.first_child as MediaQuery)).toEqual([
					['Function', 'not(print)'],
					['Operator', 'and'],
					['Feature', '(a:1)'],
				])
			})

			test('should accept whitespace and comments inside the group parentheses', () => {
				const query = prelude_of('@media ( /* c */ (a:1) and (b:2) ) {}').first_child as MediaQuery
				const group = query.first_child as MediaQuery

				expect(group.text).toBe('( /* c */ (a:1) and (b:2) )')
				expect(shape(group)).toEqual([
					['Feature', '(a:1)'],
					['Operator', 'and'],
					['Feature', '(b:2)'],
				])
			})

			test('should keep splitting queries on commas around a group', () => {
				const prelude = prelude_of('@media ((a:1) and (b:2)), print {}')

				expect(prelude.children.map((c) => c.text)).toEqual(['((a:1) and (b:2))', 'print'])
				expect((prelude.first_child as MediaQuery).first_child!.type).toBe(MEDIA_QUERY)
			})

			test('should set the positions of a group', () => {
				const css = '@media\n  screen and ((a:1) or\n (b:2)) {}'
				const query = prelude_of(css).first_child as MediaQuery
				const group = query.children[2] as MediaQuery
				const [first, , second] = group.children

				expect(group.start).toBe(css.indexOf('((a:1)'))
				expect(group.end).toBe(css.indexOf(' {}'))
				expect([group.line, group.column]).toEqual([2, 14])
				expect([first.start, first.line, first.column]).toEqual([css.indexOf('(a:1)'), 2, 15])
				expect([second.start, second.line, second.column]).toEqual([css.indexOf('(b:2)'), 3, 2])
			})

			test('should leave plain features alone', () => {
				for (const feature of [
					'(color)',
					'(not-a-feature: 1)',
					'(a:1)',
					'(min-width: calc(1px + 2px))',
				]) {
					const query = prelude_of(`@media ${feature} {}`).first_child as MediaQuery
					expect(shape(query)).toEqual([['Feature', feature]])
				}
			})

			test('should leave range features alone, also when they start with a function', () => {
				for (const range of ['(50px <= width <= 100px)', '(calc(1px) < width)']) {
					const query = prelude_of(`@media ${range} {}`).first_child as MediaQuery
					expect(shape(query)).toEqual([['MediaFeatureRange', range]])
				}
			})

			test('should not nest a group that holds something other than conditions', () => {
				const query = prelude_of('@media ((a:1) "x") {}').first_child as MediaQuery

				expect(query.text).toBe('((a:1) "x")')
				expect(query.children.length).toBe(1)
				expect(query.first_child!.type).toBe(MEDIA_FEATURE)
			})

			test('should keep an unclosed group as Raw', () => {
				const prelude = (parse('@media ((a:1) and (b:2) {}').first_child as Atrule).prelude

				expect(prelude!.type).toBe(RAW)
			})

			test('should nest groups in the media list of @import', () => {
				const prelude = prelude_of('@import url(x.css) ((a:1) and (b:2));')
				const query = prelude.children.find((c) => c.type === MEDIA_QUERY) as MediaQuery

				expect(query.text).toBe('((a:1) and (b:2))')
				expect(query.first_child!.type).toBe(MEDIA_QUERY)
			})

			test('should work through parse_atrule_prelude()', () => {
				const result = parse_atrule_prelude('media', '((a:1) and (b:2)), print')

				expect(result.map((n) => n.text)).toEqual(['((a:1) and (b:2))', 'print'])
				expect(shape((result[0] as MediaQuery).first_child as MediaQuery)).toEqual([
					['Feature', '(a:1)'],
					['Operator', 'and'],
					['Feature', '(b:2)'],
				])
			})

			describe('@container', () => {
				test('should nest a group of features', () => {
					const query = prelude_of('@container ((a:1) and (b:2)) {}').first_child as ContainerQuery
					const group = query.first_child as ContainerQuery

					expect(query.type).toBe(CONTAINER_QUERY)
					expect(query.children.length).toBe(1)
					expect(group.type).toBe(CONTAINER_QUERY)
					expect(group.text).toBe('((a:1) and (b:2))')
					expect(shape(group)).toEqual([
						['Feature', '(a:1)'],
						['Operator', 'and'],
						['Feature', '(b:2)'],
					])
				})

				test('should nest a group after a container name and an operand', () => {
					const query = prelude_of('@container card (a:1) and ((b:2) or (c:3)) {}')
						.first_child as ContainerQuery

					expect(shape(query)).toEqual([
						['Identifier', 'card'],
						['Feature', '(a:1)'],
						['Operator', 'and'],
						['ContainerQuery', '((b:2) or (c:3))'],
					])
				})

				test('should nest a group after not', () => {
					const query = prelude_of('@container not ((a:1) or (b:2)) {}')
						.first_child as ContainerQuery

					expect(shape(query)).toEqual([
						['Operator', 'not'],
						['ContainerQuery', '((a:1) or (b:2))'],
					])
				})

				test('should nest a group of style() queries', () => {
					const query = prelude_of('@container (style(--a:1) and style(--b:2)) {}')
						.first_child as ContainerQuery

					expect(shape(query.first_child as ContainerQuery)).toEqual([
						['Function', 'style(--a:1)'],
						['Operator', 'and'],
						['Function', 'style(--b:2)'],
					])
				})

				test('should leave plain features alone', () => {
					const query = prelude_of('@container (min-width: 400px) {}').first_child as ContainerQuery

					expect(shape(query)).toEqual([['Feature', '(min-width: 400px)']])
				})
			})
		})

		describe('@container', () => {
			test('should parse unnamed container query', () => {
				const css = '@container (min-width: 400px) { }'
				const ast = parse(css)
				const atRule = ast.first_child! as Atrule

				expect(atRule?.type).toBe(AT_RULE)
				expect(atRule?.name).toBe('container')

				const children = (atRule.prelude as AtrulePrelude | null)?.children || []
				expect(children.length).toBeGreaterThan(0)
				expect(children[0].type).toBe(CONTAINER_QUERY)
			})

			test('should parse named container query', () => {
				const css = '@container sidebar (min-width: 400px) { }'
				const ast = parse(css)
				const atRule = ast.first_child! as Atrule
				const children = (atRule.prelude as AtrulePrelude | null)?.children || []

				expect(children[0].type).toBe(CONTAINER_QUERY)

				const [ident, media_feature] = (children[0] as ContainerQuery).children
				// Should have name and feature
				expect(ident.type).toBe(IDENTIFIER)
				expect(media_feature.type).toBe(MEDIA_FEATURE)
			})

			test('should parse style container query', () => {
				const css = '@container style(--custom: 1) { }'
				const ast = parse(css)
				const atRule = ast.first_child! as Atrule
				const children = (atRule.prelude as AtrulePrelude | null)?.children || []

				expect(children[0].type).toBe(CONTAINER_QUERY)

				const [fn] = (children[0] as ContainerQuery).children as Function[]
				expect(fn.type_name).toBe('Function')
				expect(fn.text).toBe('style(--custom: 1)')
				expect(fn.value).toBe('--custom: 1')

				// style()'s argument should be deep-parsed into a SupportsDeclaration
				const decl = fn.children[0]
				expect(decl.type).toBe(SUPPORTS_DECLARATION)
				expect(decl.text).toBe('--custom: 1')
				expect((decl as SupportsDeclaration).property).toBe('--custom')
				expect((decl as SupportsDeclaration).value?.type).toBe(VALUE)
				expect((decl as SupportsDeclaration).value?.text).toBe('1')
			})

			test('should parse named style container query', () => {
				const css = '@container mytest style(--custom: 1) { }'
				const ast = parse(css)
				const atRule = ast.first_child! as Atrule
				const children = (atRule.prelude as AtrulePrelude | null)?.children || []

				expect(children[0].type).toBe(CONTAINER_QUERY)

				const [ident, fn] = (children[0] as ContainerQuery).children as [CSSNode, Function]
				expect(ident.type_name).toBe('Identifier')
				expect(ident.text).toBe('mytest')
				expect(fn.type_name).toBe('Function')
				expect(fn.text).toBe('style(--custom: 1)')
				expect(fn.value).toBe('--custom: 1')
				expect(fn.children[0].type).toBe(SUPPORTS_DECLARATION)
			})

			test('should parse a boolean group inside style() into child nodes', () => {
				const css = '@container style((--a: 1) and (--b: 2)) { }'
				const ast = parse(css)
				const atRule = ast.first_child! as Atrule
				const query = (atRule.prelude as AtrulePrelude).children[0] as ContainerQuery
				const fn = query.children[0] as Function

				expect(fn.type).toBe(FUNCTION)
				// Only children are added: text and value are unchanged
				expect(fn.text).toBe('style((--a: 1) and (--b: 2))')
				expect(fn.value).toBe('(--a: 1) and (--b: 2)')
				expect(fn.children.map((c) => c.type)).toEqual([
					SUPPORTS_QUERY,
					PRELUDE_OPERATOR,
					SUPPORTS_QUERY,
				])
				expect(fn.children.map((c) => c.text)).toEqual(['(--a: 1)', 'and', '(--b: 2)'])
				expect(fn.children[0].first_child?.type).toBe(SUPPORTS_DECLARATION)
				expect(fn.children[2].first_child?.type).toBe(SUPPORTS_DECLARATION)
			})

			test('should parse a named container with style(not (...)) into child nodes', () => {
				const css = '@container name style(not (--a: 1)) { }'
				const ast = parse(css)
				const atRule = ast.first_child! as Atrule
				const query = (atRule.prelude as AtrulePrelude).children[0] as ContainerQuery
				const fn = query.children[1] as Function

				expect(fn.type).toBe(FUNCTION)
				expect(fn.text).toBe('style(not (--a: 1))')
				expect(fn.children.map((c) => c.type)).toEqual([PRELUDE_OPERATOR, SUPPORTS_QUERY])
				expect(fn.children[1].text).toBe('(--a: 1)')
				expect(fn.children[1].first_child?.type).toBe(SUPPORTS_DECLARATION)
			})

			test('should parse container query with name only (no conditions)', () => {
				// Container conditions are optional when a container name is specified
				// See https://bugzilla.mozilla.org/show_bug.cgi?id=2016474
				const css = '@container sidebar { }'
				const ast = parse(css)
				const atRule = ast.first_child! as Atrule
				const children = (atRule.prelude as AtrulePrelude | null)?.children || []

				expect(children[0].type).toBe(CONTAINER_QUERY)

				const [ident] = (children[0] as ContainerQuery).children
				expect(ident.type).toBe(IDENTIFIER)
				expect(ident.text).toBe('sidebar')
				expect(ident.type_name).toBe('Identifier')
			})

			test('should parse container query with hyphenated name only', () => {
				// Container conditions are optional when a container name is specified
				// See https://bugzilla.mozilla.org/show_bug.cgi?id=2016474
				const css = '@container my-layout { .card { color: red } }'
				const ast = parse(css)
				const atRule = ast.first_child! as Atrule
				const children = (atRule.prelude as AtrulePrelude | null)?.children || []

				expect(children[0].type).toBe(CONTAINER_QUERY)

				const [ident] = (children[0] as ContainerQuery).children
				expect(ident.type).toBe(IDENTIFIER)
				expect(ident.text).toBe('my-layout')
			})

			test('should handle a very complex container query', () => {
				const css = `@container style(--themeBackground),
						not style(background-color: red),
						style(color: green) and style(background-color: transparent),
						style(--themeColor: blue) or style(--themeColor: purple) {
					/* <stylesheet> */
				}`
				const ast = parse(css)
				const atRule = ast.first_child! as Atrule
				const children = (atRule.prelude as AtrulePrelude | null)?.children || []
				expect(children[0].type).toBe(CONTAINER_QUERY)

				const container = children[0] as ContainerQuery
				const [style1, not1, style2, style3, and, style4, style5, or, style6] =
					container.children as Function[]
				expect(style1.type_name).toBe('Function')
				expect(style1.name).toBe('style')
				expect(not1.type_name).toBe('Operator')
				expect(not1.text).toBe('not')
				expect(style2.type_name).toBe('Function')
				expect(style2.name).toBe('style')
				expect(style3.type_name).toBe('Function')
				expect(style3.name).toBe('style')
				expect(and.type_name).toBe('Operator')
				expect(and.text).toBe('and')
				expect(style4.type_name).toBe('Function')
				expect(style4.name).toBe('style')
				expect(style5.type_name).toBe('Function')
				expect(style5.name).toBe('style')
				expect(or.type_name).toBe('Operator')
				expect(or.text).toBe('or')
				expect(style6.type_name).toBe('Function')
				expect(style6.name).toBe('style')
			})
		})

		describe('@supports', () => {
			test('should parse single feature query', () => {
				const css = '@supports (display: flex) { }'
				const ast = parse(css)
				const atRule = ast.first_child! as Atrule

				expect(atRule?.type).toBe(AT_RULE)
				expect(atRule?.name).toBe('supports')

				const children = (atRule.prelude as AtrulePrelude | null)?.children || []
				expect(children.some((c) => c.type === SUPPORTS_QUERY)).toBe(true)

				const query = children.find((c) => c.type === SUPPORTS_QUERY) as SupportsQuery | undefined
				expect(query?.value).toContain('display: flex')
			})

			test('should trim whitespace and comments from supports queries', () => {
				const css = '@supports (/* comment */   display: flex   /* test */) { }'
				const ast = parse(css)
				const atRule = ast.first_child! as Atrule
				const children = (atRule.prelude as AtrulePrelude | null)?.children || []
				const query = children.find((c) => c.type === SUPPORTS_QUERY) as SupportsQuery | undefined

				expect(query?.value).toBe('display: flex')
			})

			test('should parse complex supports query with operators', () => {
				const css = '@supports (display: flex) and (gap: 1rem) { }'
				const ast = parse(css)
				const atRule = ast.first_child! as Atrule
				const children = (atRule.prelude as AtrulePrelude).children || []

				// Should have 2 queries and 1 operator
				const queries = children.filter((c) => c.type === SUPPORTS_QUERY)
				const operators = children.filter((c) => c.type === PRELUDE_OPERATOR)

				expect(queries.length).toBe(2)
				expect(operators.length).toBe(1)
			})

			test('should parse a function condition, e.g. selector()', () => {
				const css = '@supports selector([popover]:open) { }'
				const ast = parse(css)
				const atRule = ast.first_child! as Atrule
				const children = (atRule.prelude as AtrulePrelude).children || []

				expect(children.length).toBe(1)
				expect(children[0].type).toBe(FUNCTION)
				expect(children[0].text).toBe('selector([popover]:open)')
			})

			test("should deep-parse selector()'s argument into a SelectorList", () => {
				const css = '@supports selector(:has(> a)) { }'
				const ast = parse(css)
				const atRule = ast.first_child! as Atrule
				const children = (atRule.prelude as AtrulePrelude).children || []
				const fn = children[0] as Function

				expect(fn.type).toBe(FUNCTION)
				const selectorList = fn.children[0]
				expect(selectorList.type).toBe(SELECTOR_LIST)
				expect(selectorList.text).toBe(':has(> a)')
			})

			test("should deep-parse style()'s argument into a SupportsDeclaration, not a selector", () => {
				const css = '@supports style(--custom: 1) { }'
				const ast = parse(css)
				const atRule = ast.first_child! as Atrule
				const children = (atRule.prelude as AtrulePrelude).children || []
				const fn = children[0] as Function

				expect(fn.type).toBe(FUNCTION)
				const decl = fn.children[0]
				expect(decl.type).toBe(SUPPORTS_DECLARATION)
				expect(decl.text).toBe('--custom: 1')
			})

			test('should parse a function condition combined with a feature query', () => {
				const css = '@supports selector(:has(a)) and (display: flex) { }'
				const ast = parse(css)
				const atRule = ast.first_child! as Atrule
				const children = (atRule.prelude as AtrulePrelude).children || []

				expect(children.map((c) => c.type)).toEqual([FUNCTION, PRELUDE_OPERATOR, SUPPORTS_QUERY])
				expect(children[0].text).toBe('selector(:has(a))')
			})

			test('should parse "not" before a function condition', () => {
				const css = '@supports not selector([popover]:open) { }'
				const ast = parse(css)
				const atRule = ast.first_child! as Atrule
				const children = (atRule.prelude as AtrulePrelude).children || []

				expect(children.map((c) => c.type)).toEqual([PRELUDE_OPERATOR, FUNCTION])
				expect(children[1].text).toBe('selector([popover]:open)')
			})

			test('should parse a nested boolean group into child nodes', () => {
				const css = '@supports ((display: grid) and (display: flex)) { }'
				const ast = parse(css)
				const atRule = ast.first_child! as Atrule
				const children = (atRule.prelude as AtrulePrelude).children
				const outer = children[0] as SupportsQuery

				expect(children.length).toBe(1)
				expect(outer.type).toBe(SUPPORTS_QUERY)
				// Only children are added: text and value are unchanged
				expect(outer.text).toBe('((display: grid) and (display: flex))')
				expect(outer.value).toBe('(display: grid) and (display: flex)')
				expect(outer.children.map((c) => c.type)).toEqual([
					SUPPORTS_QUERY,
					PRELUDE_OPERATOR,
					SUPPORTS_QUERY,
				])
				expect(outer.children.map((c) => c.text)).toEqual([
					'(display: grid)',
					'and',
					'(display: flex)',
				])
				expect(outer.children[0].first_child?.type).toBe(SUPPORTS_DECLARATION)
				expect(outer.children[2].first_child?.type).toBe(SUPPORTS_DECLARATION)
			})

			test('should parse "not" before a nested boolean group', () => {
				const css = '@supports not ((a: 1) or (b: 2)) { }'
				const ast = parse(css)
				const atRule = ast.first_child! as Atrule
				const children = (atRule.prelude as AtrulePrelude).children

				expect(children.map((c) => c.type)).toEqual([PRELUDE_OPERATOR, SUPPORTS_QUERY])
				const group = children[1] as SupportsQuery
				expect(group.text).toBe('((a: 1) or (b: 2))')
				expect(group.children.map((c) => c.text)).toEqual(['(a: 1)', 'or', '(b: 2)'])
			})

			test('should parse three levels of nested boolean groups', () => {
				const css = '@supports (((a: 1) and (b: 2)) or (c: 3)) { }'
				const ast = parse(css)
				const atRule = ast.first_child! as Atrule
				const outer = (atRule.prelude as AtrulePrelude).children[0] as SupportsQuery

				expect(outer.children.map((c) => c.text)).toEqual(['((a: 1) and (b: 2))', 'or', '(c: 3)'])
				const middle = outer.children[0] as SupportsQuery
				expect(middle.type).toBe(SUPPORTS_QUERY)
				expect(middle.children.map((c) => c.text)).toEqual(['(a: 1)', 'and', '(b: 2)'])
				expect(middle.children[0].first_child?.type).toBe(SUPPORTS_DECLARATION)
				expect(outer.children[2].first_child?.type).toBe(SUPPORTS_DECLARATION)
			})

			test('should parse a function condition inside a nested group', () => {
				const css = '@supports ((selector(:hover)) and (display: grid)) { }'
				const ast = parse(css)
				const atRule = ast.first_child! as Atrule
				const outer = (atRule.prelude as AtrulePrelude).children[0] as SupportsQuery

				expect(outer.children.map((c) => c.type)).toEqual([
					SUPPORTS_QUERY,
					PRELUDE_OPERATOR,
					SUPPORTS_QUERY,
				])
				const fn = outer.children[0].first_child as Function
				expect(fn.type).toBe(FUNCTION)
				expect(fn.text).toBe('selector(:hover)')
				expect(fn.first_child?.type).toBe(SELECTOR_LIST)
			})

			test('should keep a simple declaration group as SupportsQuery > SupportsDeclaration', () => {
				for (const css of ['@supports (display: grid) { }', '@supports not (display: grid) { }']) {
					const ast = parse(css)
					const atRule = ast.first_child! as Atrule
					const children = (atRule.prelude as AtrulePrelude).children
					const query = children.at(-1) as SupportsQuery

					expect(query.text).toBe('(display: grid)')
					expect(query.child_count).toBe(1)
					expect(query.first_child?.type).toBe(SUPPORTS_DECLARATION)
				}
			})

			test('should keep a non-nested style() argument as a single SupportsDeclaration', () => {
				const css = '@supports style(--custom: 1) { }'
				const ast = parse(css)
				const atRule = ast.first_child! as Atrule
				const fn = (atRule.prelude as AtrulePrelude).children[0] as Function

				expect(fn.child_count).toBe(1)
				expect(fn.first_child?.type).toBe(SUPPORTS_DECLARATION)
			})

			test('should slice nested nodes back to the right source substrings', () => {
				const css = '@supports (\n  (a: 1) and /* c */\n  ((b: 2) or (c: 3))\n) { }'
				const ast = parse(css)
				const atRule = ast.first_child! as Atrule
				const outer = (atRule.prelude as AtrulePrelude).children[0] as SupportsQuery

				type Sliceable = { start: number; end: number; text: string; children?: Sliceable[] }
				function check(node: Sliceable) {
					expect(css.slice(node.start, node.end)).toBe(node.text)
					for (const child of node.children ?? []) {
						check(child)
					}
				}
				check(outer)
				expect(outer.children.map((c) => c.text)).toEqual(['(a: 1)', 'and', '((b: 2) or (c: 3))'])
				expect((outer.children[2] as SupportsQuery).children.map((c) => c.text)).toEqual([
					'(b: 2)',
					'or',
					'(c: 3)',
				])
			})

			test('should have a SupportsDeclaration as direct child of SupportsQuery', () => {
				const css = '@supports (display: flex) { }'
				const ast = parse(css)
				const atRule = ast.first_child! as Atrule
				const children = (atRule.prelude as AtrulePrelude).children || []
				const query = children.find((c) => c.type === SUPPORTS_QUERY) as SupportsQuery

				expect(query.has_children).toBe(true)
				expect(query.children.length).toBe(1)
				expect(query.children[0].type).toBe(SUPPORTS_DECLARATION)
			})

			test('should not truncate the query at a nested function paren, e.g. calc()', () => {
				const css = '@supports (width: calc(1px + 2px)) { }'
				const ast = parse(css)
				const atRule = ast.first_child! as Atrule
				const children = (atRule.prelude as AtrulePrelude).children || []
				const query = children.find((c) => c.type === SUPPORTS_QUERY) as SupportsQuery | undefined

				// The query's own closing paren must be found, not calc()'s
				expect(query?.value).toBe('width: calc(1px + 2px)')
			})

			test('should have a Declaration with property inside SupportsDeclaration', () => {
				const css = '@supports (display: flex) { }'
				const ast = parse(css)
				const atRule = ast.first_child! as Atrule
				const children = (atRule.prelude as AtrulePrelude).children || []
				const query = children.find((c) => c.type === SUPPORTS_QUERY) as SupportsQuery
				const supportsDecl = query.children[0] as SupportsDeclaration
				const decl = supportsDecl.children[0] as Declaration

				expect(supportsDecl.type).toBe(SUPPORTS_DECLARATION)
				expect(decl.type).toBe(DECLARATION)
				expect(decl.property).toBe('display')
				expect(decl.is_vendor_prefixed).toBe(false)
			})

			test('should detect vendor-prefixed property via Declaration.is_vendor_prefixed', () => {
				const css = '@supports (-webkit-appearance: none) { }'
				const ast = parse(css)
				const atRule = ast.first_child! as Atrule
				const children = (atRule.prelude as AtrulePrelude).children || []
				const query = children.find((c) => c.type === SUPPORTS_QUERY) as SupportsQuery
				const supportsDecl = query.children[0] as SupportsDeclaration
				const decl = supportsDecl.children[0] as Declaration

				expect(decl.property).toBe('-webkit-appearance')
				expect(decl.is_vendor_prefixed).toBe(true)
			})

			test('should have a Value child on the Declaration inside SupportsDeclaration', () => {
				const css = '@supports (display: flex) { }'
				const ast = parse(css)
				const atRule = ast.first_child! as Atrule
				const children = (atRule.prelude as AtrulePrelude).children || []
				const query = children.find((c) => c.type === SUPPORTS_QUERY) as SupportsQuery
				const supportsDecl = query.children[0] as SupportsDeclaration
				const decl = supportsDecl.children[0] as Declaration

				expect(decl.value).not.toBeNull()
				expect((decl.value as CSSNode).text).toBe('flex')
			})

			test('should build SupportsDeclaration for each query in a multi-condition supports', () => {
				const css = '@supports (display: flex) and (gap: 1rem) { }'
				const ast = parse(css)
				const atRule = ast.first_child! as Atrule
				const children = (atRule.prelude as AtrulePrelude).children || []

				expect(children.map((child) => child.type_name)).toEqual([
					'SupportsQuery',
					'Operator',
					'SupportsQuery',
				])

				const queries = children.filter((c) => c.type === SUPPORTS_QUERY) as SupportsQuery[]

				expect(queries.length).toBe(2)
				for (const query of queries) {
					expect(query.children.length).toBe(1)
					expect(query.children[0].type).toBe(SUPPORTS_DECLARATION)
				}

				const firstDecl = (queries[0].children[0] as SupportsDeclaration).children[0] as Declaration
				const secondDecl = (queries[1].children[0] as SupportsDeclaration)
					.children[0] as Declaration
				expect(firstDecl.property).toBe('display')
				expect(secondDecl.property).toBe('gap')
			})
		})

		describe('@layer', () => {
			test('should parse single layer name', () => {
				const css = '@layer base { }'
				const ast = parse(css)
				const atRule = ast.first_child! as Atrule

				expect(atRule?.type).toBe(AT_RULE)
				expect(atRule?.name).toBe('layer')

				// Filter out block node to get only prelude children
				const children = (atRule.prelude as AtrulePrelude | null)?.children || []
				expect(children.length).toBe(1)
				expect(children[0].type).toBe(LAYER_NAME)
				expect(children[0].type_name).toBe('Layer')
				expect(children[0].text).toBe('base')
				expect((children[0] as LayerName).value).toBe('base')
			})

			test('should parse comma-separated layer names', () => {
				const css = '@layer base, components, utilities;'
				const ast = parse(css)
				const atRule = ast.first_child! as Atrule

				const children = (atRule.prelude as AtrulePrelude | null)?.children || []
				expect(children.length).toBe(3)

				expect(children[0].type).toBe(LAYER_NAME)
				expect(children[0].text).toBe('base')
				expect((children[0] as LayerName).value).toBe('base')

				expect(children[1].type).toBe(LAYER_NAME)
				expect(children[1].text).toBe('components')
				expect((children[1] as LayerName).value).toBe('components')

				expect(children[2].type).toBe(LAYER_NAME)
				expect(children[2].text).toBe('utilities')
				expect((children[2] as LayerName).value).toBe('utilities')
			})

			test('should keep dotted layer names intact among comma-separated names', () => {
				const css = '@layer a.b, c;'
				const ast = parse(css)
				const atRule = ast.first_child! as Atrule

				const children = (atRule.prelude as AtrulePrelude | null)?.children || []
				expect(children.length).toBe(2)

				expect(children[0].type).toBe(LAYER_NAME)
				expect(children[0].text).toBe('a.b')
				expect((children[0] as LayerName).value).toBe('a.b')

				expect(children[1].type).toBe(LAYER_NAME)
				expect(children[1].text).toBe('c')
				expect((children[1] as LayerName).value).toBe('c')
			})
		})

		describe('@keyframes', () => {
			test('should parse keyframe name', () => {
				const css = '@keyframes slidein { }'
				const ast = parse(css)
				const atRule = ast.first_child! as Atrule

				expect(atRule?.type).toBe(AT_RULE)
				expect(atRule?.name).toBe('keyframes')

				// Filter out block node to get only prelude children
				const children = (atRule.prelude as AtrulePrelude | null)?.children || []
				expect(children.length).toBe(1)
				expect(children[0].type).toBe(IDENTIFIER)
				expect(children[0].text).toBe('slidein')
			})
		})

		describe('@property', () => {
			test('should parse custom property name', () => {
				const css = '@property --my-color { }'
				const ast = parse(css)
				const atRule = ast.first_child! as Atrule

				expect(atRule?.type).toBe(AT_RULE)
				expect(atRule?.name).toBe('property')

				// Filter out block node to get only prelude children
				const children = (atRule.prelude as AtrulePrelude | null)?.children || []
				expect(children.length).toBe(1)
				expect(children[0].type).toBe(IDENTIFIER)
				expect(children[0].text).toBe('--my-color')
			})
		})

		describe('vendor-prefixed at-rules', () => {
			test('should parse @-webkit-keyframes same as @keyframes', () => {
				const css = '@-webkit-keyframes slidein { }'
				const ast = parse(css)
				const atRule = ast.first_child! as Atrule

				expect(atRule?.type).toBe(AT_RULE)
				expect(atRule?.name).toBe('-webkit-keyframes')
				expect(atRule?.is_vendor_prefixed).toBe(true)

				// Should have identifier prelude like @keyframes
				const children = (atRule.prelude as AtrulePrelude | null)?.children || []
				expect(children.length).toBe(1)
				expect(children[0].type).toBe(IDENTIFIER)
				expect(children[0].text).toBe('slidein')
			})

			test('should parse @-moz-keyframes same as @keyframes', () => {
				const css = '@-moz-keyframes fadein { }'
				const ast = parse(css)
				const atRule = ast.first_child! as Atrule

				expect(atRule?.type).toBe(AT_RULE)
				expect(atRule?.name).toBe('-moz-keyframes')
				expect(atRule?.is_vendor_prefixed).toBe(true)

				const children = (atRule.prelude as AtrulePrelude | null)?.children || []
				expect(children.length).toBe(1)
				expect(children[0].type).toBe(IDENTIFIER)
				expect(children[0].text).toBe('fadein')
			})

			test('should parse @-o-keyframes same as @keyframes', () => {
				const css = '@-o-keyframes rotate { }'
				const ast = parse(css)
				const atRule = ast.first_child! as Atrule

				expect(atRule?.type).toBe(AT_RULE)
				expect(atRule?.name).toBe('-o-keyframes')
				expect(atRule?.is_vendor_prefixed).toBe(true)

				const children = (atRule.prelude as AtrulePrelude | null)?.children || []
				expect(children.length).toBe(1)
				expect(children[0].type).toBe(IDENTIFIER)
				expect(children[0].text).toBe('rotate')
			})

			test('should parse @-webkit-supports same as @supports', () => {
				const css = '@-webkit-supports (display: flex) { }'
				const ast = parse(css)
				const atRule = ast.first_child! as Atrule

				expect(atRule?.type).toBe(AT_RULE)
				expect(atRule?.name).toBe('-webkit-supports')
				expect(atRule?.is_vendor_prefixed).toBe(true)

				const children = (atRule.prelude as AtrulePrelude | null)?.children || []
				expect(children.length).toBeGreaterThan(0)
				expect(children[0].type).toBe(SUPPORTS_QUERY)
			})

			test('should parse @-moz-supports same as @supports', () => {
				const css = '@-moz-supports (display: grid) { }'
				const ast = parse(css)
				const atRule = ast.first_child! as Atrule

				expect(atRule?.type).toBe(AT_RULE)
				expect(atRule?.name).toBe('-moz-supports')
				expect(atRule?.is_vendor_prefixed).toBe(true)

				const children = (atRule.prelude as AtrulePrelude | null)?.children || []
				expect(children.length).toBeGreaterThan(0)
				expect(children[0].type).toBe(SUPPORTS_QUERY)
			})
		})

		describe('@font-face', () => {
			test('should have no prelude children', () => {
				const css = '@font-face { font-family: "MyFont"; }'
				const ast = parse(css)
				const atRule = ast.first_child! as Atrule

				expect(atRule?.type).toBe(AT_RULE)
				expect(atRule?.name).toBe('font-face')

				// @font-face has no prelude, children should be declarations
				const children = (atRule.prelude as AtrulePrelude | null)?.children || []
				if (children.length > 0) {
					// If parse_values is enabled, there might be declaration children
					expect(children[0].type).not.toBe(IDENTIFIER)
				}
			})
		})

		describe('@counter-style', () => {
			test('should parse identifier name', () => {
				const root = parse('@counter-style thumbs { system: cyclic; }')
				const atRule = root.first_child! as Atrule
				expect(atRule.name).toBe('counter-style')
				const ident = atRule.prelude?.first_child
				expect(ident?.type).toBe(IDENTIFIER)
				expect(ident?.text).toBe('thumbs')
			})
		})

		describe('@color-profile', () => {
			test('should parse dashed-ident name', () => {
				const root = parse('@color-profile --swop5c { rendering-intent: relative-colorimetric; }')
				const atRule = root.first_child! as Atrule
				expect(atRule.name).toBe('color-profile')
				const ident = atRule.prelude?.first_child
				expect(ident?.type).toBe(IDENTIFIER)
				expect(ident?.text).toBe('--swop5c')
			})
		})

		describe('@font-palette-values', () => {
			test('should parse dashed-ident name', () => {
				const root = parse('@font-palette-values --cool-palette { font-family: Bixa; }')
				const atRule = root.first_child! as Atrule
				expect(atRule.name).toBe('font-palette-values')
				const ident = atRule.prelude?.first_child
				expect(ident?.type).toBe(IDENTIFIER)
				expect(ident?.text).toBe('--cool-palette')
			})
		})

		describe('@position-try', () => {
			test('should parse dashed-ident name', () => {
				const root = parse('@position-try --custom-bottom { top: anchor(bottom); }')
				const atRule = root.first_child! as Atrule
				expect(atRule.name).toBe('position-try')
				const ident = atRule.prelude?.first_child
				expect(ident?.type).toBe(IDENTIFIER)
				expect(ident?.text).toBe('--custom-bottom')
			})
		})

		describe('@view-transition', () => {
			test('should parse with no prelude children', () => {
				const root = parse('@view-transition { navigation: auto; }')
				const atRule = root.first_child! as Atrule
				expect(atRule.name).toBe('view-transition')
				const children = (atRule.prelude as AtrulePrelude | null)?.children ?? []
				expect(children.length).toBe(0)
			})

			test('should parse declarations in block', () => {
				const root = parse('@view-transition { navigation: auto; }')
				const atRule = root.first_child! as Atrule
				const block = atRule.first_child as Block | null
				expect(block?.type).toBe(BLOCK)
				expect(block?.children.length).toBeGreaterThan(0)
			})
		})

		describe('@starting-style', () => {
			test('should parse with no prelude children', () => {
				const root = parse('@starting-style { .foo { color: red; } }')
				const atRule = root.first_child! as Atrule
				expect(atRule.name).toBe('starting-style')
				const children = (atRule.prelude as AtrulePrelude | null)?.children ?? []
				expect(children.length).toBe(0)
			})

			test('should parse nested rules in block', () => {
				const root = parse('@starting-style { .foo { color: red; } }')
				const atRule = root.first_child! as Atrule
				const block = atRule.first_child as Block | null
				expect(block?.type).toBe(BLOCK)
				expect(block?.children.length).toBeGreaterThan(0)
			})
		})

		describe('@page', () => {
			test('should parse named page identifier', () => {
				const root = parse('@page wide { size: A4 landscape; }')
				const atRule = root.first_child! as Atrule
				expect(atRule.name).toBe('page')
				const ident = atRule.prelude?.first_child
				expect(ident?.type).toBe(IDENTIFIER)
				expect(ident?.text).toBe('wide')
			})

			test('should parse a page selector list', () => {
				const atRule = parse('@page :first, :left {}').first_child! as Atrule
				const list = atRule.prelude!.first_child! as SelectorList
				expect(list.type).toBe(SELECTOR_LIST)
				expect(list.text).toBe(':first, :left')
				expect(list.children.map((c) => c.text)).toEqual([':first', ':left'])
			})

			test('should parse a named page with a pseudo page', () => {
				const atRule = parse('@page wide:first {}').first_child! as Atrule
				const list = atRule.prelude!.first_child! as SelectorList
				expect(list.type).toBe(SELECTOR_LIST)
				const selector = list.first_child!
				expect(selector.text).toBe('wide:first')
				expect(selector.children.map((c) => c.type_name)).toEqual([
					'TypeSelector',
					'PseudoClassSelector',
				])
			})

			test('should parse a mix of named pages and pseudo pages', () => {
				const atRule = parse('@page wide, narrow:left {}').first_child! as Atrule
				const list = atRule.prelude!.first_child! as SelectorList
				expect(list.children.map((c) => c.text)).toEqual(['wide', 'narrow:left'])
			})

			test('should ignore comments around the page selector list', () => {
				const atRule = parse('@page /* a */ :first /* b */ {}').first_child! as Atrule
				const list = atRule.prelude!.first_child! as SelectorList
				expect(list.text).toBe(':first')
				expect(list.start).toBe(14)
			})

			test('should set line and column of the page selector list', () => {
				const atRule = parse('@page\n  :first {}').first_child! as Atrule
				const list = atRule.prelude!.first_child! as SelectorList
				expect(list.line).toBe(2)
				expect(list.column).toBe(3)
			})

			test('should still parse the page block', () => {
				const atRule = parse('@page :first { margin: 1cm; @top-left { content: "a" } }')
					.first_child! as Atrule
				expect(atRule.prelude!.first_child!.type).toBe(SELECTOR_LIST)
				expect(atRule.block!.first_child!.type).toBe(DECLARATION)
			})

			test('should keep an unparsable page selector as Raw', () => {
				const atRule = parse('@page a:1 {}').first_child! as Atrule
				expect(atRule.prelude!.type).toBe(RAW)
				expect(atRule.prelude!.text).toBe('a:1')
			})

			test('should have no prelude children for bare @page', () => {
				const root = parse('@page { margin: 1cm; }')
				const atRule = root.first_child! as Atrule
				expect(atRule.name).toBe('page')
				const children = (atRule.prelude as AtrulePrelude | null)?.children ?? []
				expect(children.length).toBe(0)
			})
		})

		describe('@font-feature-values', () => {
			test('should parse font family identifier', () => {
				const root = parse('@font-feature-values Gentium { @styleset { nice-style: 12; } }')
				const atRule = root.first_child! as Atrule
				expect(atRule.name).toBe('font-feature-values')
				const ident = atRule.prelude?.first_child
				expect(ident?.type).toBe(IDENTIFIER)
				expect(ident?.text).toBe('Gentium')
			})
		})

		describe('@namespace', () => {
			test('should parse bare URL string', () => {
				const root = parse('@namespace "http://www.w3.org/1999/xhtml";')
				const atRule = root.first_child! as Atrule
				expect(atRule.name).toBe('namespace')
				const children = (atRule.prelude as AtrulePrelude | null)?.children ?? []
				expect(children.length).toBe(1)
				expect(children[0].type).toBe(STRING)
				expect(children[0].text).toBe('"http://www.w3.org/1999/xhtml"')
			})

			test('should keep prefix + url() as URL', () => {
				const root = parse('@namespace svg url(http://www.w3.org/2000/svg);')
				const atRule = root.first_child! as Atrule
				const children = (atRule.prelude as AtrulePrelude | null)?.children ?? []
				expect(children.map((c) => c.type)).toEqual([IDENTIFIER, URL])
			})

			test('should parse url() form', () => {
				const root = parse('@namespace url("http://www.w3.org/1999/xhtml");')
				const atRule = root.first_child! as Atrule
				expect(atRule.name).toBe('namespace')
				const children = (atRule.prelude as AtrulePrelude | null)?.children ?? []
				expect(children.length).toBe(1)
				expect(children[0].type).toBe(URL)
			})

			test('should parse prefix + URL', () => {
				const root = parse('@namespace svg url("http://www.w3.org/2000/svg");')
				const atRule = root.first_child! as Atrule
				expect(atRule.name).toBe('namespace')
				const children = (atRule.prelude as AtrulePrelude | null)?.children ?? []
				expect(children.length).toBe(2)
				expect(children[0].type).toBe(IDENTIFIER)
				expect(children[0].text).toBe('svg')
				expect(children[1].type).toBe(URL)
			})

			test('should parse prefix + string', () => {
				const root = parse('@namespace svg "http://www.w3.org/2000/svg";')
				const atRule = root.first_child! as Atrule
				const children = (atRule.prelude as AtrulePrelude | null)?.children ?? []
				expect(children.length).toBe(2)
				expect(children[0].type).toBe(IDENTIFIER)
				expect(children[1].type).toBe(STRING)
			})
		})

		describe('@scope', () => {
			test('should parse scope with start selector', () => {
				const root = parse('@scope (.parent) { p { color: black; } }')
				const atRule = root.first_child! as Atrule
				expect(atRule.name).toBe('scope')
				const children = (atRule.prelude as AtrulePrelude | null)?.children ?? []
				expect(children.length).toBe(1)
				expect(children[0].type).toBe(PRELUDE_SELECTORLIST)
				expect((children[0] as PreludeSelectorList).value).toBe('.parent')
			})

			test('should parse scope with start and end selectors', () => {
				const root = parse('@scope (.light) to (.dark) { p { color: black; } }')
				const atRule = root.first_child! as Atrule
				const children = (atRule.prelude as AtrulePrelude | null)?.children ?? []
				expect(children.length).toBe(3)
				expect(children[0].type).toBe(PRELUDE_SELECTORLIST)
				expect((children[0] as PreludeSelectorList).value).toBe('.light')
				expect(children[1].type).toBe(PRELUDE_OPERATOR)
				expect(children[1].text).toBe('to')
				expect(children[2].type).toBe(PRELUDE_SELECTORLIST)
				expect((children[2] as PreludeSelectorList).value).toBe('.dark')
			})

			test('should not truncate the scope selector at a nested function paren, e.g. :not()', () => {
				const root = parse('@scope (:not(.a)) to (.b) { }')
				const atRule = root.first_child! as Atrule
				const children = (atRule.prelude as AtrulePrelude | null)?.children ?? []

				expect(children.length).toBe(3)
				// The scope-start's own closing paren must be found, not :not()'s
				expect((children[0] as PreludeSelectorList).value).toBe(':not(.a)')
				expect(children[1].type).toBe(PRELUDE_OPERATOR)
				expect((children[2] as PreludeSelectorList).value).toBe('.b')
			})

			test('should have no prelude children for bare @scope', () => {
				const root = parse('@scope { p { color: black; } }')
				const atRule = root.first_child! as Atrule
				const children = (atRule.prelude as AtrulePrelude | null)?.children ?? []
				expect(children.length).toBe(0)
			})

			describe('selector children', () => {
				function scope(prelude: string) {
					return parse_atrule_prelude('scope', prelude) as any[]
				}

				test('parses both arguments into SelectorList children', () => {
					const [start, op, end] = scope('(.a) to (.b)') as [
						PreludeSelectorList,
						CSSNode,
						PreludeSelectorList,
					]
					expect(op.type).toBe(PRELUDE_OPERATOR)
					for (const [node, name] of [
						[start, 'a'],
						[end, 'b'],
					] as const) {
						expect(node.type_name).toBe('PreludeSelectorList')
						expect(node.value).toBe('.' + name)
						expect(node.child_count).toBe(1)
						const list = node.first_child
						expect(list.type).toBe(SELECTOR_LIST)
						expect(list.type_name).toBe('SelectorList')
						expect(list.child_count).toBe(1)
						const selector = list.first_child
						expect(selector.type_name).toBe('Selector')
						expect(selector.first_child.type_name).toBe('ClassSelector')
						expect(selector.first_child.text).toBe('.' + name)
					}
				})

				test('parses selector lists', () => {
					const [start, , end] = scope('(.a, .b > .c) to (#d)') as PreludeSelectorList[]
					expect(start.first_child.children.map((c) => c.text)).toEqual(['.a', '.b > .c'])
					expect(start.first_child.children.every((c) => c.type_name === 'Selector')).toBe(true)
					expect(end.first_child.first_child.first_child.type_name).toBe('IdSelector')
				})

				test('trims value and keeps accurate child offsets', () => {
					const source = '(  .a  ) to (  .b  )'
					const [start, , end] = scope(source) as PreludeSelectorList[]
					expect(start.value).toBe('.a')
					expect(start.text).toBe('(  .a  )')
					expect(end.value).toBe('.b')
					for (const node of [start, end]) {
						const cls = node.first_child.first_child.first_child
						expect(source.slice(cls.start, cls.end)).toBe(node.value)
						expect(source.slice(node.first_child.start, node.first_child.end)).toBe(node.value)
						expect(cls.line).toBe(1)
						expect(cls.column).toBe(cls.start + 1)
					}
				})

				test('tracks line/column across newlines', () => {
					const source = '(\n  .a\n) to (.b)'
					const [start] = scope(source) as PreludeSelectorList[]
					const cls = start.first_child.first_child.first_child
					expect(source.slice(cls.start, cls.end)).toBe('.a')
					// Same line/column the selector parser reports for this text on its own
					const reference = parse_selector_list('\n  .a').first_child!.first_child!
					expect(cls.line).toBe(2)
					expect(cls.column).toBe(reference.column)
					expect(start.value).toBe('.a')
				})

				test('parses pseudo-classes and nested selectors', () => {
					const [start, , end] = scope('(.a:hover) to (.b:not(.c))') as PreludeSelectorList[]
					const compound = start.first_child.first_child.children
					expect(compound.map((c) => c.type_name)).toEqual(['ClassSelector', 'PseudoClassSelector'])
					const not = end.first_child.first_child.children[1]
					expect(not.type_name).toBe('PseudoClassSelector')
					expect(not.first_child!.type_name).toBe('SelectorList')
					expect(not.first_child!.text).toBe('.c')
				})

				test('parses :scope', () => {
					const [start] = scope(
						':scope > .a'.replace(/^/, '(').concat(')'),
					) as PreludeSelectorList[]
					expect(start.value).toBe(':scope > .a')
					expect(start.first_child.first_child.children.map((c) => c.type_name)).toEqual([
						'PseudoClassSelector',
						'Combinator',
						'ClassSelector',
					])
				})

				test('handles root-only and limit-only preludes', () => {
					const root_only = scope('(.a)')
					expect(root_only.length).toBe(1)
					expect(root_only[0].first_child.type_name).toBe('SelectorList')

					const limit_only = scope('to (.b)')
					expect(limit_only.map((n) => n.type_name)).toEqual(['Operator', 'PreludeSelectorList'])
					expect(limit_only[1].first_child.first_child.first_child.text).toBe('.b')
				})

				test('empty parens have no children and no value', () => {
					const root = parse('@scope () { a { color: red } }')
					const prelude = (root.first_child as Atrule).prelude as AtrulePrelude
					const node = prelude.children[0] as PreludeSelectorList
					expect(node.type).toBe(PRELUDE_SELECTORLIST)
					expect(node.has_children).toBe(false)
					expect(node.value).toBeNull()
					expect(() => scope('(   )')).not.toThrow()
				})

				test('invalid selector content does not throw and is kept as Raw', () => {
					for (const content of ['> .a', '.a,', ',', '!!!', '.a {']) {
						let nodes: any[] = []
						expect(() => {
							nodes = scope(`(${content})`)
						}).not.toThrow()
						expect(nodes.length).toBe(1)
						expect(nodes[0].type).toBe(RAW)
						expect(nodes[0].text).toBe(`(${content})`)
					}
				})

				test('text/value/start/end are unchanged', () => {
					const source = '@scope (.parent) to (.child) { }'
					const root = parse(source)
					const prelude = (root.first_child as Atrule).prelude as AtrulePrelude
					const [a, op, b] = prelude.children as PreludeSelectorList[]
					expect([a.text, a.value, a.start, a.end]).toEqual(['(.parent)', '.parent', 7, 16])
					expect(op.text).toBe('to')
					expect([b.text, b.value, b.start, b.end]).toEqual(['(.child)', '.child', 20, 28])
				})

				test('clone includes the selector child', () => {
					const [node] = scope('(.a)') as PreludeSelectorList[]
					const plain = node.clone()
					expect(plain.value).toBe('.a')
					expect(plain.children?.[0].type_name).toBe('SelectorList')
					expect(plain.children?.[0].children?.[0].children?.[0].type_name).toBe('ClassSelector')
				})

				test('walk reaches selector nodes inside @scope', () => {
					const root = parse('@scope (.a) to (.b:hover) { }')
					const seen: string[] = []
					walk(root, (node) => {
						if (node.type_name === 'ClassSelector' || node.type_name === 'PseudoClassSelector') {
							seen.push(node.text)
						}
					})
					expect(seen).toEqual(['.a', '.b', ':hover'])
				})
			})

			test('should parse nested rules in block', () => {
				const root = parse('@scope (.parent) { p { color: black; } }')
				const atRule = root.first_child! as Atrule
				const block = atRule.block
				expect(block?.type).toBe(BLOCK)
				expect((block as Block | undefined)?.children.length).toBeGreaterThan(0)
			})
		})

		describe('@custom-media', () => {
			test('should parse custom media name and condition', () => {
				const root = parse('@custom-media --small (max-width: 30em);')
				const atRule = root.first_child! as Atrule
				expect(atRule.name).toBe('custom-media')
				const children = (atRule.prelude as AtrulePrelude | null)?.children ?? []
				expect(children.length).toBeGreaterThan(1)
				expect(children[0].type).toBe(IDENTIFIER)
				expect(children[0].text).toBe('--small')
				expect(children[1].type).toBe(MEDIA_QUERY)
			})

			test('should parse custom media with boolean condition', () => {
				const nodes = parse_atrule_prelude('custom-media', '--supports-grid (display: grid)')
				expect(nodes.length).toBeGreaterThan(0)
				expect(nodes[0].type).toBe(IDENTIFIER)
				expect(nodes[0].text).toBe('--supports-grid')
			})
		})

		describe('parse_atrule_preludes option', () => {
			test('should parse preludes when enabled (default)', () => {
				const css = '@media screen { }'
				const ast = parse(css, { parse_atrule_preludes: true })
				const atRule = ast.first_child! as Atrule
				const children = (atRule.prelude as AtrulePrelude | null)?.children || []

				expect(children.some((c) => c.type === MEDIA_QUERY)).toBe(true)
			})

			test('should not parse preludes when disabled', () => {
				const css = '@media screen { }'
				const ast = parse(css, { parse_atrule_preludes: false })
				const atRule = ast.first_child! as Atrule
				const children = (atRule.prelude as AtrulePrelude | null)?.children || []

				expect(children.some((c) => c.type === MEDIA_QUERY)).toBe(false)
			})
		})

		describe('Prelude text access', () => {
			test('should preserve prelude text in at-rule node', () => {
				const css = '@media screen and (min-width: 768px) { }'
				const ast = parse(css)
				const atRule = ast.first_child! as Atrule

				// The prelude text should still be accessible
				expect(atRule?.prelude?.text).toBe('screen and (min-width: 768px)')
			})
		})

		describe('@import', () => {
			test('should parse URL with url() function', () => {
				const css = '@import url("styles.css");'
				const ast = parse(css, { parse_atrule_preludes: true })
				const atRule = ast.first_child! as Atrule
				const children = (atRule.prelude as AtrulePrelude | null)?.children || []

				expect(children.length).toBeGreaterThan(0)
				expect(children[0].type).toBe(URL)
				expect(children[0].text).toBe('url("styles.css")')
			})

			test('should parse URL with string', () => {
				const css = '@import "styles.css";'
				const ast = parse(css, { parse_atrule_preludes: true })
				const atRule = ast.first_child! as Atrule
				const children = (atRule.prelude as AtrulePrelude | null)?.children || []

				expect(children.length).toBeGreaterThan(0)
				expect(children[0].type).toBe(STRING)
				expect(children[0].text).toBe('"styles.css"')
			})

			test('should have .value property for URL with quoted url() function', () => {
				const css = '@import url("example.com");'
				const ast = parse(css, { parse_atrule_preludes: true })
				const atRule = ast.first_child! as Atrule
				const url = (atRule.prelude as AtrulePrelude | null)?.children[0] as Url | undefined

				expect(url?.type).toBe(URL)
				expect(url?.text).toBe('url("example.com")')
				// URL node in @import returns the content with quotes
				expect(url?.value).toBe('"example.com"')
			})

			test('should parse quoted string as a String node', () => {
				const css = '@import "example.com";'
				const ast = parse(css, { parse_atrule_preludes: true })
				const atRule = ast.first_child! as Atrule
				const str = (atRule.prelude as AtrulePrelude | null)?.children[0] as StringNode | undefined

				expect(str?.type).toBe(STRING)
				expect(str?.type_name).toBe('String')
				expect(str?.text).toBe('"example.com"')
				// String node returns the content without quotes
				expect(str?.value).toBe('example.com')
			})

			test('should parse with anonymous layer', () => {
				const css = '@import url("styles.css") layer;'
				const ast = parse(css, { parse_atrule_preludes: true })
				const atRule = ast.first_child! as Atrule
				const children = (atRule.prelude as AtrulePrelude | null)?.children || []

				expect(children.length).toBe(2)
				expect(children[0].type).toBe(URL)
				expect(children[1].type).toBe(LAYER_NAME)
				expect(children[1].text).toBe('layer')
				expect((children[1] as LayerName).name).toBe('')
				expect((children[1] as LayerName).value).toBe('')
			})

			test('should parse with anonymous LAYER', () => {
				const css = '@import url("styles.css") LAYER;'
				const ast = parse(css, { parse_atrule_preludes: true })
				const atRule = ast.first_child! as Atrule
				const children = (atRule.prelude as AtrulePrelude | null)?.children || []

				expect(children.length).toBe(2)
				expect(children[0].type).toBe(URL)
				expect(children[1].type).toBe(LAYER_NAME)
				expect(children[1].text).toBe('LAYER')
				expect((children[1] as LayerName).name).toBe('')
				expect((children[1] as LayerName).value).toBe('')
			})

			test('should parse with named layer', () => {
				const css = '@import url("styles.css") layer(utilities);'
				const ast = parse(css, { parse_atrule_preludes: true })
				const atRule = ast.first_child! as Atrule
				const children = (atRule.prelude as AtrulePrelude | null)?.children || []

				expect(children.length).toBe(2)
				expect(children[0].type).toBe(URL)
				expect(children[1].type).toBe(FUNCTION)
				expect(children[1].text).toBe('layer(utilities)')
				expect((children[1] as Function).name).toBe('layer')
				expect((children[1] as Function).value).toBe('utilities')
				const layer = (children[1] as Function).first_child as LayerName
				expect(layer.type).toBe(LAYER_NAME)
				expect(layer.text).toBe('utilities')
				expect(layer.name).toBe('utilities')
			})

			test('should trim whitespace from layer names', () => {
				const css = '@import url("styles.css") layer(   utilities   );'
				const ast = parse(css, { parse_atrule_preludes: true })
				const atRule = ast.first_child! as Atrule
				const children = (atRule.prelude as AtrulePrelude | null)?.children || []

				expect(children[1].type).toBe(FUNCTION)
				expect(((children[1] as Function).first_child as LayerName).type).toBe(LAYER_NAME)
				expect(((children[1] as Function).first_child as LayerName).name).toBe('utilities')
			})

			test('should trim comments from layer names', () => {
				const css = '@import url("styles.css") layer(/* comment */utilities/* test */);'
				const ast = parse(css, { parse_atrule_preludes: true })
				const atRule = ast.first_child! as Atrule
				const children = (atRule.prelude as AtrulePrelude | null)?.children || []

				expect(children[1].type).toBe(FUNCTION)
				expect(((children[1] as Function).first_child as LayerName).type).toBe(LAYER_NAME)
				expect(((children[1] as Function).first_child as LayerName).name).toBe('utilities')
			})

			test('should trim whitespace and comments from dotted layer names', () => {
				const css = '@import url("foo.css") layer(/* test */named.nested     );'
				const ast = parse(css, { parse_atrule_preludes: true })
				const atRule = ast.first_child! as Atrule
				const children = (atRule.prelude as AtrulePrelude | null)?.children || []

				expect(children[1].type).toBe(FUNCTION)
				expect(((children[1] as Function).first_child as LayerName).type).toBe(LAYER_NAME)
				expect(((children[1] as Function).first_child as LayerName).name).toBe('named.nested')
			})

			test('should parse with supports query', () => {
				const css = '@import url("styles.css") supports(display: grid);'
				const ast = parse(css, { parse_atrule_preludes: true })
				const atRule = ast.first_child! as Atrule
				const children = (atRule.prelude as AtrulePrelude | null)?.children || []

				expect(children.length).toBe(2)
				expect(children[0].type).toBe(URL)
				expect(children[1].type).toBe(FUNCTION)
				expect(children[1].text).toBe('supports(display: grid)')
				expect((children[1] as Function).name).toBe('supports')

				// The Function owns the parentheses, the SupportsQuery inside has none
				const query = (children[1] as Function).first_child as SupportsQuery
				expect(query.type).toBe(SUPPORTS_QUERY)
				expect(query.text).toBe('display: grid')
				expect(query.value).toBe('display: grid')

				// supports()'s argument should be deep-parsed into a SupportsDeclaration
				const decl = query.children[0]
				expect(decl.type).toBe(SUPPORTS_DECLARATION)
				expect(decl.text).toBe('display: grid')
			})

			test('should parse with media query', () => {
				const css = '@import url("styles.css") screen;'
				const ast = parse(css, { parse_atrule_preludes: true })
				const atRule = ast.first_child! as Atrule
				const children = (atRule.prelude as AtrulePrelude | null)?.children || []

				expect(children.length).toBe(2)
				expect(children[0].type).toBe(URL)
				expect(children[1].type).toBe(MEDIA_QUERY)
			})

			test('should parse with media feature', () => {
				const css = '@import url("styles.css") (min-width: 768px);'
				const ast = parse(css, { parse_atrule_preludes: true })
				const atRule = ast.first_child! as Atrule
				const children = (atRule.prelude as AtrulePrelude | null)?.children || []

				expect(children.length).toBe(2)
				expect(children[0].type).toBe(URL)
				expect(children[1].type).toBe(MEDIA_QUERY)
				expect(children[1].text).toBe('(min-width: 768px)')
			})

			test('should parse with combined media query', () => {
				const css = '@import url("styles.css") screen and (min-width: 768px);'
				const ast = parse(css, { parse_atrule_preludes: true })
				const atRule = ast.first_child! as Atrule
				const children = (atRule.prelude as AtrulePrelude | null)?.children || []

				expect(children.length).toBe(2)
				expect(children[0].type).toBe(URL)
				expect(children[1].type).toBe(MEDIA_QUERY)
			})

			test('should parse with layer and media query', () => {
				const css = '@import url("styles.css") layer(base) screen;'
				const ast = parse(css, { parse_atrule_preludes: true })
				const atRule = ast.first_child! as Atrule
				const children = (atRule.prelude as AtrulePrelude | null)?.children || []

				expect(children.length).toBe(3)
				expect(children[0].type).toBe(URL)
				expect(children[1].type).toBe(FUNCTION)
				expect(children[1].text).toBe('layer(base)')
				expect(((children[1] as Function).first_child as LayerName).value).toBe('base')
				expect(((children[1] as Function).first_child as LayerName).name).toBe('base')
				expect(children[2].type).toBe(MEDIA_QUERY)
			})

			test('should parse with layer and supports', () => {
				const css = '@import url("styles.css") layer(base) supports(display: grid);'
				const ast = parse(css, { parse_atrule_preludes: true })
				const atRule = ast.first_child! as Atrule
				const prelude = atRule.prelude as AtrulePrelude

				const url = prelude.first_child as Url
				expect(prelude.child_count).toBe(3)
				expect(prelude.first_child?.type).toBe(URL)
				expect(url.value).toBe('"styles.css"')

				const layer_fn = url?.next_sibling as Function
				expect(layer_fn.type).toBe(FUNCTION)
				expect(layer_fn.name).toBe('layer')
				const layer = layer_fn.first_child as LayerName
				expect(layer.type).toBe(LAYER_NAME)
				expect(layer.value).toBe('base')
				expect(layer.name).toBe('base')

				const supports = layer_fn.next_sibling as Function
				expect(supports.type).toBe(FUNCTION)
				expect(supports.name).toBe('supports')
				expect(supports.value).toBe('display: grid')
				expect(supports.text).toBe('supports(display: grid)')
				expect((supports.first_child as SupportsQuery).type).toBe(SUPPORTS_QUERY)
			})

			test('should parse with supports and media query', () => {
				const css = '@import url("styles.css") supports(display: grid) screen;'
				const ast = parse(css, { parse_atrule_preludes: true })
				const atRule = ast.first_child! as Atrule
				const children = (atRule.prelude as AtrulePrelude | null)?.children || []

				expect(children.length).toBe(3)
				expect(children[0].type).toBe(URL)
				expect(children[1].type).toBe(FUNCTION)
				expect(children[2].type).toBe(MEDIA_QUERY)
			})

			test('should parse with all features combined', () => {
				const css =
					'@import url("styles.css") layer(base) supports(display: grid) screen and (min-width: 768px);'
				const ast = parse(css, { parse_atrule_preludes: true })
				const atRule = ast.first_child! as Atrule
				const children = (atRule.prelude as AtrulePrelude | null)?.children || []

				expect(children.length).toBe(4)
				expect(children[0].type).toBe(URL)
				expect(children[1].type).toBe(FUNCTION)
				expect(children[2].type).toBe(FUNCTION)
				expect(children[3].type).toBe(MEDIA_QUERY)
			})

			test('should parse with complex supports condition', () => {
				const css = '@import url("styles.css") supports((display: grid) and (gap: 1rem));'
				const ast = parse(css, { parse_atrule_preludes: true })
				const atRule = ast.first_child! as Atrule
				const children = (atRule.prelude as AtrulePrelude | null)?.children || []

				expect(children.length).toBe(2)
				expect(children[0].type).toBe(URL)
				expect(children[1].type).toBe(FUNCTION)
				expect(children[1].text).toBe('supports((display: grid) and (gap: 1rem))')
				expect((children[1] as Function).value).toBe('(display: grid) and (gap: 1rem)')

				// Same flat children as an @supports prelude: each SupportsQuery owns its own parentheses
				const inner = (children[1] as Function).children
				expect(inner.map((c) => c.type)).toEqual([SUPPORTS_QUERY, PRELUDE_OPERATOR, SUPPORTS_QUERY])
				expect(inner.map((c) => c.text)).toEqual(['(display: grid)', 'and', '(gap: 1rem)'])
			})

			test('should parse bare layer() as Function without children', () => {
				const css = '@import url("styles.css") layer();'
				const ast = parse(css, { parse_atrule_preludes: true })
				const atRule = ast.first_child! as Atrule
				const fn = (atRule.prelude as AtrulePrelude).children[1] as Function

				expect(fn.type).toBe(FUNCTION)
				expect(fn.name).toBe('layer')
				expect(fn.text).toBe('layer()')
				expect(fn.has_children).toBe(false)
			})

			test('should parse empty supports() as Function without children', () => {
				const css = '@import url("styles.css") supports();'
				const ast = parse(css, { parse_atrule_preludes: true })
				const atRule = ast.first_child! as Atrule
				const fn = (atRule.prelude as AtrulePrelude).children[1] as Function

				expect(fn.type).toBe(FUNCTION)
				expect(fn.name).toBe('supports')
				expect(fn.has_children).toBe(false)
			})

			test('should preserve prelude text', () => {
				const css = '@import url("styles.css") layer(base) screen;'
				const ast = parse(css)
				const atRule = ast.first_child! as Atrule

				expect(atRule?.prelude?.text).toBe('url("styles.css") layer(base) screen')
			})

			test('should parse unquoted URL that contains ;', () => {
				const url = `https://fonts.googleapis.com/css2?family=Archivo:ital,wght@0,800;0,900;1,800&family=Roboto+Condensed:ital,wght@0,400;0,500;0,700;1,700&family=Roboto:ital,wght@0,300;0,400;0,500;0,700;0,900;1,300;1,400;1,500;1,700;1,900&display=swap`
				const css = `@import url(${url});`
				const ast = parse(css)
				const atRule = ast.first_child! as Atrule

				// Prelude text should not include trailing semicolon
				expect.soft(atRule.prelude?.text).toBe(`url(${url})`)
				const url_node = atRule.prelude?.first_child
				expect(url_node).not.toBeNull()
				expect.soft(url_node?.type_name).toBe('Url')
				expect.soft((url_node as Url | undefined)?.value).toBe(url)
			})
		})

		describe('Length property correctness (regression tests for commit 5c6e2cd)', () => {
			describe('At-rule prelude length', () => {
				test('@media prelude length should match text', () => {
					const css = '@media screen { }'
					const ast = parse(css)
					const atRule = ast.first_child! as Atrule

					expect(atRule?.prelude?.text).toBe('screen')
					expect(atRule?.prelude?.length).toBe(6)
				})

				test('@media with feature prelude length', () => {
					const css = '@media (min-width: 768px) { }'
					const ast = parse(css)
					const atRule = ast.first_child! as Atrule

					expect(atRule?.prelude?.text).toBe('(min-width: 768px)')
					expect(atRule?.prelude?.length).toBe(18)
				})

				test('@media complex prelude length', () => {
					const css = '@media screen and (min-width: 768px) { }'
					const ast = parse(css)
					const atRule = ast.first_child! as Atrule

					expect(atRule?.prelude?.text).toBe('screen and (min-width: 768px)')
					expect(atRule?.prelude?.length).toBe(29)
				})

				test('@container prelude length', () => {
					const css = '@container (min-width: 768px) { }'
					const ast = parse(css)
					const atRule = ast.first_child! as Atrule

					expect(atRule?.prelude?.text).toBe('(min-width: 768px)')
					expect(atRule?.prelude?.length).toBe(18)
				})

				test('@container with name prelude length', () => {
					const css = '@container sidebar (min-width: 400px) { }'
					const ast = parse(css)
					const atRule = ast.first_child! as Atrule

					expect(atRule?.prelude?.text).toBe('sidebar (min-width: 400px)')
					expect(atRule?.prelude?.length).toBe(26)
				})

				test('@supports prelude length', () => {
					const css = '@supports (display: flex) { }'
					const ast = parse(css)
					const atRule = ast.first_child! as Atrule

					expect(atRule?.prelude?.text).toBe('(display: flex)')
					expect(atRule?.prelude?.length).toBe(15)
				})

				test('@supports complex prelude length', () => {
					const css = '@supports (display: flex) and (color: red) { }'
					const ast = parse(css)
					const atRule = ast.first_child! as Atrule

					expect(atRule?.prelude?.text).toBe('(display: flex) and (color: red)')
					expect(atRule?.prelude?.length).toBe(32)
				})

				test('@layer single name prelude length', () => {
					const css = '@layer utilities { }'
					const ast = parse(css)
					const atRule = ast.first_child! as Atrule

					expect(atRule?.prelude?.text).toBe('utilities')
					expect(atRule?.prelude?.length).toBe(9)
				})

				test('@layer multiple names prelude length', () => {
					const css = '@layer base, components, utilities { }'
					const ast = parse(css)
					const atRule = ast.first_child! as Atrule

					expect(atRule?.prelude?.text).toBe('base, components, utilities')
					expect(atRule?.prelude?.length).toBe(27)
				})

				test('@import url prelude length', () => {
					const css = '@import url("styles.css") screen;'
					const ast = parse(css)
					const atRule = ast.first_child! as Atrule

					expect(atRule?.prelude?.text).toBe('url("styles.css") screen')
					expect(atRule?.prelude?.length).toBe(24)
				})

				test('@import with layer prelude length', () => {
					const css = '@import "styles.css" layer(utilities);'
					const ast = parse(css)
					const atRule = ast.first_child! as Atrule

					expect(atRule?.prelude?.text).toBe('"styles.css" layer(utilities)')
					expect(atRule?.prelude?.length).toBe(29)
				})

				test('@import with supports prelude length', () => {
					const css = '@import url("styles.css") supports(display: flex);'
					const ast = parse(css)
					const atRule = ast.first_child! as Atrule

					expect(atRule?.prelude?.text).toBe('url("styles.css") supports(display: flex)')
					expect(atRule?.prelude?.length).toBe(41)
				})

				test('@import complex prelude length', () => {
					const css = '@import url("a.css") layer(utilities) supports(display: flex) screen;'
					const ast = parse(css)
					const atRule = ast.first_child! as Atrule

					expect(atRule?.prelude?.text).toBe(
						'url("a.css") layer(utilities) supports(display: flex) screen',
					)
					expect(atRule?.prelude?.length).toBe(60)
				})
			})

			describe('Prelude child node text length', () => {
				test('media query node text length', () => {
					const css = '@media screen and (min-width: 768px) { }'
					const ast = parse(css)
					const atRule = ast.first_child! as Atrule
					const children = (atRule.prelude as AtrulePrelude | null)?.children || []

					// First child should be media query
					const mediaQuery = children[0] as ContainerQuery
					expect(mediaQuery.type).toBe(MEDIA_QUERY)
					expect(mediaQuery.text).toBe('screen and (min-width: 768px)')
					expect(mediaQuery.text.length).toBe(29)
				})

				test('media type node text length', () => {
					const css = '@media screen { }'
					const ast = parse(css)
					const atRule = ast.first_child! as Atrule
					const children = (atRule.prelude as AtrulePrelude | null)?.children || []
					const mediaQuery = children[0] as MediaQuery
					const queryChildren = mediaQuery?.children || []

					const mediaType = queryChildren.find((c) => c.type === MEDIA_TYPE)
					expect(mediaType?.text).toBe('screen')
					expect(mediaType?.text.length).toBe(6)
				})

				test('media feature node text length', () => {
					const css = '@media (min-width: 768px) { }'
					const ast = parse(css)
					const atRule = ast.first_child! as Atrule
					const children = (atRule.prelude as AtrulePrelude | null)?.children || []
					const mediaQuery = children[0] as ContainerQuery
					const queryChildren = mediaQuery?.children || []

					const mediaFeature = queryChildren.find((c) => c.type === MEDIA_FEATURE)
					expect(mediaFeature?.text).toBe('(min-width: 768px)')
					expect(mediaFeature?.text.length).toBe(18)
				})

				test('container query node text length', () => {
					const css = '@container sidebar (min-width: 400px) { }'
					const ast = parse(css)
					const atRule = ast.first_child! as Atrule
					const children = (atRule.prelude as AtrulePrelude | null)?.children || []

					const containerQuery = children.find((c) => c.type === CONTAINER_QUERY)
					expect(containerQuery?.text).toBe('sidebar (min-width: 400px)')
					expect(containerQuery?.text.length).toBe(26)
				})

				test('supports query node text length', () => {
					const css = '@supports (display: flex) { }'
					const ast = parse(css)
					const atRule = ast.first_child! as Atrule
					const children = (atRule.prelude as AtrulePrelude | null)?.children || []

					const supportsQuery = children.find((c) => c.type === SUPPORTS_QUERY)
					expect(supportsQuery?.text).toBe('(display: flex)')
					expect(supportsQuery?.text.length).toBe(15)
				})

				test('layer name node text length', () => {
					const css = '@layer utilities { }'
					const ast = parse(css)
					const atRule = ast.first_child! as Atrule
					const children = (atRule.prelude as AtrulePrelude | null)?.children || []

					const layerName = children.find((c) => c.type === LAYER_NAME)
					expect(layerName?.text).toBe('utilities')
					expect(layerName?.text.length).toBe(9)
				})

				test('import url node text length', () => {
					const css = '@import url("styles.css") screen;'
					const ast = parse(css)
					const atRule = ast.first_child! as Atrule
					const prelude = atRule.prelude as AtrulePrelude

					const importUrl = prelude.first_child
					expect(importUrl?.text).toBe('url("styles.css")')
					expect(importUrl?.text.length).toBe(17)
				})

				test('import layer node text length', () => {
					const css = '@import "styles.css" layer(utilities);'
					const ast = parse(css)
					const atRule = ast.first_child! as Atrule
					const children = (atRule.prelude as AtrulePrelude | null)?.children || []

					const importLayer = children.find((c) => c.type === FUNCTION)
					expect(importLayer?.text).toBe('layer(utilities)')
					expect(importLayer?.text.length).toBe(16)
				})

				test('import supports node text length', () => {
					const css = '@import url("a.css") supports(display: flex);'
					const ast = parse(css)
					const atRule = ast.first_child! as Atrule
					const children = (atRule.prelude as AtrulePrelude | null)?.children || []

					const importSupports = children.find((c) => c.type === FUNCTION)
					expect(importSupports?.text).toBe('supports(display: flex)')
					expect(importSupports?.text.length).toBe(23)
				})

				test('operator node text length', () => {
					const css = '@media screen and (min-width: 768px) { }'
					const ast = parse(css)
					const atRule = ast.first_child! as Atrule
					const children = (atRule.prelude as AtrulePrelude | null)?.children || []
					const mediaQuery = children[0] as MediaQuery
					const queryChildren = mediaQuery?.children || []

					const operator = queryChildren.find((c) => c.type === PRELUDE_OPERATOR)
					expect(operator?.text).toBe('and')
					expect(operator?.text.length).toBe(3)
				})
			})

			describe('Edge cases and whitespace handling', () => {
				test('@media with extra whitespace prelude length', () => {
					const css = '@media  screen   and   (min-width: 768px)  { }'
					const ast = parse(css)
					const atRule = ast.first_child! as Atrule

					// Whitespace is trimmed from start/end but preserved internally
					expect(atRule?.prelude?.text).toBe('screen   and   (min-width: 768px)')
					expect(atRule?.prelude?.length).toBe(33)
				})

				test('@media query stays a single MediaQuery when a newline separates its components', () => {
					// Regression test: a newline between tokens inside an at-rule prelude used to
					// desync the internal whitespace-skip helper from the tokenizer's own newline
					// handling, splitting one media query into two at the newline.
					const css = '@media screen\nand (min-width: 768px) { }'
					const ast = parse(css)
					const atRule = ast.first_child! as Atrule
					const prelude = atRule.prelude as AtrulePrelude

					expect(prelude.child_count).toBe(1)

					const query = prelude.first_child as MediaQuery
					expect(query.type).toBe(MEDIA_QUERY)
					expect(query.children.map((c) => c.type_name)).toEqual([
						'MediaType',
						'Operator',
						'Feature',
					])
				})

				test('@supports condition stays intact when a newline separates and/or operators', () => {
					const css = '@supports (display: grid)\nand (gap: 1rem) { }'
					const ast = parse(css)
					const atRule = ast.first_child! as Atrule
					const prelude = atRule.prelude as AtrulePrelude

					expect(prelude.children.map((c) => c.type_name)).toEqual([
						'SupportsQuery',
						'Operator',
						'SupportsQuery',
					])
				})

				test('@layer with whitespace around commas', () => {
					const css = '@layer base , components , utilities { }'
					const ast = parse(css)
					const atRule = ast.first_child! as Atrule

					expect(atRule?.prelude?.text).toBe('base , components , utilities')
					expect(atRule?.prelude?.length).toBe(29)
				})

				test('@import with newlines prelude length', () => {
					const css = '@import url("styles.css")\n  screen;'
					const ast = parse(css)
					const atRule = ast.first_child! as Atrule

					expect(atRule?.prelude?.text).toBe('url("styles.css")\n  screen')
					expect(atRule?.prelude?.length).toBe(26)
				})
			})
		})
	})
})

describe('parse_atrule_prelude()', () => {
	describe('media queries', () => {
		test('should parse simple media feature', () => {
			const result = parse_atrule_prelude('media', '(min-width: 768px)')

			expect(result.length).toBeGreaterThan(0)
			expect(result[0].text).toBe('(min-width: 768px)')
		})

		test('should parse media type', () => {
			const result = parse_atrule_prelude('media', 'screen')

			expect(result.length).toBeGreaterThan(0)
			expect(result[0].text).toBe('screen')
		})

		test('should parse complex media query', () => {
			const result = parse_atrule_prelude('media', 'screen and (min-width: 768px)')

			expect(result.length).toBeGreaterThan(0)
			// Should have parsed the media query
			expect(result[0].text).toContain('screen')
		})

		test('should parse multiple media queries', () => {
			const result = parse_atrule_prelude('media', 'screen, print')

			expect(result.length).toBeGreaterThanOrEqual(1)
		})

		test('should parse media query with and', () => {
			const result = parse_atrule_prelude('media', '(min-width: 768px) and (max-width: 1024px)')

			expect(result.length).toBeGreaterThan(0)
		})
	})

	describe('supports queries', () => {
		test('should parse supports condition', () => {
			const result = parse_atrule_prelude('supports', '(display: grid)')

			expect(result.length).toBeGreaterThan(0)
			expect(result[0].text).toBe('(display: grid)')
		})

		test('should parse supports with and', () => {
			const result = parse_atrule_prelude('supports', '(display: grid) and (gap: 1rem)')

			expect(result.length).toBeGreaterThan(0)
		})
	})

	describe('container queries', () => {
		test('should parse container query', () => {
			const result = parse_atrule_prelude('container', '(min-width: 400px)')

			expect(result.length).toBeGreaterThan(0)
			expect(result[0].text).toBe('(min-width: 400px)')
		})

		test('should parse container query with name', () => {
			const result = parse_atrule_prelude('container', 'sidebar (min-width: 400px)')

			expect(result.length).toBeGreaterThan(0)
		})
	})

	describe('layer', () => {
		test('should parse layer name', () => {
			const result = parse_atrule_prelude('layer', 'utilities')

			expect(result.length).toBe(1)
			expect(result[0].type).toBe(LAYER_NAME)
			expect(result[0].text).toBe('utilities')
		})

		test('should parse multiple layer names', () => {
			const result = parse_atrule_prelude('layer', 'base, components, utilities')

			expect(result.length).toBeGreaterThanOrEqual(3)
		})

		test('should parse dotted layer name', () => {
			const result = parse_atrule_prelude('layer', 'framework.base')

			expect(result.length).toBe(1)
			expect(result[0].type).toBe(LAYER_NAME)
			expect(result[0].text).toBe('framework.base')
		})

		test('should parse a nested dotted layer name mixed with a simple one', () => {
			const result = parse_atrule_prelude('layer', 'a, b.c')

			expect(result.length).toBe(2)
			expect(result[0].type).toBe(LAYER_NAME)
			expect(result[0].text).toBe('a')
			expect(result[1].type).toBe(LAYER_NAME)
			expect(result[1].text).toBe('b.c')
		})

		test('should parse deeply nested dotted layer names', () => {
			const result = parse_atrule_prelude('layer', 'a, b.c, d.e.f')

			expect(result.length).toBe(3)
			expect(result.map((n) => n.text)).toEqual(['a', 'b.c', 'd.e.f'])
		})

		test('should not glue a dot separated by whitespace onto the layer name', () => {
			// The stray dot is not a valid layer name, so nothing is dropped silently
			const result = parse_atrule_prelude('layer', 'a. b')

			expect(result.map((n) => [n.type, n.text])).toEqual([[RAW, 'a. b']])
		})
	})

	describe('keyframes', () => {
		test('should parse keyframes name', () => {
			const result = parse_atrule_prelude('keyframes', 'slide-in')

			expect(result.length).toBe(1)
			expect(result[0].type).toBe(IDENTIFIER)
			expect(result[0].text).toBe('slide-in')
		})

		test('should parse keyframes name with underscores', () => {
			const result = parse_atrule_prelude('keyframes', 'fade_out')

			expect(result.length).toBe(1)
			expect(result[0].text).toBe('fade_out')
		})
	})

	describe('property', () => {
		test('should parse custom property name', () => {
			const result = parse_atrule_prelude('property', '--my-color')

			expect(result.length).toBe(1)
			expect(result[0].type).toBe(IDENTIFIER)
			expect(result[0].text).toBe('--my-color')
		})
	})

	describe('function', () => {
		test('should parse function name', () => {
			const result = parse_atrule_prelude('function', '--transparent(--color, --alpha)')

			expect(result.length).toBe(3)
			expect(result[0].type).toBe(IDENTIFIER)
			expect(result[0].text).toBe('--transparent')
			expect(result.slice(1).map((n) => [n.type, n.text])).toEqual([
				[PARAMETER, '--color'],
				[PARAMETER, '--alpha'],
			])
			expect(result.slice(1).map((n) => (n as Parameter).name)).toEqual(['--color', '--alpha'])
		})

		test('should parse function name with no parameters', () => {
			const result = parse_atrule_prelude('function', '--my-func()')

			expect(result.length).toBe(1)
			expect(result[0].type).toBe(IDENTIFIER)
			expect(result[0].text).toBe('--my-func')
		})

		test('should parse function name with type annotations', () => {
			const result = parse_atrule_prelude('function', '--add(--a <integer>, --b <integer>)')

			expect(result.length).toBe(3)
			expect(result[0].type).toBe(IDENTIFIER)
			expect(result[0].text).toBe('--add')
			const params = result.slice(1) as Parameter[]
			expect(params.map((n) => [n.type, n.name, n.text])).toEqual([
				[PARAMETER, '--a', '--a <integer>'],
				[PARAMETER, '--b', '--b <integer>'],
			])
			expect(params.map((n) => n.first_child!.text)).toEqual(['<integer>', '<integer>'])
		})

		test('should parse function name with returns clause', () => {
			const result = parse_atrule_prelude(
				'function',
				'--clamp-it(--val, --min, --max) returns <number>',
			)

			expect(result.length).toBe(5)
			expect(result[0].type).toBe(IDENTIFIER)
			expect(result[0].text).toBe('--clamp-it')
			expect(result.slice(1).map((n) => [n.type, n.text])).toEqual([
				[PARAMETER, '--val'],
				[PARAMETER, '--min'],
				[PARAMETER, '--max'],
				[IDENTIFIER, '<number>'],
			])
		})
	})

	describe('@import', () => {
		test('should parse import with URL string', () => {
			const result = parse_atrule_prelude('import', 'url("styles.css")')

			expect(result.length).toBeGreaterThan(0)
			expect(result[0].type).toBe(URL)
			expect(result[0].text).toBe('url("styles.css")')
		})

		test('should parse import with string', () => {
			const result = parse_atrule_prelude('import', '"styles.css"')

			expect(result.length).toBeGreaterThan(0)
			expect(result[0].type).toBe(STRING)
			expect(result[0].text).toBe('"styles.css"')
		})

		test('should keep url() forms as URL', () => {
			for (const input of ['url(a.css)', 'url("a.css")', "url('a.css')", 'URL(a.css)']) {
				const result = parse_atrule_prelude('import', input)
				expect(result.length).toBe(1)
				expect(result[0].type).toBe(URL)
				expect(result[0].text).toBe(input)
			}
		})

		test('should parse single-quoted string followed by layer(), supports() and media', () => {
			const result = parse_atrule_prelude(
				'import',
				"'a.css' layer(x) supports(display: grid) screen",
			)

			expect(result.map((n) => n.type)).toEqual([STRING, FUNCTION, FUNCTION, MEDIA_QUERY])
			expect(result[0].text).toBe("'a.css'")
			expect((result[0] as StringNode).value).toBe('a.css')
		})

		test('should parse import with layer', () => {
			const result = parse_atrule_prelude('import', 'url("base.css") layer(framework)')

			expect(result.length).toBeGreaterThanOrEqual(2)
			expect(result[0].type).toBe(URL)
			expect(result[1].type).toBe(FUNCTION)
			expect((result[1].first_child as LayerName).type).toBe(LAYER_NAME)
		})

		test('should parse import with supports', () => {
			const result = parse_atrule_prelude('import', 'url("modern.css") supports(display: grid)')

			expect(result.length).toBeGreaterThanOrEqual(2)
			expect(result[0].type).toBe(URL)
			expect(result[1].type).toBe(FUNCTION)
			expect(result[1].first_child?.type).toBe(SUPPORTS_QUERY)
		})
	})

	describe('empty and unsupported', () => {
		test('should handle empty prelude', () => {
			const result = parse_atrule_prelude('media', '')

			expect(result).toEqual([])
		})

		test('should handle whitespace-only prelude', () => {
			const result = parse_atrule_prelude('media', '   ')

			expect(result).toEqual([])
		})
	})

	describe('return value properties', () => {
		test('should return array of CSSNode objects', () => {
			const result = parse_atrule_prelude('layer', 'utilities')

			expect(Array.isArray(result)).toBe(true)
			expect(result.length).toBeGreaterThan(0)
			expect(result[0]).toHaveProperty('type')
			expect(result[0]).toHaveProperty('text')
		})

		test('should have iterable nodes', () => {
			const result = parse_atrule_prelude('media', '(min-width: 768px)')

			for (const node of result) {
				expect(node).toHaveProperty('type')
				expect(node).toHaveProperty('text')
			}
		})

		test('should preserve prelude text', () => {
			const prelude = '(min-width: 768px) and (max-width: 1024px)'
			const result = parse_atrule_prelude('media', prelude)

			// At least one node should have part of the original text
			expect(result.length).toBeGreaterThan(0)
		})
	})

	describe('Raw preludes', () => {
		test.each([
			['document', 'url(http://x.com/a,b), domain("a.com")'],
			['custom-selector', ':--heading h1, h2'],
			['unknown-at-rule', 'foo, bar'],
		])('@%s returns a Raw node for "%s"', (name, prelude) => {
			const result = parse_atrule_prelude(name, prelude)

			expect(result.length).toBe(1)
			expect(result[0].type).toBe(RAW)
			expect(result[0].type_name).toBe('Raw')
			expect(result[0].text).toBe(prelude)
		})

		test('should return the same Raw as parse() does', () => {
			const atrule = parse('@document url(http://x.com/a,b) {}').first_child as Atrule
			const [raw] = parse_atrule_prelude('document', 'url(http://x.com/a,b)')

			expect(atrule.prelude!.type).toBe(RAW)
			expect(raw.type).toBe(RAW)
			expect(raw.text).toBe(atrule.prelude!.text)
		})

		test('should trim whitespace and comments around the Raw node', () => {
			const [raw] = parse_atrule_prelude('document', '  /* c */ :first  ')

			expect(raw.text).toBe(':first')
			expect(raw.start).toBe(10)
			expect(raw.end).toBe(16)
		})

		test('should set line and column of the Raw node', () => {
			const [raw] = parse_atrule_prelude('document', '\n  :first')

			expect(raw.line).toBe(2)
			expect(raw.column).toBe(3)
		})

		test.each(['', '   ', '\n', '/* only a comment */'])(
			'should return no nodes for blank prelude %j',
			(prelude) => {
				expect(parse_atrule_prelude('page', prelude)).toEqual([])
				expect(parse_atrule_prelude('unknown-at-rule', prelude)).toEqual([])
			},
		)

		test('should not return Raw for a prelude that parses', () => {
			const [node] = parse_atrule_prelude('page', 'wide')

			expect(node.type).toBe(IDENTIFIER)
		})
	})

	describe('@page', () => {
		test('should parse a page selector list without an at-rule', () => {
			const [list] = parse_atrule_prelude('page', ':first, :left')

			expect(list.type).toBe(SELECTOR_LIST)
			expect(list.text).toBe(':first, :left')
		})

		test('should return Raw for an unparsable page selector', () => {
			const [raw] = parse_atrule_prelude('page', 'a:1')

			expect(raw.type).toBe(RAW)
			expect(raw.text).toBe('a:1')
		})
	})

	describe('sibling links', () => {
		test('should link media queries as siblings', () => {
			const [first, second] = parse_atrule_prelude('media', '(min-width:768px), screen')

			expect(first.has_next).toBe(true)
			expect(first.next_sibling?.text).toBe('screen')
			expect(second.has_next).toBe(false)
			expect(second.next_sibling).toBeNull()
		})

		test('should link layer names as siblings', () => {
			const [a, b, c] = parse_atrule_prelude('layer', 'a, b, c')

			expect(a.next_sibling?.text).toBe('b')
			expect(b.next_sibling?.text).toBe('c')
			expect(c.has_next).toBe(false)
		})

		test('should not link a single node', () => {
			const [only] = parse_atrule_prelude('media', 'screen')

			expect(only.has_next).toBe(false)
		})

		test('should link the same way parse() does', () => {
			const prelude = '(min-width:768px), screen'
			const standalone = parse_atrule_prelude('media', prelude).map((node) => node.has_next)
			const atrule = parse(`@media ${prelude} {}`).first_child as Atrule

			expect([...(atrule.prelude as AtrulePrelude).children].map((node) => node.has_next)).toEqual(
				standalone,
			)
		})
	})

	describe('case insensitivity', () => {
		test('should handle uppercase at-rule name', () => {
			const result = parse_atrule_prelude('MEDIA', '(min-width: 768px)')

			expect(result.length).toBeGreaterThan(0)
		})

		test('should handle mixed case at-rule name', () => {
			const result = parse_atrule_prelude('Media', '(min-width: 768px)')

			expect(result.length).toBeGreaterThan(0)
		})
	})
})

describe('Raw fallback for incompletely parsed preludes', () => {
	describe.each([
		['@font-feature-values Font One {}', 'font-feature-values', 'Font One'],
		['@scope (.a)to(.b) {}', 'scope', '(.a)to(.b)'],
		['@scope (.a) to (.b) extra {}', 'scope', '(.a) to (.b) extra'],
		['@page a:1 {}', 'page', 'a:1'],
		['@counter-style a b {}', 'counter-style', 'a b'],
		['@keyframes a b {}', 'keyframes', 'a b'],
		['@property --a --b {}', 'property', '--a --b'],
		['@namespace svg url(http://a) extra;', 'namespace', 'svg url(http://a) extra'],
		['@supports (a: 1) foo {}', 'supports', '(a: 1) foo'],
	])('%s', (css, name, prelude_text) => {
		test('parse() keeps the whole prelude as Raw', () => {
			const atrule = parse(css).first_child as Atrule

			expect(atrule.prelude!.type).toBe(RAW)
			expect(atrule.prelude!.text).toBe(prelude_text)
		})

		test('parse_atrule_prelude() returns that Raw', () => {
			const result = parse_atrule_prelude(name, prelude_text)

			expect(result.length).toBe(1)
			expect(result[0].type).toBe(RAW)
			expect(result[0].text).toBe(prelude_text)
		})
	})

	test('Raw prelude spans the prelude exactly', () => {
		const atrule = parse('@font-feature-values  Font One  {}').first_child as Atrule

		expect(atrule.prelude!.start).toBe(22)
		expect(atrule.prelude!.end).toBe(30)
	})

	describe.each([
		['@media screen, print {}', MEDIA_QUERY],
		['@media (min-width: 1px) and (max-width: 2px) {}', MEDIA_QUERY],
		['@media screen, /* c */ print /* c */ {}', MEDIA_QUERY],
		['@container name (min-width: 1px) {}', CONTAINER_QUERY],
		['@supports (a: 1) and (b: 2) {}', SUPPORTS_QUERY],
		['@layer a, b {}', LAYER_NAME],
		['@import url("a.css") layer(base) supports(display: grid) screen and (min-width: 1px);', URL],
		['@namespace svg url(http://a);', IDENTIFIER],
		['@scope (.a) to (.b) {}', PRELUDE_SELECTORLIST],
		['@scope (.a) {}', PRELUDE_SELECTORLIST],
		['@keyframes foo /* c */ {}', IDENTIFIER],
		['@property --a, --b {}', IDENTIFIER],
		['@page wide {}', IDENTIFIER],
		['@font-feature-values Gentium {}', IDENTIFIER],
		['@counter-style foo {}', IDENTIFIER],
		['@custom-media --small (max-width: 30em);', IDENTIFIER],
	])('structured prelude stays structured: %s', (css, first_type) => {
		test('is not Raw', () => {
			const atrule = parse(css).first_child as Atrule

			expect(atrule.prelude!.type).toBe(AT_RULE_PRELUDE)
			expect((atrule.prelude as AtrulePrelude).first_child!.type).toBe(first_type)
		})
	})

	test('@function has name, parameter and return type', () => {
		const atrule = parse('@function --f(--a <length>) returns <length> {}').first_child as Atrule
		const children = (atrule.prelude as AtrulePrelude).children

		expect(atrule.prelude!.type).toBe(AT_RULE_PRELUDE)
		expect(children.length).toBe(3)
		expect(children[0].text).toBe('--f')
		const param = children[1] as Parameter
		expect([param.type, param.name, param.text]).toEqual([PARAMETER, '--a', '--a <length>'])
		expect(param.first_child!.text).toBe('<length>')
		expect([children[2].type, children[2].text]).toEqual([IDENTIFIER, '<length>'])
	})
})

describe('Invalid selectors in at-rule preludes', () => {
	describe('@scope', () => {
		describe.each([
			['@scope (a:1) {}', '(a:1)'],
			['@scope (a:1) to (b:2) {}', '(a:1) to (b:2)'],
			['@scope (a) to (b:2) {}', '(a) to (b:2)'],
			['@scope (a:is(b:1)) {}', '(a:is(b:1))'],
			['@scope (:) {}', '(:)'],
		])('%s', (css, prelude_text) => {
			test('parse() keeps the whole prelude as Raw', () => {
				const atrule = parse(css).first_child as Atrule

				expect(atrule.prelude!.type).toBe(RAW)
				expect(atrule.prelude!.text).toBe(prelude_text)
				expect(atrule.block!.type).toBe(BLOCK)
			})

			test('parse_atrule_prelude() returns that Raw', () => {
				const result = parse_atrule_prelude('scope', prelude_text)

				expect(result.length).toBe(1)
				expect(result[0].type).toBe(RAW)
				expect(result[0].text).toBe(prelude_text)
			})
		})

		test.each([
			['@scope (.a) {}', 1],
			['@scope (.a) to (.b) {}', 3],
			['@scope (a:is(b, c)) to (d:not(.e)) {}', 3],
			['@scope (a:is(b,)) {}', 1],
			['@scope () {}', 1],
		])('%s stays structured', (css, child_count) => {
			const atrule = parse(css).first_child as Atrule

			expect(atrule.prelude!.type).toBe(AT_RULE_PRELUDE)
			expect((atrule.prelude as AtrulePrelude).children.length).toBe(child_count)
		})
	})

	describe('selector()', () => {
		test.each([
			['@supports selector(a:1) {}', 'a:1'],
			['@supports selector(a:is(b:1)) {}', 'a:is(b:1)'],
			['@supports selector(:has(> a:1)) {}', ':has(> a:1)'],
		])('%s keeps the argument text without a truncated list', (css, argument) => {
			const atrule = parse(css).first_child as Atrule
			const fn = (atrule.prelude as AtrulePrelude).first_child as Function

			expect(fn.type).toBe(FUNCTION)
			expect(fn.value).toBe(argument)
			expect(fn.has_children).toBe(false)
		})

		test.each([
			['@supports selector(a > b) {}', 'a > b'],
			['@supports selector(a:is(b, c)) {}', 'a:is(b, c)'],
			['@supports selector(:has(> a)) {}', ':has(> a)'],
		])('%s still deep-parses the argument', (css, argument) => {
			const atrule = parse(css).first_child as Atrule
			const fn = (atrule.prelude as AtrulePrelude).first_child as Function

			expect(fn.children.length).toBe(1)
			expect(fn.first_child!.type).toBe(SELECTOR_LIST)
			expect(fn.first_child!.text).toBe(argument)
		})

		test('should not let one invalid selector() hide the next', () => {
			const atrule = parse('@supports selector(a:1) and selector(b > c) {}').first_child as Atrule
			const [first, , second] = (atrule.prelude as AtrulePrelude).children as Function[]

			expect(first.has_children).toBe(false)
			expect(second.first_child!.type).toBe(SELECTOR_LIST)
		})
	})
})

describe('Case-insensitive at-rule keywords', () => {
	test('should parse @MEDIA with uppercase', () => {
		const root = parse('@MEDIA (min-width: 768px) { body { color: red; } }')
		const atrule = root.first_child as Atrule | null
		expect(atrule?.name).toBe('MEDIA')
	})

	test('should parse @Media with mixed case', () => {
		const root = parse('@Media (min-width: 768px) { body { color: red; } }')
		const atrule = root.first_child as Atrule | null
		expect(atrule?.name).toBe('Media')
	})

	test('should parse @IMPORT with uppercase', () => {
		const root = parse('@IMPORT url("style.css");')
		const atrule = root.first_child as Atrule | null
		expect(atrule?.name).toBe('IMPORT')
	})

	test('should parse @SUPPORTS with uppercase', () => {
		const root = parse('@SUPPORTS (display: grid) { body { display: grid; } }')
		const atrule = root.first_child as Atrule | null
		expect(atrule?.name).toBe('SUPPORTS')
	})

	test('should parse @LAYER with uppercase', () => {
		const root = parse('@LAYER base { }')
		const atrule = root.first_child as Atrule | null
		expect(atrule?.name).toBe('LAYER')
	})

	test('should parse @CONTAINER with uppercase', () => {
		const root = parse('@CONTAINER (min-width: 400px) { }')
		const atrule = root.first_child as Atrule | null
		expect(atrule?.name).toBe('CONTAINER')
	})

	test('should parse media query operators in uppercase', () => {
		const root = parse('@media (min-width: 768px) AND (max-width: 1024px) { }')
		const atrule = root.first_child as Atrule | null
		expect(atrule?.name).toBe('media')
		// Verify the prelude was parsed (operators are case-insensitive)
		expect((atrule?.prelude as AtrulePrelude | null)?.children.length).toBeGreaterThan(0)
	})

	test('should parse OR operator in uppercase', () => {
		const root = parse('@supports (display: grid) OR (display: flex) { }')
		const atrule = root.first_child as Atrule | null
		expect(atrule?.name).toBe('supports')
		expect((atrule?.prelude as AtrulePrelude | null)?.children.length).toBeGreaterThan(0)
	})

	test('should parse NOT operator in uppercase', () => {
		const root = parse('@supports NOT (display: grid) { }')
		const atrule = root.first_child as Atrule | null
		expect(atrule?.name).toBe('supports')
		expect((atrule?.prelude as AtrulePrelude | null)?.children.length).toBeGreaterThan(0)
	})
})

describe('Comment Handling in At-Rule Preludes', () => {
	describe('@media queries with comments', () => {
		test('should parse media query with comment before screen', () => {
			const root = parse('@media /* comment */ screen { }')
			const atrule = root.first_child as Atrule | null
			expect(atrule?.name).toBe('media')
			const mediaQuery = atrule?.prelude?.first_child
			expect(mediaQuery?.type).toBe(MEDIA_QUERY)
			// Should find the media type
			const mediaType = mediaQuery?.first_child
			expect(mediaType?.type).toBe(MEDIA_TYPE)
			expect(mediaType?.text).toBe('screen')
		})

		test('should parse media query with comment in media feature', () => {
			const root = parse('@media (/* comment */ min-width: 768px) { }')
			const atrule = root.first_child as Atrule | null
			expect(atrule?.name).toBe('media')
			const mediaQuery = atrule?.prelude?.first_child
			expect(mediaQuery?.type).toBe(MEDIA_QUERY)
			const mediaFeature = mediaQuery?.first_child
			expect(mediaFeature?.type).toBe(MEDIA_FEATURE)
			expect((mediaFeature as MediaFeature | undefined)?.property).toBe('min-width')
		})

		test('should parse media feature with comment around colon', () => {
			const root = parse('@media (min-width /* comment */ : /* comment */ 768px) { }')
			const atrule = root.first_child as Atrule | null
			const mediaFeature = atrule?.prelude?.first_child?.first_child
			expect(mediaFeature?.type).toBe(MEDIA_FEATURE)
			expect((mediaFeature as MediaFeature | undefined)?.property).toBe('min-width')
		})

		test('should parse media query list with comments between queries', () => {
			const root = parse('@media screen /* comment */ , /* comment */ print { }')
			const atrule = root.first_child as Atrule | null
			expect(atrule?.name).toBe('media')
			const prelude = atrule?.prelude as AtrulePrelude | null | undefined
			expect(prelude?.children.length).toBe(2)
		})

		test('should parse media feature range with comments around operators', () => {
			const root = parse('@media (/* comment */ 400px /* comment */ <= /* comment */ width) { }')
			const atrule = root.first_child as Atrule | null
			const mediaQuery = atrule?.prelude?.first_child
			const featureRange = mediaQuery?.first_child
			expect(featureRange?.type).toBe(FEATURE_RANGE)
		})

		test('should not match operators inside comments in media features', () => {
			const root = parse('@media (/* < */ width: 400px) { }')
			const atrule = root.first_child as Atrule | null
			const mediaFeature = atrule?.prelude?.first_child?.first_child
			expect(mediaFeature?.type).toBe(MEDIA_FEATURE) // Should be MEDIA_FEATURE, not FEATURE_RANGE
			expect((mediaFeature as MediaFeature | undefined)?.property).toBe('width')
		})
	})

	describe('@container queries with comments', () => {
		test('should parse container query with comment before feature', () => {
			const root = parse('@container /* comment */ (min-width: 400px) { }')
			const atrule = root.first_child as Atrule | null
			expect(atrule?.name).toBe('container')
			const containerQuery = atrule?.prelude?.first_child
			expect(containerQuery?.type).toBe(CONTAINER_QUERY)
		})
	})

	describe('@supports queries with comments', () => {
		test('should parse supports query with comment in feature', () => {
			const root = parse('@supports (/* comment */ display: grid) { }')
			const atrule = root.first_child as Atrule | null
			expect(atrule?.name).toBe('supports')
			const supportsQuery = atrule?.prelude?.first_child
			expect(supportsQuery?.type).toBe(SUPPORTS_QUERY)
		})

		test('should parse supports with comments between queries', () => {
			const root = parse(
				'@supports (display: grid) /* comment */ or /* comment */ (display: flex) { }',
			)
			const atrule = root.first_child as Atrule | null
			expect(atrule?.name).toBe('supports')
			expect((atrule?.prelude as AtrulePrelude | null)?.children.length).toBeGreaterThan(0)
		})
	})

	describe('@layer with comments', () => {
		test('should parse layer names with comments between them', () => {
			const root = parse('@layer foo /* comment */ , /* comment */ bar { }')
			const atrule = root.first_child as Atrule | null
			expect(atrule?.name).toBe('layer')
			const prelude = atrule?.prelude as AtrulePrelude | null | undefined
			expect(prelude?.children.length).toBe(2)
			const [layer1, layer2] = prelude?.children || []
			expect(layer1?.type).toBe(LAYER_NAME)
			expect((layer1 as LayerName | undefined)?.value).toBe('foo')
			expect(layer2?.type).toBe(LAYER_NAME)
			expect((layer2 as LayerName | undefined)?.value).toBe('bar')
		})
	})

	describe('@import with comments', () => {
		test('should parse import with comment before URL', () => {
			const root = parse('@import /* comment */ "styles.css";')
			const atrule = root.first_child as Atrule | null
			expect(atrule?.name).toBe('import')
			expect((atrule?.prelude as AtrulePrelude | null)?.children.length).toBeGreaterThan(0)
		})

		test('should parse import with comment before layer', () => {
			const root = parse('@import "styles.css" /* comment */ layer(base);')
			const atrule = root.first_child as Atrule | null
			expect(atrule?.name).toBe('import')
			expect((atrule?.prelude as AtrulePrelude | null)?.children.length).toBeGreaterThan(0)
		})
	})

	describe('@keyframes with comments', () => {
		test('should parse keyframes name with comment before it', () => {
			const root = parse('@keyframes /* comment */ slidein { }')
			const atrule = root.first_child as Atrule | null
			expect(atrule?.name).toBe('keyframes')
			const identifier = atrule?.prelude?.first_child
			expect(identifier?.type).toBe(IDENTIFIER)
			expect(identifier?.text).toBe('slidein')
		})
	})

	describe('Multiline comments', () => {
		test('should handle multiline comments in @media queries', () => {
			const root = parse(`@media screen
/* comment
with
newlines */
and (min-width: 768px) { }`)
			const atrule = root.first_child as Atrule | null
			expect(atrule?.name).toBe('media')
			const mediaQuery = atrule?.prelude?.first_child as MediaQuery | undefined
			expect(mediaQuery?.type).toBe(MEDIA_QUERY)
			// Should still parse the media feature after the multiline comment
			expect(mediaQuery?.children.length).toBeGreaterThan(0)
		})
	})

	describe('@function', () => {
		test('should parse function name as IDENTIFIER', () => {
			const css =
				'@function --transparent(--color, --alpha) { result: oklch(from var(--color) l c h / var(--alpha)); }'
			const ast = parse(css)
			const atRule = ast.first_child! as Atrule

			expect(atRule.type).toBe(AT_RULE)
			expect(atRule.name).toBe('function')

			const children = (atRule.prelude as AtrulePrelude | null)?.children
			expect(children?.length).toBe(3)
			expect(children?.[0].type).toBe(IDENTIFIER)
			expect(children?.[0].text).toBe('--transparent')
			expect(children?.slice(1).map((n) => [n.type, n.text])).toEqual([
				[PARAMETER, '--color'],
				[PARAMETER, '--alpha'],
			])
		})

		test('should parse function with no parameters', () => {
			const css = '@function --my-func() { result: 42px; }'
			const ast = parse(css)
			const atRule = ast.first_child! as Atrule

			const children = (atRule.prelude as AtrulePrelude | null)?.children || []
			expect(children.length).toBe(1)
			expect(children[0].type).toBe(IDENTIFIER)
			expect(children[0].text).toBe('--my-func')
		})

		test('should parse function name location', () => {
			const css = '@function --my-func(--x) { result: var(--x); }'
			const ast = parse(css)
			const atRule = ast.first_child! as Atrule
			const ident = atRule.prelude!.first_child!

			// '@function ' = 10 chars, so name starts at offset 10
			expect(ident.start).toBe(10)
			expect(ident.text).toBe('--my-func')
			expect(ident.length).toBe(9)
		})
	})
})

describe('unmatched parentheses performance', () => {
	test.each(['media', 'container'])('@%s with many unclosed "(" parses in linear time', (name) => {
		const css = `@${name} ${'('.repeat(32_000)}{}`
		const start = performance.now()
		parse(css)
		// Quadratic behavior took ~6s at this size; linear takes a few ms
		expect(performance.now() - start).toBeLessThan(1000)
	})

	test.each(['media', 'container'])(
		'@%s with many unclosed groups after features parses in linear time',
		(name) => {
			// Compare two input sizes instead of an absolute time: linear growth gives ~4x, quadratic ~16x
			function time(n: number) {
				const css = `@${name} ${'(a:1) and ('.repeat(n)}{}`
				let best = Infinity
				for (let i = 0; i < 2; i++) {
					const start = performance.now()
					parse(css)
					best = Math.min(best, performance.now() - start)
				}
				return best
			}
			time(500) // warm up
			expect(time(8_000) / time(2_000)).toBeLessThan(8)
		},
		20_000,
	)

	test.each(['media', 'container'])('@%s with deeply nested groups does not overflow', (name) => {
		const depth = 5_000
		const css = `@${name} ${'('.repeat(depth)}a:1${')'.repeat(depth)} {}`
		const prelude = (parse(css).first_child as Atrule).prelude!

		expect(prelude.text).toBe(`${'('.repeat(depth)}a:1${')'.repeat(depth)}`)
	})

	test('a matched feature after unclosed "(" is still parsed', () => {
		const [query] = parse_atrule_prelude('media', '((min-width: 100px)')
		const features: string[] = []
		walk(query, (node) => {
			if (node.type_name === 'Feature') {
				features.push(node.text)
			}
		})
		expect(features).toContain('(min-width: 100px)')
	})

	test('an unclosed "(" that swallows the block keeps the prelude as Raw', () => {
		const atrule = parse('@media ((min-width: 100px) {}').first_child as Atrule

		expect(atrule.prelude!.type).toBe(RAW)
		expect(atrule.prelude!.text).toBe('((min-width: 100px) {}')
	})
})

describe('@import layer() names match @layer', () => {
	function layer_names(css: string): string[] {
		const names: string[] = []
		walk(parse(css), (node) => {
			if (node.type === LAYER_NAME) {
				names.push(node.name)
			}
		})
		return names
	}

	test('@import layer(a.b) matches @layer a.b', () => {
		expect(layer_names('@layer a.b;')).toEqual(['a.b'])
		expect(layer_names('@import url(x) layer(a.b);')).toEqual(['a.b'])
	})

	test.each(['a . b', 'a..b'])('%s yields no layer names', (name) => {
		expect(layer_names(`@layer ${name};`)).toEqual([])
		expect((parse(`@layer ${name};`).first_child as Atrule).prelude!.type).toBe(RAW)
		expect(layer_names(`@import url(x) layer(${name});`)).toEqual([])
	})
})

describe('invalid layer names', () => {
	test.each(['a b', 'a . b', 'a /* c */ b', 'a b, c', 'a, b c', 'a,, b', ', a', 'a,', '"a"'])(
		'@layer %s is Raw',
		(prelude) => {
			const atrule = parse(`@layer ${prelude};`).first_child as Atrule

			expect(atrule.prelude!.type).toBe(RAW)
			expect(atrule.prelude!.text).toBe(prelude)
		},
	)

	test.each(['a b', 'a . b', 'a, b', 'a,'])('@import layer(%s) has no Layer children', (names) => {
		const atrule = parse(`@import "x.css" layer(${names}) screen;`).first_child as Atrule
		const [url, layer, media] = (atrule.prelude as AtrulePrelude).children

		expect(url.type).toBe(STRING)
		expect(layer.type).toBe(FUNCTION)
		expect((layer as Function).value).toBe(names)
		expect((layer as Function).children).toEqual([])
		expect(media.type).toBe(MEDIA_QUERY)
	})
})
