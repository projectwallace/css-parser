import { is_digit, CHAR_MINUS_HYPHEN, CHAR_PLUS, CHAR_PERIOD } from './string-utils.ts'

/**
 * Find where a dimension's numeric part ends, e.g. 3 for "100px" or 2 for "2%".
 * No allocation — callers that only need `value` or only `unit` can slice just
 * the part they want instead of going through `parse_dimension`'s object + two
 * substrings for both.
 * @internal
 */
export function dimension_number_end(text: string): number {
	let num_end = 0
	for (let i = 0; i < text.length; i++) {
		const ch = text.charCodeAt(i)

		// Check for e/E (scientific notation)
		if (ch === 0x65 || ch === 0x45) {
			// e or E
			// Only allow e/E if followed by digit or sign+digit
			if (i + 1 < text.length) {
				const next_ch = text.charCodeAt(i + 1)
				// Check if next is digit
				if (is_digit(next_ch)) {
					num_end = i + 1
					continue
				}
				// Check if next is sign followed by digit
				if ((next_ch === 0x2b || next_ch === 0x2d) && i + 2 < text.length) {
					const afterSign = text.charCodeAt(i + 2)
					if (is_digit(afterSign)) {
						num_end = i + 1
						continue
					}
				}
			}
			// e/E not followed by valid scientific notation, stop
			break
		}

		// Allow digits, dot, minus, plus
		if (is_digit(ch) || ch === CHAR_PERIOD || ch === CHAR_MINUS_HYPHEN || ch === CHAR_PLUS) {
			num_end = i + 1
		} else {
			break
		}
	}

	return num_end
}

/** Parse a dimension string into value and unit, e.g. "100px" → { value: 100, unit: "px" } or "2%" → { value: 2, unit: "%" } */
export function parse_dimension(text: string): { value: number; unit: string } {
	const num_end = dimension_number_end(text)
	const num_str = text.substring(0, num_end)
	const unit = text.substring(num_end)
	// oxlint-disable-next-line prefer-number-coercion
	const value = num_str ? Number.parseFloat(num_str) : 0

	return { value, unit }
}
