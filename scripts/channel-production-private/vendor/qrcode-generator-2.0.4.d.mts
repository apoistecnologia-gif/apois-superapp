// Only the upstream API used to draw the local matrix is exposed to the app.
export function qrcode(type: 0, correction: "M"): {
  addData(text: string, mode: "Byte"): void;
  make(): void;
  isDark(row: number, column: number): boolean;
  getModuleCount(): number;
};
