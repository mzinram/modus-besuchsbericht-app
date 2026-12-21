import type { AnswerValue } from './types';

/** true, wenn eine Antwort ausgefüllt ist */
export const isAnswered = (v: AnswerValue | undefined) => !(v == null || v === '' || (Array.isArray(v) && v.length === 0));
