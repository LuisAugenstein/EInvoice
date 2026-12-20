import { parse, printParseErrorCode, type ParseError } from 'jsonc-parser';

export function parseJsonc(text: string): unknown {
  const errors: ParseError[] = [];
  const value: unknown = parse(text, errors, {
    allowTrailingComma: true,
    disallowComments: false,
  });
  if (errors.length > 0) {
    const error = errors[0];
    throw new Error(`${printParseErrorCode(error.error)} at offset ${error.offset}`);
  }
  return value;
}
