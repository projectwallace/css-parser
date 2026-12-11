import { describe, test, expect } from 'vitest'
import { Lexer, tokenize } from './tokenize.ts'
import { is_ident_start } from './char-types.ts'
import {
	TOKEN_IDENT,
	TOKEN_COMMENT,
	TOKEN_FUNCTION,
	TOKEN_URL,
	TOKEN_AT_KEYWORD,
	TOKEN_HASH,
	TOKEN_STRING,
	TOKEN_BAD_STRING,
	TOKEN_NUMBER,
	TOKEN_PERCENTAGE,
	TOKEN_DIMENSION,
	TOKEN_WHITESPACE,
	TOKEN_CDO,
	TOKEN_CDC,
	TOKEN_COLON,
	TOKEN_SEMICOLON,
	TOKEN_COMMA,
	TOKEN_LEFT_BRACKET,
	TOKEN_RIGHT_BRACKET,
	TOKEN_LEFT_PAREN,
	TOKEN_RIGHT_PAREN,
	TOKEN_LEFT_BRACE,
	TOKEN_RIGHT_BRACE,
	TOKEN_DELIM,
	TOKEN_EOF,
	type Token,
} from './token-types.ts'

function next(lexer: Lexer, skip_whitespace: boolean = false): Token {
	const type = lexer.next_token(skip_whitespace)
	return {
		type,
		start: lexer.token_start,
		end: lexer.token_end,
		line: lexer.token_line,
		column: lexer.token_column,
	}
}

describe('Lexer', () => {
	describe('single-character tokens', () => {
		test('should tokenize braces', () => {
			let lexer = new Lexer('{')
			let token = next(lexer)
			expect(token?.type).toBe(TOKEN_LEFT_BRACE)
			expect(token?.start).toBe(0)
			expect(token?.end).toBe(1)

			lexer = new Lexer('}')
			token = next(lexer)
			expect(token?.type).toBe(TOKEN_RIGHT_BRACE)
		})

		test('should tokenize colon and semicolon', () => {
			let lexer = new Lexer(':')
			let token = next(lexer)
			expect(token?.type).toBe(TOKEN_COLON)

			lexer = new Lexer(';')
			token = next(lexer)
			expect(token?.type).toBe(TOKEN_SEMICOLON)
		})

		test('should tokenize comma', () => {
			const lexer = new Lexer(',')
			const token = next(lexer)
			expect(token?.type).toBe(TOKEN_COMMA)
		})

		test('should tokenize brackets', () => {
			let lexer = new Lexer('[')
			let token = next(lexer)
			expect(token?.type).toBe(TOKEN_LEFT_BRACKET)

			lexer = new Lexer(']')
			token = next(lexer)
			expect(token?.type).toBe(TOKEN_RIGHT_BRACKET)
		})

		test('should tokenize parentheses', () => {
			let lexer = new Lexer('(')
			let token = next(lexer)
			expect(token?.type).toBe(TOKEN_LEFT_PAREN)

			lexer = new Lexer(')')
			token = next(lexer)
			expect(token?.type).toBe(TOKEN_RIGHT_PAREN)
		})
	})

	describe('whitespace', () => {
		test('should tokenize spaces', () => {
			const lexer = new Lexer('   ')
			const token = next(lexer)
			expect(token?.type).toBe(TOKEN_WHITESPACE)
			expect(token!.end - token!.start).toBe(3)
		})

		test('should tokenize tabs', () => {
			const lexer = new Lexer('\t\t')
			const token = next(lexer)
			expect(token?.type).toBe(TOKEN_WHITESPACE)
		})

		test('should tokenize newlines', () => {
			const lexer = new Lexer('\n\r\n')
			const token = next(lexer)
			expect(token?.type).toBe(TOKEN_WHITESPACE)
			expect(lexer.line).toBe(3)
		})

		test('should track line', () => {
			const lexer = new Lexer('a\nb')
			let token = next(lexer) // a
			expect(token?.line).toBe(1)

			next(lexer) // \n
			token = next(lexer) // b
			expect(token?.line).toBe(2)
		})
	})

	describe('comments', () => {
		test('should skip comments via callback', () => {
			const comments: any[] = []
			const lexer = new Lexer('/* comment */', (info) => comments.push(info))
			const token = next(lexer)

			expect(comments).toHaveLength(1)
			expect(comments[0].start).toBe(0)
			expect(comments[0].end).toBe(13)
			expect(comments[0].length).toBe(13)
			expect(token?.type).toBe(TOKEN_EOF)
		})

		test('should handle unclosed comments', () => {
			const comments: any[] = []
			const lexer = new Lexer('/* unclosed', (info) => comments.push(info))
			next(lexer)

			expect(comments).toHaveLength(1)
			expect(comments[0].start).toBe(0)
			expect(comments[0].end).toBe(11)
		})

		test('should track lines in comments', () => {
			const comments: any[] = []
			const lexer = new Lexer('/* line1\nline2 */', (info) => comments.push(info))
			next(lexer)

			expect(comments).toHaveLength(1)
			expect(comments[0].line).toBe(1)
			expect(lexer.line).toBe(2)
		})
	})

	describe('strings', () => {
		test('should tokenize double-quoted strings', () => {
			const lexer = new Lexer('"hello"')
			const token = next(lexer)
			expect(token?.type).toBe(TOKEN_STRING)
			expect(lexer.source.slice(token!.start, token!.end)).toBe('"hello"')
		})

		test('should tokenize single-quoted strings', () => {
			const lexer = new Lexer("'hello'")
			const token = next(lexer)
			expect(token?.type).toBe(TOKEN_STRING)
		})

		test('should handle escaped quotes', () => {
			const lexer = new Lexer('"hello \\"world\\""')
			const token = next(lexer)
			expect(token?.type).toBe(TOKEN_STRING)
		})

		test('should handle hex escapes', () => {
			const lexer = new Lexer('"\\20\\000020"')
			const token = next(lexer)
			expect(token?.type).toBe(TOKEN_STRING)
		})

		test('should handle escaped newlines', () => {
			const lexer = new Lexer('"line\\\ncontinued"')
			const token = next(lexer)
			expect(token?.type).toBe(TOKEN_STRING)
		})

		test('should mark unclosed strings as bad', () => {
			const lexer = new Lexer('"unclosed\n')
			const token = next(lexer)
			expect(token?.type).toBe(TOKEN_BAD_STRING)
		})

		test('should mark EOF unclosed strings as bad', () => {
			const lexer = new Lexer('"unclosed')
			const token = next(lexer)
			expect(token?.type).toBe(TOKEN_BAD_STRING)
		})
	})

	describe('numbers', () => {
		test('should tokenize integers', () => {
			const lexer = new Lexer('123')
			const token = next(lexer)
			expect(token?.type).toBe(TOKEN_NUMBER)
			expect(lexer.source.slice(token!.start, token!.end)).toBe('123')
		})

		test('should tokenize decimals', () => {
			const lexer = new Lexer('123.456')
			const token = next(lexer)
			expect(token?.type).toBe(TOKEN_NUMBER)
			expect(lexer.source.slice(token!.start, token!.end)).toBe('123.456')
		})

		test('should tokenize decimals starting with dot', () => {
			const lexer = new Lexer('.5')
			const token = next(lexer)
			expect(token?.type).toBe(TOKEN_NUMBER)
		})

		test('should tokenize signed numbers', () => {
			let lexer = new Lexer('+10')
			let token = next(lexer)
			expect(token?.type).toBe(TOKEN_NUMBER)

			lexer = new Lexer('-10')
			token = next(lexer)
			expect(token?.type).toBe(TOKEN_NUMBER)
		})

		test('should tokenize scientific notation', () => {
			let lexer = new Lexer('1e10')
			let token = next(lexer)
			expect(token?.type).toBe(TOKEN_NUMBER)
			expect(lexer.source.slice(token!.start, token!.end)).toBe('1e10')

			lexer = new Lexer('1.5e-10')
			token = next(lexer)
			expect(token?.type).toBe(TOKEN_NUMBER)
		})
	})

	describe('percentages', () => {
		test('should tokenize percentages', () => {
			const lexer = new Lexer('50%')
			const token = next(lexer)
			expect(token?.type).toBe(TOKEN_PERCENTAGE)
			expect(lexer.source.slice(token!.start, token!.end)).toBe('50%')
		})

		test('should tokenize negative percentages', () => {
			const lexer = new Lexer('-50%')
			const token = next(lexer)
			expect(token?.type).toBe(TOKEN_PERCENTAGE)
			expect(lexer.source.slice(token!.start, token!.end)).toBe('-50%')
		})

		test('should tokenize positive percentages', () => {
			const lexer = new Lexer('+50%')
			const token = next(lexer)
			expect(token?.type).toBe(TOKEN_PERCENTAGE)
			expect(lexer.source.slice(token!.start, token!.end)).toBe('+50%')
		})

		test('should tokenize fraction percentages', () => {
			const lexer = new Lexer('+5.5%')
			const token = next(lexer)
			expect(token?.type).toBe(TOKEN_PERCENTAGE)
			expect(lexer.source.slice(token!.start, token!.end)).toBe('+5.5%')
		})

		test('should tokenize scientific fraction percentages', () => {
			const lexer = new Lexer('+5.2e-10%')
			const token = next(lexer)
			expect(token?.type).toBe(TOKEN_PERCENTAGE)
			expect(lexer.source.slice(token!.start, token!.end)).toBe('+5.2e-10%')
		})
	})

	describe('dimensions', () => {
		test('should tokenize pixel dimensions', () => {
			const lexer = new Lexer('10px')
			const token = next(lexer)
			expect(token?.type).toBe(TOKEN_DIMENSION)
			expect(lexer.source.slice(token!.start, token!.end)).toBe('10px')
		})

		test('should tokenize various units', () => {
			const units = ['em', 'rem', 'vh', 'vw', 'ch', 'ex', 'cm', 'mm', 'in', 'pt', 'pc']
			for (const unit of units) {
				const lexer = new Lexer(`10${unit}`)
				const token = next(lexer)
				expect(token?.type).toBe(TOKEN_DIMENSION)
			}
		})
	})

	describe('identifiers', () => {
		test('should tokenize identifiers', () => {
			const lexer = new Lexer('color')
			const token = next(lexer)
			expect(token?.type).toBe(TOKEN_IDENT)
			expect(lexer.source.slice(token!.start, token!.end)).toBe('color')
		})

		test('should tokenize vendor prefixes', () => {
			const lexer = new Lexer('-webkit-transform')
			const token = next(lexer)
			expect(token?.type).toBe(TOKEN_IDENT)
			expect(lexer.source.slice(token!.start, token!.end)).toBe('-webkit-transform')
		})

		test('should tokenize CSS custom properties (variables)', () => {
			let lexer = new Lexer('--test')
			const token = next(lexer)
			expect(token?.type).toBe(TOKEN_IDENT)
			expect(lexer.source.slice(token!.start, token!.end)).toBe('--test')

			// Test in context: a{--custom-prop:1}
			lexer = new Lexer('a{--custom-prop:1}')
			const tokens = []
			while (true) {
				const t = next(lexer)
				if (!t || t.type === TOKEN_EOF) {
					break
				}
				tokens.push(t)
			}

			// Should be: a { --custom-prop : 1 }
			expect(tokens.length).toBe(6)
			expect(tokens[0].type).toBe(TOKEN_IDENT) // a
			expect(tokens[1].type).toBe(TOKEN_LEFT_BRACE) // {
			expect(tokens[2].type).toBe(TOKEN_IDENT) // --custom-prop (single token!)
			expect(tokens[2].start).toBe(2)
			expect(tokens[2].end).toBe(15)
			expect(lexer.source.slice(tokens[2].start, tokens[2].end)).toBe('--custom-prop')
			expect(tokens[3].type).toBe(TOKEN_COLON) // :
			expect(tokens[4].type).toBe(TOKEN_NUMBER) // 1
			expect(tokens[5].type).toBe(TOKEN_RIGHT_BRACE) // }
		})

		test('should tokenize identifiers with underscores', () => {
			const lexer = new Lexer('_private')
			const token = next(lexer)
			expect(token?.type).toBe(TOKEN_IDENT)
		})

		test('should tokenize identifiers with digits', () => {
			const lexer = new Lexer('grid2')
			const token = next(lexer)
			expect(token?.type).toBe(TOKEN_IDENT)
		})

		describe('escape sequences', () => {
			test('should handle hex escape sequences', () => {
				// \32 = character code 0x32 (the digit '2')
				const lexer = new Lexer('\\32xl')
				const token = next(lexer)
				expect(token?.type).toBe(TOKEN_IDENT)
				expect(lexer.source.slice(token!.start, token!.end)).toBe('\\32xl')
			})

			test('should handle character escape sequences', () => {
				// \: = escaped colon
				const lexer = new Lexer('\\:ease-in')
				const token = next(lexer)
				expect(token?.type).toBe(TOKEN_IDENT)
				expect(lexer.source.slice(token!.start, token!.end)).toBe('\\:ease-in')
			})

			test('should handle combined escape sequences (Tailwind CSS)', () => {
				// This is the exact case from the bug report: .\\32xl\\:ease-in{}
				// Should tokenize as: DELIM(.) + IDENT(\32xl\:ease-in) + LEFT_BRACE + RIGHT_BRACE
				const lexer = new Lexer('.\\32xl\\:ease-in{}')
				const tokens = []
				while (true) {
					const t = next(lexer)
					if (!t || t.type === TOKEN_EOF) {
						break
					}
					tokens.push(t)
				}

				expect(tokens.length).toBe(4)
				expect(tokens[0].type).toBe(TOKEN_DELIM) // .
				expect(tokens[1].type).toBe(TOKEN_IDENT) // \32xl\:ease-in (single token!)
				expect(lexer.source.slice(tokens[1].start, tokens[1].end)).toBe('\\32xl\\:ease-in')
				expect(tokens[2].type).toBe(TOKEN_LEFT_BRACE) // {
				expect(tokens[3].type).toBe(TOKEN_RIGHT_BRACE) // }
			})

			test('should handle whitespace after hex escapes', () => {
				// Per CSS spec, hex escapes can be followed by optional whitespace
				// \32 xl = character 0x32 followed by 'xl'
				const lexer = new Lexer('\\32 xl')
				const token = next(lexer)
				expect(token?.type).toBe(TOKEN_IDENT)
				expect(lexer.source.slice(token!.start, token!.end)).toBe('\\32 xl')
			})

			test('should handle 6-digit hex escapes', () => {
				// Maximum 6 hex digits per escape
				const lexer = new Lexer('\\000032xl')
				const token = next(lexer)
				expect(token?.type).toBe(TOKEN_IDENT)
				expect(lexer.source.slice(token!.start, token!.end)).toBe('\\000032xl')
			})

			test('should handle multiple escapes in sequence', () => {
				const lexer = new Lexer('\\32\\33\\34')
				const token = next(lexer)
				expect(token?.type).toBe(TOKEN_IDENT)
				expect(lexer.source.slice(token!.start, token!.end)).toBe('\\32\\33\\34')
			})

			test('should handle escape at start of identifier', () => {
				const lexer = new Lexer('\\:hover')
				const token = next(lexer)
				expect(token?.type).toBe(TOKEN_IDENT)
				expect(lexer.source.slice(token!.start, token!.end)).toBe('\\:hover')
			})

			test('should handle escape at end of identifier', () => {
				const lexer = new Lexer('ease-in\\:')
				const token = next(lexer)
				expect(token?.type).toBe(TOKEN_IDENT)
				expect(lexer.source.slice(token!.start, token!.end)).toBe('ease-in\\:')
			})

			test('should stop at newline after backslash', () => {
				// Backslash followed by newline is invalid in identifier
				const lexer = new Lexer('test\\\nmore')
				const token = next(lexer)
				expect(token?.type).toBe(TOKEN_IDENT)
				expect(lexer.source.slice(token!.start, token!.end)).toBe('test')
			})

			test('should handle escapes in functions', () => {
				const lexer = new Lexer('\\32xl\\:fn(')
				const token = next(lexer)
				expect(token?.type).toBe(TOKEN_FUNCTION)
				expect(lexer.source.slice(token!.start, token!.end)).toBe('\\32xl\\:fn(')
			})
		})
	})

	describe('functions', () => {
		test('should tokenize functions', () => {
			const lexer = new Lexer('rgb(')
			const token = next(lexer)
			expect(token?.type).toBe(TOKEN_FUNCTION)
			expect(lexer.source.slice(token!.start, token!.end)).toBe('rgb(')
		})

		test('should tokenize vendor-prefixed functions', () => {
			const lexer = new Lexer('-webkit-calc(')
			const token = next(lexer)
			expect(token?.type).toBe(TOKEN_FUNCTION)
		})
	})

	describe('urls', () => {
		function types(css: string) {
			const tokens: Token[] = []
			tokenize(css, (type, start, end, line, column) =>
				tokens.push({ type, start, end, line, column }),
			)
			return tokens
		}

		test.each([
			'url(a.css)',
			'url(http://x.com/a,b)',
			'URL(a.css)',
			'Url(a.css)',
			'url(  a.css  )',
			'url(\ta.css\t)',
			'url(a\\)b)',
			'url(data:image/png;base64,AAA=)',
			'url()',
			'url( )',
		])('tokenizes %j as one TOKEN_URL', (css) => {
			const tokens = types(css)
			expect(tokens).toEqual([{ type: TOKEN_URL, start: 0, end: css.length, line: 1, column: 1 }])
		})

		test('emits TOKEN_URL for the whole url() among other tokens', () => {
			const tokens = types('a{b:url(x.png) no-repeat}')
			expect(tokens.map((t) => t.type)).toEqual([
				TOKEN_IDENT,
				TOKEN_LEFT_BRACE,
				TOKEN_IDENT,
				TOKEN_COLON,
				TOKEN_URL,
				TOKEN_WHITESPACE,
				TOKEN_IDENT,
				TOKEN_RIGHT_BRACE,
			])
			expect(tokens[4]).toEqual({ type: TOKEN_URL, start: 4, end: 14, line: 1, column: 5 })
		})

		test.each(['url("a.css")', "url('a.css')", 'url( "a.css" )', "url(\t'a.css')"])(
			'keeps %j as a function followed by a string',
			(css) => {
				const tokens = types(css)
				expect(tokens[0].type).toBe(TOKEN_FUNCTION)
				expect(tokens.some((t) => t.type === TOKEN_STRING)).toBe(true)
				expect(tokens.some((t) => t.type === TOKEN_URL)).toBe(false)
			},
		)

		test.each(['url(a b)', 'url(a"b)', "url(a'b)", 'url(a(b)', 'url(a.css', 'url(a\nb)', 'url('])(
			'falls back to a function token for malformed %j',
			(css) => {
				const tokens = types(css)
				expect(tokens[0].type).toBe(TOKEN_FUNCTION)
				expect(tokens.some((t) => t.type === TOKEN_URL)).toBe(false)
			},
		)

		test.each(['src(a.css)', 'urls(a.css)', 'my-url(a.css)', 'ur(a.css)', 'url-x(a.css)'])(
			'does not treat %j as a url token',
			(css) => {
				expect(types(css)[0].type).toBe(TOKEN_FUNCTION)
			},
		)

		test('url followed by something other than ( is an identifier', () => {
			expect(types('url')[0].type).toBe(TOKEN_IDENT)
			expect(types('url a.css')[0].type).toBe(TOKEN_IDENT)
		})

		test('tracks line and column after a url token', () => {
			const tokens = types('url(a)\nb')
			expect(tokens.map((t) => t.type)).toEqual([TOKEN_URL, TOKEN_WHITESPACE, TOKEN_IDENT])
			expect(tokens[2]).toMatchObject({ line: 2, column: 1 })
		})
	})

	describe('at-keywords', () => {
		test('should tokenize @media', () => {
			const lexer = new Lexer('@media')
			const token = next(lexer)
			expect(token?.type).toBe(TOKEN_AT_KEYWORD)
			expect(lexer.source.slice(token!.start, token!.end)).toBe('@media')
		})

		test('should tokenize @keyframes', () => {
			const lexer = new Lexer('@keyframes')
			const token = next(lexer)
			expect(token?.type).toBe(TOKEN_AT_KEYWORD)
		})

		test('should tokenize @-webkitkeyframes', () => {
			const lexer = new Lexer('@-webkitkeyframes')
			const token = next(lexer)
			expect(token?.type).toBe(TOKEN_AT_KEYWORD)
		})
	})

	describe('hash', () => {
		test('should tokenize hash colors', () => {
			const lexer = new Lexer('#fff')
			const token = next(lexer)
			expect(token?.type).toBe(TOKEN_HASH)
			expect(lexer.source.slice(token!.start, token!.end)).toBe('#fff')
		})

		test('should tokenize hash IDs', () => {
			const lexer = new Lexer('#main-content')
			const token = next(lexer)
			expect(token?.type).toBe(TOKEN_HASH)
		})
	})

	describe('CDO/CDC', () => {
		test('should tokenize CDO', () => {
			const lexer = new Lexer('<!--')
			const token = next(lexer)
			expect(token?.type).toBe(TOKEN_CDO)
		})

		test('should tokenize CDC', () => {
			const lexer = new Lexer('-->')
			const token = next(lexer)
			expect(token?.type).toBe(TOKEN_CDC)
		})
	})

	describe('delimiters', () => {
		test('should tokenize unknown characters as delimiters', () => {
			const lexer = new Lexer('~')
			const token = next(lexer)
			expect(token?.type).toBe(TOKEN_DELIM)
		})

		test('should tokenize + as delimiter when not part of number', () => {
			const lexer = new Lexer('+ ')
			const token = next(lexer)
			expect(token?.type).toBe(TOKEN_DELIM)
		})
	})

	describe('EOF', () => {
		test('should return EOF token at end', () => {
			const lexer = new Lexer('a')
			next(lexer) // a
			const token = next(lexer)
			expect(token?.type).toBe(TOKEN_EOF)
		})
	})

	describe('real CSS', () => {
		test('should tokenize a CSS rule', () => {
			const lexer = new Lexer('.class { color: red; }')
			const tokens = []
			let token
			while ((token = next(lexer)) && token.type !== TOKEN_EOF) {
				tokens.push(token.type)
			}
			expect(tokens).toEqual([
				TOKEN_DELIM, // .
				TOKEN_IDENT, // class
				TOKEN_WHITESPACE,
				TOKEN_LEFT_BRACE,
				TOKEN_WHITESPACE,
				TOKEN_IDENT, // color
				TOKEN_COLON,
				TOKEN_WHITESPACE,
				TOKEN_IDENT, // red
				TOKEN_SEMICOLON,
				TOKEN_WHITESPACE,
				TOKEN_RIGHT_BRACE,
			])
		})

		test('should tokenize declaration with number and unit', () => {
			const lexer = new Lexer('width: 100px')
			const tokens = []
			let token
			while ((token = next(lexer)) && token.type !== TOKEN_EOF) {
				if (token.type !== TOKEN_WHITESPACE) {
					tokens.push(token.type)
				}
			}
			expect(tokens).toEqual([TOKEN_IDENT, TOKEN_COLON, TOKEN_DIMENSION])
		})
	})

	describe('column tracking', () => {
		test('should track column for single line tokens', () => {
			const lexer = new Lexer('body { color: red; }')
			let token

			token = next(lexer) // 'body'
			expect(token?.line).toBe(1)
			expect(token?.column).toBe(1)

			token = next(lexer) // whitespace
			expect(token?.line).toBe(1)
			expect(token?.column).toBe(5)

			token = next(lexer) // '{'
			expect(token?.line).toBe(1)
			expect(token?.column).toBe(6)

			token = next(lexer) // whitespace
			expect(token?.line).toBe(1)
			expect(token?.column).toBe(7)

			token = next(lexer) // 'color'
			expect(token?.line).toBe(1)
			expect(token?.column).toBe(8)
		})

		test('should track column across multiple lines', () => {
			const lexer = new Lexer('body {\n  color: red;\n}')
			let token

			token = next(lexer) // 'body'
			expect(token?.line).toBe(1)
			expect(token?.column).toBe(1)

			token = next(lexer) // whitespace
			expect(token?.line).toBe(1)
			expect(token?.column).toBe(5)

			token = next(lexer) // '{'
			expect(token?.line).toBe(1)
			expect(token?.column).toBe(6)

			token = next(lexer) // '\n  '
			expect(token?.line).toBe(1)
			expect(token?.column).toBe(7)

			token = next(lexer) // 'color'
			expect(token?.line).toBe(2)
			expect(token?.column).toBe(3)

			token = next(lexer) // ':'
			expect(token?.line).toBe(2)
			expect(token?.column).toBe(8)
		})

		test('should reset column to 1 after newline', () => {
			const lexer = new Lexer('a\nb')
			let token

			token = next(lexer) // 'a'
			expect(token?.line).toBe(1)
			expect(token?.column).toBe(1)

			token = next(lexer) // '\n'
			expect(token?.line).toBe(1)
			expect(token?.column).toBe(2)

			token = next(lexer) // 'b'
			expect(token?.line).toBe(2)
			expect(token?.column).toBe(1)
		})

		test('should track column for multi-character tokens', () => {
			const lexer = new Lexer('font-size: 16px;')
			let token

			token = next(lexer) // 'font-size'
			expect(token?.line).toBe(1)
			expect(token?.column).toBe(1)
			expect(lexer.source.slice(token!.start, token!.end)).toBe('font-size')

			token = next(lexer) // ':'
			expect(token?.line).toBe(1)
			expect(token?.column).toBe(10)

			token = next(lexer) // ' '
			expect(token?.line).toBe(1)
			expect(token?.column).toBe(11)

			token = next(lexer) // '16px'
			expect(token?.line).toBe(1)
			expect(token?.column).toBe(12)
		})

		test('should track column for strings', () => {
			const lexer = new Lexer('content: "hello world";')
			let token

			token = next(lexer) // 'content'
			expect(token?.line).toBe(1)
			expect(token?.column).toBe(1)

			token = next(lexer) // ':'
			token = next(lexer) // ' '

			token = next(lexer) // '"hello world"'
			expect(token?.line).toBe(1)
			expect(token?.column).toBe(10)
			expect(token?.type).toBe(TOKEN_STRING)
		})

		test('should track column for comments', () => {
			const lexer = new Lexer('/* comment */ body')
			let token

			token = next(lexer) // ' '
			expect(token?.line).toBe(1)
			expect(token?.column).toBe(14)
			expect(token?.type).toBe(TOKEN_WHITESPACE)

			token = next(lexer) // 'body'
			expect(token?.line).toBe(1)
			expect(token?.column).toBe(15)
			expect(token?.type).toBe(TOKEN_IDENT)
		})

		test('should track column for multi-line comments', () => {
			const lexer = new Lexer('/* line1\nline2 */ a')
			let token

			token = next(lexer) // ' '
			expect(token?.line).toBe(2)
			expect(token?.column).toBe(9)
			expect(token?.type).toBe(TOKEN_WHITESPACE)

			token = next(lexer) // 'a'
			expect(token?.line).toBe(2)
			expect(token?.column).toBe(10)
		})

		test('should track column for numbers with decimals', () => {
			const lexer = new Lexer('opacity: 0.5;')
			let token

			token = next(lexer) // 'opacity'
			expect(token?.column).toBe(1)

			token = next(lexer) // ':'
			token = next(lexer) // ' '

			token = next(lexer) // '0.5'
			expect(token?.line).toBe(1)
			expect(token?.column).toBe(10)
			expect(token?.type).toBe(TOKEN_NUMBER)
		})

		test('should track column for at-keywords', () => {
			const lexer = new Lexer('@media screen')
			let token

			token = next(lexer) // '@media'
			expect(token?.line).toBe(1)
			expect(token?.column).toBe(1)
			expect(token?.type).toBe(TOKEN_AT_KEYWORD)

			token = next(lexer) // ' '
			token = next(lexer) // 'screen'
			expect(token?.line).toBe(1)
			expect(token?.column).toBe(8)
		})

		test('should handle \\r\\n as single newline for column counting', () => {
			const lexer = new Lexer('a\r\nb')
			let token

			token = next(lexer) // 'a'
			expect(token?.line).toBe(1)
			expect(token?.column).toBe(1)

			token = next(lexer) // '\r\n'
			expect(token?.line).toBe(1)
			expect(token?.column).toBe(2)

			token = next(lexer) // 'b'
			expect(token?.line).toBe(2)
			expect(token?.column).toBe(1)
		})
	})

	describe('first-character classification', () => {
		// Independent oracle: what the dispatch in next_token must decide from a lone first character
		function is_letter(c: number) {
			return (c >= 0x41 && c <= 0x5a) || (c >= 0x61 && c <= 0x7a)
		}
		function oracle_ident_start(c: number) {
			return is_letter(c) || c === 0x5f || c >= 0x80
		}
		function oracle_whitespace(c: number) {
			return c === 0x20 || c === 0x09 || c === 0x0a || c === 0x0d || c === 0x0c
		}
		function oracle_digit(c: number) {
			return c >= 0x30 && c <= 0x39
		}

		test('is_ident_start matches letters, underscore and non-ASCII for every code unit', () => {
			const mismatches: string[] = []
			for (let c = 0; c <= 0xffff; c++) {
				if (is_ident_start(c) !== oracle_ident_start(c)) {
					mismatches.push(`0x${c.toString(16)}`)
				}
			}
			expect(mismatches).toEqual([])
		})

		test('a lone character becomes IDENT, WHITESPACE or NUMBER exactly when the oracle says so', () => {
			// Every ASCII code unit plus a spread of non-ASCII ones (Latin-1, BMP, lone surrogates)
			const codes = [
				...Array.from({ length: 0x180 }, (_, i) => i),
				0x2028,
				0x3042,
				0x65e5,
				0xd83d,
				0xde00,
				0xfeff,
				0xffff,
			]
			const mismatches: string[] = []
			for (const c of codes) {
				const lexer = new Lexer(String.fromCharCode(c))
				lexer.next_token(false)
				const type = lexer.token_type
				const ok =
					(type === TOKEN_IDENT) === oracle_ident_start(c) &&
					(type === TOKEN_WHITESPACE) === oracle_whitespace(c) &&
					(type === TOKEN_NUMBER) === oracle_digit(c) &&
					// Whatever it is, it must cover the whole single character
					lexer.token_start === 0 &&
					lexer.token_end === 1
				if (!ok) {
					mismatches.push(`0x${c.toString(16)} -> type ${type}`)
				}
			}
			expect(mismatches).toEqual([])
		})

		test('skip_whitespace=true lands on the same token as an explicit whitespace token', () => {
			const source = ' \t\n\r\f_x'
			const lexer = new Lexer(source)
			lexer.next_token(true)
			expect(lexer.token_type).toBe(TOKEN_IDENT)
			expect(source.slice(lexer.token_start, lexer.token_end)).toBe('_x')
			expect(lexer.token_line).toBe(4) // \n, then \r, then \f each start a line
		})

		test('identifiers may start with underscore, a letter or a non-ASCII character', () => {
			for (const source of ['_a', 'a', 'Z', 'é', '日本', '\u{1F600}x']) {
				const lexer = new Lexer(source)
				lexer.next_token(false)
				expect(lexer.token_type).toBe(TOKEN_IDENT)
				expect(lexer.token_end).toBe(source.length)
			}
		})

		test('digits start numbers and are not identifiers', () => {
			for (const source of ['0', '9', '5px', '.5']) {
				const lexer = new Lexer(source)
				lexer.next_token(false)
				expect(lexer.token_type === TOKEN_IDENT).toBe(false)
			}
		})
	})
})

describe('tokenize', () => {
	test('emits comments as TOKEN_COMMENT with position', () => {
		const tokens: Token[] = []
		tokenize('a{/* hi */}', (type, start, end, line, column) =>
			tokens.push({ type, start, end, line, column }),
		)
		const comments = tokens.filter((t) => t.type === TOKEN_COMMENT)
		expect(comments).toEqual([{ type: TOKEN_COMMENT, start: 2, end: 10, line: 1, column: 3 }])
		expect(tokens.map((t) => t.type)).toEqual([
			TOKEN_IDENT,
			TOKEN_LEFT_BRACE,
			TOKEN_COMMENT,
			TOKEN_RIGHT_BRACE,
		])
	})

	test('tracks lines across multi-line comments', () => {
		const tokens: Token[] = []
		tokenize('/* a\nb */ x', (type, start, end, line, column) =>
			tokens.push({ type, start, end, line, column }),
		)
		expect(tokens.at(-1)).toMatchObject({ type: TOKEN_IDENT, line: 2, column: 6 })
	})

	test('lexer used by the parsers still skips comments', () => {
		const lexer = new Lexer('a/* hi */b')
		expect(lexer.next_token()).toBe(TOKEN_IDENT)
		expect(lexer.next_token()).toBe(TOKEN_IDENT)
	})

	test('calls nothing for empty source', () => {
		let calls = 0
		tokenize('', () => calls++)
		expect(calls).toBe(0)
	})
})

describe('Lexer.skip_to_closing_paren', () => {
	// Reference behavior: tokenize one token at a time, tracking paren depth
	function scan_by_tokens(source: string, start: number, end: number) {
		const lexer = new Lexer(source)
		lexer.seek(start, 1, start + 1)
		let depth = 1
		let matched = false
		while (lexer.pos < end && depth > 0) {
			const type = lexer.next_token(false)
			if (type === TOKEN_LEFT_PAREN || type === TOKEN_FUNCTION) {
				depth++
			} else if (type === TOKEN_RIGHT_PAREN) {
				depth--
				if (depth === 0) {
					matched = true
					break
				}
			}
		}
		return { lexer, matched }
	}

	const inputs = [
		'a)',
		'a, b) c',
		'(a)) b',
		'not(.a, :is(.b)))',
		'")" )',
		"'(' )",
		'"a\\")" )',
		'/* ) */ )',
		'/* ( */ a)',
		'\\) )',
		'a\\)b)',
		'\\31 )',
		'a\nb\r\nc\rd\fe)',
		'"line\\\nbreak" )',
		'"unterminated\n)',
		'a / b )',
		'日本語)',
		'a\\',
		'a\\\n)',
		'((a)',
		'a',
		'',
		')',
	]

	test.each(inputs)('matches token-by-token scanning for %j', (source) => {
		const expected = scan_by_tokens(source, 0, source.length)

		const lexer = new Lexer(source)
		const matched = lexer.skip_to_closing_paren(source.length)

		expect(matched).toBe(expected.matched)
		expect(lexer.pos).toBe(expected.lexer.pos)
		expect(lexer.line).toBe(expected.lexer.line)
		expect(lexer.column).toBe(expected.lexer.column)
		expect(lexer.token_type).toBe(expected.lexer.token_type)
		expect(lexer.token_start).toBe(expected.lexer.token_start)
		expect(lexer.token_end).toBe(expected.lexer.token_end)
		expect(lexer.token_line).toBe(expected.lexer.token_line)
		expect(lexer.token_column).toBe(expected.lexer.token_column)
	})

	test('respects the end boundary', () => {
		const source = 'a, b) c)'
		const lexer = new Lexer(source)
		expect(lexer.skip_to_closing_paren(3)).toBe(false)
		expect(lexer.pos).toBe(3)
	})

	test('leaves the lexer at the closing paren token', () => {
		const lexer = new Lexer('x(a, b) c')
		lexer.seek(2, 1, 3)
		expect(lexer.skip_to_closing_paren(9)).toBe(true)
		expect(lexer.token_type).toBe(TOKEN_RIGHT_PAREN)
		expect(lexer.token_start).toBe(6)
		expect(lexer.token_end).toBe(7)
		expect(lexer.pos).toBe(7)
	})
})
