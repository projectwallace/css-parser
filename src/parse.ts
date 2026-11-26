// CSS Parser - Builds AST using the arena
import { Lexer, type CommentInfo } from './tokenize.ts'
import {
	CSSDataArena,
	STYLESHEET,
	STYLE_RULE,
	AT_RULE,
	BLOCK,
	AT_RULE_PRELUDE,
	RAW,
	FLAG_HAS_BLOCK,
	FLAG_HAS_DECLARATIONS,
} from './arena.ts'
import { CSSNode } from './css-node.ts'
import type { StyleSheet } from './node-types.ts'
import { SelectorParser } from './parse-selector.ts'
import { AtRulePreludeParser } from './parse-atrule-prelude.ts'
import { DeclarationParser } from './parse-declaration.ts'
import {
	TOKEN_EOF,
	TOKEN_LEFT_BRACE,
	TOKEN_RIGHT_BRACE,
	TOKEN_SEMICOLON,
	TOKEN_IDENT,
	TOKEN_AT_KEYWORD,
	TOKEN_HASH,
	TOKEN_DELIM,
	TOKEN_LEFT_PAREN,
	TOKEN_RIGHT_PAREN,
	TOKEN_LEFT_BRACKET,
	TOKEN_RIGHT_BRACKET,
	TOKEN_COMMA,
	TOKEN_COLON,
	TOKEN_FUNCTION,
} from './token-types.ts'
import {
	skip_whitespace_and_comments_forward,
	skip_whitespace_and_comments_backward,
	PositionTracker,
} from './parse-utils.ts'
import {
	CHAR_PERIOD,
	CHAR_GREATER_THAN,
	CHAR_PLUS,
	CHAR_TILDE,
	CHAR_AMPERSAND,
	CHAR_LEFT_BRACE,
	CHAR_RIGHT_BRACE,
	CHAR_SEMICOLON,
	CHAR_LEFT_PAREN,
	CHAR_RIGHT_PAREN,
} from './string-utils.ts'

export interface ParserOptions {
	parse_values?: boolean
	parse_selectors?: boolean
	parse_atrule_preludes?: boolean
	on_comment?: (info: CommentInfo) => void
}

// Static at-rule lookup sets for fast classification
const DECLARATION_AT_RULES = new Set([
	'font-face',
	'styleset',
	'stylistic',
	'character-variant',
	'swash',
	'ornaments',
	'annotation',
	'top-left-corner',
	'top-left',
	'top-center',
	'top-right',
	'top-right-corner',
	'bottom-left-corner',
	'bottom-left',
	'bottom-center',
	'bottom-right',
	'bottom-right-corner',
	'left-top',
	'left-middle',
	'left-bottom',
	'right-top',
	'right-middle',
	'right-bottom',
	'property',
	'counter-style',
	'color-profile',
	'font-palette-values',
	'position-try',
	'view-transition',
])

/** @internal */
export class Parser {
	private source: string
	private lexer: Lexer
	private arena: CSSDataArena
	private selector_parser: SelectorParser | null
	private prelude_parser: AtRulePreludeParser | null
	private declaration_parser: DeclarationParser
	// Offset -> line/column for at-rule preludes, which start after the at-rule's own position
	private positions: PositionTracker
	private parse_values_enabled: boolean
	private parse_selectors_enabled: boolean
	private parse_atrule_preludes_enabled: boolean

	constructor(source: string, options?: ParserOptions) {
		this.source = source
		this.positions = new PositionTracker(source)

		const opts: ParserOptions = options || {}

		this.parse_values_enabled = opts.parse_values ?? true
		this.parse_selectors_enabled = opts.parse_selectors ?? true
		this.parse_atrule_preludes_enabled = opts.parse_atrule_preludes ?? true

		this.lexer = new Lexer(source, opts.on_comment)
		// Calculate optimal capacity based on source size
		const capacity = CSSDataArena.capacity_for_source(
			source.length,
			this.parse_values_enabled,
			this.parse_selectors_enabled,
		)
		this.arena = new CSSDataArena(capacity)

		// Only create parsers if needed
		this.selector_parser = this.parse_selectors_enabled
			? new SelectorParser(this.arena, source)
			: null
		this.prelude_parser = this.parse_atrule_preludes_enabled
			? new AtRulePreludeParser(this.arena, source)
			: null
		this.declaration_parser = new DeclarationParser(this.arena, source, this.parse_values_enabled)
	}

	// Get the arena (for internal/advanced use only)
	get_arena(): CSSDataArena {
		return this.arena
	}

	// Get the source code
	get_source(): string {
		return this.source
	}

	// Advance to the next token, skipping whitespace
	private next_token(): void {
		this.lexer.next_token(true)
	}

	// Peek at current token type
	private peek_type(): number {
		return this.lexer.token_type
	}

	// Check if we're at the end of input
	private is_eof(): boolean {
		return this.peek_type() === TOKEN_EOF
	}

	// Parse the entire stylesheet and return the root CSSNode
	parse(): StyleSheet {
		// Start by getting the first token
		this.next_token()

		// Create the root stylesheet node
		const stylesheet = this.arena.create_node(STYLESHEET, 0, this.source.length, 1, 1)

		// Parse all rules at the top level, chained as siblings without an intermediate array
		let first_rule = 0
		let last_rule = 0
		while (!this.is_eof()) {
			const rule = this.parse_rule()
			if (rule === null) {
				// Skip unknown tokens
				this.next_token()
			} else {
				if (first_rule === 0) {
					first_rule = rule
				} else {
					this.arena.set_next_sibling(last_rule, rule)
				}
				last_rule = rule
			}
		}

		// Link all rules as children
		if (first_rule !== 0) {
			this.arena.set_first_child(stylesheet, first_rule)
		}

		// Release wasted pre-allocated capacity now that node count is final
		this.arena.trim()

		// Return wrapped node
		return new CSSNode(this.arena, this.source, stylesheet) as StyleSheet
	}

	// Parse a rule (style rule or at-rule)
	private parse_rule(): number | null {
		if (this.is_eof()) {
			return null
		}

		// Check for at-rule
		if (this.peek_type() === TOKEN_AT_KEYWORD) {
			return this.parse_atrule()
		}

		// Try to parse as style rule
		return this.parse_style_rule()
	}

	// Parse the children of a block ({ ... }): declarations, and — unless declarations_only —
	// nested at-rules and style rules too. Chains children as siblings without an intermediate
	// array and returns the first child (0 if none). Sets FLAG_HAS_DECLARATIONS on `owner`
	// whenever a direct declaration child is produced (used for both style rules and at-rules,
	// e.g. `@font-face { ... }` or a nested `@media { color: red }` under CSS Nesting).
	private parse_block_children(owner: number, declarations_only: boolean): number {
		let first_child = 0
		let last_child = 0

		while (!this.is_eof()) {
			const token_type = this.peek_type()
			if (token_type === TOKEN_RIGHT_BRACE) {
				break
			}

			let child: number | null = null

			// A stray ';' must not start a nested rule's prelude
			if (token_type === TOKEN_SEMICOLON) {
				this.next_token()
				continue
			}

			if (!declarations_only && token_type === TOKEN_AT_KEYWORD) {
				child = this.parse_atrule(true)
				if (child === null) {
					this.next_token()
				}
			} else {
				child = this.parse_declaration()
				if (child !== null) {
					this.arena.set_flag(owner, FLAG_HAS_DECLARATIONS)
				} else if (declarations_only) {
					this.next_token()
				} else {
					// Not a declaration - try parsing as nested style rule
					child = this.parse_style_rule(true)
					// A discarded rule can end at the '}' that closes this block
					if (child === null && this.peek_type() !== TOKEN_RIGHT_BRACE) {
						this.next_token()
					}
				}
			}

			if (child !== null) {
				if (first_child === 0) {
					first_child = child
				} else {
					this.arena.set_next_sibling(last_child, child)
				}
				last_child = child
			}
		}

		return first_child
	}

	// Parse a style rule: selector { declarations }
	private parse_style_rule(nested: boolean = false): number | null {
		if (this.is_eof()) {
			return null
		}

		const rule_start = this.lexer.token_start
		const rule_line = this.lexer.token_line
		const rule_column = this.lexer.token_column

		// Create the style rule node (length will be set later)
		const style_rule = this.arena.create_node(
			STYLE_RULE,
			rule_start,
			0, // length unknown yet
			rule_line,
			rule_column,
		)

		// Parse selector (everything until '{')
		const selector = this.parse_selector(nested)

		// Expect '{'
		if (this.peek_type() !== TOKEN_LEFT_BRACE) {
			// Error recovery: skip to next rule
			return null
		}
		// Capture block start position (right after '{') before consuming the token
		const block_start = this.lexer.token_end
		const block_line = this.lexer.token_line
		const block_column = this.lexer.token_column + 1 // '{' is one char on one line
		this.next_token() // consume '{'
		this.arena.set_flag(style_rule, FLAG_HAS_BLOCK) // Style rules always have blocks

		// Create block node (length will be set later)
		const block_node = this.arena.create_node(
			BLOCK,
			block_start,
			0, // length unknown yet
			block_line,
			block_column,
		)

		// Parse declarations block (and nested rules for CSS Nesting)
		const first_child = this.parse_block_children(style_rule, false)

		// Expect '}' and calculate lengths (block excludes brace, rule includes it)
		let block_end = this.lexer.token_start
		let rule_end = this.lexer.token_end
		if (this.peek_type() === TOKEN_RIGHT_BRACE) {
			block_end = this.lexer.token_start // Position of '}' (not included in block)
			rule_end = this.lexer.token_end // Position after '}' (included in rule)
			this.next_token() // consume '}'
		}

		// Set block length and link its children
		this.arena.set_length(block_node, block_end - block_start)
		if (first_child !== 0) {
			this.arena.set_first_child(block_node, first_child)
		}

		// Set the rule's length and link children (selector + block)
		this.arena.set_length(style_rule, rule_end - rule_start)
		if (selector === null) {
			this.arena.set_first_child(style_rule, block_node)
		} else {
			this.arena.set_first_child(style_rule, selector)
			this.arena.set_next_sibling(selector, block_node)
		}

		return style_rule
	}

	// Parse a selector (everything before '{')
	private parse_selector(nested: boolean): number | null {
		// `{ … }` with nothing before the brace: the rule has no selector
		if (this.is_eof() || this.peek_type() === TOKEN_LEFT_BRACE) {
			return null
		}

		const selector_start = this.lexer.token_start
		const selector_line = this.lexer.token_line
		const selector_column = this.lexer.token_column

		let last_end = this.lexer.token_end
		if (this.peek_type() !== TOKEN_LEFT_BRACE) {
			// Fast-forward to the unquoted '{' (or EOF) — SelectorParser below re-tokenizes
			// this span properly, so this coarse pass only needs the boundary.
			if (nested) {
				// Rescan the first token too: it may be a '(' or a function
				this.lexer.seek(selector_start, selector_line, selector_column)
				if (!this.skip_to_nested_block()) {
					this.next_token()
					return null
				}
			} else {
				this.lexer.skip_to_unquoted(CHAR_LEFT_BRACE)
			}
			last_end = skip_whitespace_and_comments_backward(this.source, this.lexer.pos, selector_start)
			// Tokenize it so peek_type()/token_* reflect it, as the old loop would leave behind.
			this.next_token()
		}

		// If detailed selector parsing is enabled, use SelectorParser
		if (this.parse_selectors_enabled && this.selector_parser) {
			const selector = this.selector_parser.parse_selector(
				selector_start,
				last_end,
				selector_line,
				selector_column,
			)
			// A list that stops before the end of the prelude (`a:1`, `a:is(b:1)`) would silently drop the rest
			if (selector !== null && this.selector_parser.complete) {
				return selector
			}
		}

		// Keep the whole prelude as Raw when selector parsing is disabled or couldn't consume it
		const selector_node = this.arena.create_node(
			RAW,
			selector_start,
			last_end - selector_start,
			selector_line,
			selector_column,
		)
		return selector_node
	}

	// Fast-forward to the '{' (or EOF) of a nested rule. Returns false, with the lexer at the
	// offending character, if a ';' or '}' outside parentheses ends the prelude first: that is not
	// a rule (CSS Syntax 3, "consume a qualified rule").
	private skip_to_nested_block(): boolean {
		let paren_depth = 0

		while (true) {
			const ch = this.lexer.skip_to_declaration_stop(this.source.length)
			if (ch === 0 || ch === CHAR_LEFT_BRACE) {
				return true
			}
			if (paren_depth === 0 && (ch === CHAR_SEMICOLON || ch === CHAR_RIGHT_BRACE)) {
				return false
			}
			if (ch === CHAR_LEFT_PAREN) {
				paren_depth++
			} else if (ch === CHAR_RIGHT_PAREN && paren_depth > 0) {
				paren_depth--
			}
			this.lexer.pos++
		}
	}

	// Parse a declaration: property: value;
	private parse_declaration(): number | null {
		// Check if this could be a declaration (identifier or browser hack prefix)
		const token_type = this.peek_type()

		// Identifiers are by far the most common declaration start: go straight to the parser.
		// Other tokens: at-keywords and hash tokens are accepted outright. Delimiters and special
		// tokens are only accepted as single-character browser hack prefixes (e.g. `*zoom: 1`),
		// excluding selector syntax that happens to share those tokens: . (class), > (child),
		// + (adjacent), ~ (general), & (nesting).
		if (token_type !== TOKEN_IDENT) {
			const could_be_hack =
				token_type === TOKEN_DELIM ||
				token_type === TOKEN_LEFT_PAREN ||
				token_type === TOKEN_RIGHT_PAREN ||
				token_type === TOKEN_LEFT_BRACKET ||
				token_type === TOKEN_RIGHT_BRACKET ||
				token_type === TOKEN_COMMA ||
				token_type === TOKEN_COLON
			if (could_be_hack) {
				const char_code = this.source.charCodeAt(this.lexer.token_start)
				if (
					char_code === CHAR_PERIOD ||
					char_code === CHAR_GREATER_THAN ||
					char_code === CHAR_PLUS ||
					char_code === CHAR_TILDE ||
					char_code === CHAR_AMPERSAND
				) {
					return null
				}
			} else if (token_type !== TOKEN_AT_KEYWORD && token_type !== TOKEN_HASH) {
				return null
			}
		}

		// Let DeclarationParser try to parse it and return null if it's not a valid declaration
		return this.declaration_parser.parse_declaration_with_lexer(this.lexer, this.source.length)
	}

	// Parse an at-rule: @media, @import, @font-face, etc.
	private parse_atrule(nested: boolean = false): number | null {
		if (this.peek_type() !== TOKEN_AT_KEYWORD) {
			return null
		}

		const at_rule_start = this.lexer.token_start
		const at_rule_line = this.lexer.token_line
		const at_rule_column = this.lexer.token_column

		// Extract at-rule name (skip the '@')
		const name_start = this.lexer.token_start + 1
		const name_length = this.lexer.token_end - name_start
		const at_rule_name = this.source.substring(name_start, this.lexer.token_end)

		this.next_token() // consume @keyword

		// Create at-rule node (length will be set later)
		const at_rule = this.arena.create_node(
			AT_RULE,
			at_rule_start,
			0, // length unknown yet
			at_rule_line,
			at_rule_column,
		)

		// Store at-rule name in contentStart/contentLength
		this.arena.set_content(at_rule, name_start - at_rule_start, name_length)

		// Track prelude start and end
		const prelude_start = this.lexer.token_start
		let prelude_end = prelude_start
		// Track parenthesis depth to handle semicolons inside functions (e.g., url(data:image/png;base64,...))
		// NOTE: Same pattern exists in parse-declaration.ts for value parsing - keep in sync
		let paren_depth = 0

		// Parse prelude (everything before '{' or ';')
		while (!this.is_eof()) {
			const token_type = this.peek_type()

			// Track parenthesis depth
			if (token_type === TOKEN_LEFT_PAREN || token_type === TOKEN_FUNCTION) {
				paren_depth++
			} else if (token_type === TOKEN_RIGHT_PAREN) {
				paren_depth--
			}

			// Only break on '{' or ';' when outside all parentheses
			if (token_type === TOKEN_LEFT_BRACE && paren_depth === 0) {
				break
			}
			if (token_type === TOKEN_SEMICOLON && paren_depth === 0) {
				break
			}
			// A nested statement at-rule also ends where its block does: `a { @apply --x }`
			if (token_type === TOKEN_RIGHT_BRACE && nested && paren_depth <= 0) {
				break
			}
			prelude_end = this.lexer.token_end
			this.next_token()
		}

		// Store prelude position (trimmed)
		const trimmed_start = skip_whitespace_and_comments_forward(
			this.source,
			prelude_start,
			prelude_end,
		)
		const trimmed_end = skip_whitespace_and_comments_backward(
			this.source,
			prelude_end,
			trimmed_start,
		)
		let prelude_wrapper: number | null = null
		if (trimmed_start < trimmed_end) {
			// The prelude starts after the '@name', so derive its own line/column from the at-rule's
			this.positions.reset(at_rule_start, at_rule_line, at_rule_column)
			const prelude_line = this.positions.line_at(trimmed_start)
			const prelude_column = this.positions.column

			// Parse prelude (if enabled) and add structured nodes as children of an AT_RULE_PRELUDE
			// wrapper; otherwise (or when nothing was parsed) keep the prelude as a RAW node
			const prelude_nodes =
				this.prelude_parser?.parse_prelude(
					at_rule_name,
					trimmed_start,
					trimmed_end,
					prelude_line,
					prelude_column,
				) ?? []
			prelude_wrapper = this.arena.create_node(
				prelude_nodes.length > 0 ? AT_RULE_PRELUDE : RAW,
				trimmed_start,
				trimmed_end - trimmed_start,
				prelude_line,
				prelude_column,
			)
			this.arena.append_children(prelude_wrapper, prelude_nodes)
		}

		let last_end = this.lexer.token_end

		// Check if this at-rule has a block or is a statement
		if (this.peek_type() === TOKEN_LEFT_BRACE) {
			// Capture block start position (right after '{') before consuming the token
			const block_start = this.lexer.token_end
			const block_line = this.lexer.token_line
			const block_column = this.lexer.token_column + 1 // '{' is one char on one line
			this.next_token() // consume '{'
			this.arena.set_flag(at_rule, FLAG_HAS_BLOCK) // At-rule has a block

			// Create block node (length will be set later)
			const block_node = this.arena.create_node(
				BLOCK,
				block_start,
				0, // length unknown yet
				block_line,
				block_column,
			)

			// Determine what to parse inside the block based on the at-rule name:
			// declarations only (like @font-face, @page), or declarations + rules + at-rules
			// (like @media, @keyframes, unknown at-rules, and nested conditional groups)
			const declarations_only = this.atrule_has_declarations(at_rule_name)
			const first_child = this.parse_block_children(at_rule, declarations_only)

			// Consume '}' (block excludes closing brace, but at-rule includes it)
			if (this.peek_type() === TOKEN_RIGHT_BRACE) {
				const block_end = this.lexer.token_start // Position of '}' (not included in block)
				last_end = this.lexer.token_end // Position after '}' (included in at-rule)
				this.next_token()

				// Set block length (excludes closing brace)
				this.arena.set_length(block_node, block_end - block_start)
			} else {
				// No closing brace found (error recovery)
				this.arena.set_length(block_node, last_end - block_start)
			}

			// Link block children
			if (first_child !== 0) {
				this.arena.set_first_child(block_node, first_child)
			}

			// Set at-rule length and link children (prelude_wrapper?, block)
			this.arena.set_length(at_rule, last_end - at_rule_start)
			if (prelude_wrapper === null) {
				this.arena.set_first_child(at_rule, block_node)
			} else {
				this.arena.set_first_child(at_rule, prelude_wrapper)
				this.arena.set_next_sibling(prelude_wrapper, block_node)
			}
		} else {
			if (this.peek_type() === TOKEN_SEMICOLON) {
				// Statement at-rule (like @import, @namespace)
				last_end = this.lexer.token_end
				this.next_token() // consume ';'
			} else if (this.peek_type() === TOKEN_RIGHT_BRACE) {
				// Ended by the enclosing block's '}', which is not part of this at-rule
				last_end = prelude_wrapper === null ? name_start + name_length : trimmed_end
			}
			// else: no block or semicolon (error recovery)
			this.arena.set_length(at_rule, last_end - at_rule_start)
			if (prelude_wrapper !== null) {
				this.arena.set_first_child(at_rule, prelude_wrapper)
			}
		}

		return at_rule
	}

	// Determine if an at-rule contains declarations or nested rules
	private atrule_has_declarations(name: string): boolean {
		return DECLARATION_AT_RULES.has(name.toLowerCase())
	}
}

/**
 * Parse CSS and return an AST
 * @param source - The CSS source code to parse
 * @param options - Parser options
 * @returns The root CSSNode of the AST
 */
export function parse(source: string, options?: ParserOptions): StyleSheet {
	const parser = new Parser(source, options)
	return parser.parse()
}
