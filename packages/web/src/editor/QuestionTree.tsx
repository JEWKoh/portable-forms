import type { PointerEvent as ReactPointerEvent, ReactNode } from 'react';
import { describeCondition, getContainer, getQuestion, type Form, type Place } from '@portable-forms/core';
import { PlaceRow } from './PlaceRow';
import { Row } from './Row';
import { SectionBlock } from './SectionBlock';
import type { Neighbours } from './neighbours';
import type { Sections } from './useSections';
import type { MoveMode } from './useMove';
import { levelOf } from './words';

export interface TreeHandlers {
  onOpen: (id: string) => void;
  onMove: (id: string, by: -1 | 1) => void;
  onPick: (id: string) => void;
  onDrag: (id: string, event: ReactPointerEvent) => void;
  onPlace: (place: Place) => void;
  onRename: (id: string, title: string) => void;
  onDelete: (id: string, withQuestions: boolean) => void;
}

export interface TreeProps extends TreeHandlers {
  form: Form;
  order: string[];
  openId: string | undefined;
  mode: MoveMode | undefined;
  sections: Sections;
  neighbours: ReadonlyMap<string, Neighbours>;
  /** What is not filled in, by question: the sentence, and whether it shows yet. The open question keeps the place for it. */
  missing: ReadonlyMap<string, { message: string; shown: boolean }>;
}

/**
 * The top container and the sections as nested lists. While an item is held, every place of the core is a button
 * between the rows, and after Move the sections are open so that their places can be reached (F-MOV-03 R1).
 * A drag opens nothing, because the page must not move under the finger (F-MOV-04 R8).
 */
export function QuestionTree(props: TreeProps): ReactNode {
  const { form, order, openId, mode, sections, neighbours } = props;

  const list = (containerId: string, className: string): ReactNode => {
    const children = getContainer(form, containerId)?.children ?? [];
    const lit = new Map((mode?.places ?? []).filter((p) => p.containerId === containerId).map((p) => [p.index, p]));
    const out: ReactNode[] = [];
    let slot = 0;
    const placeHere = (): void => {
      const place = lit.get(slot);
      if (mode && place) out.push(<PlaceRow key={`place-${slot}`} form={form} movingId={mode.id} place={place} onPlace={props.onPlace} />);
    };
    for (const id of children) {
      if (id !== mode?.id) {
        placeHere();
        slot++;
      }
      out.push(item(id));
    }
    placeHere();
    return <ol className={className}>{out}</ol>;
  };

  const item = (id: string): ReactNode => {
    const question = getQuestion(form, id);
    const ends = neighbours.get(id) ?? {};
    if (question) {
      const line = question.condition ? describeCondition(form, question) : undefined;
      const tie = question.condition ? (line ? { text: line, broken: false } : { text: 'The condition of this question needs a new setting.', broken: true }) : undefined;
      return (
        <Row key={id} question={question} number={order.indexOf(id) + 1} level={levelOf(form, id)} tie={tie} open={openId === id} missing={props.missing.get(id)} first={!ends.up} last={!ends.down} picked={mode?.id === id} onOpen={props.onOpen} onMove={props.onMove} onPick={props.onPick} onDrag={props.onDrag} />
      );
    }
    const section = getContainer(form, id);
    if (!section) return null;
    return (
      <SectionBlock
        key={id}
        section={section}
        count={section.children.filter((c) => getQuestion(form, c)).length}
        open={mode?.via === 'pick' || !sections.closed.has(id)}
        editing={sections.editing === id}
        picked={mode?.id === id}
        first={!ends.up}
        last={!ends.down}
        onToggle={sections.toggle}
        onEdit={sections.setEditing}
        onRename={props.onRename}
        onDelete={props.onDelete}
        onMove={props.onMove}
        onPick={props.onPick}
        onDrag={props.onDrag}
      >
        {list(id, 'questions in-section')}
      </SectionBlock>
    );
  };

  return list(form.root, 'questions');
}
