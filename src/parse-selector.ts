// Selector Parser - Parses CSS selectors into structured AST nodes
import { Lexer } from './tokenize.ts'
import { CSSDataArena } from './arena.ts'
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
	NTH_OF_SELECTOR,
	LANG_SELECTOR,
	DIMENSION,
	IDENTIFIER,
	OPERATOR,
	FLAG_HAS_PARENS,
	FLAG_HAS_NAMESPACE,
} from './arena.ts'
import {
	TOKEN_IDENT,
	TOKEN_HASH,
	TOKEN_DELIM,
	TOKEN_COLON,
	TOKEN_COMMA,
	TOKEN_LEFT_BRACKET,
	TOKEN_RIGHT_BRACKET,
	TOKEN_FUNCTION,
	TOKEN_EOF,
	TOKEN_WHITESPACE,
	TOKEN_STRING,
	TOKEN_PERCENTAGE,
	type TokenType,
} from './token-types.ts'
import {
	skip_whitespace_forward,
	skip_whitespace_and_comments_forward,
	skip_whitespace_and_comments_backward,
} from './parse-utils.ts'
import {
	is_whitespace,
	str_equals_range,
	CHAR_PLUS,
	CHAR_TILDE,
	CHAR_GREATER_THAN,
	CHAR_PERIOD,
	CHAR_ASTERISK,
	CHAR_AMPERSAND,
	is_combinator,
	CHAR_EQUALS,
	CHAR_PIPE,
	CHAR_DOLLAR,
	CHAR_CARET,
	CHAR_SINGLE_QUOTE,
	CHAR_DOUBLE_QUOTE,
	CHAR_COLON,
	CHAR_COMMA,
	CHAR_FORWARD_SLASH,
	CHAR_MINUS_HYPHEN,
} from './string-utils.ts'
import { ANplusBParser } from './parse-anplusb.ts'
import { CSSNode } from './css-node.ts'
import type { Selector, SelectorList } from './node-types.ts'

/** @internal */
export class SelectorParser {
	private lexer: Lexer
	private arena: CSSDataArena
	private source: string
	private selector_end: number
	private anplusb_parser: ANplusBParser
	// How many selector lists the parser is inside of (pseudo-class arguments, `of <selector>`)
	private nested = 0
	/**
	 * False when the last `parse_selector()` left text of its range unparsed, in the selector or
	 * in any selector nested in it (`a:1`, `a:is(b:1)`). The returned list then holds only what
	 * was parsed, so callers that must not lose text fall back to Raw.
	 */
	complete = true

	constructor(arena: CSSDataArena, source: string) {
		this.arena = arena
		this.source = source
		this.lexer = new Lexer(source)
		this.selector_end = 0
		this.anplusb_parser = new ANplusBParser(arena, source)
	}

	// Parse a selector range into selector nodes (standalone use)
	// Always returns a NODE_SELECTOR_LIST with selector components as children
	parse_selector(
		start: number,
		end: number,
		line: number = 1,
		column: number = 1,
		allow_relative: boolean = true,
	): number | null {
		this.complete = true
		return this.parse_range(start, end, line, column, allow_relative)
	}

	// parse_selector() without resetting `complete`, for selector lists nested in the current one
	private parse_range(
		start: number,
		end: number,
		line: number,
		column: number,
		allow_relative: boolean,
	): number | null {
		this.selector_end = end

		// Position lexer at selector start
		this.lexer.seek(start, line, column)

		// Parse selector list (comma-separated selectors)
		// Returns NODE_SELECTOR_LIST directly (no wrapper)
		return this.parse_selector_list(allow_relative)
	}

	// Parse comma-separated selectors
	private parse_selector_list(allow_relative: boolean = true): number | null {
		// Chain selector wrappers as siblings without an intermediate array — most selector
		// lists contain a single selector (no comma), so this avoids an allocation for the
		// common case.
		let first_selector = 0
		let last_selector = 0
		const list_start = this.lexer.pos
		const list_line = this.lexer.line
		const list_column = this.lexer.column

		while (this.lexer.pos < this.selector_end) {
			const selector_start = this.lexer.pos
			const selector_line = this.lexer.line
			const selector_column = this.lexer.column

			const complex_selector = this.parse_complex_selector(allow_relative)
			if (complex_selector !== null) {
				// Wrap the complex selector (chain of components) in a NODE_SELECTOR
				const selector_wrapper = this.arena.create_node(
					SELECTOR,
					selector_start,
					this.lexer.pos - selector_start,
					selector_line,
					selector_column,
				)
				this.arena.set_content(selector_wrapper, 0, this.lexer.pos - selector_start)

				// Set the complex selector chain as children
				this.arena.set_first_child(selector_wrapper, complex_selector)

				if (first_selector === 0) {
					first_selector = selector_wrapper
				} else {
					this.arena.set_next_sibling(last_selector, selector_wrapper)
				}
				last_selector = selector_wrapper
			}

			// Check for comma (selector separator)
			this.skip_whitespace()
			if (this.lexer.pos >= this.selector_end) {
				break
			}

			// Check for comma (comments are auto-skipped by lexer)
			this.lexer.next_token(false)
			const token_type: TokenType = this.lexer.token_type

			if (token_type === TOKEN_COMMA) {
				// Skip whitespace after the comma
				this.skip_whitespace()
				continue
			} else {
				// No more selectors
				break
			}
		}

		// Text left after the last selector (`:1` in `a:1`) was not parsed. A nested list may end
		// in commas: `:is(a,)` is a valid forgiving selector list
		if (this.complete) {
			let range_end = skip_whitespace_and_comments_backward(
				this.source,
				this.selector_end,
				list_start,
			)
			while (
				this.nested > 0 &&
				range_end > list_start &&
				this.source.charCodeAt(range_end - 1) === CHAR_COMMA
			) {
				range_end = skip_whitespace_and_comments_backward(this.source, range_end - 1, list_start)
			}
			const parsed_end =
				last_selector === 0
					? list_start
					: this.arena.get_start_offset(last_selector) + this.arena.get_length(last_selector)
			if (parsed_end < range_end) {
				this.complete = false
			}
		}

		// Always wrap in selector list node, even for single selectors
		if (first_selector !== 0) {
			const list_node = this.arena.create_node(
				SELECTOR_LIST,
				list_start,
				this.lexer.pos - list_start,
				list_line,
				list_column,
			)

			// Link selector wrapper nodes as children
			this.arena.set_first_child(list_node, first_selector)

			return list_node
		}

		return null
	}

	// Parse a complex selector (with combinators)
	// e.g., "div.class > p + span"
	// Also supports CSS Nesting relaxed syntax: "> a", "~ span", etc.
	private parse_complex_selector(allow_relative: boolean = true): number | null {
		// Chain components (compounds/combinators) as siblings without an intermediate array.
		// Each compound selector may itself already be a chain of parts (e.g. `.foo.bar`), so
		// `chain_tail` always points at the true end of the chain built so far, found via
		// `arena.get_last_sibling` after appending a compound.
		let first_component = 0
		let chain_tail = 0

		// Skip leading whitespace
		this.skip_whitespace()

		// Check for leading combinator (relative selector) if allowed. Peek at the raw char first:
		// whitespace and comments are already skipped, so only > + ~ can start a combinator
		if (
			allow_relative &&
			this.lexer.pos < this.selector_end &&
			is_combinator(this.source.charCodeAt(this.lexer.pos))
		) {
			const saved = this.lexer.save_position()

			this.lexer.next_token(false)
			const token_type = this.lexer.token_type

			// Check if token is a combinator
			if (token_type === TOKEN_DELIM) {
				const ch = this.source.charCodeAt(this.lexer.token_start)
				if (ch === CHAR_GREATER_THAN || ch === CHAR_PLUS || ch === CHAR_TILDE) {
					// Found leading combinator (>, +, ~) - this is a relative selector
					const combinator = this.create_node(
						COMBINATOR,
						this.lexer.token_start,
						this.lexer.token_end,
					)
					first_component = combinator
					chain_tail = combinator
					this.skip_whitespace()
					// Continue to parse the rest normally
				} else {
					// Not a combinator, restore position
					this.lexer.restore_position(saved)
				}
			} else {
				// Not a delimiter, restore position
				this.lexer.restore_position(saved)
			}
		}

		while (this.lexer.pos < this.selector_end) {
			// Parse compound selector first
			const compound = this.parse_compound_selector()
			if (compound === null) {
				break
			}
			if (chain_tail === 0) {
				first_component = compound
			} else {
				this.arena.set_next_sibling(chain_tail, compound)
			}
			chain_tail = this.arena.get_last_sibling(compound)

			// After a compound selector, check if there's a combinator
			const combinator = this.try_parse_combinator()
			if (combinator !== null) {
				this.arena.set_next_sibling(chain_tail, combinator)
				chain_tail = combinator
				// Skip whitespace after combinator before next compound
				this.skip_whitespace()
				continue
			}

			// No combinator follows: the complex selector ends here. The caller
			// (parse_selector_list) handles any trailing whitespace and comma.
			break
		}

		return first_component === 0 ? null : first_component
	}

	// Parse a compound selector (no combinators)
	// e.g., "div.class#id[attr]:hover"
	private parse_compound_selector(): number | null {
		// Chain parts as siblings without an intermediate array — most compound selectors
		// have exactly one part (e.g. a single class or type selector).
		let first_part = 0
		let last_part = 0

		while (this.lexer.pos < this.selector_end) {
			// Whitespace and commas always end a compound selector; skip tokenizing them
			const next_ch = this.source.charCodeAt(this.lexer.pos)
			if (next_ch === CHAR_COMMA || is_whitespace(next_ch)) {
				break
			}

			// Save lexer state before getting token
			const saved = this.lexer.save_position()
			this.lexer.next_token(false)

			if (this.lexer.token_start >= this.selector_end) {
				break
			}

			const token_type = this.lexer.token_type
			if (token_type === TOKEN_EOF) {
				break
			}

			const part = this.parse_simple_selector()
			if (part === null) {
				// Not a simple selector part, restore lexer state and break
				this.lexer.restore_position(saved)
				break
			}
			if (first_part === 0) {
				first_part = part
			} else {
				this.arena.set_next_sibling(last_part, part)
			}
			last_part = part
		}

		return first_part === 0 ? null : first_part
	}

	// Parse a simple selector (single component)
	private parse_simple_selector(): number | null {
		const token_type = this.lexer.token_type
		const start = this.lexer.token_start
		const end = this.lexer.token_end

		switch (token_type) {
			case TOKEN_IDENT:
				// Could be a type selector or namespace prefix
				// Check if followed by | (namespace separator)
				return this.parse_type_or_namespace_selector(start, end, TYPE_SELECTOR)

			case TOKEN_HASH:
				// ID selector: #id
				return this.create_node(ID_SELECTOR, start, end)

			case TOKEN_DELIM: {
				// Could be: . (class), * (universal), & (nesting), | (namespace)
				const ch = this.source.charCodeAt(start)
				if (ch === CHAR_PERIOD) {
					// . - class selector
					return this.parse_class_selector(start)
				} else if (ch === CHAR_ASTERISK) {
					// * - could be universal selector or namespace prefix (*|)
					return this.parse_type_or_namespace_selector(start, end, UNIVERSAL_SELECTOR)
				} else if (ch === CHAR_AMPERSAND) {
					// & - nesting selector
					return this.create_node(NESTING_SELECTOR, start, end)
				} else if (ch === CHAR_PIPE) {
					// | - empty namespace prefix (|E or |*)
					return this.parse_namespace_local_part(start, start, 0)
				}
				// Other delimiters signal end of selector
				return null
			}

			case TOKEN_LEFT_BRACKET:
				// Attribute selector: [attr], [attr=value]
				return this.parse_attribute_selector(start)

			case TOKEN_COLON:
				// Pseudo-class or pseudo-element: :hover, ::before
				return this.parse_pseudo(start)

			case TOKEN_PERCENTAGE:
				// Percentage selector (for @keyframes): 0%, 50%, 100%
				return this.create_node(DIMENSION, start, end)

			case TOKEN_WHITESPACE:
			case TOKEN_COMMA:
				// These signal end of compound selector
				return null

			default:
				return null
		}
	}

	// Parse the local part after | in a namespace selector (E or *)
	// namespace_prefix_length: length of the namespace text before |, 0 for empty namespace (|E)
	// Returns the node index or null if invalid
	private parse_namespace_local_part(
		selector_start: number,
		namespace_start: number,
		namespace_prefix_length: number,
	): number | null {
		const saved = this.lexer.save_position()
		this.lexer.next_token(false)

		let node_type: number
		if (this.lexer.token_type === TOKEN_IDENT) {
			// ns|type
			node_type = TYPE_SELECTOR
		} else if (
			this.lexer.token_type === TOKEN_DELIM &&
			this.source.charCodeAt(this.lexer.token_start) === CHAR_ASTERISK
		) {
			// ns|*
			node_type = UNIVERSAL_SELECTOR
		} else {
			// Invalid - restore position
			this.lexer.restore_position(saved)
			return null
		}

		const local_start = this.lexer.token_start
		const local_end = this.lexer.token_end
		const node = this.create_node(node_type, selector_start, local_end)
		// FLAG: has namespace qualifier (even if empty like |E)
		this.arena.set_flag(node, FLAG_HAS_NAMESPACE)
		// Content = local element name (after |)
		this.arena.set_content(node, local_start - selector_start, local_end - local_start)
		// Value = namespace prefix (before |, empty string if |E form)
		this.arena.set_value(node, namespace_start - selector_start, namespace_prefix_length)
		return node
	}

	// Parse a type selector (E) or universal selector (*), either of which may be the namespace
	// prefix of ns|E / ns|* / *|E / *|* when directly followed by '|'.
	// Called when we've seen an IDENT or '*' token.
	private parse_type_or_namespace_selector(
		start: number,
		end: number,
		type: number,
	): number | null {
		// Dashed idents (--foo) are CSS custom property names and cannot be type selectors.
		// They appear legitimately as arguments to pseudo-element functions like
		// ::view-transition-new(--my-ident), so we must not classify them as TYPE_SELECTOR.
		if (
			type === TYPE_SELECTOR &&
			this.source.charCodeAt(start) === CHAR_MINUS_HYPHEN &&
			this.source.charCodeAt(start + 1) === CHAR_MINUS_HYPHEN
		) {
			return null
		}

		// Common case: nothing that could lead to a '|' (whitespace, comment, pipe) follows
		const next_ch = this.source.charCodeAt(end)
		if (next_ch !== CHAR_PIPE && next_ch !== CHAR_FORWARD_SLASH && !is_whitespace(next_ch)) {
			return this.create_node(type, start, end)
		}

		// Save position before skipping whitespace/comments
		const saved = this.lexer.save_position()

		// Skip whitespace and comments before checking for |
		this.skip_whitespace()

		// Check if followed by | (namespace separator)
		if (
			this.lexer.pos < this.selector_end &&
			this.source.charCodeAt(this.lexer.pos) === CHAR_PIPE
		) {
			this.lexer.pos++ // skip |
			const node = this.parse_namespace_local_part(start, start, end - start)
			if (node !== null) {
				return node
			}
		}
		// Invalid or no pipe found - restore position
		this.lexer.restore_position(saved)

		// Regular selector (no namespace)
		return this.create_node(type, start, end)
	}

	// Parse combinator (>, +, ~, or descendant space)
	private try_parse_combinator(): number | null {
		const saved_whitespace_start = this.lexer.save_position()
		let has_whitespace = this.lexer.pos < this.selector_end

		// Skip whitespace and comments
		this.skip_whitespace()
		has_whitespace = has_whitespace && this.lexer.pos > saved_whitespace_start.pos

		if (this.lexer.pos >= this.selector_end) {
			this.lexer.restore_position(saved_whitespace_start)
			return null
		}

		// Common case: neither a comma nor > + ~ follows, so skip tokenizing it. Whitespace
		// before it makes this a descendant combinator; without whitespace the selector ends.
		const next_ch = this.source.charCodeAt(this.lexer.pos)
		if (next_ch !== CHAR_COMMA && !is_combinator(next_ch)) {
			if (has_whitespace) {
				return this.create_node(
					COMBINATOR,
					saved_whitespace_start.pos,
					this.lexer.pos,
					saved_whitespace_start.line,
					saved_whitespace_start.column,
				)
			}
			return null
		}

		this.lexer.next_token(false)

		// A comma ends the selector: whitespace before it separates selectors, it is not a
		// descendant combinator (`a , b` is `a` and `b`, not `a<space>` and `b`)
		if (this.lexer.token_type === TOKEN_COMMA) {
			this.lexer.restore_position(saved_whitespace_start)
			return null
		}

		// Check for explicit combinators
		if (this.lexer.token_type === TOKEN_DELIM) {
			const ch = this.source.charCodeAt(this.lexer.token_start)
			if (is_combinator(ch)) {
				// > + ~ (combinator text excludes leading whitespace)
				// Use token's line and column for the combinator position
				return this.create_node(COMBINATOR, this.lexer.token_start, this.lexer.token_end)
			}
		}

		// If we had whitespace but no explicit combinator, it's a descendant combinator
		if (has_whitespace) {
			// Reset lexer position and re-consume whitespace and comments to get correct end position
			this.lexer.restore_position(saved_whitespace_start)
			this.skip_whitespace()
			// Use the position at the start of the whitespace
			return this.create_node(
				COMBINATOR,
				saved_whitespace_start.pos,
				this.lexer.pos,
				saved_whitespace_start.line,
				saved_whitespace_start.column,
			)
		}

		// No combinator found, reset position
		this.lexer.restore_position(saved_whitespace_start)
		return null
	}

	// Parse class selector (.classname)
	private parse_class_selector(dot_pos: number): number | null {
		// Save lexer state for potential restoration
		const saved = this.lexer.save_position()

		// Next token should be identifier
		this.lexer.next_token(false)
		if (this.lexer.token_type !== TOKEN_IDENT) {
			// Restore lexer state and return null
			this.lexer.restore_position(saved)
			return null
		}

		return this.create_node(CLASS_SELECTOR, dot_pos, this.lexer.token_end)
	}

	// Parse attribute selector ([attr], [attr=value], etc.)
	private parse_attribute_selector(start: number): number | null {
		let bracket_depth = 1
		let end = this.lexer.token_end
		const content_start = start + 1 // Position after '['
		let content_end = content_start

		// Find matching ]
		while (this.lexer.pos < this.selector_end && bracket_depth > 0) {
			this.lexer.next_token(false)
			const token_type = this.lexer.token_type
			if (token_type === TOKEN_LEFT_BRACKET) {
				bracket_depth++
			} else if (token_type === TOKEN_RIGHT_BRACKET) {
				bracket_depth--
				if (bracket_depth === 0) {
					content_end = this.lexer.token_start // Position before ']'
					end = this.lexer.token_end
					break
				}
			}
		}

		const node = this.create_node(ATTRIBUTE_SELECTOR, start, end)

		// Parse the content inside brackets to extract name, operator, and value
		this.parse_attribute_content(node, content_start, content_end)

		return node
	}

	// Parse attribute content to extract name, operator, and value
	private parse_attribute_content(node: number, start: number, end: number): void {
		// Skip leading whitespace and comments
		start = skip_whitespace_and_comments_forward(this.source, start, end)

		// Skip trailing whitespace and comments
		end = skip_whitespace_and_comments_backward(this.source, end, start)

		if (start >= end) {
			return
		}

		// Find attribute name (up to operator or end)
		const name_start = start
		let name_end = start
		let operator_end = -1
		let value_start = -1
		let value_end = -1

		// Scan for attribute name
		while (name_end < end) {
			const ch = this.source.charCodeAt(name_end)
			if (
				is_whitespace(ch) ||
				ch === CHAR_EQUALS /* = */ ||
				ch === CHAR_TILDE /* ~ */ ||
				ch === CHAR_PIPE /* | */ ||
				ch === CHAR_CARET /* ^ */ ||
				ch === CHAR_DOLLAR /* $ */ ||
				ch === CHAR_ASTERISK /* * */
			) {
				break
			}
			name_end++
		}

		// Store attribute name in content fields
		if (name_end > name_start) {
			this.arena.set_content(
				node,
				name_start - this.arena.get_start_offset(node),
				name_end - name_start,
			)
		}

		// Skip whitespace and comments after name
		let pos = skip_whitespace_and_comments_forward(this.source, name_end, end)

		if (pos >= end) {
			// No operator, just [attr]
			return
		}

		// Parse operator
		const ch1 = this.source.charCodeAt(pos)
		const ch2 = pos + 1 < end ? this.source.charCodeAt(pos + 1) : 0 // Cache second character to avoid repeated calls

		// = or one of ~= |= ^= $= *=
		if (ch1 === CHAR_EQUALS) {
			operator_end = pos + 1
		} else if (
			ch2 === CHAR_EQUALS &&
			(ch1 === CHAR_TILDE ||
				ch1 === CHAR_PIPE ||
				ch1 === CHAR_CARET ||
				ch1 === CHAR_DOLLAR ||
				ch1 === CHAR_ASTERISK)
		) {
			operator_end = pos + 2
		} else {
			// No valid operator
			return
		}

		// Skip whitespace and comments after operator
		pos = skip_whitespace_and_comments_forward(this.source, operator_end, end)

		if (pos >= end) {
			// No value after operator
			return
		}

		// Parse value (can be quoted or unquoted)
		value_start = pos
		const ch = this.source.charCodeAt(pos)

		if (ch === CHAR_SINGLE_QUOTE || ch === CHAR_DOUBLE_QUOTE) {
			// " or '
			// Quoted string - find matching quote
			const quote = ch
			value_start = pos // Include quotes in value
			pos++
			while (pos < end) {
				const c = this.source.charCodeAt(pos)
				if (c === quote) {
					pos++
					break
				}
				if (c === 0x5c) {
					// backslash - skip next char
					pos += 2
				} else {
					pos++
				}
			}
		} else {
			// Unquoted identifier
			while (pos < end) {
				const c = this.source.charCodeAt(pos)
				if (is_whitespace(c)) {
					break
				}
				pos++
			}
		}
		value_end = pos

		// Store value in value fields
		if (value_end > value_start) {
			this.arena.set_value(
				node,
				value_start - this.arena.get_start_offset(node),
				value_end - value_start,
			)
		}
	}

	// Parse pseudo-class or pseudo-element (:hover, ::before)
	private parse_pseudo(start: number): number | null {
		// Save lexer state for potential restoration
		const saved = this.lexer.save_position()

		// Skip whitespace and comments before checking for second colon
		this.skip_whitespace()

		// Check for double colon (::)
		let is_pseudo_element = false
		if (
			this.lexer.pos < this.selector_end &&
			this.source.charCodeAt(this.lexer.pos) === CHAR_COLON
		) {
			is_pseudo_element = true
			this.lexer.pos++ // skip second colon
		} else {
			// No second colon, restore position
			this.lexer.restore_position(saved)
		}

		// Next token should be identifier or function
		this.lexer.next_token(false)

		const token_type = this.lexer.token_type
		if (token_type === TOKEN_IDENT) {
			const node = this.create_node(
				is_pseudo_element ? PSEUDO_ELEMENT_SELECTOR : PSEUDO_CLASS_SELECTOR,
				start,
				this.lexer.token_end,
			)

			// Content is the pseudo name (without colons)
			this.arena.set_content(
				node,
				this.lexer.token_start - start,
				this.lexer.token_end - this.lexer.token_start,
			)
			return node
		} else if (token_type === TOKEN_FUNCTION) {
			// Pseudo-class function like :nth-child()
			return this.parse_pseudo_function_after_colon(start, is_pseudo_element)
		}

		// Restore lexer state and return null
		this.lexer.restore_position(saved)
		return null
	}

	// Parse pseudo-class function after we've seen the colon
	private parse_pseudo_function_after_colon(
		start: number,
		is_pseudo_element: boolean,
	): number | null {
		const func_name_start = this.lexer.token_start
		const func_name_end = this.lexer.token_end - 1 // Exclude the '('
		const func_line = this.lexer.token_line
		const func_column = this.lexer.token_column

		// Capture content start (right after the '(')
		const content_start = this.lexer.pos
		let content_end = content_start

		// Find matching )
		let end = this.lexer.token_end

		if (this.lexer.skip_to_closing_paren(this.selector_end)) {
			content_end = this.lexer.token_start // Position before ')'
			end = this.lexer.token_end
		}

		const node = this.create_node(
			is_pseudo_element ? PSEUDO_ELEMENT_SELECTOR : PSEUDO_CLASS_SELECTOR,
			start,
			end,
		)
		// Content is the function name (without colons and parentheses)
		this.arena.set_content(node, func_name_start - start, func_name_end - func_name_start)

		// Set FLAG_HAS_PARENS to indicate this is a function syntax (even if empty)
		// This allows formatters to distinguish :lang() from :hover
		this.arena.set_flag(node, FLAG_HAS_PARENS)

		// Parse the content inside the parentheses
		if (content_end > content_start) {
			// Check if this is an nth-* pseudo-class (offset-based — avoids allocating a
			// substring for every parenthesized pseudo-class, e.g. :not(), :is(), :nth-child())
			if (this.is_nth_pseudo(func_name_start, func_name_end)) {
				// Parse as An+B expression
				const child = this.parse_nth_expression(content_start, content_end)
				if (child !== null) {
					this.arena.set_first_child(node, child)
				}
			} else if (str_equals_range(this.source, func_name_start, func_name_end, 'lang')) {
				// Parse as :lang() - comma-separated language identifiers
				this.parse_lang_identifiers(
					content_start,
					content_end,
					node,
					func_line,
					func_column + content_start - func_name_start,
				)
			} else if (this.is_selector_pseudo(func_name_start, func_name_end)) {
				// Parse as selector (for :is(), :where(), :has(), etc.)
				// Save current lexer state and selector_end
				const saved_selector_end = this.selector_end
				const saved = this.lexer.save_position()

				// Recursively parse the content as a selector
				// Only :has() accepts relative selectors (starting with combinator)
				const allow_relative = str_equals_range(this.source, func_name_start, func_name_end, 'has')
				this.nested++
				const child_selector = this.parse_range(
					content_start,
					content_end,
					this.lexer.line,
					this.lexer.column,
					allow_relative,
				)
				this.nested--

				// Restore lexer state and selector_end
				this.selector_end = saved_selector_end
				this.lexer.restore_position(saved)

				// Add as child if parsed successfully
				if (child_selector !== null) {
					this.arena.set_first_child(node, child_selector)
				}
			} else {
				// Not a selector argument (::part(), :state(), ::highlight(), :dir(), ...)
				this.parse_ident_arguments(
					content_start,
					content_end,
					node,
					func_line,
					func_column + content_start - func_name_start,
				)
			}
		}

		return node
	}

	// Check if pseudo-class name (source[start, end)) takes a selector (list) argument, e.g. :not(), :is()
	private is_selector_pseudo(start: number, end: number): boolean {
		const source = this.source
		return (
			str_equals_range(source, start, end, 'not') ||
			str_equals_range(source, start, end, 'is') ||
			str_equals_range(source, start, end, 'where') ||
			str_equals_range(source, start, end, 'has') ||
			str_equals_range(source, start, end, 'matches') ||
			str_equals_range(source, start, end, '-webkit-any') ||
			str_equals_range(source, start, end, '-moz-any') ||
			str_equals_range(source, start, end, 'host') ||
			str_equals_range(source, start, end, 'host-context') ||
			str_equals_range(source, start, end, 'slotted') ||
			str_equals_range(source, start, end, 'cue') ||
			str_equals_range(source, start, end, 'cue-region') ||
			str_equals_range(source, start, end, 'current') ||
			str_equals_range(source, start, end, 'past') ||
			str_equals_range(source, start, end, 'future')
		)
	}

	// Check if pseudo-class name (source[start, end)) is an nth-* pseudo
	private is_nth_pseudo(start: number, end: number): boolean {
		return (
			str_equals_range(this.source, start, end, 'nth-child') ||
			str_equals_range(this.source, start, end, 'nth-last-child') ||
			str_equals_range(this.source, start, end, 'nth-of-type') ||
			str_equals_range(this.source, start, end, 'nth-last-of-type') ||
			str_equals_range(this.source, start, end, 'nth-col') ||
			str_equals_range(this.source, start, end, 'nth-last-col')
		)
	}

	// Parse non-selector pseudo arguments. Whitespace, commas and comments separate
	// arguments; adjacent tokens (e.g. `.a.b`, `*`) merge into one IDENTIFIER node.
	private parse_ident_arguments(
		start: number,
		end: number,
		parent_node: number,
		line: number,
		column: number,
	): void {
		const saved_position = this.lexer.save_position()
		const saved_selector_end = this.selector_end
		this.lexer.seek(start, line, column)
		this.selector_end = end

		let first_child: number | null = null
		let last_child: number | null = null
		let run_start = -1
		let run_end = -1
		let run_line = 0
		let run_column = 0

		const append = (node: number) => {
			if (first_child === null) {
				first_child = node
			}
			if (last_child !== null) {
				this.arena.set_next_sibling(last_child, node)
			}
			last_child = node
		}

		const flush = () => {
			if (run_start === -1) {
				return
			}
			append(this.create_node(IDENTIFIER, run_start, run_end, run_line, run_column))
			run_start = -1
		}

		while (this.lexer.pos < end) {
			this.lexer.next_token(false)
			const type = this.lexer.token_type
			if (type === TOKEN_EOF) {
				break
			}
			if (type === TOKEN_WHITESPACE) {
				flush()
				continue
			}
			if (type === TOKEN_COMMA) {
				flush()
				// Keep the comma so the original CSS can be printed back
				append(
					this.create_node(
						OPERATOR,
						this.lexer.token_start,
						this.lexer.token_end,
						this.lexer.token_line,
						this.lexer.token_column,
					),
				)
				continue
			}
			// A gap before this token means a comment was skipped: start a new argument
			if (run_start !== -1 && this.lexer.token_start !== run_end) {
				flush()
			}
			if (run_start === -1) {
				run_start = this.lexer.token_start
				run_line = this.lexer.token_line
				run_column = this.lexer.token_column
			}
			run_end = this.lexer.token_end
		}
		flush()

		if (first_child !== null) {
			this.arena.set_first_child(parent_node, first_child)
		}

		this.selector_end = saved_selector_end
		this.lexer.restore_position(saved_position)
	}

	// Parse :lang() content - comma-separated language identifiers
	// Accepts both quoted strings: :lang("en", "fr") and unquoted: :lang(en, fr)
	private parse_lang_identifiers(
		start: number,
		end: number,
		parent_node: number,
		line: number,
		column: number,
	): void {
		const saved_position = this.lexer.save_position()
		this.lexer.seek(start, line, column)

		const saved_selector_end = this.selector_end
		this.selector_end = end

		let first_child: number | null = null
		let last_child: number | null = null

		while (this.lexer.pos < end) {
			this.lexer.next_token(false)
			const token_type = this.lexer.token_type
			const token_start = this.lexer.token_start
			const token_end = this.lexer.token_end

			// Skip whitespace
			if (token_type === TOKEN_WHITESPACE) {
				continue
			}

			// Keep commas as operators so the original CSS can be printed back;
			// accept both strings and identifiers as language nodes
			if (token_type === TOKEN_COMMA || token_type === TOKEN_STRING || token_type === TOKEN_IDENT) {
				const node = this.create_node(
					token_type === TOKEN_COMMA ? OPERATOR : LANG_SELECTOR,
					token_start,
					token_end,
				)

				// Link as child of :lang() pseudo-class
				if (first_child === null) {
					first_child = node
				}
				if (last_child !== null) {
					this.arena.set_next_sibling(last_child, node)
				}
				last_child = node
			}

			// Stop if we've reached the end
			if (this.lexer.pos >= end) {
				break
			}
		}

		// Set children on parent node
		if (first_child !== null) {
			this.arena.set_first_child(parent_node, first_child)
		}

		this.selector_end = saved_selector_end
		this.lexer.restore_position(saved_position)
	}

	// Parse An+B expression for nth-* pseudo-classes
	// Handles both simple An+B and "An+B of S" syntax
	private parse_nth_expression(start: number, end: number): number | null {
		// Check for "of <selector>" syntax
		// e.g., "2n+1 of .active, .disabled"
		const of_index = this.find_of_keyword(start, end)

		const anplusb_parser = this.anplusb_parser

		if (of_index === -1) {
			// Just An+B, no "of" clause
			return anplusb_parser.parse_anplusb(start, end, this.lexer.line)
		}

		// Parse An+B part before "of"
		const anplusb_node = anplusb_parser.parse_anplusb(start, of_index, this.lexer.line)

		// Parse selector list after "of"
		let selector_start = of_index + 2 // skip "of"
		// Skip whitespace
		selector_start = skip_whitespace_forward(this.source, selector_start, end)

		// Save current state
		const saved_selector_end = this.selector_end
		const saved = this.lexer.save_position()

		// Parse selector list
		this.selector_end = end
		this.lexer.pos = selector_start
		this.nested++
		const selector_list = this.parse_selector_list()
		this.nested--

		// Restore state
		this.selector_end = saved_selector_end
		this.lexer.restore_position(saved)

		// Create NTH_OF wrapper
		const of_node = this.arena.create_node(NTH_OF_SELECTOR, start, end - start, this.lexer.line, 1)

		// Link An+B and selector list
		if (anplusb_node !== null && selector_list !== null) {
			this.arena.set_first_child(of_node, anplusb_node)
			this.arena.set_next_sibling(anplusb_node, selector_list)
		} else if (anplusb_node !== null) {
			this.arena.set_first_child(of_node, anplusb_node)
		}

		return of_node
	}

	// Find the position of standalone "of" keyword (case-insensitive)
	private find_of_keyword(start: number, end: number): number {
		let i = start
		while (i < end - 1) {
			i = skip_whitespace_and_comments_forward(this.source, i, end)
			if (i >= end - 1) {
				break
			}

			const ch1 = this.source.charCodeAt(i)
			const ch2 = this.source.charCodeAt(i + 1)
			// Check for 'o' or 'O' (0x6f or 0x4f) followed by 'f' or 'F' (0x66 or 0x46)
			if ((ch1 === 0x6f || ch1 === 0x4f) && (ch2 === 0x66 || ch2 === 0x46)) {
				// Check it's a word boundary
				const before_ok = i === start || is_whitespace(this.source.charCodeAt(i - 1))
				const after_ok = i + 2 >= end || is_whitespace(this.source.charCodeAt(i + 2))

				if (before_ok && after_ok) {
					return i
				}
			}
			i++
		}
		return -1
	}

	// Line/column default to the current token's position, since most nodes are created
	// from token positions; combinators pass explicit ones (e.g. a descendant combinator's
	// position is the start of the whitespace run, not the current token).
	private create_node(
		type: number,
		start: number,
		end: number,
		line: number = this.lexer.token_line,
		column: number = this.lexer.token_column,
	): number {
		const node = this.arena.create_node(type, start, end - start, line, column)
		this.arena.set_content(node, 0, end - start)
		return node
	}

	// Helper to skip whitespace and comments, updating line/column
	private skip_whitespace(): void {
		this.lexer.skip_whitespace_in_range(this.selector_end)
	}
}

export function parse_selector_list(source: string): SelectorList {
	const arena = new CSSDataArena(CSSDataArena.capacity_for_source(source.length))
	const selector_parser = new SelectorParser(arena, source)
	const selector_index = selector_parser.parse_selector(0, source.length)

	if (selector_index === null) {
		const empty = arena.create_node(SELECTOR_LIST, 0, 0, 1, 1)
		return new CSSNode(arena, source, empty) as SelectorList
	}

	return new CSSNode(arena, source, selector_index) as SelectorList
}

export function parse_selector(source: string): Selector {
	return parse_selector_list(source).first_child as Selector
}
