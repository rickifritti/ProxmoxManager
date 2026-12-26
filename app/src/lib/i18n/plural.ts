type Forms = Partial<Record<Intl.LDMLPluralRule, string>> & { other: string };

/** Picks the right form for a number. Languages with more than two forms can also name "few", "many" and so on. */
export function pluralOf(locale: string) {
	const rules = new Intl.PluralRules(locale);
	return (count: number, forms: Forms): string => forms[rules.select(count)] ?? forms.other;
}
