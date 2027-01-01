import type { ReactNode } from 'react';
import type { Question } from '@portable-forms/core';
import type { AnswerStore } from './store';

/** What one field of the fill page gets from the page: its question, its store, its value and the pieces every field draws the same way. */
export interface Parts {
  question: Question;
  store: AnswerStore;
  id: string;
  value: string | string[] | undefined;
  error: string | undefined;
  describedBy: string | undefined;
  mark: ReactNode;
  help: ReactNode;
  hint: ReactNode;
  mistake: ReactNode;
  counterId: string;
}

export const fieldClass = (error: string | undefined): string => (error ? 'field wrong' : 'field');
