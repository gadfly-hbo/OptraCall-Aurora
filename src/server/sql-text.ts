/** Decode explicit BLOB text projection without native TEXT NUL truncation. */
export const sqlText=(value:unknown):string=>value instanceof Uint8Array?Buffer.from(value).toString('utf8'):String(value);
