const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** Batches expiring within this many months are highlighted in the cart. */
export const BATCH_EXPIRY_WARNING_MONTHS = 3;

// Read the calendar date directly: Date("2027-03-31") is UTC and can shift by a day.
const parseDate = (value: unknown) => {
	const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(value ?? "").trim());
	if (!match) return null;
	const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
	return month >= 1 && month <= 12 && day >= 1 && day <= 31 ? { year, month, day } : null;
};

/** "2027-09-30" becomes "30 Sep 2027". Returns an empty string when there is no expiry. */
export const formatBatchExpiry = (value: unknown): string => {
	const date = parseDate(value);
	return date ? `${date.day} ${MONTHS[date.month - 1]} ${date.year}` : "";
};

export const isBatchExpiringSoon = (value: unknown, today = new Date()): boolean => {
	const date = parseDate(value);
	if (!date) return false;
	const monthsAway =
		(date.year - today.getFullYear()) * 12 + (date.month - 1 - today.getMonth());
	return (
		monthsAway < BATCH_EXPIRY_WARNING_MONTHS ||
		(monthsAway === BATCH_EXPIRY_WARNING_MONTHS && date.day <= today.getDate())
	);
};
