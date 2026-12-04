const calendarDate = new Intl.DateTimeFormat("en-US", {
	year: "numeric",
	month: "short",
	day: "numeric",
	timeZone: "UTC",
});

/** @param {string | number | Date} value */
export function formatDate(value) {
	const date = new Date(value instanceof Date ? value.getTime() : value);
	return Number.isNaN(date.getTime())
		? String(value)
		: calendarDate.format(date);
}

/** @param {string} text */
export function formatDatesInText(text) {
	return text.replace(
		/(^|[^\w-])(\d{4}-\d{2}-\d{2})(?![\w-])/g,
		(match, prefix, iso) => {
			const date = new Date(iso);
			return !Number.isNaN(date.getTime()) &&
				date.toISOString().slice(0, 10) === iso
				? prefix + formatDate(date)
				: match;
		},
	);
}
