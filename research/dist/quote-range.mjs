// Offsets refer to the decoded, plain-text section of the packaged edition.
export function quoteRange(text,start,end,quote) {
  if(typeof text!=='string' || typeof quote!=='string' || !quote.trim() ||
     !Number.isSafeInteger(start) || !Number.isSafeInteger(end) ||
     start<0 || end<=start || end>text.length || text.slice(start,end)!==quote) return null;
  return {start,end,unit:'utf16'};
}
