// ANplusB Parser - Parses An+B microsyntax for nth-* pseudo-classes
// Spec: https://www.w3.org/TR/css-syntax-3/#anb

// Much inspiration taken from CSSTree (Roman Dvornov) - MIT License
// https://github.com/csstree/csstree/blob/56afb6dd761149099cd3cdfb0a38e15e8cc0a71a/lib/syntax/node/AnPlusB.js#L106-L271

import { Lexer } from './tokenize.ts'
import { NTH_SELECTOR, CSSDataArena } from './arena.ts'
import {
	TOKEN_IDENT,
	TOKEN_NUMBER,
	TOKEN_DIMENSION,
	TOKEN_DELIM,
	type TokenType,
} from './token-types.ts'
import { CHAR_MINUS_HYPHEN, CHAR_PLUS, str_equals, str_index_of } from './string-utils.ts'
import { CSSNode } from './css-node.ts'
import type { NthSelector } from './node-types.ts'

/** @internal */
export class ANplusBParser {
	private lexer: Lexer
	private arena: CSSDataArena
	private source: string
	private expr_end: number

	constructor(arena: CSSDataArena, source: string) {
		this.arena = arena
		this.source = source
		this.lexer = new Lexer(source)
		this.expr_end = 0
	}

	// Parse An+B expression
	// Examples: odd, even, 3, n, -n, 2n, 2n+1, -3n-5
	parse_anplusb(start: number, end: number, line: number = 1): number | null {
		this.expr_end = end
		this.lexer.seek(start, line)

		let a_start = start
		let a_end = start
		const node_start = start

		// Skip leading whitespace
		this.skip_whitespace()

		if (this.lexer.pos >= this.expr_end) {
			return null
		}

		// Get first token
		this.lexer.next_token(true)

		// Handle special keywords: odd, even
		if (this.lexer.token_type === TOKEN_IDENT) {
			const text = this.source.substring(this.lexer.token_start, this.lexer.token_end)

			if (str_equals('odd', text) || str_equals('even', text)) {
				a_start = this.lexer.token_start
				a_end = this.lexer.token_end
				return this.create_anplusb_node(node_start, a_start, a_end, 0, 0)
			}

			// Check if it's 'n', '-n', or starts with 'n'
			const first_char = this.source.charCodeAt(this.lexer.token_start)
			const second_char =
				this.lexer.token_end > this.lexer.token_start + 1
					? this.source.charCodeAt(this.lexer.token_start + 1)
					: 0

			// -n, -n+3, -n-5
			if (first_char === CHAR_MINUS_HYPHEN /* - */ && second_char === 0x6e /* n */) {
				// Check for attached -n-digit pattern
				if (this.lexer.token_end > this.lexer.token_start + 2) {
					const third_char = this.source.charCodeAt(this.lexer.token_start + 2)
					if (third_char === CHAR_MINUS_HYPHEN /* - */) {
						// -n-5 pattern
						a_start = this.lexer.token_start
						a_end = this.lexer.token_start + 2
						return this.create_anplusb_node(
							node_start,
							a_start,
							a_end,
							this.lexer.token_start + 2,
							this.lexer.token_end,
						)
					}
				}

				a_start = this.lexer.token_start
				a_end = this.lexer.token_start + 2

				return this.finish_with_b_part(node_start, a_start, a_end)
			}

			// n, n+3, n-5
			if (first_char === 0x6e /* n */) {
				// Check for attached n-digit pattern
				if (this.lexer.token_end > this.lexer.token_start + 1) {
					const second_char = this.source.charCodeAt(this.lexer.token_start + 1)
					if (second_char === CHAR_MINUS_HYPHEN /* - */) {
						// n-5 pattern
						// a = 'n'
						a_start = this.lexer.token_start
						a_end = this.lexer.token_start + 1
						return this.create_anplusb_node(
							node_start,
							a_start,
							a_end,
							this.lexer.token_start + 1,
							this.lexer.token_end,
						)
					}
				}

				a_start = this.lexer.token_start
				a_end = this.lexer.token_start + 1

				return this.finish_with_b_part(node_start, a_start, a_end)
			}

			// Not a valid An+B pattern
			return null
		}

		// Handle +n pattern
		if (
			this.lexer.token_type === TOKEN_DELIM &&
			this.source.charCodeAt(this.lexer.token_start) === CHAR_PLUS
		) {
			// Look ahead for 'n'
			const saved = this.lexer.save_position()
			this.lexer.next_token(true)

			if ((this.lexer.token_type as TokenType) === TOKEN_IDENT) {
				const text = this.source.substring(this.lexer.token_start, this.lexer.token_end)
				const first_char = text.charCodeAt(0)

				if (first_char === 0x6e /* n */) {
					a_start = saved.pos - 1 // Position of the + delim
					a_end = this.lexer.token_start + 1

					// Check for attached n-digit pattern
					if (this.lexer.token_end > this.lexer.token_start + 1) {
						const second_char = this.source.charCodeAt(this.lexer.token_start + 1)
						if (second_char === CHAR_MINUS_HYPHEN) {
							// +n-5 pattern
							return this.create_anplusb_node(
								node_start,
								a_start,
								a_end,
								this.lexer.token_start + 1,
								this.lexer.token_end,
							)
						}
					}

					return this.finish_with_b_part(node_start, a_start, a_end)
				}
			}

			this.lexer.restore_position(saved)
		}

		// Handle dimension tokens: 2n, 3n+1, -5n-2
		if (this.lexer.token_type === TOKEN_DIMENSION) {
			const token_text = this.source.substring(this.lexer.token_start, this.lexer.token_end)
			const n_index = str_index_of('n', token_text)

			if (n_index !== -1) {
				a_start = this.lexer.token_start
				a_end = this.lexer.token_start + n_index + 1

				// Check for b part after 'n'
				if (n_index + 1 < token_text.length) {
					const remainder = token_text.substring(n_index + 1)

					// n-5 or n+5 pattern in dimension
					if (remainder.charCodeAt(0) === CHAR_MINUS_HYPHEN /* - */) {
						return this.create_anplusb_node(
							node_start,
							a_start,
							a_end,
							this.lexer.token_start + n_index + 1,
							this.lexer.token_end,
						)
					}
				}

				return this.finish_with_b_part(node_start, a_start, a_end)
			}
		}

		// Handle simple integer (b only, no 'a')
		if (this.lexer.token_type === TOKEN_NUMBER) {
			return this.create_anplusb_node(
				node_start,
				0,
				0,
				this.lexer.token_start,
				this.lexer.token_end,
			)
		}

		return null
	}

	// Parse the optional b part after 'n' (+5, -3, whitespace variations), then create the node.
	private finish_with_b_part(node_start: number, a_start: number, a_end: number): number {
		const has_b = this.parse_b_part()
		return this.create_anplusb_node(
			node_start,
			a_start,
			a_end,
			has_b ? this.lexer.token_start : 0,
			has_b ? this.lexer.token_end : 0,
		)
	}

	// True if a b part follows; its token range is then the lexer's current token
	private parse_b_part(): boolean {
		this.skip_whitespace()

		if (this.lexer.pos >= this.expr_end) {
			return false
		}

		this.lexer.next_token(true)

		// Check for + or - delim followed by a number
		if (this.lexer.token_type === TOKEN_DELIM) {
			const ch = this.source.charCodeAt(this.lexer.token_start)

			if (ch === CHAR_PLUS || ch === CHAR_MINUS_HYPHEN) {
				this.skip_whitespace()
				this.lexer.next_token(true)
				return (this.lexer.token_type as TokenType) === TOKEN_NUMBER
			}
		}

		// Check for signed number
		if (this.lexer.token_type === TOKEN_NUMBER) {
			const first_char = this.source.charCodeAt(this.lexer.token_start)
			return first_char === CHAR_PLUS || first_char === CHAR_MINUS_HYPHEN
		}

		return false
	}

	private skip_whitespace(): void {
		this.lexer.skip_whitespace_in_range(this.expr_end)
	}

	private create_anplusb_node(
		start: number,
		a_start: number,
		a_end: number,
		b_start: number,
		b_end: number,
	): number {
		const node = this.arena.create_node(
			NTH_SELECTOR,
			start,
			this.lexer.pos - start,
			this.lexer.line,
			1,
		)

		// Store 'a' coefficient in content fields if it exists (length > 0)
		if (a_end > a_start) {
			this.arena.set_content(node, a_start - start, a_end - a_start)
		}

		// Store 'b' coefficient in value fields if it exists (length > 0)
		if (b_end > b_start) {
			this.arena.set_value(node, b_start - start, b_end - b_start)
		}

		return node
	}
}

export function parse_anplusb(expr: string): NthSelector | null {
	const arena = new CSSDataArena(64)
	const parser = new ANplusBParser(arena, expr)
	const nodeIndex = parser.parse_anplusb(0, expr.length)

	if (nodeIndex === null) {
		return null
	}
	return new CSSNode(arena, expr, nodeIndex) as NthSelector
}
