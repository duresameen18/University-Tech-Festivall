/** Display and input helpers. All festival times are shown in Pakistan Standard Time. */
const TIMEZONE = "Asia/Karachi";
const PKT_OFFSET_MS = 5 * 60 * 60 * 1000;

export const money = (amount) => `PKR ${Number(amount || 0).toLocaleString("en-PK")}`;

export const dateTime = (value) =>
  value ? new Date(value).toLocaleString("en-PK", { timeZone: TIMEZONE, dateStyle: "medium", timeStyle: "short" }) : "—";

/** ISO instant -> "YYYY-MM-DDTHH:mm" in PKT, for <input type="datetime-local">. */
export const toPktInput = (value) => (value ? new Date(new Date(value).getTime() + PKT_OFFSET_MS).toISOString().slice(0, 16) : "");

/** "YYYY-MM-DDTHH:mm" entered as PKT -> ISO instant. */
export const fromPktInput = (value) => (value ? new Date(`${value}:00+05:00`).toISOString() : "");

export const names = (people = []) => people.map((p) => p.name).join(", ");
