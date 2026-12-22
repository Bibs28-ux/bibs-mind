// The eight life areas shared by the vision board, goals and habits.
import { esc } from './ui.js';

export const AREAS = ['Carieră', 'Studiu', 'Sănătate', 'Relații', 'Bani', 'Călătorii', 'Creștere', 'Casă'];
const COLORS = { 'Carieră': '#b49cf0', 'Studiu': '#7fc4ef', 'Sănătate': '#6fd0a0', 'Relații': '#f48fb1', 'Bani': '#f2c14e', 'Călătorii': '#ffa577', 'Creștere': '#e8577e', 'Casă': '#c9a27e' };

export const areaColor = a => COLORS[a] || '#d8b7c9';
/** The area as a coloured dot and its name (the name is always written, so colour is never the only cue). */
export const areaTag = a => a ? `<span class="area"><i style="background:${areaColor(a)}" aria-hidden="true"></i>${esc(a)}</span>` : '';
export const areaOptions = sel => AREAS.map(a => `<option value="${a}" ${a === sel ? 'selected' : ''}>${a}</option>`).join('');
