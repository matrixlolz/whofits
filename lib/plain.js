/** Text from somebody else's file goes into a report, so it may not bring its own formatting. */
export const plain = (text) => String(text).replace(/[\\`*_{}[\]()#+!|<>~@]/g, (c) => `\\${c}`).replace(/[\r\n]+/g, ' ')
