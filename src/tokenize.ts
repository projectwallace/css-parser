import {
	is_hex_digit,
	is_ident_start,
	char_types,
	CHAR_DIGIT,
	CHAR_NEWLINE,
	CHAR_WHITESPACE_OR_NEWLINE,
	CHAR_IDENT,
	CHAR_IDENT_START,
} from './char-types.ts'

// Local inline version for hot paths that still need it
function is_newline(ch: number): boolean {
	return ch < 128 && (char_types[ch] & CHAR_NEWLINE) !== 0
}

// True if source[pos] is a digit (false past the end: NaN < 128 is false)
function is_digit_at(source: string, pos: number): boolean {
	const ch = source.charCodeAt(pos)
	return ch < 128 && (char_types[ch] & CHAR_DIGIT) !== 0
}

// True if the rest of a number follows the sign at source[pos - 1]: a digit, or '.' and a digit
function is_unsigned_number_at(source: string, pos: number): boolean {
	return (
		is_digit_at(source, pos) ||
		(source.charCodeAt(pos) === CHAR_DOT && is_digit_at(source, pos + 1))
	)
}
import {
	TOKEN_IDENT,
	TOKEN_FUNCTION,
	TOKEN_URL,
	TOKEN_AT_KEYWORD,
	TOKEN_HASH,
	TOKEN_STRING,
	TOKEN_BAD_STRING,
	TOKEN_DELIM,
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
	TOKEN_EOF,
	TOKEN_UNICODE_RANGE,
	TOKEN_COMMENT,
	type TokenType,
} from './token-types.ts'

// Character code constants for lexer
const CHAR_LEFT_BRACE = 0x7b // {
const CHAR_RIGHT_BRACE = 0x7d // }
const CHAR_COLON = 0x3a // :
const CHAR_SEMICOLON = 0x3b // ;
const CHAR_COMMA = 0x2c // ,
const CHAR_LEFT_BRACKET = 0x5b // [
const CHAR_RIGHT_BRACKET = 0x5d // ]
const CHAR_LEFT_PAREN = 0x28 // (
const CHAR_RIGHT_PAREN = 0x29 // )
const CHAR_FORWARD_SLASH = 0x2f // /
const CHAR_ASTERISK = 0x2a // *
const CHAR_DOUBLE_QUOTE = 0x22 // "
const CHAR_SINGLE_QUOTE = 0x27 // '
const CHAR_DOT = 0x2e // .
const CHAR_LESS_THAN = 0x3c // <
const CHAR_EXCLAMATION = 0x21 // !
const CHAR_HYPHEN = 0x2d // -
const CHAR_GREATER_THAN = 0x3e // >
const CHAR_AT_SIGN = 0x40 // @
const CHAR_HASH = 0x23 // #
const CHAR_BACKSLASH = 0x5c // \
const CHAR_PLUS = 0x2b // +
const CHAR_PERCENT = 0x25 // %
const CHAR_LOWERCASE_E = 0x65 // e
const CHAR_UPPERCASE_E = 0x45 // E
const CHAR_LOWERCASE_U = 0x75 // u
const CHAR_UPPERCASE_U = 0x55 // U
const CHAR_LOWERCASE_R = 0x72 // r
const CHAR_LOWERCASE_L = 0x6c // l
const CHAR_QUESTION_MARK = 0x3f // ?
const CHAR_CARRIAGE_RETURN = 0x0d // \r
const CHAR_LINE_FEED = 0x0a // \n
const CHAR_FORM_FEED = 0x0c // \f
const CHAR_SPACE = 0x20 // ' '
const CHAR_TAB = 0x09 // \t

// Find the end (just after the ')') of an unquoted url() whose '(' ends right before `pos`.
// Returns -1 when the content is not a valid <url-token> (a quote, '(', a newline, whitespace followed by
// more text, a control character, a lone trailing backslash or no closing ')'), so the caller emits a
// plain function token instead. Never consumes a newline, so line/column need no bookkeeping.
function scan_url_end(source: string, pos: number): number {
	const length = source.length
	while (
		pos < length &&
		(source.charCodeAt(pos) === CHAR_SPACE || source.charCodeAt(pos) === CHAR_TAB)
	) {
		pos++
	}
	if (pos < length) {
		const first = source.charCodeAt(pos)
		if (first === CHAR_DOUBLE_QUOTE || first === CHAR_SINGLE_QUOTE) {
			return -1 // url("...") is a function token followed by a string
		}
	}
	while (pos < length) {
		const ch = source.charCodeAt(pos)
		if (ch === CHAR_RIGHT_PAREN) {
			return pos + 1
		}
		if (ch === CHAR_BACKSLASH) {
			if (pos + 1 >= length || is_newline(source.charCodeAt(pos + 1))) {
				return -1
			}
			pos += 2
			continue
		}
		if (ch === CHAR_SPACE || ch === CHAR_TAB) {
			// Whitespace is only allowed right before the closing ')'
			while (
				pos < length &&
				(source.charCodeAt(pos) === CHAR_SPACE || source.charCodeAt(pos) === CHAR_TAB)
			) {
				pos++
			}
			return source.charCodeAt(pos) === CHAR_RIGHT_PAREN ? pos + 1 : -1
		}
		if (
			ch === CHAR_DOUBLE_QUOTE ||
			ch === CHAR_SINGLE_QUOTE ||
			ch === CHAR_LEFT_PAREN ||
			ch < 0x20 ||
			ch === 0x7f
		) {
			return -1
		}
		pos++
	}
	return -1
}

// Characters skip_to_unquoted()/skip_to_declaration_stop() must stop and inspect: quotes,
// comment-starting '/', backslash escapes, and newlines. One shared table keeps the ordinary-char fast path
// to a single lookup, same cost as consume_ident_or_function's inner loop.
const SKIP_SCAN_INTERESTING = new Uint8Array(128)
SKIP_SCAN_INTERESTING[CHAR_DOUBLE_QUOTE] = 1
SKIP_SCAN_INTERESTING[CHAR_SINGLE_QUOTE] = 1
SKIP_SCAN_INTERESTING[CHAR_FORWARD_SLASH] = 1
SKIP_SCAN_INTERESTING[CHAR_LINE_FEED] = 1
SKIP_SCAN_INTERESTING[CHAR_CARRIAGE_RETURN] = 1
SKIP_SCAN_INTERESTING[CHAR_FORM_FEED] = 1
SKIP_SCAN_INTERESTING[CHAR_BACKSLASH] = 1

// Classification for skip_to_declaration_stop(), so an ordinary char costs a single lookup:
// 0 = ordinary, DECL_SCAN_STOP = a stop character reported back to the caller (statement/block/paren
// delimiters plus '!' for !important; parse-declaration.ts decides what each one means), and
// DECL_SCAN_INSPECT = needs a closer look (quotes, comment-starting '/', backslash, newlines).
const DECL_SCAN_STOP = 1
const DECL_SCAN_INSPECT = 2
const DECL_SCAN = new Uint8Array(128)
for (let i = 0; i < 128; i++) {
	if (SKIP_SCAN_INTERESTING[i] !== 0) {
		DECL_SCAN[i] = DECL_SCAN_INSPECT
	}
}
DECL_SCAN[CHAR_SEMICOLON] = DECL_SCAN_STOP
DECL_SCAN[CHAR_LEFT_BRACE] = DECL_SCAN_STOP
DECL_SCAN[CHAR_RIGHT_BRACE] = DECL_SCAN_STOP
DECL_SCAN[CHAR_LEFT_PAREN] = DECL_SCAN_STOP
DECL_SCAN[CHAR_RIGHT_PAREN] = DECL_SCAN_STOP
DECL_SCAN[CHAR_EXCLAMATION] = DECL_SCAN_STOP

export interface LexerPosition {
	pos: number
	line: number
	column: number
	_line_offset: number
	token_type: TokenType
	token_start: number
	token_end: number
	token_line: number
	token_column: number
}

export interface CommentInfo {
	start: number
	end: number
	length: number
	line: number
	column: number
}

/** @internal */
export class Lexer {
	source: string
	pos: number
	private _line: number
	private _line_offset: number
	on_comment: ((info: CommentInfo) => void) | undefined
	// When true, next_token() returns comments as TOKEN_COMMENT instead of skipping them
	emit_comments: boolean
	// Current token properties (avoiding object allocation)
	token_type: TokenType
	token_start: number
	token_end: number
	token_line: number
	token_column: number

	constructor(
		source: string,
		on_comment?: (info: CommentInfo) => void,
		emit_comments: boolean = false,
	) {
		this.source = source
		this.emit_comments = emit_comments
		this.pos = 0
		this._line = 1
		this._line_offset = 0
		this.on_comment = on_comment
		this.token_type = TOKEN_EOF
		this.token_start = 0
		this.token_end = 0
		this.token_line = 1
		this.token_column = 1
	}

	get line(): number {
		return this._line
	}

	get column(): number {
		return this.pos - this._line_offset + 1
	}

	seek(pos: number, line: number, column: number = 1): void {
		this.pos = pos
		this._line = line
		this._line_offset = pos - column + 1
	}

	// Advances to the next token and returns its type; position is exposed via token_start/token_end/token_line/token_column
	next_token(skip_whitespace: boolean = false): TokenType {
		const source = this.source
		const source_length = source.length

		// Outer loop replaces comment recursion: after consuming a comment, continue
		// to find the actual next token instead of making a recursive call.
		while (true) {
			// Inline whitespace skip with pos in a local (synced back once); line tracking is only
			// touched on a newline, so the common no-whitespace case does no extra loads/stores.
			if (skip_whitespace) {
				let pos = this.pos
				while (pos < source_length) {
					const ch = source.charCodeAt(pos)
					if (ch >= 128 || (char_types[ch] & CHAR_WHITESPACE_OR_NEWLINE) === 0) {
						break
					}
					pos++
					if ((char_types[ch] & CHAR_NEWLINE) !== 0) {
						if (
							ch === CHAR_CARRIAGE_RETURN &&
							pos < source_length &&
							source.charCodeAt(pos) === CHAR_LINE_FEED
						) {
							pos++
						}
						this._line++
						this._line_offset = pos
					}
				}
				this.pos = pos
			}

			if (this.pos >= source_length) {
				return this.make_token(TOKEN_EOF, this.pos, this.pos)
			}

			const ch = source.charCodeAt(this.pos)
			const start = this.pos
			const start_line = this._line
			const start_column = this.pos - this._line_offset + 1

			// Fast path for single-character tokens — pos++ safe (none are newlines)
			switch (ch) {
				case CHAR_LEFT_BRACE:
					this.pos++
					return this.make_token(TOKEN_LEFT_BRACE, start, this.pos, start_line, start_column)
				case CHAR_RIGHT_BRACE:
					this.pos++
					return this.make_token(TOKEN_RIGHT_BRACE, start, this.pos, start_line, start_column)
				case CHAR_COLON:
					this.pos++
					return this.make_token(TOKEN_COLON, start, this.pos, start_line, start_column)
				case CHAR_SEMICOLON:
					this.pos++
					return this.make_token(TOKEN_SEMICOLON, start, this.pos, start_line, start_column)
				case CHAR_COMMA:
					this.pos++
					return this.make_token(TOKEN_COMMA, start, this.pos, start_line, start_column)
				case CHAR_LEFT_BRACKET:
					this.pos++
					return this.make_token(TOKEN_LEFT_BRACKET, start, this.pos, start_line, start_column)
				case CHAR_RIGHT_BRACKET:
					this.pos++
					return this.make_token(TOKEN_RIGHT_BRACKET, start, this.pos, start_line, start_column)
				case CHAR_LEFT_PAREN:
					this.pos++
					return this.make_token(TOKEN_LEFT_PAREN, start, this.pos, start_line, start_column)
				case CHAR_RIGHT_PAREN:
					this.pos++
					return this.make_token(TOKEN_RIGHT_PAREN, start, this.pos, start_line, start_column)
			}

			// One table read classifies ch for the dispatch below (non-ASCII → 0, handled via
			// ch >= 128). Deferred until after the switch so the 9 single-char-token cases
			// above — among the most common bytes in CSS ({ } : ; , [ ] ( )) — skip this lookup.
			const ch_type = ch < 128 ? char_types[ch] : 0

			// Whitespace
			if ((ch_type & CHAR_WHITESPACE_OR_NEWLINE) !== 0) {
				return this.consume_whitespace(start_line, start_column)
			}

			// Comments: /* */
			// Inline peek(1) check avoids an extra method call on the hot path
			if (
				ch === CHAR_FORWARD_SLASH &&
				this.pos + 1 < source_length &&
				source.charCodeAt(this.pos + 1) === CHAR_ASTERISK
			) {
				this._skip_comment()
				if (this.emit_comments) {
					return this.make_token(TOKEN_COMMENT, start, this.pos, start_line, start_column)
				}
				// Loop instead of recursing — eliminates stack frame overhead
				continue
			}

			// Identifier or function — checked first: the single most common non-whitespace
			// token (~15-20% of all tokens), ahead of numbers/hashes/at-keywords/strings and
			// the now-extinct CDO/CDC tokens that used to precede it (profiled on bootstrap.css/tailwind.css).
			if (ch >= 128 || (ch_type & CHAR_IDENT_START) !== 0) {
				return this.consume_ident_or_function(start_line, start_column)
			}

			// Hyphen-led tokens: --custom-property (identifier), -5px (signed number), or the
			// legacy --> CDC token — consolidated into one block sharing a single lookahead read.
			// CDC must be checked first: "-->" would otherwise read as identifier "--" plus ">".
			if (ch === CHAR_HYPHEN) {
				const next = this.pos + 1 < source_length ? source.charCodeAt(this.pos + 1) : 0

				if (
					next === CHAR_HYPHEN &&
					this.pos + 2 < source_length &&
					source.charCodeAt(this.pos + 2) === CHAR_GREATER_THAN
				) {
					// CDC: --> (contains no newlines)
					this.pos += 3
					return this.make_token(TOKEN_CDC, start, this.pos, start_line, start_column)
				}

				if (is_ident_start(next) || next === CHAR_HYPHEN) {
					return this.consume_ident_or_function(start_line, start_column)
				}

				// -\31 x: a hyphen followed by a valid escape is still an ident
				if (next === CHAR_BACKSLASH && this.pos + 2 < source_length) {
					if (!is_newline(source.charCodeAt(this.pos + 2))) {
						return this.consume_ident_or_function(start_line, start_column)
					}
				}

				if (is_unsigned_number_at(source, this.pos + 1)) {
					return this.consume_number(start_line, start_column)
				}
			}

			// Backslash: escape sequence starting an identifier
			if (ch === CHAR_BACKSLASH) {
				const next = this.pos + 1 < source_length ? source.charCodeAt(this.pos + 1) : 0
				if (next !== 0 && !is_newline(next)) {
					return this.consume_ident_or_function(start_line, start_column)
				}
			}

			// Numbers: digit or . followed by digit
			if ((ch_type & CHAR_DIGIT) !== 0) {
				return this.consume_number(start_line, start_column)
			}

			if (ch === CHAR_DOT && is_digit_at(source, this.pos + 1)) {
				return this.consume_number(start_line, start_column)
			}

			// Plus: could be a signed number like +5 (the hyphen-led case is handled above)
			if (ch === CHAR_PLUS && is_unsigned_number_at(source, this.pos + 1)) {
				return this.consume_number(start_line, start_column)
			}

			// Strings: " or '
			if (ch === CHAR_DOUBLE_QUOTE || ch === CHAR_SINGLE_QUOTE) {
				return this.consume_string(ch, start_line, start_column)
			}

			// At-keyword: @media, @keyframes, etc
			if (ch === CHAR_AT_SIGN) {
				return this.consume_at_keyword(start_line, start_column)
			}

			// Hash: #id or #fff
			if (ch === CHAR_HASH) {
				return this.consume_hash(start_line, start_column)
			}

			// CDO: <!-- (extinct in modern CSS — checked last; a lone "<" falls through to DELIM)
			if (ch === CHAR_LESS_THAN && this.pos + 3 < source_length) {
				if (
					source.charCodeAt(this.pos + 1) === CHAR_EXCLAMATION &&
					source.charCodeAt(this.pos + 2) === CHAR_HYPHEN &&
					source.charCodeAt(this.pos + 3) === CHAR_HYPHEN
				) {
					// <!-- contains no newlines
					this.pos += 4
					return this.make_token(TOKEN_CDO, start, this.pos, start_line, start_column)
				}
			}

			// Default: delimiter
			this.pos++
			return this.make_token(TOKEN_DELIM, start, this.pos, start_line, start_column)
		}
	}

	// Count newlines in source[from..to) and update _line/_line_offset.
	// Used only for comment body scanning; kept private.
	private _scan_newlines(from: number, to: number): void {
		const source = this.source
		for (let i = from; i < to; i++) {
			const c = source.charCodeAt(i)
			if (c === CHAR_LINE_FEED) {
				this._line++
				this._line_offset = i + 1
			} else if (c === CHAR_CARRIAGE_RETURN) {
				this._line++
				if (i + 1 < to && source.charCodeAt(i + 1) === CHAR_LINE_FEED) {
					i++ // treat \r\n as one newline
				}
				this._line_offset = i + 1
			} else if (c === CHAR_FORM_FEED) {
				this._line++
				this._line_offset = i + 1
			}
		}
	}

	// Skip a comment (/* ... */), firing on_comment if set. Caller must have verified
	// this.pos is at '/*'. Shared by next_token and the skip_to_* scans below.
	private _skip_comment(): void {
		const source = this.source
		const source_length = source.length
		const comment_start = this.pos
		const comment_line = this._line
		const comment_column = this.pos - this._line_offset + 1

		// Neither / nor * are newlines — safe to skip without newline tracking
		this.pos += 2

		// Use native string search to find */ — dramatically faster than a JS loop
		// for typical comment bodies (SIMD-accelerated in V8).
		const end_idx = source.indexOf('*/', this.pos)
		if (end_idx < 0) {
			// Unterminated comment: scan tail for newlines, advance to EOF
			this._scan_newlines(this.pos, source_length)
			this.pos = source_length
		} else {
			this._scan_newlines(this.pos, end_idx)
			this.pos = end_idx + 2
		}

		if (this.on_comment) {
			this.on_comment({
				start: comment_start,
				end: this.pos,
				length: this.pos - comment_start,
				line: comment_line,
				column: comment_column,
			})
		}
	}

	// Fast-forward to the next `target` char that isn't inside a string or comment, without
	// fully tokenizing what's in between — used by callers that only need to know *where a
	// construct ends* (e.g. a selector's `{`), since the sub-parser for that construct
	// re-tokenizes the span properly afterward.
	//
	// Strings go through consume_string and comments through _skip_comment, so escapes and
	// on_comment callbacks behave identically to real tokenization. Ordinary characters cost
	// one SKIP_SCAN_INTERESTING lookup each, same as consume_ident_or_function's inner loop.
	//
	// Returns true with this.pos at target, or false with this.pos at source_length.
	skip_to_unquoted(target: number): boolean {
		const source = this.source
		const source_length = source.length
		let pos = this.pos

		while (pos < source_length) {
			const ch = source.charCodeAt(pos)

			if (ch === target) {
				this.pos = pos
				return true
			}

			if (ch >= 128 || SKIP_SCAN_INTERESTING[ch] === 0) {
				pos++
				continue
			}

			if (ch === CHAR_BACKSLASH) {
				// Valid escape: the next code point (e.g. a quote) is part of the ident, not special.
				// A backslash before a newline isn't an escape; let the newline be tracked normally.
				const next = pos + 1 < source_length ? source.charCodeAt(pos + 1) : 0
				pos +=
					next === CHAR_LINE_FEED || next === CHAR_CARRIAGE_RETURN || next === CHAR_FORM_FEED
						? 1
						: 2
				continue
			}

			if (ch === CHAR_DOUBLE_QUOTE || ch === CHAR_SINGLE_QUOTE) {
				// The returned token is discarded — only consume_string's pos/line side effects matter.
				this.pos = pos
				this.consume_string(ch, this._line, 1)
				pos = this.pos
				continue
			}

			if (ch === CHAR_FORWARD_SLASH) {
				if (pos + 1 < source_length && source.charCodeAt(pos + 1) === CHAR_ASTERISK) {
					this.pos = pos
					this._skip_comment()
					pos = this.pos
				} else {
					pos++
				}
				continue
			}

			// Newline (LF, CR, or FF) - track line/column even though we're not building tokens
			pos++
			if (
				ch === CHAR_CARRIAGE_RETURN &&
				pos < source_length &&
				source.charCodeAt(pos) === CHAR_LINE_FEED
			) {
				pos++
			}
			this._line++
			this._line_offset = pos
		}

		// A trailing backslash jumps 2, past the end of the source
		this.pos = pos < source_length ? pos : source_length
		return false
	}

	// Same approach as skip_to_unquoted, but stops at any of `; { } ( ) !` — the stop
	// characters parse-declaration.ts's value scan needs (paren depth, statement end,
	// !important). The caller decides what each one means; this only locates the next one.
	//
	// Returns the stop character's code (this.pos left at it), or 0 at `end` if none found.
	skip_to_declaration_stop(end: number): number {
		const source = this.source
		let pos = this.pos

		while (pos < end) {
			const ch = source.charCodeAt(pos)

			const kind = ch < 128 ? DECL_SCAN[ch] : 0
			if (kind === 0) {
				pos++
				continue
			}

			if (kind === DECL_SCAN_STOP) {
				this.pos = pos
				return ch
			}

			if (ch === CHAR_BACKSLASH) {
				// Valid escape: the next code point (e.g. a quote) is part of the ident, not special.
				// A backslash before a newline isn't an escape; let the newline be tracked normally.
				const next = pos + 1 < end ? source.charCodeAt(pos + 1) : 0
				pos +=
					next === CHAR_LINE_FEED || next === CHAR_CARRIAGE_RETURN || next === CHAR_FORM_FEED
						? 1
						: 2
				continue
			}

			if (ch === CHAR_DOUBLE_QUOTE || ch === CHAR_SINGLE_QUOTE) {
				this.pos = pos
				this.consume_string(ch, this._line, 1)
				pos = this.pos
				continue
			}

			if (ch === CHAR_FORWARD_SLASH) {
				if (pos + 1 < end && source.charCodeAt(pos + 1) === CHAR_ASTERISK) {
					this.pos = pos
					this._skip_comment()
					pos = this.pos
				} else {
					pos++
				}
				continue
			}

			// Newline (LF, CR, or FF) - track line/column even though we're not building tokens
			pos++
			if (ch === CHAR_CARRIAGE_RETURN && pos < end && source.charCodeAt(pos) === CHAR_LINE_FEED) {
				pos++
			}
			this._line++
			this._line_offset = pos
		}

		// A trailing backslash jumps 2, possibly past `end`
		this.pos = pos < end ? pos : end
		return 0
	}

	// Fast-forward to the ')' closing an already-open '(' or function call (nesting depth 1),
	// without tokenizing what's in between: strings, comments and escapes are skipped so a ')'
	// inside them doesn't count. For callers that find the end of a parenthesized span and
	// parse its content separately afterward.
	//
	// Returns true with this.pos just past the ')' and token_* describing that ')' token, as if
	// next_token() had just returned it. Returns false if no closing ')' starts before `end`;
	// then the remainder is tokenized so the lexer ends up exactly as token-by-token scanning
	// would have left it.
	skip_to_closing_paren(end: number): boolean {
		const source = this.source
		const source_length = source.length
		const start_pos = this.pos
		const start_line = this._line
		const start_line_offset = this._line_offset
		let pos = start_pos
		let depth = 1

		while (pos < end) {
			const ch = source.charCodeAt(pos)

			if (ch === CHAR_LEFT_PAREN) {
				depth++
				pos++
				continue
			}

			if (ch === CHAR_RIGHT_PAREN) {
				depth--
				if (depth === 0) {
					this.pos = pos + 1
					this.make_token(TOKEN_RIGHT_PAREN, pos, pos + 1, this._line, pos - this._line_offset + 1)
					return true
				}
				pos++
				continue
			}

			if (ch >= 128 || SKIP_SCAN_INTERESTING[ch] === 0) {
				pos++
				continue
			}

			if (ch === CHAR_BACKSLASH) {
				// Valid escape: the next code point (e.g. a paren) is part of the ident, not special.
				// A backslash before a newline isn't an escape; let the newline be tracked normally.
				const next = pos + 1 < source_length ? source.charCodeAt(pos + 1) : 0
				pos +=
					next === CHAR_LINE_FEED || next === CHAR_CARRIAGE_RETURN || next === CHAR_FORM_FEED
						? 1
						: 2
				continue
			}

			if (ch === CHAR_DOUBLE_QUOTE || ch === CHAR_SINGLE_QUOTE) {
				this.pos = pos
				this.consume_string(ch, this._line, 1)
				pos = this.pos
				continue
			}

			if (ch === CHAR_FORWARD_SLASH) {
				if (pos + 1 < source_length && source.charCodeAt(pos + 1) === CHAR_ASTERISK) {
					this.pos = pos
					this._skip_comment()
					pos = this.pos
				} else {
					pos++
				}
				continue
			}

			// Newline (LF, CR, or FF) - track line/column even though we're not building tokens
			pos++
			if (
				ch === CHAR_CARRIAGE_RETURN &&
				pos < source_length &&
				source.charCodeAt(pos) === CHAR_LINE_FEED
			) {
				pos++
			}
			this._line++
			this._line_offset = pos
		}

		// No closing paren: rewind and tokenize the rest
		this.pos = start_pos
		this._line = start_line
		this._line_offset = start_line_offset
		while (this.pos < end) {
			this.next_token(false)
		}
		return false
	}

	consume_whitespace(start_line: number, start_column: number): TokenType {
		const source = this.source
		const source_length = source.length
		const start = this.pos
		// Hoisted to locals (synced back once) instead of touching this.* per char.
		let pos = start
		let line = this._line
		let line_offset = this._line_offset
		// Inline advance: read ch once, pos++, then track newlines with already-read value
		while (pos < source_length) {
			const ch = source.charCodeAt(pos)
			if (ch >= 128 || (char_types[ch] & CHAR_WHITESPACE_OR_NEWLINE) === 0) {
				break
			}
			pos++
			if ((char_types[ch] & CHAR_NEWLINE) !== 0) {
				if (
					ch === CHAR_CARRIAGE_RETURN &&
					pos < source_length &&
					source.charCodeAt(pos) === CHAR_LINE_FEED
				) {
					pos++
				}
				line++
				line_offset = pos
			}
		}
		this.pos = pos
		this._line = line
		this._line_offset = line_offset
		return this.make_token(TOKEN_WHITESPACE, start, pos, start_line, start_column)
	}

	consume_string(quote: number, start_line: number, start_column: number): TokenType {
		const source = this.source
		const source_length = source.length
		const start = this.pos
		this.pos++ // Skip opening quote — quote chars are never newlines

		while (this.pos < source_length) {
			const ch = source.charCodeAt(this.pos)

			// Closing quote
			if (ch === quote) {
				this.pos++
				return this.make_token(TOKEN_STRING, start, this.pos, start_line, start_column)
			}

			// Newline: unclosed string
			if (ch < 128 && (char_types[ch] & CHAR_NEWLINE) !== 0) {
				return this.make_token(TOKEN_BAD_STRING, start, this.pos, start_line, start_column)
			}

			// Escape sequence
			if (ch === CHAR_BACKSLASH) {
				this.pos++ // \ is never a newline
				if (this.pos < source_length) {
					const next = source.charCodeAt(this.pos)
					if (is_hex_digit(next)) {
						this.consume_hex_escape()
					} else if (next < 128 && (char_types[next] & CHAR_NEWLINE) !== 0) {
						// Escaped newline: track line but continue string
						this.pos++
						if (
							next === CHAR_CARRIAGE_RETURN &&
							this.pos < source_length &&
							source.charCodeAt(this.pos) === CHAR_LINE_FEED
						) {
							this.pos++
						}
						this._line++
						this._line_offset = this.pos
					} else {
						// Any other char (including non-ASCII) — not a newline
						this.pos++
					}
				}
				continue
			}

			// Regular string character — not a newline (handled above), safe to pos++
			this.pos++
		}

		// EOF: unclosed string
		return this.make_token(TOKEN_BAD_STRING, start, this.pos, start_line, start_column)
	}

	consume_hex_escape(): void {
		const source = this.source
		const source_length = source.length
		// Consume up to 6 hex digits — hex digits are never newlines, use pos++
		let count = 0
		while (count < 6 && this.pos < source_length) {
			const ch = source.charCodeAt(this.pos)
			if (!is_hex_digit(ch)) {
				break
			}
			this.pos++ // hex digits: 0-9, a-f, A-F — never newlines
			count++
		}
		// Optional whitespace after hex escape (may be a newline — inline advance)
		if (this.pos < source_length) {
			const ch = source.charCodeAt(this.pos)
			if (ch < 128 && (char_types[ch] & CHAR_WHITESPACE_OR_NEWLINE) !== 0) {
				this.pos++
				if ((char_types[ch] & CHAR_NEWLINE) !== 0) {
					if (
						ch === CHAR_CARRIAGE_RETURN &&
						this.pos < source_length &&
						source.charCodeAt(this.pos) === CHAR_LINE_FEED
					) {
						this.pos++
					}
					this._line++
					this._line_offset = this.pos
				}
			}
		}
	}

	consume_number(start_line: number, start_column: number): TokenType {
		const source = this.source
		const source_length = source.length
		const start = this.pos
		// Numbers never contain newlines, so the whole scan can run on a local var —
		// no line/column bookkeeping to keep in sync with this.pos along the way.
		let pos = start

		// Optional sign — + and - are never newlines
		const ch = source.charCodeAt(pos)
		if (ch === CHAR_PLUS || ch === CHAR_HYPHEN) {
			pos++
		}

		// Integer part — digits are never newlines, use pos++
		while (pos < source_length) {
			const ch = source.charCodeAt(pos)
			if (ch >= 128 || (char_types[ch] & CHAR_DIGIT) === 0) {
				break
			}
			pos++
		}

		// Decimal part
		if (pos < source_length && source.charCodeAt(pos) === CHAR_DOT && pos + 1 < source_length) {
			const next = source.charCodeAt(pos + 1)
			if (next < 128 && (char_types[next] & CHAR_DIGIT) !== 0) {
				pos++ // . is never a newline
				while (pos < source_length) {
					const ch = source.charCodeAt(pos)
					if (ch >= 128 || (char_types[ch] & CHAR_DIGIT) === 0) {
						break
					}
					pos++ // digits: never newlines
				}
			}
		}

		// Exponent: e or E
		if (pos < source_length) {
			const ch = source.charCodeAt(pos)
			if (ch === CHAR_LOWERCASE_E || ch === CHAR_UPPERCASE_E) {
				const next = pos + 1 < source_length ? source.charCodeAt(pos + 1) : 0
				const is_next_digit = next < 128 && (char_types[next] & CHAR_DIGIT) !== 0
				const next2 = pos + 2 < source_length ? source.charCodeAt(pos + 2) : 0
				const is_next2_digit = next2 < 128 && (char_types[next2] & CHAR_DIGIT) !== 0
				if (is_next_digit || ((next === CHAR_PLUS || next === CHAR_HYPHEN) && is_next2_digit)) {
					pos++ // e/E — never a newline
					if (pos < source_length) {
						const sign = source.charCodeAt(pos)
						if (sign === CHAR_PLUS || sign === CHAR_HYPHEN) {
							pos++ // +/- — never a newline
						}
					}
					while (pos < source_length) {
						const ch = source.charCodeAt(pos)
						if (ch >= 128 || (char_types[ch] & CHAR_DIGIT) === 0) {
							break
						}
						pos++ // digits: never newlines
					}
				}
			}
		}

		// Check for unit (dimension) or percentage
		if (pos < source_length) {
			const ch = source.charCodeAt(pos)
			if (ch === CHAR_PERCENT) {
				pos++ // % is never a newline
				this.pos = pos
				return this.make_token(TOKEN_PERCENTAGE, start, pos, start_line, start_column)
			}
			const next = pos + 1 < source_length ? source.charCodeAt(pos + 1) : 0
			if (
				is_ident_start(ch) ||
				(ch === CHAR_HYPHEN && is_ident_start(next)) ||
				(ch === CHAR_BACKSLASH && next !== 0 && !is_newline(next))
			) {
				// Unit: px, em, rem, etc, including escapes like 1\70x
				pos = this.consume_name(pos)
				this.pos = pos
				return this.make_token(TOKEN_DIMENSION, start, pos, start_line, start_column)
			}
		}

		this.pos = pos
		return this.make_token(TOKEN_NUMBER, start, pos, start_line, start_column)
	}

	consume_ident_or_function(start_line: number, start_column: number): TokenType {
		const source = this.source
		const source_length = source.length
		const start = this.pos
		// Hoisted to a local: the common case below (plain ident chars, no escapes) never
		// touches line/column, so it can advance a local var instead of this.pos on every
		// char, syncing back only when the rare backslash-escape path needs this.pos (which
		// it reads/writes directly, including via this.advance() for line tracking).
		let pos = start

		// Consume identifier (with escape sequence support)
		while (pos < source_length) {
			const ch = source.charCodeAt(pos)

			// Normal identifier character (checked first, the overwhelmingly common case) — ident chars
			// (a-z,A-Z,0-9,-,_) and non-ASCII code units are never newlines (newlines are 0x0A/0x0D/0x0C)
			if (ch >= 0x80 || (char_types[ch] & CHAR_IDENT) !== 0) {
				pos++
				continue
			}

			// Only an escape sequence (\ followed by hex digits or any character) can continue the ident
			if (ch !== CHAR_BACKSLASH) {
				break
			}

			this.pos = pos
			if (this.pos + 1 >= source_length) {
				break
			}

			const next = source.charCodeAt(this.pos + 1)

			if (is_newline(next)) {
				break
			}

			this.pos++ // consume \ — backslash is never a newline

			if (is_hex_digit(next)) {
				this.pos++ // consume first hex digit — hex digits: never newlines
				// Consume up to 5 more hex digits (total 6)
				for (let i = 0; i < 5 && this.pos < source_length; i++) {
					if (!is_hex_digit(source.charCodeAt(this.pos))) {
						break
					}
					this.pos++ // hex digits: never newlines
				}
				// Consume optional whitespace after hex escape (may be newline)
				if (this.pos < source_length) {
					const ws = source.charCodeAt(this.pos)
					if (ws < 128 && (char_types[ws] & CHAR_WHITESPACE_OR_NEWLINE) !== 0) {
						this.advance()
					}
				}
			} else {
				// Escape any other character (not newline, already checked)
				// Non-newline chars: safe to pos++
				this.pos++
			}
			pos = this.pos
		}
		this.pos = pos

		// Check for unicode-range: u+ or U+
		if (this.pos - start === 1) {
			const first_ch = source.charCodeAt(start)
			if (
				(first_ch === CHAR_LOWERCASE_U || first_ch === CHAR_UPPERCASE_U) &&
				this.pos < source_length &&
				source.charCodeAt(this.pos) === CHAR_PLUS
			) {
				return this.consume_unicode_range(start, start_line, start_column)
			}
		}

		// Check for function: ident(
		if (this.pos < source_length && source.charCodeAt(this.pos) === CHAR_LEFT_PAREN) {
			// A 3-char ident has no escapes, so a plain case-insensitive compare is enough
			const is_url =
				this.pos - start === 3 &&
				(source.charCodeAt(start) | 0x20) === CHAR_LOWERCASE_U &&
				(source.charCodeAt(start + 1) | 0x20) === CHAR_LOWERCASE_R &&
				(source.charCodeAt(start + 2) | 0x20) === CHAR_LOWERCASE_L
			this.pos++ // ( is never a newline
			if (is_url) {
				const url_end = scan_url_end(source, this.pos)
				if (url_end !== -1) {
					this.pos = url_end
					return this.make_token(TOKEN_URL, start, url_end, start_line, start_column)
				}
			}
			return this.make_token(TOKEN_FUNCTION, start, this.pos, start_line, start_column)
		}

		return this.make_token(TOKEN_IDENT, start, this.pos, start_line, start_column)
	}

	consume_unicode_range(start: number, start_line: number, start_column: number): TokenType {
		const source = this.source
		const source_length = source.length
		// We're positioned after 'u' or 'U', at the '+'
		this.pos++ // consume '+' — never a newline

		let hex_digits = 0
		let has_question = false

		// Consume hex digits and/or question marks (up to 6 total)
		// Hex digits and ? are never newlines — use pos++
		while (this.pos < source_length && hex_digits < 6) {
			const ch = source.charCodeAt(this.pos)
			if (is_hex_digit(ch)) {
				if (has_question) {
					break
				}
				this.pos++
				hex_digits++
			} else if (ch === CHAR_QUESTION_MARK) {
				this.pos++
				hex_digits++
				has_question = true
			} else {
				break
			}
		}

		if (has_question) {
			return this.make_token(TOKEN_UNICODE_RANGE, start, this.pos, start_line, start_column)
		}

		// Check for range syntax: -HHHHHH
		if (this.pos < source_length && source.charCodeAt(this.pos) === CHAR_HYPHEN) {
			if (this.pos + 1 < source_length && is_hex_digit(source.charCodeAt(this.pos + 1))) {
				this.pos++ // consume '-' — never a newline

				let end_hex_digits = 0
				while (this.pos < source_length && end_hex_digits < 6) {
					const ch = source.charCodeAt(this.pos)
					if (is_hex_digit(ch)) {
						this.pos++ // hex digits: never newlines
						end_hex_digits++
					} else {
						break
					}
				}
			}
		}

		return this.make_token(TOKEN_UNICODE_RANGE, start, this.pos, start_line, start_column)
	}

	consume_at_keyword(start_line: number, start_column: number): TokenType {
		const start = this.pos
		const pos = this.consume_name(start + 1) // Skip @ — never a newline

		this.pos = pos
		return this.make_token(TOKEN_AT_KEYWORD, start, pos, start_line, start_column)
	}

	// Consume ident chars and valid escapes from `pos`, returns the end position
	consume_name(pos: number): number {
		const source = this.source
		const source_length = source.length
		// Ident chars and non-ASCII are never newlines — use pos++
		while (pos < source_length) {
			const ch = source.charCodeAt(pos)
			if (ch === CHAR_BACKSLASH) {
				// A backslash at EOF or before a newline is not an escape
				if (pos + 1 >= source_length || is_newline(source.charCodeAt(pos + 1))) {
					break
				}
				this.pos = pos
				this.consume_escape()
				pos = this.pos
				continue
			}
			if (ch < 0x80 && (char_types[ch] & CHAR_IDENT) === 0) {
				break
			}
			pos++
		}
		return pos
	}

	// Consume a valid escape at this.pos (a backslash not followed by a newline/EOF)
	consume_escape(): void {
		const source = this.source
		const source_length = source.length
		const next = source.charCodeAt(this.pos + 1)
		this.pos += 2 // backslash + first escaped char: never newlines
		if (is_hex_digit(next)) {
			for (let i = 0; i < 5 && this.pos < source_length; i++) {
				if (!is_hex_digit(source.charCodeAt(this.pos))) {
					break
				}
				this.pos++
			}
			if (this.pos < source_length) {
				const ws = source.charCodeAt(this.pos)
				if (ws < 128 && (char_types[ws] & CHAR_WHITESPACE_OR_NEWLINE) !== 0) {
					this.advance()
				}
			}
		}
	}

	consume_hash(start_line: number, start_column: number): TokenType {
		const start = this.pos
		const pos = this.consume_name(start + 1) // Skip # — never a newline

		this.pos = pos
		return this.make_token(TOKEN_HASH, start, pos, start_line, start_column)
	}

	advance(count: number = 1): void {
		// Fast path for advance(1) - most common case
		if (count === 1) {
			if (this.pos >= this.source.length) {
				return
			}

			const ch = this.source.charCodeAt(this.pos)
			this.pos++

			// Inline newline check - only update on newline
			if (ch < 128 && (char_types[ch] & CHAR_NEWLINE) !== 0) {
				// Handle \r\n as single newline
				if (
					ch === CHAR_CARRIAGE_RETURN &&
					this.pos < this.source.length &&
					this.source.charCodeAt(this.pos) === CHAR_LINE_FEED
				) {
					this.pos++
				}
				this._line++
				this._line_offset = this.pos
			}
			return
		}

		// General case for count > 1
		for (let i = 0; i < count; i++) {
			if (this.pos >= this.source.length) {
				break
			}

			const ch = this.source.charCodeAt(this.pos)
			this.pos++

			// Inline newline check - only update on newline
			if (ch < 128 && (char_types[ch] & CHAR_NEWLINE) !== 0) {
				// Handle \r\n as single newline
				if (
					ch === CHAR_CARRIAGE_RETURN &&
					this.pos < this.source.length &&
					this.source.charCodeAt(this.pos) === CHAR_LINE_FEED
				) {
					this.pos++
					i++ // Count \r\n as 2 characters for advance(count)
				}
				this._line++
				this._line_offset = this.pos
			}
		}
	}

	peek(offset: number = 1): number {
		const index = this.pos + offset
		if (index >= this.source.length) {
			return 0
		}
		return this.source.charCodeAt(index)
	}

	make_token(
		type: TokenType,
		start: number,
		end: number,
		line: number = this._line,
		column: number = this.pos - this._line_offset + 1,
	): TokenType {
		this.token_type = type
		this.token_start = start
		this.token_end = end
		this.token_line = line
		this.token_column = column
		return type
	}

	// Save complete lexer state for backtracking
	// @returns Object containing all lexer state
	save_position(): LexerPosition {
		return {
			pos: this.pos,
			line: this._line,
			column: this.pos - this._line_offset + 1,
			_line_offset: this._line_offset,
			token_type: this.token_type,
			token_start: this.token_start,
			token_end: this.token_end,
			token_line: this.token_line,
			token_column: this.token_column,
		}
	}

	// Like `save_position()`, but fills `target` instead of allocating
	save_position_into(target: LexerPosition): LexerPosition {
		target.pos = this.pos
		target.line = this._line
		target.column = this.pos - this._line_offset + 1
		target._line_offset = this._line_offset
		target.token_type = this.token_type
		target.token_start = this.token_start
		target.token_end = this.token_end
		target.token_line = this.token_line
		target.token_column = this.token_column
		return target
	}

	// Restore lexer state from saved position
	// @param saved The saved position to restore
	restore_position(saved: LexerPosition): void {
		this.pos = saved.pos
		this._line = saved.line
		this._line_offset = saved._line_offset
		this.token_type = saved.token_type
		this.token_start = saved.token_start
		this.token_end = saved.token_end
		this.token_line = saved.token_line
		this.token_column = saved.token_column
	}

	// Skip whitespace and comments within a range, maintaining line/column tracking
	// @param end The end boundary (exclusive)
	skip_whitespace_in_range(end: number): void {
		while (this.pos < end) {
			const ch = this.source.charCodeAt(this.pos)

			// Skip whitespace (space, tab, and newlines — is_whitespace() from string-utils
			// covers newlines too, but here we go straight to char_types to avoid the import)
			if (ch < 128 && (char_types[ch] & CHAR_WHITESPACE_OR_NEWLINE) !== 0) {
				this.advance()
				continue
			}

			// Skip comments /*...*/ (fires on_comment)
			if (
				ch === CHAR_FORWARD_SLASH &&
				this.pos + 1 < end &&
				this.source.charCodeAt(this.pos + 1) === CHAR_ASTERISK
			) {
				this._skip_comment()
				continue
			}

			break // Found non-whitespace, non-comment
		}
	}
}

/**
 * Called for every token, including whitespace and comments.
 */
export type OnToken = (
	type: TokenType,
	start: number,
	end: number,
	line: number,
	column: number,
) => void

/**
 * Tokenize CSS source code, calling `on_token` for every token.
 * @param source - The CSS source code to tokenize
 * @param on_token - Called with `(type, start, end, line, column)` for each token
 */
export function tokenize(source: string, on_token: OnToken): void {
	const lexer = new Lexer(source, undefined, true)
	let type: TokenType
	while ((type = lexer.next_token()) !== TOKEN_EOF) {
		on_token(type, lexer.token_start, lexer.token_end, lexer.token_line, lexer.token_column)
	}
}
