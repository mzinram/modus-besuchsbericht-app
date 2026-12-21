import type { ReactNode } from 'react';
import { TaskListSquareLtrRegular, CallRegular, CalendarLtrRegular, ArrowTrendingLinesRegular, PersonStarRegular, PersonAddRegular } from '@fluentui/react-icons';
import type { NewItemKind } from '../domain/types';

/** Was sich im Besuch anlegen lässt */
export const itemKinds: Record<NewItemKind, { label: string; hint: string; icon: ReactNode; tone: string }> = {
  task: { label: 'Aufgabe', hint: 'Für mich oder Kollegen, z. B. Innendienst', icon: <TaskListSquareLtrRegular />, tone: 'navy' },
  phonecall: { label: 'Telefonat', hint: 'Rückruf einplanen', icon: <CallRegular />, tone: 'navy' },
  appointment: { label: 'Termin', hint: 'Folgetermin vereinbaren', icon: <CalendarLtrRegular />, tone: 'navy' },
  opportunity: { label: 'Verkaufschance', hint: 'Konkretes Interesse', icon: <ArrowTrendingLinesRegular />, tone: 'orange' },
  lead: { label: 'Lead', hint: 'Neues Potenzial', icon: <PersonStarRegular />, tone: 'orange' },
  contact: { label: 'Kontakt', hint: 'Neuen Ansprechpartner', icon: <PersonAddRegular />, tone: 'magenta' },
};

