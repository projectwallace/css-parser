// Main entry point - exports all public APIs

// Function-based API (recommended)
export { parse } from './parse.ts'
export { parse_selector, parse_selector_list } from './parse-selector.ts'
export { parse_atrule_prelude } from './parse-atrule-prelude.ts'
export { parse_declaration } from './parse-declaration.ts'
export { parse_value } from './parse-value.ts'
export { parse_dimension } from './parse-dimension.ts'
export { tokenize } from './tokenize.ts'
export {
	walk,
	traverse,
	walk_declarations,
	walk_selectors,
	walk_values,
	SKIP,
	BREAK,
} from './walk.ts'
export {
	is_custom,
	is_vendor_prefixed,
	strip_vendor_prefix,
	property_basename,
	strip_value_hack,
	str_equals,
	str_starts_with,
	str_index_of,
} from './string-helpers.ts'

// Advanced/class-based API
export { type ParserOptions } from './parse.ts'

// Types
export { type CloneOptions, type PlainCSSNode } from './css-node.ts'
export type { LexerPosition, CommentInfo, OnToken } from './tokenize.ts'

// Constants - imported from dedicated constants file
// This improves tree-shaking by avoiding the parse module if only constants are needed
export * from './constants.ts'
export * from './token-types.ts'

// Namespace object exports for convenience
export { NODE_TYPES } from './constants.ts'

// Node subtypes and type predicate functions
export {
	type CSSNode,
	type WithChildren,
	type AnyNode,
	type ToPlain,
	type StyleSheet,
	type Rule,
	type Atrule,
	type Declaration,
	type Selector,
	type SelectorList,
	type Block,
	type Comment,
	type Raw,
	type Identifier,
	type Number,
	type Dimension,
	type Ratio,
	type Parameter,
	type BraceBlock,
	type String,
	type Hash,
	type Function,
	type Operator,
	type Parenthesis,
	type Url,
	type UnicodeRange,
	type IfBranch,
	type IfCondition,
	type Value,
	type SelectorNode,
	type TypeSelector,
	type ClassSelector,
	type IdSelector,
	type AttributeSelector,
	type PseudoClassSelector,
	type PseudoElementSelector,
	type Combinator,
	type UniversalSelector,
	type NestingSelector,
	type NthSelector,
	type NthOfSelector,
	type LangSelector,
	type MediaQuery,
	type MediaFeature,
	type MediaType,
	type ContainerQuery,
	type SupportsQuery,
	type SupportsDeclaration,
	type LayerName,
	type PreludeOperator,
	type FeatureRange,
	type AtrulePrelude,
	type PreludeSelectorList,
	is_stylesheet,
	is_rule,
	is_atrule,
	is_declaration,
	is_selector,
	is_selector_list,
	is_block,
	is_comment,
	is_raw,
	is_identifier,
	is_number,
	is_dimension,
	is_ratio,
	is_string,
	is_hash,
	is_function,
	is_operator,
	is_parenthesis,
	is_url,
	is_unicode_range,
	is_if_branch,
	is_if_condition,
	is_parameter,
	is_brace_block,
	is_value,
	is_type_selector,
	is_class_selector,
	is_id_selector,
	is_attribute_selector,
	is_pseudo_class_selector,
	is_pseudo_element_selector,
	is_combinator,
	is_universal_selector,
	is_nesting_selector,
	is_nth_selector,
	is_nth_of_selector,
	is_lang_selector,
	is_media_query,
	is_media_feature,
	is_media_type,
	is_container_query,
	is_supports_query,
	is_supports_declaration,
	is_layer_name,
	is_prelude_operator,
	is_feature_range,
	is_atrule_prelude,
	is_prelude_selectorlist,
} from './node-types.ts'
