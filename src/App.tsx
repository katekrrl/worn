import { useCallback, useEffect, useState } from 'react';
import { useRoute } from './lib/router';
import { requestPersistence } from './lib/db';
import { AskHost, ToastHost } from './components/ui';
import { Preloader } from './screens/Preloader';
import { Today } from './screens/Today';
import { Calendar } from './screens/Calendar';
import { Log } from './screens/Log';
import { Outfit } from './screens/Outfit';
import { Insights } from './screens/Insights';
import { Wardrobe } from './screens/Wardrobe';
import { CreatedLooks } from './screens/CreatedLooks';
import { AddItem } from './screens/AddItem';
import { ItemScreen } from './screens/Item';
import { Planner } from './screens/Planner';
import { References } from './screens/References';
import { Palettes } from './screens/Palettes';
import { Backup } from './screens/Backup';

// The preloader plays once per app launch.
let preloaded = false;

export function App() {
  const route = useRoute();
  const [loading, setLoading] = useState(!preloaded);
  const done = useCallback(() => {
    preloaded = true;
    setLoading(false);
  }, []);

  useEffect(() => {
    requestPersistence();
  }, []);

  const [section, id] = route.parts;
  const q = route.query;
  let screen;
  switch (section) {
    case 'calendar': screen = <Calendar />; break;
    case 'log': screen = <Log editId={q.get('edit')} fresh={q.has('new')} />; break;
    case 'look': screen = <Outfit key={id} id={id} />; break;
    case 'insights': screen = <Insights />; break;
    case 'wardrobe': screen = <Wardrobe key={q.get('s') ?? ''} initial={q.get('s')} />; break;
    case 'looks': screen = <CreatedLooks />; break;
    case 'add-item': screen = <AddItem replaceId={q.get('replace')} wish={q.get('s') === 'wish'} />; break;
    case 'item': screen = <ItemScreen key={id} id={id} />; break;
    case 'planner': screen = <Planner date={q.get('date')} planId={q.get('id')} fresh={q.has('new') || q.has('date') || q.has('id')} />; break;
    case 'palettes': screen = <Palettes />; break;
    case 'references': screen = <References pick={q.get('pick')} />; break;
    case 'backup': screen = <Backup />; break;
    default: screen = <Today />;
  }

  return (
    <div className="app">
      {screen}
      {loading && <Preloader onDone={done} />}
      <ToastHost />
      <AskHost />
    </div>
  );
}
