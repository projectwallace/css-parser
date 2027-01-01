// At-Rule Prelude Parser - Parses at-rule preludes into structured AST nodes
import { Lexer } from './tokenize.ts'
import {
	CSSDataArena,
	MEDIA_QUERY,
	MEDIA_TYPE,
	CONTAINER_QUERY,
	SUPPORTS_QUERY,
	LAYER_NAME,
	IDENTIFIER,
	PRELUDE_OPERATOR,
	PRELUDE_SELECTORLIST,
	URL,
	FUNCTION,
	STRING,
	RAW,
	VALUE,
	PARAMETER,
} from './arena.ts'
import {
	TOKEN_IDENT,
	TOKEN_LEFT_PAREN,
	TOKEN_RIGHT_PAREN,
	TOKEN_LEFT_BRACKET,
	TOKEN_RIGHT_BRACKET,
	TOKEN_LEFT_BRACE,
	TOKEN_RIGHT_BRACE,
	TOKEN_SEMICOLON,
	TOKEN_COMMA,
	TOKEN_EOF,
	TOKEN_WHITESPACE,
	TOKEN_STRING,
	TOKEN_URL,
	TOKEN_FUNCTION,
	TOKEN_DELIM,
	TOKEN_COLON,
	type TokenType,
} from './token-types.ts'
import {
	str_equals_range,
	is_and_or_not_range,
	strip_vendor_prefix,
	CHAR_PERIOD,
	CHAR_COMMA,
	CHAR_COLON,
	CHAR_LESS_THAN,
	CHAR_GREATER_THAN,
	CHAR_MINUS_HYPHEN,
	CHAR_PLUS,
	CHAR_HASH,
	CHAR_EXCLAMATION,
} from './string-utils.ts'
import {
	trim_boundaries,
	skip_whitespace_and_comments_forward,
	skip_whitespace_and_comments_backward,
	PositionTracker,
} from './parse-utils.ts'
import { CSSNode } from './css-node.ts'
import type { AnyNode } from './node-types.ts'
import { ValueNodeParser } from './value-node-parser.ts'
import { ValueParser } from './parse-value.ts'
import { ConditionParser } from './parse-condition.ts'
import { SelectorParser } from './parse-selector.ts'

const MAX_GROUP_DEPTH = 16

export class AtRulePreludeParser {
	private lexer: Lexer
	private arena: CSSDataArena
	private source: string
	private prelude_end: number
	// How many condition groups are open right now, see parse_condition_group()
	private group_depth = 0
	// Start-of-node line/column for nodes created from offsets (the lexer only knows where it is now)
	private positions: PositionTracker
	// Shared with declaration values so calc()/env()/var() get structured children, not raw text
	private value_node_parser: ValueNodeParser
	// Wraps shorthand @property initial values in a Value node
	private value_parser: ValueParser
	// Shared media-feature/supports-condition/style()-selector() parsing, also used by ValueNodeParser
	// for if()'s condition functions — see parse-condition.ts for why value_node_parser is injected
	private condition_parser: ConditionParser
	// Deep-parses the parenthesised arguments of @scope into real SelectorLists
	private selector_parser: SelectorParser

	constructor(arena: CSSDataArena, source: string) {
		this.arena = arena
		this.source = source
		// Create a lexer instance for prelude parsing
		this.lexer = new Lexer(source)
		this.prelude_end = 0
		this.positions = new PositionTracker(source)
		this.value_node_parser = new ValueNodeParser(arena, source)
		this.value_parser = new ValueParser(arena, source)
		this.condition_parser = new ConditionParser(arena, source, this.value_node_parser)
		this.selector_parser = new SelectorParser(arena, source)
	}

	// Parse an at-rule prelude into nodes (standalone use)
	parse_prelude(
		at_rule_name: string,
		start: number,
		end: number,
		line: number = 1,
		column: number = 1,
	): number[] {
		this.prelude_end = end
		this.positions.reset(start, line, column)

		// Position lexer at prelude start
		this.lexer.seek(start, line, column)

		// Strip vendor prefix to treat @-webkit-keyframes same as @keyframes
		const normalized_name = strip_vendor_prefix(at_rule_name).toLowerCase()
		const nodes = this.parse_prelude_dispatch(normalized_name)

		// Text no node covers means the parser stopped early. Return nothing so the caller keeps
		// the whole prelude as Raw rather than a tree that silently drops the rest.
		// @function and @mixin validate their whole prelude themselves
		if (normalized_name !== 'function' && normalized_name !== 'mixin') {
			// @property's ':' before the initial value sits between its nodes
			const separators = normalized_name === 'property' ? [CHAR_COMMA, CHAR_COLON] : [CHAR_COMMA]
			if (!this.covers_prelude(nodes, start, end, separators)) {
				return []
			}
		}

		return nodes
	}

	// True if every part of [start, end) outside the nodes is whitespace, comments or separators
	private covers_prelude(
		nodes: number[],
		start: number,
		end: number,
		separators: number[],
	): boolean {
		let pos = start
		for (const node of nodes) {
			if (!this.is_separator_only(pos, this.arena.get_start_offset(node), separators)) {
				return false
			}
			pos = Math.max(pos, this.arena.get_start_offset(node) + this.arena.get_length(node))
		}
		return this.is_separator_only(pos, end, separators)
	}

	private is_separator_only(start: number, end: number, separators: number[]): boolean {
		let pos = start
		while (pos < end) {
			pos = skip_whitespace_and_comments_forward(this.source, pos, end)
			if (pos < end && separators.includes(this.source.charCodeAt(pos))) {
				pos++
			} else {
				break
			}
		}
		return pos >= end
	}

	// Dispatch to appropriate parser based on at-rule type
	private parse_prelude_dispatch(normalized_name: string): number[] {
		switch (normalized_name) {
			case 'media':
				return this.parse_media_query_list()
			case 'container':
				return this.parse_container_query()
			case 'supports':
				return this.parse_supports_query()
			case 'layer':
				return this.parse_layer_names()
			case 'property':
				return this.parse_property_prelude()
			case 'keyframes':
			case 'counter-style':
			case 'color-profile':
			case 'font-palette-values':
			case 'position-try':
			case 'font-feature-values':
				return this.parse_single_token(TOKEN_IDENT, IDENTIFIER)
			case 'page':
				return this.parse_page_prelude()
			case 'function':
				return this.parse_signature_prelude(true)
			case 'mixin':
				return this.parse_signature_prelude(false)
			case 'apply':
				return this.parse_apply_prelude()
			case 'import':
				return this.parse_import_prelude()
			case 'charset':
				return this.parse_single_token(TOKEN_STRING, STRING)
			case 'namespace':
				return this.parse_namespace_prelude()
			case 'scope':
				return this.parse_scope_prelude()
			case 'custom-media':
				return this.parse_custom_media_prelude()
		}

		return []
	}

	// Parse media query list: screen, (min-width: 768px), ...
	private parse_media_query_list(): number[] {
		const nodes: number[] = []

		while (this.lexer.pos < this.prelude_end) {
			this.skip_whitespace()
			if (this.lexer.pos >= this.prelude_end) {
				break
			}

			const query = this.parse_single_media_query()
			if (query !== null) {
				nodes.push(query)
			}

			// Skip comma separator
			this.skip_whitespace()
			const saved = this.lexer.save_position()
			this.next_token()
			if (this.lexer.token_type !== TOKEN_COMMA) {
				// Not a comma, restore position
				this.lexer.restore_position(saved)
			}
		}

		return nodes
	}

	private create_node(type: number, start: number, end: number): number {
		this.positions.seek(start)
		return this.arena.create_node(
			type,
			start,
			end - start,
			this.positions.line,
			this.positions.column,
		)
	}

	// Scan tokens from just after an already-open '(' or function-call (depth 1) to its
	// matching ')'. Must be called right after consuming the opening token. Returns
	// [content_end, close_end, matched]: content_end/close_end are the positions right
	// before/after the closing ')'; matched is false if EOF was hit first, in which case
	// content_end/close_end are left at the position scanning started from (mirroring the
	// caller's own pre-loop defaults, so callers that don't check `matched` still get sane
	// fallback spans).
	private paren_content_end = 0
	private paren_close_end = 0

	private scan_matching_paren(): boolean {
		let depth = 1
		let content_end = this.lexer.pos
		let close_end = this.lexer.token_end

		while (this.lexer.pos < this.prelude_end && depth > 0) {
			const token_type = this.next_token()
			if (token_type === TOKEN_LEFT_PAREN || token_type === TOKEN_FUNCTION) {
				depth++
			} else if (token_type === TOKEN_RIGHT_PAREN) {
				depth--
				if (depth === 0) {
					content_end = this.lexer.token_start
					close_end = this.lexer.token_end
				}
			} else if (token_type === TOKEN_EOF) {
				break
			}
		}

		this.paren_content_end = content_end
		this.paren_close_end = close_end
		return depth === 0
	}

	// Parse the parenthesised component whose '(' is the current token: a media feature, or a
	// group of conditions such as `((a:1) and (b:2))` (a `group_type` node that owns the parentheses).
	// The condition parser scans with its own lexer, so resync ours past what it consumed.
	private parse_media_feature_component(group_type: number): number | null {
		const group = this.parse_condition_group(group_type)
		if (group !== null) {
			return group
		}
		const feature = this.condition_parser.parse_media_feature(
			this.lexer.token_start,
			this.prelude_end,
			this.lexer.token_line,
			this.lexer.token_column,
		)
		if (feature !== null) {
			this.condition_parser.seek_to_end(this.lexer)
		}
		return feature
	}

	// Parse `( <condition> )` whose '(' is the current token: features, functions, nested groups
	// and and/or/not operators, chained as children of a `group_type` node. Returns null, with the
	// lexer where it was, when the parentheses hold anything else, such as a plain feature or an
	// unclosed '('.
	private parse_condition_group(group_type: number): number | null {
		// Real conditions nest a few levels; stopping here keeps `((((…` from recursing per paren
		if (this.group_depth >= MAX_GROUP_DEPTH) {
			return null
		}

		const group_start = this.lexer.token_start
		const after_open = this.lexer.save_position()
		let first_component = 0
		let last_component = 0
		let closed = false

		this.group_depth++
		while (this.lexer.pos < this.prelude_end) {
			this.skip_whitespace()
			if (this.lexer.pos >= this.prelude_end) {
				break
			}
			this.next_token()
			const token_type = this.lexer.token_type
			if (token_type === TOKEN_RIGHT_PAREN) {
				closed = true
				break
			}

			let component: number | null = null
			if (token_type === TOKEN_LEFT_PAREN) {
				component = this.parse_media_feature_component(group_type)
			} else if (token_type === TOKEN_FUNCTION) {
				component = this.parse_function_component()
			} else if (
				token_type === TOKEN_IDENT &&
				is_and_or_not_range(this.source, this.lexer.token_start, this.lexer.token_end)
			) {
				// Line/column come from the lexer: create_node() seeks, which rescans from the start of the
				// prelude whenever it moves backwards
				component = this.arena.create_node(
					PRELUDE_OPERATOR,
					this.lexer.token_start,
					this.lexer.token_end - this.lexer.token_start,
					this.lexer.token_line,
					this.lexer.token_column,
				)
			}
			if (component === null) {
				break
			}
			if (first_component === 0) {
				first_component = component
			} else {
				this.arena.set_next_sibling(last_component, component)
			}
			last_component = component
		}
		this.group_depth--

		if (!closed || first_component === 0) {
			this.lexer.restore_position(after_open)
			return null
		}

		const group = this.arena.create_node(
			group_type,
			group_start,
			this.lexer.token_end - group_start,
			after_open.token_line,
			after_open.token_column,
		)
		this.arena.set_first_child(group, first_component)
		return group
	}

	// Parse the function whose function token (`name(`) is the current token: style(--a: 1), not(color).
	// The condition parser scans with its own lexer, so resync ours past what it consumed.
	private parse_function_component(): number {
		const func = this.condition_parser.parse_function_condition(
			this.lexer.token_start,
			this.prelude_end,
			this.lexer.token_line,
			this.lexer.token_column,
		)
		this.condition_parser.seek_to_end(this.lexer)
		return func
	}

	// Parse a single media query: screen and (min-width: 768px)
	private parse_single_media_query(): number | null {
		const query_start = this.lexer.pos

		// Skip whitespace
		this.skip_whitespace()
		if (this.lexer.pos >= this.prelude_end) {
			return null
		}

		// Parse components (media type, features, operators), chained as siblings without an
		// intermediate array — most media queries have exactly one component (a single media
		// type or a single feature), so this avoids an allocation for the common case.
		let first_component = 0
		let last_component = 0

		// Leading modifier (only/not) — emit as PRELUDE_OPERATOR like the and/or/not combinators below
		const saved_token_start = this.lexer.save_position()
		this.next_token()

		if (this.lexer.token_type === TOKEN_IDENT) {
			const source = this.source
			const token_start = this.lexer.token_start
			const token_end = this.lexer.token_end
			if (
				str_equals_range(source, token_start, token_end, 'only') ||
				str_equals_range(source, token_start, token_end, 'not')
			) {
				const modifier = this.create_node(PRELUDE_OPERATOR, token_start, token_end)
				first_component = modifier
				last_component = modifier
			} else {
				// Reset - this is a media type
				this.lexer.restore_position(saved_token_start)
			}
		} else {
			this.lexer.restore_position(saved_token_start)
		}

		while (this.lexer.pos < this.prelude_end) {
			this.skip_whitespace()
			if (this.lexer.pos >= this.prelude_end) {
				break
			}

			// Check for comma (end of this query)
			if (this.peek_token_type() === TOKEN_COMMA) {
				break
			}

			this.next_token()

			const token_type = this.lexer.token_type
			let component: number | null = null

			// Media feature: (min-width: 768px)
			if (token_type === TOKEN_LEFT_PAREN) {
				component = this.parse_media_feature_component(MEDIA_QUERY)
			}
			// Function: not(color), foo(bar). Without whitespace `not(` is a function token, so this
			// is <general-enclosed>, not the `not` operator
			else if (token_type === TOKEN_FUNCTION) {
				component = this.parse_function_component()
			}
			// Identifier: media type or operator (and, or, not)
			else if (token_type === TOKEN_IDENT) {
				const token_start = this.lexer.token_start
				const token_end = this.lexer.token_end
				if (is_and_or_not_range(this.source, token_start, token_end)) {
					// Logical operator
					component = this.create_node(PRELUDE_OPERATOR, token_start, token_end)
				} else {
					// Media type: screen, print, all
					component = this.create_node(MEDIA_TYPE, token_start, token_end)
				}
			} else {
				// Unknown token, skip
				break
			}

			if (component !== null) {
				if (first_component === 0) {
					first_component = component
				} else {
					this.arena.set_next_sibling(last_component, component)
				}
				last_component = component
			}
		}

		if (first_component === 0) {
			return null
		}

		// Create media query node
		const query_node = this.create_node(MEDIA_QUERY, query_start, this.lexer.pos)

		// Link components as children
		this.arena.set_first_child(query_node, first_component)

		return query_node
	}

	// Parse container query: [name] and (min-width: 400px)
	private parse_container_query(): number[] {
		const query_start = this.lexer.pos

		// Parse components (identifiers, operators, features), chained as siblings without an
		// intermediate array — most container queries have a single component.
		let first_component = 0
		let last_component = 0

		while (this.lexer.pos < this.prelude_end) {
			this.skip_whitespace()
			if (this.lexer.pos >= this.prelude_end) {
				break
			}

			this.next_token()

			const token_type = this.lexer.token_type
			let component: number | null = null

			// Container feature: (min-width: 400px)
			if (token_type === TOKEN_LEFT_PAREN) {
				component = this.parse_media_feature_component(CONTAINER_QUERY)
			}
			// Function: style(--custom: 1)
			else if (token_type === TOKEN_FUNCTION) {
				component = this.parse_function_component()
			}
			// Identifier: operator (and, or, not) or container name
			else if (token_type === TOKEN_IDENT) {
				const token_start = this.lexer.token_start
				const token_end = this.lexer.token_end
				if (is_and_or_not_range(this.source, token_start, token_end)) {
					// Logical operator
					component = this.create_node(PRELUDE_OPERATOR, token_start, token_end)
				} else {
					// Container name or other identifier
					component = this.create_node(IDENTIFIER, token_start, token_end)
				}
			}

			if (component !== null) {
				if (first_component === 0) {
					first_component = component
				} else {
					this.arena.set_next_sibling(last_component, component)
				}
				last_component = component
			}
		}

		if (first_component === 0) {
			return []
		}

		// Create container query node
		const query_node = this.create_node(CONTAINER_QUERY, query_start, this.lexer.pos)

		// Link components as children
		this.arena.set_first_child(query_node, first_component)

		return [query_node]
	}

	// Parse supports query: (display: flex) and (gap: 1rem)
	private parse_supports_query(): number[] {
		return this.condition_parser.parse_supports_condition(
			this.lexer.pos,
			this.prelude_end,
			this.lexer.line,
			this.lexer.column,
		)
	}

	// Parse layer names: base, components, utilities
	// A single name may be dotted for nested layers: base.normalize
	// <layer-name> = <ident> ['.' <ident>]* with no whitespace around the dots.
	// Returns nothing unless the whole range is a comma-separated list of layer names.
	private parse_layer_names(): number[] {
		const nodes: number[] = []
		let expect_name = true

		while (this.lexer.pos < this.prelude_end) {
			this.skip_whitespace()
			if (this.lexer.pos >= this.prelude_end) {
				break
			}

			this.next_token()

			const token_type = this.lexer.token_type
			if (token_type === TOKEN_WHITESPACE) {
				continue
			}

			if (token_type === TOKEN_IDENT && expect_name) {
				expect_name = false
				const name_start = this.lexer.token_start
				let name_end = this.lexer.token_end

				// Glue on '.' ident segments immediately following, with no gaps.
				while (this.lexer.pos < this.prelude_end) {
					const saved = this.lexer.save_position()

					const dot_token_type = this.next_token()
					if (
						dot_token_type !== TOKEN_DELIM ||
						this.source.charCodeAt(this.lexer.token_start) !== CHAR_PERIOD ||
						this.lexer.token_start !== name_end
					) {
						this.lexer.restore_position(saved)
						break
					}
					const dot_end = this.lexer.token_end

					const segment_token_type = this.next_token()
					if (segment_token_type !== TOKEN_IDENT || this.lexer.token_start !== dot_end) {
						this.lexer.restore_position(saved)
						break
					}

					name_end = this.lexer.token_end
				}

				// Layer name (possibly dotted)
				const layer = this.create_node(LAYER_NAME, name_start, name_end)
				this.arena.set_content(layer, 0, name_end - name_start)
				nodes.push(layer)
			} else if (token_type === TOKEN_COMMA && !expect_name) {
				expect_name = true
			} else {
				return []
			}
		}

		// A trailing comma leaves a name missing
		return expect_name ? [] : nodes
	}

	// True if the current token starts with two dashes, like a <dashed-ident> or <dashed-function>
	private is_dashed_token(): boolean {
		const start = this.lexer.token_start
		return (
			this.source.charCodeAt(start) === CHAR_MINUS_HYPHEN &&
			this.source.charCodeAt(start + 1) === CHAR_MINUS_HYPHEN
		)
	}

	// @function --name(<function-parameter>#? ,?) [returns <css-type>]?
	// @mixin --name(<function-parameter>#? ,?) | --name
	// Children: Identifier (name), Parameter*, then for @function the return type.
	// Returns nothing when the prelude doesn't match the grammar.
	private parse_signature_prelude(is_function: boolean): number[] {
		this.skip_whitespace()
		const type = this.next_token()
		const { token_start, token_end } = this.lexer
		const has_parameters = type === TOKEN_FUNCTION
		if (!has_parameters && (is_function || type !== TOKEN_IDENT)) {
			return []
		}
		if (!this.is_dashed_token()) {
			return []
		}

		// A function token includes the '('
		const name_end = has_parameters ? token_end - 1 : token_end
		const nodes = [this.create_node(IDENTIFIER, token_start, name_end)]
		if (has_parameters && !this.parse_parameters(nodes)) {
			return []
		}

		this.skip_whitespace()
		if (this.lexer.pos >= this.prelude_end) {
			return nodes
		}

		if (
			!is_function ||
			this.next_token() !== TOKEN_IDENT ||
			!str_equals_range(this.source, this.lexer.token_start, this.lexer.token_end, 'returns')
		) {
			return []
		}
		this.skip_whitespace()
		this.next_token()
		const return_type = this.parse_css_type()
		this.skip_whitespace()
		if (return_type === 0 || this.lexer.pos < this.prelude_end) {
			return []
		}
		nodes.push(return_type)
		return nodes
	}

	// `<function-parameter>#? ,? )` after the opening function token. Pushes a Parameter node for
	// each onto `nodes`, and returns false if the list doesn't match the grammar.
	// <function-parameter> = <custom-property-name> <css-type>? [ : <default-value> ]?
	private parse_parameters(nodes: number[]): boolean {
		while (true) {
			this.skip_whitespace()
			let type: TokenType = this.next_token()
			// `(,)` is an empty list with a trailing comma
			if (type === TOKEN_COMMA && nodes.length === 1) {
				this.skip_whitespace()
				return this.next_token() === TOKEN_RIGHT_PAREN
			}
			if (type === TOKEN_RIGHT_PAREN) {
				return true
			}
			if (type !== TOKEN_IDENT || !this.is_dashed_token()) {
				return false
			}

			const start = this.lexer.token_start
			const line = this.lexer.token_line
			const column = this.lexer.token_column
			const name_end = this.lexer.token_end
			let end = name_end
			const children: number[] = []

			this.skip_whitespace()
			type = this.next_token()
			if (type !== TOKEN_COLON && type !== TOKEN_COMMA && type !== TOKEN_RIGHT_PAREN) {
				const css_type = this.parse_css_type()
				if (css_type === 0) {
					return false
				}
				children.push(css_type)
				end = this.lexer.pos
				this.skip_whitespace()
				type = this.next_token()
			}

			if (type === TOKEN_COLON) {
				const colon_end = this.lexer.token_end
				const colon_line = this.lexer.token_line
				const colon_column = this.lexer.token_column + 1
				this.skip_whitespace()
				const value_start = this.lexer.pos
				const value_line = this.lexer.line
				const value_column = this.lexer.column
				let value_end = value_start
				let depth = 0

				// <declaration-value>: up to a ',' or ')' outside all brackets
				while (true) {
					type = this.next_token()
					if (type === TOKEN_EOF) {
						return false
					}
					if (depth === 0) {
						if (type === TOKEN_COMMA || type === TOKEN_RIGHT_PAREN) {
							break
						}
						if (type === TOKEN_SEMICOLON) {
							return false
						}
						if (this.source.charCodeAt(this.lexer.token_start) === CHAR_EXCLAMATION) {
							return false
						}
					}
					if (
						type === TOKEN_FUNCTION ||
						type === TOKEN_LEFT_PAREN ||
						type === TOKEN_LEFT_BRACKET ||
						type === TOKEN_LEFT_BRACE
					) {
						depth++
					} else if (
						type === TOKEN_RIGHT_PAREN ||
						type === TOKEN_RIGHT_BRACKET ||
						type === TOKEN_RIGHT_BRACE
					) {
						if (--depth < 0) {
							return false
						}
					}
					if (type !== TOKEN_WHITESPACE) {
						value_end = this.lexer.token_end
					}
				}

				// An empty default is still a default, so it gets a zero-length Value
				const has_value = value_end > value_start
				end = has_value ? value_end : colon_end
				children.push(
					has_value
						? this.value_parser.parse_value(value_start, value_end, value_line, value_column)
						: this.arena.create_node(VALUE, colon_end, 0, colon_line, colon_column),
				)
			}

			const param = this.arena.create_node(PARAMETER, start, end - start, line, column)
			this.arena.set_content_length(param, name_end - start)
			this.arena.append_children(param, children)
			nodes.push(param)

			if (type === TOKEN_RIGHT_PAREN) {
				return true
			}
			if (type !== TOKEN_COMMA) {
				return false
			}
		}
	}

	// <css-type> = <syntax-component> | type(<syntax>), starting at the current token.
	// Consumes it and returns its node (Identifier or Function), or 0 if it is neither.
	private parse_css_type(): number {
		const { token_type, token_start: start, token_line: line, token_column: column } = this.lexer

		if (token_type === TOKEN_FUNCTION) {
			const is_type = str_equals_range(this.source, start, this.lexer.token_end - 1, 'type')
			if (!is_type || !this.scan_matching_paren()) {
				return 0
			}
			return this.value_node_parser.parse_chain(start, this.paren_close_end, line, column)
		}

		if (token_type === TOKEN_DELIM && this.source.charCodeAt(start) === CHAR_LESS_THAN) {
			// `<name>`, without whitespace inside the angle brackets
			if (this.next_token() !== TOKEN_IDENT || this.lexer.token_start !== start + 1) {
				return 0
			}
			const name_end = this.lexer.token_end
			if (
				this.next_token() !== TOKEN_DELIM ||
				this.lexer.token_start !== name_end ||
				this.source.charCodeAt(name_end) !== CHAR_GREATER_THAN
			) {
				return 0
			}
		} else if (token_type !== TOKEN_IDENT) {
			return 0
		}

		// Optional multiplier, directly attached: `+` or `#`
		const multiplier = this.source.charCodeAt(this.lexer.pos)
		if (multiplier === CHAR_PLUS || multiplier === CHAR_HASH) {
			this.next_token()
			// Rejects `+1` and `#a`
			if (this.lexer.token_end - this.lexer.token_start !== 1) {
				return 0
			}
		}
		return this.arena.create_node(IDENTIFIER, start, this.lexer.pos - start, line, column)
	}

	// @apply <dashed-ident> | <dashed-function>
	// Child: an Identifier (`--a`) or a Function (`--a(blue, 1px)`, arguments as its children)
	private parse_apply_prelude(): number[] {
		this.skip_whitespace()
		const line = this.lexer.line
		const column = this.lexer.column
		const type = this.next_token()
		if (type !== TOKEN_IDENT && type !== TOKEN_FUNCTION) {
			return []
		}
		if (!this.is_dashed_token()) {
			return []
		}

		const start = this.lexer.token_start
		if (type === TOKEN_IDENT) {
			return [this.create_node(IDENTIFIER, start, this.lexer.token_end)]
		}
		this.scan_matching_paren()
		return [this.value_node_parser.parse_chain(start, this.paren_close_end, line, column)]
	}

	// Parse @property prelude: --a, --b, --c [<type> | type(<syntax>)]? [: <initial-value>]?
	// Children: Identifier names, then the shorthand syntax (Identifier `<length>` or Function `type(...)`),
	// then the shorthand initial value as a Value node.
	private parse_property_prelude(): number[] {
		const nodes: number[] = []
		while (true) {
			this.skip_whitespace()
			if (this.lexer.pos >= this.prelude_end) {
				return nodes
			}
			this.next_token()
			if (this.lexer.token_type !== TOKEN_IDENT) {
				return nodes
			}
			nodes.push(this.create_node(IDENTIFIER, this.lexer.token_start, this.lexer.token_end))
			if (this.peek_token_type_skipping_ws() !== TOKEN_COMMA) {
				break
			}
			this.skip_whitespace()
			this.next_token() // consume comma
		}

		// Shorthand syntax: `<length>` or `type(...)`
		this.skip_whitespace()
		if (this.lexer.pos >= this.prelude_end) {
			return nodes
		}
		const syntax_start = this.lexer.pos
		const syntax_line = this.lexer.line
		const syntax_column = this.lexer.column
		const syntax_type: TokenType = this.next_token()
		if (syntax_type === TOKEN_FUNCTION) {
			this.scan_matching_paren()
			const first = this.value_node_parser.parse_chain(
				syntax_start,
				this.paren_close_end,
				syntax_line,
				syntax_column,
			)
			if (first !== 0) {
				nodes.push(first)
			}
			this.lexer.seek(this.paren_close_end, syntax_line, syntax_column)
		} else if (
			syntax_type === TOKEN_DELIM &&
			this.source.charCodeAt(syntax_start) === CHAR_LESS_THAN
		) {
			if (this.next_token() !== TOKEN_IDENT) {
				return nodes
			}
			if (
				this.next_token() !== TOKEN_DELIM ||
				this.source.charCodeAt(this.lexer.token_start) !== CHAR_GREATER_THAN
			) {
				return nodes
			}
			nodes.push(this.create_node(IDENTIFIER, syntax_start, this.lexer.token_end))
		} else if (syntax_type === TOKEN_COLON) {
			this.lexer.seek(syntax_start, syntax_line, syntax_column)
		} else {
			return nodes
		}

		// Shorthand initial value: `: <declaration-value>`
		this.skip_whitespace()
		if (this.lexer.pos >= this.prelude_end) {
			return nodes
		}
		if (this.next_token() !== TOKEN_COLON) {
			return nodes
		}
		const value_start = skip_whitespace_and_comments_forward(
			this.source,
			this.lexer.token_end,
			this.prelude_end,
		)
		if (value_start < this.prelude_end) {
			nodes.push(
				this.value_parser.parse_value(
					value_start,
					this.prelude_end,
					this.lexer.token_line,
					this.lexer.token_column + (value_start - this.lexer.token_start),
				),
			)
		}
		return nodes
	}

	private peek_token_type_skipping_ws(): number {
		const saved = this.lexer.save_position()
		this.skip_whitespace()
		const type = this.next_token()
		this.lexer.restore_position(saved)
		return type
	}

	// Parse a prelude that is a single token of `token_type`, e.g. an identifier (keyframe name,
	// page name) or a string (@charset "UTF-8")
	private parse_single_token(token_type: TokenType, node_type: number): number[] {
		this.skip_whitespace()
		if (this.lexer.pos >= this.prelude_end) {
			return []
		}

		this.next_token()

		if (this.lexer.token_type !== token_type) {
			return []
		}

		return [this.create_node(node_type, this.lexer.token_start, this.lexer.token_end)]
	}

	// Parse @import prelude: url() [layer] [supports()] [media-query-list]
	// @import url("styles.css") layer(base) supports(display: grid) screen and (min-width: 768px);
	private parse_import_prelude(): number[] {
		const nodes: number[] = []

		// 1. Parse URL (required) - url("...") or "..."
		this.skip_whitespace()
		if (this.lexer.pos >= this.prelude_end) {
			return []
		}

		const url_node = this.parse_import_url()
		if (url_node === null) {
			return [] // URL is required, fail if not found
		}

		nodes.push(url_node)

		// 2. Parse optional layer
		this.skip_whitespace()
		if (this.lexer.pos >= this.prelude_end) {
			return nodes
		}

		const layer_node = this.parse_import_layer()
		if (layer_node !== null) {
			nodes.push(layer_node)
		}

		// 3. Parse optional supports()
		this.skip_whitespace()
		if (this.lexer.pos >= this.prelude_end) {
			return nodes
		}

		const supports_node = this.parse_import_supports()
		if (supports_node !== null) {
			nodes.push(supports_node)
		}

		// 4. Parse optional media query list (remaining tokens)
		this.skip_whitespace()
		if (this.lexer.pos >= this.prelude_end) {
			return nodes
		}

		// Parse media queries (reuse existing parser)
		const media_nodes = this.parse_media_query_list()
		nodes.push(...media_nodes)

		return nodes
	}

	// Parse import URL: url("file.css") or "file.css"
	private parse_import_url(): number | null {
		this.next_token()

		// Accept TOKEN_URL, TOKEN_FUNCTION (url(...)), or TOKEN_STRING
		if (
			this.lexer.token_type !== TOKEN_URL &&
			this.lexer.token_type !== TOKEN_FUNCTION &&
			this.lexer.token_type !== TOKEN_STRING
		) {
			return null
		}

		// For url() function, we need to consume all tokens until the closing paren
		const url_start = this.lexer.token_start
		let url_end = this.lexer.token_end

		if (this.lexer.token_type === TOKEN_FUNCTION) {
			// It's url( ... we need to find the matching )
			this.scan_matching_paren()
			const close_end = this.paren_close_end
			url_end = close_end
		}

		// A bare string is a String node; url(...) stays a Url node
		const is_string = this.lexer.token_type === TOKEN_STRING
		return this.create_node(is_string ? STRING : URL, url_start, url_end)
	}

	// Parse import layer: `layer` or `layer(name)`
	// - `layer`        → LayerName with name=''
	// - `layer()`      → Function{name='layer'} without children
	// - `layer(a.b)`   → Function{name='layer'} > LayerName{name='a.b'}
	// - `layer(a b)`   → Function{name='layer'} without children (invalid name)
	//   (names are read by parse_layer_names, so `@import` and `@layer` agree)
	private parse_import_layer(): number | null {
		// Peek at next token
		const saved = this.lexer.save_position()

		this.next_token()

		// Check for 'layer' keyword or 'layer(' function
		if (this.lexer.token_type === TOKEN_IDENT || this.lexer.token_type === TOKEN_FUNCTION) {
			// For function tokens, exclude the trailing '('
			const name_end =
				this.lexer.token_type === TOKEN_FUNCTION ? this.lexer.token_end - 1 : this.lexer.token_end

			if (str_equals_range(this.source, this.lexer.token_start, name_end, 'layer')) {
				const layer_start = this.lexer.token_start

				// Bare `layer` keyword: an unnamed layer
				if (this.lexer.token_type === TOKEN_IDENT) {
					const layer_node = this.create_node(LAYER_NAME, layer_start, this.lexer.token_end)
					this.arena.set_content(layer_node, 0, 0)
					return layer_node
				}

				// layer(...): the Function owns the parentheses, the LayerName only the name
				const content_start = this.lexer.token_end // After the opening '('
				const after_open = this.lexer.save_position()
				const matched = this.scan_matching_paren()
				const content_end = this.paren_content_end
				const layer_end = matched ? this.paren_close_end : this.lexer.pos

				const func_node = this.create_node(FUNCTION, layer_start, layer_end)
				this.arena.set_content(func_node, 0, name_end - layer_start)

				const trimmed = matched ? trim_boundaries(this.source, content_start, content_end) : null
				if (trimmed) {
					this.arena.set_value(func_node, trimmed[0] - layer_start, trimmed[1] - trimmed[0])

					// Read the names exactly like an `@layer` prelude does
					const after_close = this.lexer.save_position()
					const saved_prelude_end = this.prelude_end
					this.lexer.restore_position(after_open)
					this.prelude_end = content_end
					const names = this.parse_layer_names()
					this.prelude_end = saved_prelude_end
					this.lexer.restore_position(after_close)

					// layer() takes exactly one name
					if (names.length === 1) {
						this.arena.append_children(func_node, names)
					}
				}

				return func_node
			}
		}

		// Not a layer, restore position
		this.lexer.restore_position(saved)
		return null
	}

	// Parse import supports: supports(condition)
	// Function{name='supports'} owns the outer parentheses. Its children are either
	//   - SupportsQuery > SupportsDeclaration for `supports(display: grid)`, where the
	//     SupportsQuery has no parentheses of its own because the source has none, or
	//   - the same flat condition nodes as an `@supports` prelude for
	//     `supports((display: grid) and (color: red))`, where each SupportsQuery
	//     owns its own `(…)`.
	private parse_import_supports(): number | null {
		// Peek at next token
		const saved = this.lexer.save_position()

		this.next_token()

		// Check for 'supports(' function
		if (this.lexer.token_type === TOKEN_FUNCTION) {
			// -1 to exclude '('
			if (
				str_equals_range(this.source, this.lexer.token_start, this.lexer.token_end - 1, 'supports')
			) {
				const supports_start = this.lexer.token_start
				const name_end = this.lexer.token_end - 1
				const content_start = this.lexer.token_end // After the opening '('

				// Find matching closing parenthesis
				this.scan_matching_paren()
				const content_end = this.paren_content_end
				const supports_end = this.paren_close_end

				const func_node = this.create_node(FUNCTION, supports_start, supports_end)
				this.arena.set_content(func_node, 0, name_end - supports_start)

				const trimmed = trim_boundaries(this.source, content_start, content_end)
				if (trimmed) {
					const condition_start = trimmed[0]
					const condition_end = trimmed[1]
					const condition_length = condition_end - condition_start
					this.arena.set_value(func_node, condition_start - supports_start, condition_length)

					this.positions.seek(condition_start)
					const condition_line = this.positions.line
					const condition_column = this.positions.column
					this.condition_parser.anchor(condition_start, condition_line, condition_column)
					const decl_child = this.condition_parser.parse_supports_declaration_content(
						condition_start,
						condition_end,
					)
					if (decl_child === null) {
						const children = this.condition_parser.parse_supports_condition(
							condition_start,
							condition_end,
							condition_line,
							condition_column,
						)
						this.arena.append_children(func_node, children)
					} else {
						const query = this.create_node(SUPPORTS_QUERY, condition_start, condition_end)
						this.arena.set_value(query, 0, condition_length)
						this.arena.set_first_child(query, decl_child)
						this.arena.set_first_child(func_node, query)
					}
				}

				return func_node
			}
		}

		// Not supports(), restore position
		this.lexer.restore_position(saved)
		return null
	}

	// Helper: Skip whitespace and comments
	private skip_whitespace(): void {
		this.lexer.skip_whitespace_in_range(this.prelude_end)
	}

	// Helper: Peek at next token type without consuming
	private peek_token_type(): number {
		const saved = this.lexer.save_position()

		this.next_token()
		const type = this.lexer.token_type

		this.lexer.restore_position(saved)

		return type
	}

	// Helper: Get next token
	private next_token(): TokenType {
		if (this.lexer.pos >= this.prelude_end) {
			this.lexer.token_type = TOKEN_EOF
			return TOKEN_EOF
		}
		return this.lexer.next_token(false)
	}

	// Parse @namespace prelude: [prefix] url("...") | "..."
	// e.g. @namespace url("http://www.w3.org/1999/xhtml");
	// e.g. @namespace svg url("http://www.w3.org/2000/svg");
	private parse_namespace_prelude(): number[] {
		const nodes: number[] = []
		this.skip_whitespace()
		if (this.lexer.pos >= this.prelude_end) {
			return []
		}

		// Peek: if it's an IDENT it's an optional prefix, otherwise let parse_import_url() take it
		const saved = this.lexer.save_position()
		this.next_token()

		if (this.lexer.token_type === TOKEN_IDENT) {
			nodes.push(this.create_node(IDENTIFIER, this.lexer.token_start, this.lexer.token_end))
			this.skip_whitespace()
		} else {
			this.lexer.restore_position(saved)
		}

		const url_node = this.parse_import_url()
		if (url_node !== null) {
			nodes.push(url_node)
		}

		return nodes
	}

	// Parse @scope prelude: [(<scope-start>)] [to (<scope-end>)]
	// e.g. @scope (.parent) to (.child) { }
	private parse_scope_prelude(): number[] {
		const nodes: number[] = []
		// A selector that can't be fully parsed would lose text, so then nothing is returned
		let has_invalid_selector = false

		while (this.lexer.pos < this.prelude_end) {
			this.skip_whitespace()
			if (this.lexer.pos >= this.prelude_end) {
				break
			}

			const token_type = this.peek_token_type()

			if (token_type === TOKEN_LEFT_PAREN) {
				this.next_token() // consume '('
				const paren_start = this.lexer.token_start
				const content_start = this.lexer.pos
				// '(' is a single char on one line, so the content starts right after it
				const content_line = this.lexer.token_line
				const content_column = this.lexer.token_column

				this.scan_matching_paren()
				const content_end = this.paren_content_end
				const paren_end = this.paren_close_end

				const scope_node = this.create_node(PRELUDE_SELECTORLIST, paren_start, paren_end)
				const trimmed = trim_boundaries(this.source, content_start, content_end)
				if (trimmed) {
					this.arena.set_value(scope_node, trimmed[0] - paren_start, trimmed[1] - trimmed[0])

					// <scope-start>/<scope-end> are plain <selector-list>s; unlike :has(), no leading combinator
					let line = content_line
					let column = content_column
					for (let i = content_start; i < trimmed[0]; i++) {
						if (this.source.charCodeAt(i) === 0x0a) {
							line++
							column = 1
						} else {
							column++
						}
					}
					const selector_list = this.selector_parser.parse_selector(
						trimmed[0],
						trimmed[1],
						line,
						column,
						false,
					)
					if (!this.selector_parser.complete) {
						has_invalid_selector = true
					}
					if (selector_list !== null) {
						this.arena.set_first_child(scope_node, selector_list)
					}
				}
				nodes.push(scope_node)
			} else if (token_type === TOKEN_IDENT) {
				this.next_token()
				if (str_equals_range(this.source, this.lexer.token_start, this.lexer.token_end, 'to')) {
					nodes.push(
						this.create_node(PRELUDE_OPERATOR, this.lexer.token_start, this.lexer.token_end),
					)
				}
			} else {
				this.next_token()
			}
		}

		return has_invalid_selector ? [] : nodes
	}

	// Parse @page prelude: a list of page selectors, `<ident>? <pseudo-page>*`, separated by commas
	// e.g. @page :first, :left { }   @page wide:first { }   @page wide { }
	// A single name stays an Identifier; anything else is a SelectorList, or nothing (Raw) if it can't be fully parsed
	private parse_page_prelude(): number[] {
		const trimmed = trim_boundaries(this.source, this.lexer.pos, this.prelude_end)
		if (trimmed === null) {
			return []
		}
		const [start, end] = trimmed

		this.positions.seek(start)
		const line = this.positions.line
		const column = this.positions.column
		this.lexer.seek(start, line, column)
		this.next_token()
		if (this.lexer.token_type === TOKEN_IDENT && this.lexer.token_end === end) {
			return [this.create_node(IDENTIFIER, start, end)]
		}

		const selector_list = this.selector_parser.parse_selector(start, end, line, column, false)
		if (selector_list === null || !this.selector_parser.complete) {
			return []
		}
		return [selector_list]
	}

	// Parse @custom-media prelude: --name <media-condition>
	// e.g. @custom-media --small (max-width: 30em);
	private parse_custom_media_prelude(): number[] {
		const nodes: number[] = []
		this.skip_whitespace()
		if (this.lexer.pos >= this.prelude_end) {
			return []
		}

		this.next_token()
		if (this.lexer.token_type !== TOKEN_IDENT) {
			return []
		}

		nodes.push(
			this.create_node(IDENTIFIER, this.lexer.token_start, this.lexer.token_end),
			...this.parse_media_query_list(),
		)

		return nodes
	}
}

/**
 * Parse an at-rule prelude string and return an array of AST nodes
 * @param at_rule_name - The name of the at-rule (e.g., "media", "supports", "layer")
 * @param prelude - The at-rule prelude to parse (e.g., "(min-width: 768px)", "utilities")
 * @returns An array of CSSNode objects representing the parsed prelude. A prelude that has no
 * structured parse is returned as a single `Raw` node; a blank prelude returns `[]`.
 */
export function parse_atrule_prelude(at_rule_name: string, prelude: string): AnyNode[] {
	// Create an arena for the prelude nodes
	const arena = new CSSDataArena(CSSDataArena.capacity_for_source(prelude.length))

	// Create prelude parser
	const prelude_parser = new AtRulePreludeParser(arena, prelude)

	// Parse the entire source as an at-rule prelude
	const node_indices = prelude_parser.parse_prelude(at_rule_name, 0, prelude.length)

	// Nothing parsed: keep a non-blank prelude as Raw, like parse() does, so callers can tell
	// "no prelude" from "prelude kept as raw text"
	if (node_indices.length === 0) {
		const start = skip_whitespace_and_comments_forward(prelude, 0, prelude.length)
		const end = skip_whitespace_and_comments_backward(prelude, prelude.length, start)
		if (start < end) {
			const positions = new PositionTracker(prelude)
			positions.reset(0, 1, 1)
			positions.seek(start)
			node_indices.push(
				arena.create_node(RAW, start, end - start, positions.line, positions.column),
			)
		}
	}
	arena.link_siblings(node_indices)

	// Wrap each node index in a CSSNode
	return node_indices.map((index) => new CSSNode(arena, prelude, index) as AnyNode)
}
