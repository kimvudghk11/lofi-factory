import { useEffect, useLayoutEffect, useState } from 'react';
import { LinkBtn } from './components/Button.tsx';
import { ModalLayer, Toast } from './components/Modal.tsx';
import { PlayerBar } from './components/PlayerBar.tsx';
import { Sidebar } from './components/Sidebar.tsx';
import { messageOf } from './lib/api.ts';
import { useRoute, type Route } from './lib/route.ts';
import { ChannelPage } from './pages/ChannelPage.tsx';
import { FeedPage } from './pages/FeedPage.tsx';
import { GuidePage } from './pages/GuidePage.tsx';
import { NewPage } from './pages/NewPage.tsx';
import { ProjectPage } from './pages/ProjectPage.tsx';
import { ReferencesPage } from './pages/ReferencesPage.tsx';
import { draft } from './state/draft.ts';
import { refresh, studio } from './state/studio.ts';
import { closeModal } from './state/ui.ts';

const PAGES = { feed: FeedPage, new: NewPage, refs: ReferencesPage, channel: ChannelPage, guide: GuidePage };

function View({ route }: { route: Route }) {
  const state = studio.use((s) => s.state),
    project = studio.use((s) => s.project);
  if (!state) return null;
  if (route.page in PAGES) {
    const Page = PAGES[route.page as keyof typeof PAGES];
    return (
      <div className="page" key={route.page}>
        <Page />
      </div>
    );
  }
  // 다른 플리를 받아 오는 동안 앞 플리를 보여 주지 않는다.
  return project && project.id === route.id ? (
    <ProjectPage key={project.id} project={project} tab={route.page as keyof typeof import('./lib/route.ts').TABS} />
  ) : null;
}

export function App() {
  const route = useRoute(),
    [error, setError] = useState('');
  const talking = draft.use((s) => s.busy || s.idea !== null);
  useEffect(() => {
    closeModal();
    setError('');
    refresh().catch((e) => setError(messageOf(e)));
  }, [route.page, route.id]);
  // 화면마다 바깥 틀의 여백이 달라서 스타일이 body를 본다.
  useLayoutEffect(() => {
    document.body.dataset.p = route.page === 'new' && talking ? 'make' : route.page;
    document.body.classList.toggle('tabbed', !!route.id);
  }, [route.page, route.id, talking]);
  return (
    <>
      <div id="app">
        <Sidebar route={route} />
        <main tabIndex={-1}>
          {error ? (
            <>
              <p className="lead">{error}</p>
              <LinkBtn className="go" href="#/">
                피드로 가기
              </LinkBtn>
            </>
          ) : (
            <View route={route} />
          )}
        </main>
      </div>
      <PlayerBar />
      <ModalLayer />
      <Toast />
    </>
  );
}
