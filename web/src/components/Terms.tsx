// Engine text with short forms in it: each known short form gets the glossary ? the first time it appears on the page.
import { Fragment } from 'react';
import { Term } from './Kit';

const KEYS = ['ACE', 'CBP', 'EPA', 'ISF', 'POD', 'LFD', 'SDS', 'HTS', 'CoA', 'TSCA', 'BL', 'AEEA', 'HEDP', 'ATMP', 'MEA', '3PL', 'OS&D', 'DG'];
const RX = new RegExp(`(?<![\\w-])(${KEYS.map(k => k.replace('&', '\\&')).join('|')})(?![\\w-])`, 'g');

export function withTerms(text: string) {
  if (!RX.test(text)) { RX.lastIndex = 0; return text; }
  RX.lastIndex = 0;
  return text.split(RX).map((part, i) => (i % 2 ? <Term key={i} k={part} /> : <Fragment key={i}>{part}</Fragment>));
}
