// A tiny SQL builder: write queries as template strings, and every ${value}
// becomes a numbered parameter ($1, $2, …), so user input never becomes SQL text.
// Fragments can be nested, which keeps the per-role visibility rules reusable.

export class Sql {
  constructor(
    readonly strings: readonly string[],
    readonly values: readonly unknown[],
  ) {}

  /** Turns the fragment tree into PostgreSQL text with $n placeholders. */
  toQuery(): { text: string; values: unknown[] } {
    const values: unknown[] = [];
    const build = (frag: Sql): string =>
      frag.strings.reduce((text, part, i) => {
        if (i === 0) return part;
        const v = frag.values[i - 1];
        if (v instanceof Sql) return text + build(v) + part;
        values.push(v);
        return `${text}$${values.length}${part}`;
      }, "");
    return { text: build(this), values };
  }
}

export function sql(strings: TemplateStringsArray, ...values: unknown[]): Sql {
  return new Sql(strings, values);
}

/** Inserts trusted SQL text as is. Only ever pass constants, never user input. */
export function raw(text: string): Sql {
  return new Sql([text], []);
}

/** Joins fragments or values with a separator, e.g. for IN (…) lists. */
export function join(items: unknown[], separator = ", "): Sql {
  if (items.length === 0) return raw("NULL");
  const strings = ["", ...items.slice(1).map(() => separator), ""];
  return new Sql(strings, items);
}
