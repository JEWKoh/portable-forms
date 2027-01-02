import type { ReactNode } from 'react';
import type { WizardStage } from '@portable-forms/core';

/**
 * The Stages of a Wizard in order. The open one is marked. A Stage that was completed is a button, so the person can open it again
 * and change it until the form is sent (F-STG-01). A Stage that is not reached yet is text.
 */
export function StageList(props: { stages: readonly WizardStage[]; currentId: string | undefined; done: readonly string[]; onOpen: (stage: WizardStage) => void }): ReactNode {
  if (props.stages.length === 0) return null;
  return (
    <nav aria-label="Stages">
      <ol className="stage-list">
        {props.stages.map((stage) => {
          const open = stage.id === props.currentId;
          return (
            <li key={stage.id} {...(open ? { 'aria-current': 'step' as const } : {})}>
              {props.done.includes(stage.id) && !open ? (
                <button type="button" onClick={() => props.onOpen(stage)}>
                  {stage.title}
                </button>
              ) : (
                stage.title
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
