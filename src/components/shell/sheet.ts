/** The two sheets of the Blueprint theme. Cyanotype is the default; whiteprint is the light reading sheet. */
export type Sheet = "cyanotype" | "whiteprint";

export const SHEET_STORAGE_KEY = "loadbearing.sheet";

/** Inline boot script: applies the saved sheet before first paint. Kept tiny and dependency free. */
export const sheetBootScript = `try{if(localStorage.getItem(${JSON.stringify(SHEET_STORAGE_KEY)})==="whiteprint")document.documentElement.dataset.sheet="whiteprint"}catch(e){}`;
