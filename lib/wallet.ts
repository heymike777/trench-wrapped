import bs58 from "bs58";

export function isAddress(address: string) {
	if (!/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(address)) return false;
	return bs58.decode(address).length === 32;
}

export function shortAddress(address: string) {
	return address.length > 12
		? `${address.slice(0, 4)}…${address.slice(-4)}`
		: address;
}
