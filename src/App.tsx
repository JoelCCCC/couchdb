import { useCallback, useEffect, useState } from 'react';
import { Chapter1MeetCouchDB } from './chapters/Chapter1MeetCouchDB';
import { Chapter2Comparison } from './chapters/Chapter2Comparison';
import { Chapter3MvccDocs } from './chapters/Chapter3MvccDocs';
import { Chapter4StorageEngine } from './chapters/Chapter4StorageEngine';
import { Chapter5ShardingQuorum } from './chapters/Chapter5ShardingQuorum';
import { Chapter6ReplicationSync } from './chapters/Chapter6ReplicationSync';
import { Chapter7ViewsMango } from './chapters/Chapter7ViewsMango';
import { Chapter8GlobalScale } from './chapters/Chapter8GlobalScale';
import { Chapter9Sandbox } from './chapters/Chapter9Sandbox';
import { PresentationShell } from './components/PresentationShell';
import { CHAPTERS } from './data/chapters';

function parseSceneHash(hash: string): number {
  const match = /^#scene-(\d+)$/.exec(hash.trim());
  if (!match) return 1;
  const num = Number.parseInt(match[1], 10);
  if (num >= 1 && num <= CHAPTERS.length) return num;
  return 1;
}

export default function App() {
  const [activeChapter, setActiveChapter] = useState<number>(() =>
    parseSceneHash(window.location.hash),
  );

  // Keep hash URL synced (#scene-1 .. #scene-9) so static hosting never 404s
  const selectChapter = useCallback((chapterId: number) => {
    const clamped = Math.max(1, Math.min(CHAPTERS.length, chapterId));
    setActiveChapter(clamped);
    const nextHash = `#scene-${clamped}`;
    if (window.location.hash !== nextHash) {
      window.history.replaceState(null, '', nextHash);
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  useEffect(() => {
    if (!window.location.hash) {
      window.history.replaceState(null, '', `#scene-${activeChapter}`);
    }
    const onHashChange = () => {
      setActiveChapter(parseSceneHash(window.location.hash));
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, [activeChapter]);

  const renderChapter = () => {
    switch (activeChapter) {
      case 1:
        return <Chapter1MeetCouchDB />;
      case 2:
        return <Chapter2Comparison />;
      case 3:
        return <Chapter3MvccDocs />;
      case 4:
        return <Chapter4StorageEngine />;
      case 5:
        return <Chapter5ShardingQuorum />;
      case 6:
        return <Chapter6ReplicationSync />;
      case 7:
        return <Chapter7ViewsMango />;
      case 8:
        return <Chapter8GlobalScale />;
      case 9:
        return <Chapter9Sandbox />;
      default:
        return <Chapter1MeetCouchDB />;
    }
  };

  return (
    <PresentationShell activeChapter={activeChapter} onSelectChapter={selectChapter}>
      {renderChapter()}
    </PresentationShell>
  );
}
