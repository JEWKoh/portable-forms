import type { MouseEvent, ReactNode } from 'react';
import type { FormsBackend } from './backend';
import { hrefFor, useRoute } from './route';
import { AnswersPage } from './screens/Answers';
import { Editor } from './screens/Editor';
import { FillPage } from './screens/Fill';
import { HistoryPage } from './screens/History';
import { HistoryEntryPage } from './screens/HistoryEntry';
import { ImportPage } from './screens/Import';
import { FormsList } from './screens/FormsList';

/** The skip link stays out of the hash route: it moves focus instead of changing the address. */
function skip(event: MouseEvent): void {
  event.preventDefault();
  document.getElementById('main')?.focus();
}

export function App(props: { backend: FormsBackend }): ReactNode {
  const route = useRoute();
  const { backend } = props;
  let screen: ReactNode;
  switch (route.name) {
    case 'list':
      screen = <FormsList backend={backend} scan={import.meta.env['VITE_PF_SCAN'] === '1'} />;
      break;
    case 'editor':
      screen = <Editor key={route.id} backend={backend} formId={route.id} />;
      break;
    case 'answers':
      screen = <AnswersPage key={route.id} backend={backend} formId={route.id} />;
      break;
    case 'history':
      screen = <HistoryPage key={route.id} backend={backend} formId={route.id} />;
      break;
    case 'historyEntry':
      screen = <HistoryEntryPage key={`${route.id}:${route.entryId}`} backend={backend} formId={route.id} entryId={route.entryId} />;
      break;
    case 'import':
      screen = <ImportPage backend={backend} />;
      break;
    case 'fill':
      screen = <FillPage key={route.id} backend={backend} formId={route.id} />;
      break;
    case 'unknown':
      screen = (
        <div className="page">
          <h1>This page does not exist.</h1>
          <p>
            <a href={hrefFor({ name: 'list' })}>Go to your forms</a>
          </p>
        </div>
      );
  }
  return (
    <>
      <a className="skip" href="#main" onClick={skip}>
        Skip to the content
      </a>
      <header className="site-head">{route.name === 'fill' ? <span className="brand">Portable Forms</span> : <a className="brand" href={hrefFor({ name: 'list' })}>Portable Forms</a>}</header>
      <main id="main" tabIndex={-1}>
        {screen}
      </main>
    </>
  );
}
